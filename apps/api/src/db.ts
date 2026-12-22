import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { mkdirSync } from 'node:fs';
import { TABELAS_PADRAO, type NomeTabela, type Tabelas } from '@meifacil/regras';
import { config } from './config.ts';
import { MIGRACOES } from './migracoes.ts';

export type Linha = Record<string, any>;
export interface Consulta { q<T extends Linha = Linha>(sql: string, p?: unknown[]): Promise<T[]> }
export interface Banco extends Consulta { tx<T>(f: (c: Consulta) => Promise<T>): Promise<T>; exec(sql: string): Promise<void>; fechar(): Promise<void> }

// Datas como texto AAAA-MM-DD: evita deslocamento de fuso.
const TIPO_DATA = 1082, TIPO_NUMERIC = 1700;

export async function abrirBanco(opcoes: { memoria?: boolean } = {}): Promise<Banco> {
  let b: Banco;
  if (config.databaseUrl && !opcoes.memoria) {
    pg.types.setTypeParser(TIPO_DATA, (v) => v);
    pg.types.setTypeParser(TIPO_NUMERIC, Number);
    const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });
    b = {
      q: async (s, p) => (await pool.query(s, p as any[])).rows,
      exec: async (s) => { await pool.query(s); },
      fechar: () => pool.end(),
      tx: async (f) => {
        const c = await pool.connect();
        try {
          await c.query('BEGIN');
          const r = await f({ q: async (s, p) => (await c.query(s, p as any[])).rows });
          await c.query('COMMIT');
          return r;
        } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
      },
    };
  } else {
    // PostgreSQL embarcado (WASM): mesmo SQL, sem instalar servidor. Só para desenvolvimento e testes.
    if (!opcoes.memoria) mkdirSync(config.pastaBanco, { recursive: true });
    const lite = await PGlite.create(opcoes.memoria ? undefined : config.pastaBanco, {
      parsers: { [TIPO_DATA]: (v: string) => v, [TIPO_NUMERIC]: Number },
    });
    b = {
      q: async (s, p) => (await lite.query(s, p as any[])).rows as any,
      exec: async (s) => { await lite.exec(s); },
      fechar: () => lite.close(),
      tx: (f) => lite.transaction((t) => f({ q: async (s, p) => (await t.query(s, p as any[])).rows as any })) as any,
    };
  }
  await migrar(b);
  return b;
}

async function migrar(b: Banco) {
  await b.exec('CREATE TABLE IF NOT EXISTS migracoes (versao int PRIMARY KEY, aplicada_em timestamptz NOT NULL DEFAULT now())');
  const feitas = new Set((await b.q('SELECT versao FROM migracoes')).map((l) => l.versao));
  for (const [i, sql] of MIGRACOES.entries()) {
    if (feitas.has(i + 1)) continue;
    await b.exec(`BEGIN; ${sql}; INSERT INTO migracoes (versao) VALUES (${i + 1}); COMMIT;`);
  }
  for (const [nome, versoes] of Object.entries(TABELAS_PADRAO)) {
    for (const v of versoes) {
      await b.q(`INSERT INTO tabelas_legais (nome, inicio, fim, fonte, url, dados) VALUES ($1,$2,$3,$4,$5,$6::jsonb) ON CONFLICT (nome, inicio) DO NOTHING`,
        [nome, v.inicio, v.fim, v.fonte, v.url, JSON.stringify(v.dados)]);
    }
  }
}

export async function carregarTabelas(b: Consulta): Promise<Tabelas> {
  const t = Object.fromEntries(Object.keys(TABELAS_PADRAO).map((n) => [n, []])) as unknown as Tabelas;
  for (const l of await b.q('SELECT nome, inicio, fim, fonte, url, dados FROM tabelas_legais ORDER BY inicio DESC')) {
    (t[l.nome as NomeTabela] as any[])?.push({ inicio: l.inicio, fim: l.fim, fonte: l.fonte, url: l.url, dados: l.dados });
  }
  return t;
}
