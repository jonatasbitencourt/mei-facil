import { limparCnpj } from '@meifacil/regras';
import { ErroApi } from './erros.ts';

/**
 * Cadastro público do CNPJ (dados abertos da Receita Federal), servido por espelhos gratuitos.
 * A base é atualizada cerca de uma vez por mês: serve para preencher e orientar, não substitui a consulta oficial.
 */
export interface Cadastro {
  cnpj: string; nome: string; fantasia: string; abertura: string; optanteMei: boolean | null; opcaoSimei: string | null; exclusaoSimei: string | null;
  situacao: string; situacaoDesde: string | null; telefone: string; email: string; cnae: string; descricaoAtividade: string; cnaesSecundarios: string[];
  endereco: { cep: string; logradouro: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string }; fonte: string;
}
export type ConsultaCnpj = (cnpj: string) => Promise<Cadastro>;
const ESPELHOS = [['BrasilAPI', 'https://brasilapi.com.br/api/cnpj/v1/'], ['Minha Receita', 'https://minhareceita.org/']] as const;
/**
 * Os espelhos acima escondem rua, número, telefone e e-mail quando a empresa é MEI (empresário individual).
 * Estas consultas completam só o que faltar, na ordem, e param quando não falta mais nada.
 * Os planos gratuitos aceitam poucas consultas por minuto (3 na CNPJ.ws): com muitos usuários, contrate um plano.
 */
type Extra = { telefone: string; email: string; fantasia: string; endereco: Partial<Cadastro['endereco']> };
const COMPLEMENTOS: [string, (c: Cadastro) => string, (d: any, c: Cadastro) => Extra][] = [
  ['CNPJá', (c) => `https://open.cnpja.com/office/${c.cnpj}`, (d) => ({ telefone: `${s(d.phones?.[0]?.area)}${s(d.phones?.[0]?.number)}`, email: s(d.emails?.[0]?.address), fantasia: s(d.alias),
    endereco: { logradouro: s(d.address?.street), numero: s(d.address?.number), complemento: s(d.address?.details), bairro: s(d.address?.district) } })],
  ['CNPJ.ws', (c) => `https://publica.cnpj.ws/cnpj/${c.cnpj}`, (d) => { const e = d.estabelecimento ?? {}; return { telefone: `${s(e.ddd1)}${s(e.telefone1)}`, email: s(e.email), fantasia: s(e.nome_fantasia),
    endereco: { logradouro: `${s(e.tipo_logradouro)} ${s(e.logradouro)}`, numero: s(e.numero), complemento: s(e.complemento), bairro: s(e.bairro) } }; }],
];
const falta = (c: Cadastro) => !c.telefone || !c.email || !c.endereco.logradouro || !c.endereco.numero;
const LIMITE = { logradouro: 120, numero: 20, complemento: 200, bairro: 80 } as const;
export function completar(c: Cadastro, x: Extra): Cadastro {
  const lim = (v: string | undefined, n: number) => s(v).replace(/\s+/g, ' ').slice(0, n), tel = x.telefone.replace(/\D/g, ''), end = { ...c.endereco }, veioRua = !end.logradouro && Boolean(lim(x.endereco.logradouro, 120));
  for (const k of ['logradouro', 'numero', 'bairro'] as const) end[k] ||= lim(x.endereco[k], LIMITE[k]);
  // Complemento só acompanha a rua da mesma fonte.
  if (veioRua) end.complemento ||= lim(x.endereco.complemento, LIMITE.complemento);
  return { ...c, telefone: c.telefone || (tel.length === 10 || tel.length === 11 ? tel : ''), email: c.email || (/^\S+@\S+\.\S+$/.test(x.email) ? x.email.toLowerCase() : ''), fantasia: c.fantasia || lim(x.fantasia, 160), endereco: end };
}
const s = (v: unknown) => (v == null ? '' : String(v).trim());
const cnae = (v: unknown) => s(v).padStart(7, '0');

export function traduzir(d: any, fonte: string): Cadastro {
  const corte = (v: unknown, n: number) => s(v).replace(/\s+/g, ' ').slice(0, n);
  return {
    cnpj: limparCnpj(s(d.cnpj)), nome: corte(d.razao_social, 160), fantasia: corte(d.nome_fantasia, 160), abertura: s(d.data_inicio_atividade), optanteMei: typeof d.opcao_pelo_mei === 'boolean' ? d.opcao_pelo_mei : null,
    opcaoSimei: d.data_opcao_pelo_mei || null, exclusaoSimei: d.data_exclusao_do_mei || null, situacao: s(d.descricao_situacao_cadastral).toUpperCase(), situacaoDesde: d.data_situacao_cadastral || null,
    telefone: s(d.ddd_telefone_1).replace(/\D/g, ''), email: s(d.email).toLowerCase(), cnae: cnae(d.cnae_fiscal), descricaoAtividade: s(d.cnae_fiscal_descricao).slice(0, 160),
    // A Receita grava zero quando não há atividade secundária.
    cnaesSecundarios: (d.cnaes_secundarios ?? []).filter((x: any) => Number(x.codigo) > 0).map((x: any) => cnae(x.codigo)).slice(0, 15),
    endereco: { cep: s(d.cep) && s(d.cep).padStart(8, '0'), logradouro: corte(`${s(d.descricao_tipo_de_logradouro)} ${s(d.logradouro)}`, 120), numero: corte(d.numero, 20), complemento: corte(d.complemento, 200), bairro: corte(d.bairro, 80), cidade: s(d.municipio), uf: s(d.uf) },
    fonte: `Dados abertos da Receita Federal, via ${fonte}`,
  };
}
const lerJson = async (url: string, buscar: typeof fetch, ms: number) => {
  const r = await buscar(url, { signal: AbortSignal.timeout(ms), headers: { Accept: 'application/json', 'User-Agent': 'app-mei' } });
  return r.ok ? await r.json() as any : null;
};
async function completarTudo(c: Cadastro, buscar: typeof fetch) {
  const usadas: string[] = [];
  for (const [nome, url, ler] of COMPLEMENTOS) {
    if (!falta(c)) break;
    try { const d = await lerJson(url(c), buscar, 8_000); if (d) { const n = completar(c, ler(d, c)); if (JSON.stringify(n) !== JSON.stringify(c)) usadas.push(nome); c = n; } } catch { /* o que faltar a pessoa preenche */ }
  }
  // Último recurso para a rua: o CEP. Em cidade de CEP único ele não informa rua.
  if (!c.endereco.logradouro && c.endereco.cep) try {
    const d = await lerJson(`https://brasilapi.com.br/api/cep/v2/${c.endereco.cep}`, buscar, 6_000);
    if (d?.street) { c = completar(c, { telefone: '', email: '', fantasia: '', endereco: { logradouro: d.street, bairro: d.neighborhood ?? '' } }); usadas.push('CEP'); }
  } catch { /* idem */ }
  return usadas.length ? { ...c, fonte: `${c.fonte}, com ${usadas.join(' e ')}` } : c;
}
/** Evita repetir a consulta quando a pessoa toca de novo ou conclui a entrada. Fica só na memória. */
const recentes = new Map<string, { ate: number; c: Cadastro }>();
export async function consultarCnpj(cnpj: string, buscar: typeof fetch = fetch): Promise<Cadastro> {
  const guardar = buscar === fetch, r = recentes.get(cnpj);
  if (guardar && r && r.ate > Date.now()) return r.c;
  const c = await completarTudo(await consultarBase(cnpj, buscar), buscar);
  if (guardar && !falta(c)) { if (recentes.size >= 200) recentes.clear(); recentes.set(cnpj, { ate: Date.now() + 600_000, c }); }
  return c;
}
async function consultarBase(cnpj: string, buscar: typeof fetch): Promise<Cadastro> {
  let naoAchou = false;
  for (const [fonte, url] of ESPELHOS) {
    try {
      const r = await buscar(url + cnpj, { signal: AbortSignal.timeout(12_000), headers: { Accept: 'application/json', 'User-Agent': 'app-mei' } });
      if (r.status === 404) { naoAchou = true; continue; }
      if (!r.ok) continue;
      const c = traduzir(await r.json(), fonte);
      if (c.cnpj === cnpj && c.nome) return c;
    } catch { /* tenta o próximo espelho */ }
  }
  if (naoAchou) throw new ErroApi(404, 'cnpj_nao_encontrado', 'Este CNPJ não está na base pública. Empresas abertas há pouco tempo demoram algumas semanas para aparecer. Preencha à mão.');
  throw new ErroApi(502, 'consulta_indisponivel', 'A consulta pública do CNPJ não respondeu. Tente de novo ou preencha à mão.');
}
/** O que os dados públicos permitem afirmar sobre a situação. Sem informação, não afirma nada. */
export function situacoesDe(c: Cadastro) {
  const l: { tipo: 'cnpj' | 'simei'; situacao: 'regular' | 'pendente'; observacao: string | null }[] = [];
  if (c.situacao) l.push({ tipo: 'cnpj', situacao: c.situacao === 'ATIVA' ? 'regular' : 'pendente', observacao: c.situacao === 'ATIVA' ? null : `Situação na Receita: ${c.situacao.toLowerCase()}.` });
  if (c.optanteMei !== null) l.push({ tipo: 'simei', situacao: c.optanteMei ? 'regular' : 'pendente', observacao: c.optanteMei ? null : 'Este CNPJ não aparece como optante pelo SIMEI na base pública.' });
  return l;
}
