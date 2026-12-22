import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { TABELAS_PADRAO } from '@meifacil/regras';
import { config } from '../config.ts';
import { ErroApi, ler } from '../erros.ts';
import { auditar } from '../contexto.ts';
import { igualSeguro } from '../seguranca.ts';

const Comp = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const n = z.number().nonnegative();
const Faixas = z.array(z.object({ ate: n.nullable(), aliquota: n.max(1), deduzir: n.optional() })).min(1)
  .refine((f) => f.every((x, i) => i === 0 || ((x.ate ?? Infinity) > (f[i - 1].ate ?? Infinity))), 'As faixas precisam estar em ordem crescente.');
const num = <K extends string>(...k: K[]) => z.strictObject(Object.fromEntries(k.map((x) => [x, n])) as Record<K, typeof n>);
const DADOS = {
  salarioMinimo: num('valor'), salarioFamilia: num('cota', 'limiteRemuneracao'),
  inssEmpregado: z.strictObject({ teto: n, faixas: Faixas }),
  irrf: z.strictObject({ faixas: Faixas, dependente: n, descontoSimplificado: n, reducao: num('ateIsencao', 'maximo', 'ateParcial', 'constante', 'fator').nullable() }),
  das: num('inssGeral', 'inssCaminhoneiro', 'icms', 'iss', 'cbs', 'ibs'),
  limites: num('anual', 'mensal', 'anualCaminhoneiro', 'mensalCaminhoneiro', 'tolerancia', 'maxEmpregados'),
  encargos: num('fgts', 'cppPatronal', 'multaFgtsSemJusta', 'multaFgtsAcordo'),
  trabalhista: num('horaExtra', 'horaExtraDomingo', 'adicionalNoturno', 'periculosidade', 'descontoValeTransporte', 'tercoFerias', 'diasEmpresaAfastamento'),
  mora: num('multaDiaria', 'multaMaxima'),
} satisfies Record<keyof typeof TABELAS_PADRAO, z.ZodType>;

/** Publicação de tabelas legais e prorrogações sem novo app. Protegido por token de operação. */
export async function rotasAdmin(app: FastifyInstance) {
  const { db } = app.deps;
  app.addHook('onRequest', async (req) => {
    const h = String(req.headers['x-admin-token'] ?? '');
    if (!config.adminToken || !igualSeguro(h, config.adminToken)) throw new ErroApi(404, 'nao_encontrado', 'Endereço não encontrado.');
  });
  app.get('/tabelas', () => db.q('SELECT nome, inicio, fim, fonte, url, dados, atualizado_em FROM tabelas_legais ORDER BY nome, inicio DESC'));
  app.put('/tabelas', async (req) => {
    const d = ler(z.object({ nome: z.enum(Object.keys(DADOS) as [keyof typeof DADOS]), inicio: Comp, fim: Comp.nullable(), fonte: z.string().min(5), url: z.url(), dados: z.unknown() })
      .refine((x) => !x.fim || x.fim >= x.inicio, 'O fim deve ser depois do início.'), req.body);
    const dados = ler(DADOS[d.nome], d.dados);
    await db.tx(async (c) => {
      const choque = await c.q(`SELECT inicio FROM tabelas_legais WHERE nome=$1 AND inicio<>$2 AND inicio <= COALESCE($3,'9999-12') AND COALESCE(fim,'9999-12') >= $2`, [d.nome, d.inicio, d.fim]);
      // Tabela anterior sem data final é encerrada no mês anterior ao início da nova.
      for (const x of choque) {
        const r = x.inicio < d.inicio ? await c.q(`UPDATE tabelas_legais SET fim=to_char(to_date($3,'YYYY-MM') - interval '1 month','YYYY-MM') WHERE nome=$1 AND inicio=$2 AND fim IS NULL RETURNING id`, [d.nome, x.inicio, d.inicio]) : [];
        if (!r.length) throw new ErroApi(409, 'vigencia_sobreposta', `Já existe tabela para esse período (início ${x.inicio}).`);
      }
      await c.q(`INSERT INTO tabelas_legais (nome,inicio,fim,fonte,url,dados) VALUES ($1,$2,$3,$4,$5,$6::jsonb) ON CONFLICT (nome,inicio) DO UPDATE SET fim=EXCLUDED.fim, fonte=EXCLUDED.fonte, url=EXCLUDED.url, dados=EXCLUDED.dados, atualizado_em=now()`,
        [d.nome, d.inicio, d.fim, d.fonte, d.url, JSON.stringify(dados)]);
      await auditar(c, req, 'admin.tabela', `${d.nome}:${d.inicio}`, { dados, fonte: d.fonte });
    });
    return { ok: true };
  });
  app.post('/prorrogacoes', async (req, res) => {
    const d = ler(z.object({ obrigacao: z.enum(['das', 'dae', 'dasn']), competencia: z.string().regex(/^\d{4}(-\d{2})?$/), vencimento: z.iso.date(), uf: z.string().length(2).nullish(), municipio: z.string().nullish(), fonte: z.string().min(5), url: z.url() }), req.body);
    await db.q('INSERT INTO prorrogacoes (obrigacao,competencia,vencimento,uf,municipio,fonte,url) VALUES ($1,$2,$3,$4,$5,$6,$7)', [d.obrigacao, d.competencia, d.vencimento, d.uf ?? null, d.municipio ?? null, d.fonte, d.url]);
    await auditar(db, req, 'admin.prorrogacao', `${d.obrigacao}:${d.competencia}`, d);
    return res.status(201).send({ ok: true });
  });
}
