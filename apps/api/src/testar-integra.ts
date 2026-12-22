/**
 * Confere o acesso ao Integra Contador, sem mostrar dados da empresa.
 *   npm run receita:demo     ambiente público de demonstração do Serpro, com empresas fictícias
 *   npm run receita:testar   suas credenciais do apps/api/.env (consultas cobradas pelo Serpro)
 */
import { limparCnpj } from '@meifacil/regras';
import { config } from './config.ts';
import { integra, IntegraContador } from './integra.ts';
import { interpretarFiscal } from './sincronizacao.ts';

const demo = process.argv.includes('--demo'), api = demo ? IntegraContador.demonstracao() : integra;
if (!api) { console.error('Faltam as credenciais em apps/api/.env: INTEGRA_CONSUMER_KEY, INTEGRA_CONSUMER_SECRET, INTEGRA_CERT_PFX, INTEGRA_CERT_SENHA e INTEGRA_CNPJ.'); process.exit(1); }
const alvo = limparCnpj(process.argv.slice(2).find((x) => !x.startsWith('--')) ?? config.integra?.cnpj ?? ''), c = (d: string) => (demo ? d : alvo), h = new Date().toISOString().slice(0, 10);
const { extractText, getDocumentProxy } = await import('unpdf');
const testes: [string, () => Promise<string>][] = [
  ['Situação cadastral', async () => ((await api.dadosCcmei(c('00000000000000'))).situacaoCadastralVigente ? 'recebida' : 'sem situação')],
  ['Pagamentos', async () => `${(await api.pagamentos(c('99999999999999'), demo ? '2019-09-01' : `${+h.slice(0, 4) - 1}${h.slice(4)}`, demo ? '2019-11-30' : h)).length} encontrados`],
  ['Dívida ativa', async () => `${(await api.dividaAtiva(c('00000000000100'), demo ? 2020 : +h.slice(0, 4))).length} débitos`],
  ['Parcelamentos', async () => `${(await api.parcelamentosDetalhados(c('00000000000000'))).length} encontrados`],
  ['Situação fiscal', async () => { const x = interpretarFiscal((await extractText(await getDocumentProxy(new Uint8Array(await api.situacaoFiscal(c('A0000177000110')))), { mergePages: true })).text); return x.semPendencias ? 'sem pendências' : `há pendências; declarações em falta: ${x.omissoesDasn.join(', ') || 'nenhuma identificada'}`; }],
];
let falhas = 0;
for (const [nome, f] of testes) try { console.log(`OK     ${nome}: ${await f()}`); } catch (e) { falhas++; console.log(`FALHA  ${nome}: ${(e as Error).message}`); }
process.exit(falhas ? 1 : 0);
