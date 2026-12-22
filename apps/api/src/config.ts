import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const e = process.env;
export const producao = e.NODE_ENV === 'production';
const pastaDados = join(dirname(fileURLToPath(import.meta.url)), '..', 'dados');

/** Em desenvolvimento a chave é criada em arquivo local. Em produção ela é obrigatória no ambiente. */
function chaveDados(): Buffer {
  if (e.CHAVE_DADOS) {
    const k = Buffer.from(e.CHAVE_DADOS, 'base64');
    if (k.length !== 32) throw new Error('CHAVE_DADOS deve ter 32 bytes em base64 (openssl rand -base64 32).');
    return k;
  }
  if (producao) throw new Error('CHAVE_DADOS é obrigatória em produção.');
  const arq = join(pastaDados, 'chave-dev');
  if (!existsSync(arq)) { mkdirSync(pastaDados, { recursive: true }); writeFileSync(arq, randomBytes(32).toString('base64'), { mode: 0o600 }); }
  return Buffer.from(readFileSync(arq, 'utf8'), 'base64');
}
if (producao && !e.DATABASE_URL) throw new Error('DATABASE_URL é obrigatória em produção.');
if (producao && !e.SMTP_URL) throw new Error('SMTP_URL é obrigatória em produção (recuperação de conta).');

export const config = {
  porta: Number(e.PORT ?? 3333),
  databaseUrl: e.DATABASE_URL,
  pastaBanco: join(pastaDados, 'pglite'),
  chave: chaveDados(),
  smtpUrl: e.SMTP_URL,
  emailRemetente: e.EMAIL_REMETENTE ?? 'MEI Fácil <nao-responda@localhost>',
  origensCors: (e.ORIGENS_CORS ?? (producao ? '' : 'http://localhost:8081,http://127.0.0.1:8081')).split(',').filter(Boolean),
  adminToken: e.ADMIN_TOKEN,
  cobrancaAtiva: e.COBRANCA_ATIVA === 'true',
  diasTeste: 30,
  modeloIa: e.MODELO_IA ?? 'claude-opus-5-6',
  iaAtiva: Boolean(e.ANTHROPIC_API_KEY),
  /** Intervalo da atualização automática. O Serpro cobra por consulta. */
  diasSincronia: Math.max(1, Number(e.INTEGRA_DIAS) || 7),
  integra: e.INTEGRA_CONSUMER_KEY && e.INTEGRA_CONSUMER_SECRET && e.INTEGRA_CERT_PFX && e.INTEGRA_CNPJ
    ? { key: e.INTEGRA_CONSUMER_KEY, secret: e.INTEGRA_CONSUMER_SECRET, pfx: e.INTEGRA_CERT_PFX, senha: e.INTEGRA_CERT_SENHA ?? '', cnpj: e.INTEGRA_CNPJ.replace(/[^0-9A-Za-z]/g, '').toUpperCase() }
    : null,
};
export const VERSAO_TERMOS = '2026-12-22';
