import { request } from 'node:https';
import { readFileSync } from 'node:fs';
import { config } from './config.ts';
import { ErroApi } from './erros.ts';

/**
 * Integra Contador (Serpro/Receita): API oficial paga. Exige contrato, e-CNPJ e procuração eletrônica do MEI no e-CAC.
 * Sem essas credenciais o app usa navegação assistida. Referência:
 * https://apicenter.estaleiro.serpro.gov.br/documentacao/api-integra-contador/
 * A rota de cada serviço (/Emitir, /Consultar) segue o tipo indicado no catálogo; valide no ambiente contratado antes de ativar.
 */
export type Transporte = (url: string, headers: Record<string, string>, corpo: string) => Promise<{ status: number; corpo: string; etag?: string }>;
const comCertificado: Transporte = (url, headers, corpo) => new Promise((ok, erro) => {
  const r = request(url, { method: 'POST', headers: { ...headers, 'Content-Length': String(Buffer.byteLength(corpo)) }, pfx: readFileSync(config.integra!.pfx), passphrase: config.integra!.senha, timeout: 30_000 }, (res) => {
    const p: Buffer[] = [];
    res.on('data', (d) => p.push(d)).on('end', () => ok({ status: res.statusCode ?? 0, corpo: Buffer.concat(p).toString(), etag: res.headers.etag })).on('error', erro);
  });
  r.on('timeout', () => r.destroy(new Error('tempo esgotado'))).on('error', erro).end(corpo);
});
const GATEWAY = 'https://gateway.apiserpro.serpro.gov.br';
/** Token público do ambiente de demonstração, divulgado na documentação do Serpro. Só devolve empresas fictícias. */
const TOKEN_DEMO = '06aef429-a981-3ec5-a1f8-71d38d86481e';
type Rota = 'Emitir' | 'Consultar' | 'Apoiar';
export interface Parcelamento { modalidade: string; numero: number; pedidoEm: string; situacao: string; ativo: boolean; competencias: string[]; parcelasAbertas: { mes: string; valor: number }[] }
const MODALIDADES = [['Parcelamento convencional', 'PARCMEI', 20], ['Parcelamento especial', 'PARCMEI-ESP', 21], ['PERT', 'PERTMEI', 22], ['Relp', 'RELPMEI', 23]] as const;
const mesDe = (v: unknown) => String(v ?? '').replace(/\D/g, '').replace(/^(\d{4})(\d{2}).*$/, '$1-$2');
/** A Receita às vezes responde "não há registros" como erro. Falta de procuração não entra aqui. */
const semRegistro = (e: unknown) => e instanceof ErroApi && !/procura/i.test(e.message) && /n[ãa]o (h[áa]|foram? (encontrad|localizad)|existem?|possui|constam?)|nenhum/i.test(e.message);
const ouVazio = async <T,>(f: () => Promise<T[]>): Promise<T[]> => { try { return await f(); } catch (e) { if (semRegistro(e)) return []; throw e; } };

export class IntegraContador {
  private token: { access: string; jwt: string; ate: number } | null = null;
  private cred: { key: string; secret: string; cnpj: string };
  private enviar: Transporte;
  private base = `${GATEWAY}/integra-contador/v1`;
  /** Ambiente de demonstração do Serpro. Usado só pelo teste de conexão: nunca alimenta dados de usuários. */
  static demonstracao(enviar: Transporte = async (url, headers, body) => { const r = await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(30_000) }); return { status: r.status, corpo: await r.text(), etag: r.headers.get('etag') ?? undefined }; }) {
    const c = new IntegraContador({ key: '', secret: '', cnpj: '' }, enviar);
    c.base = `${GATEWAY}/integra-contador-trial/v1`; c.token = { access: TOKEN_DEMO, jwt: '', ate: Infinity };
    return c;
  }
  constructor(cred: { key: string; secret: string; cnpj: string }, enviar: Transporte = comCertificado) { this.cred = cred; this.enviar = enviar; }

  private async autenticar() {
    if (this.token && this.token.ate > Date.now()) return this.token;
    const r = await this.enviar('https://autenticacao.sapi.serpro.gov.br/authenticate', {
      Authorization: `Basic ${Buffer.from(`${this.cred.key}:${this.cred.secret}`).toString('base64')}`, 'Role-Type': 'TERCEIROS', 'Content-Type': 'application/x-www-form-urlencoded' }, 'grant_type=client_credentials');
    if (r.status !== 200) throw this.falha();
    const j = JSON.parse(r.corpo);
    return (this.token = { access: j.access_token, jwt: j.jwt_token, ate: Date.now() + (j.expires_in - 60) * 1000 });
  }
  /** Resposta de sucesso sem dados é lista vazia. Formato desconhecido é erro, nunca "nada encontrado". */
  private lista(d: any): any[] { if (d === null || d === undefined || d === '') return []; if (!Array.isArray(d)) throw this.falha('A Receita respondeu em um formato que o app não reconhece.'); return d; }
  private falha(msg?: string) { return new ErroApi(502, 'servico_oficial_indisponivel', msg || 'O serviço da Receita não respondeu. Tente mais tarde ou use o portal oficial.'); }

  private async pedir(rota: Rota, cnpjMei: string, idSistema: string, idServico: string, dados: object | '', versaoSistema = '1.0', repetir = true): Promise<{ status: number; etag?: string; dados: any; mensagem?: string }> {
    const t = await this.autenticar(), nos = { numero: this.cred.cnpj || (idSistema === 'SITFIS' ? '00000000000000' : cnpjMei), tipo: 2 };
    const r = await this.enviar(`${this.base}/${rota}`, { Authorization: `Bearer ${t.access}`, jwt_token: t.jwt, 'Content-Type': 'application/json', Accept: 'application/json' },
      JSON.stringify({ contratante: nos, autorPedidoDados: nos, contribuinte: { numero: cnpjMei, tipo: 2 }, pedidoDados: { idSistema, idServico, versaoSistema, dados: dados === '' ? '' : JSON.stringify(dados) } }));
    if (r.status === 401 && repetir) { this.token = null; return this.pedir(rota, cnpjMei, idSistema, idServico, dados, versaoSistema, false); }
    if (r.status === 304) return { status: 304, etag: r.etag, dados: null };
    try {
      // O Serpro pode responder HTTP 200 com o erro só no corpo: vale o pior dos dois, para erro nunca virar "nenhum débito".
      const j: any = JSON.parse(r.corpo), interno = Number(j.status) || r.status, status = r.status === 200 ? interno : r.status, ok = status >= 200 && status < 300;
      return { status, etag: r.etag, mensagem: j.mensagens?.[0]?.texto, dados: ok && typeof j.dados === 'string' && j.dados ? JSON.parse(j.dados) : j.dados };
    } catch { throw this.falha(); }
  }
  private async chamar(rota: Rota, cnpjMei: string, idSistema: string, idServico: string, dados: object | ''): Promise<any> {
    const r = await this.pedir(rota, cnpjMei, idSistema, idServico, dados);
    if (r.status !== 200) throw this.falha(r.mensagem);
    return r.dados;
  }
  async gerarDas(cnpj: string, competencia: string) {
    const d = await this.chamar('Emitir', cnpj, 'PGMEI', 'GERARDASPDF21', { periodoApuracao: competencia.replace('-', '') });
    const das = Array.isArray(d) ? d[0] : d, det = Array.isArray(das?.detalhamento) ? das.detalhamento[0] : das?.detalhamento;
    if (!das?.pdf) throw this.falha();
    return { pdf: Buffer.from(das.pdf, 'base64'), total: Number(det?.valores?.total) || null, numero: String(det?.numeroDocumento ?? '') };
  }
  async dividaAtiva(cnpj: string, ano: number): Promise<{ periodoApuracao: string; tributo: string; valor: number; situacaoDebito: string }[]> {
    return ouVazio(async () => { const d = await this.chamar('Consultar', cnpj, 'PGMEI', 'DIVIDAATIVA24', { anoCalendario: String(ano) }); return this.lista(d); });
  }
  /** Dados do CCMEI: situação do CNPJ e opção pelo SIMEI na própria Receita. */
  async dadosCcmei(cnpj: string): Promise<{ empresario?: { cpf?: string }; situacaoCadastralVigente?: string; enquadramento?: { situacao?: string; optanteMei?: boolean | string } }> {
    return (await this.chamar('Consultar', cnpj, 'CCMEI', 'DADOSCCMEI122', '')) ?? {};
  }
  async pagamentos(cnpj: string, dataInicial: string, dataFinal: string) {
    const l: any[] = [];
    for (let i = 0; i < 1000; i += 100) {
      const d = await this.chamar('Consultar', cnpj, 'PAGTOWEB', 'PAGAMENTOS71', { intervaloDataArrecadacao: { dataInicial, dataFinal }, primeiroDaPagina: i, tamanhoDaPagina: 100 });
      const p = this.lista(d);
      l.push(...p);
      if (p.length < 100) break;
    }
    return l;
  }
  /** As quatro modalidades de parcelamento do MEI, com os meses incluídos e as parcelas em aberto das que estão ativas. */
  async parcelamentosDetalhados(cnpj: string): Promise<Parcelamento[]> {
    const l: Parcelamento[] = [];
    for (const [modalidade, sistema, n] of MODALIDADES) for (const p of await ouVazio(() => this.parcelamentos(cnpj, sistema, n))) {
      const ativo = /^em parcelamento/i.test(String(p.situacao).trim()), d = ativo ? await this.chamar('Consultar', cnpj, sistema, `OBTERPARC${n}4`, { numeroParcelamento: p.numero }) : null;
      const ab = ativo ? await ouVazio(async () => (await this.chamar('Consultar', cnpj, sistema, `PARCELASPARAGERAR${n}2`, ''))?.listaParcelas ?? []) : [];
      const det = [d?.consolidacaoOriginal].flat().flatMap((x: any) => x?.detalhesConsolidacao ?? []);
      l.push({ modalidade, numero: p.numero, pedidoEm: String(p.dataDoPedido).replace(/^(\d{4})(\d{2})(\d{2}).*$/, '$1-$2-$3'), situacao: String(p.situacao), ativo, competencias: det.map((x: any) => mesDe(x.periodoApuracao)), parcelasAbertas: ab.map((x: any) => ({ mes: mesDe(x.parcela), valor: Number(x.valor) || 0 })) });
    }
    return l;
  }
  /** Relatório de situação fiscal (PDF). A Receita prepara o relatório e pede para aguardar. */
  async situacaoFiscal(cnpj: string, esperar = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))): Promise<Buffer> {
    const s = await this.pedir('Apoiar', cnpj, 'SITFIS', 'SOLICITARPROTOCOLO91', '', '2.0'), um = (d: any) => (Array.isArray(d) ? d[0] : d) ?? {};
    // 304: já há um protocolo de hoje, que vem no ETag.
    const protocoloRelatorio = s.status === 304 ? s.etag?.replace(/^W\//, '').replace(/"/g, '').replace(/^protocoloRelatorio:/, '') : um(s.dados).protocoloRelatorio;
    if (!protocoloRelatorio) throw this.falha(s.status === 200 ? undefined : s.mensagem);
    let espera = Number(um(s.dados).tempoEspera) || 0;
    for (let i = 0; i < 8; i++) {
      if (espera) await esperar(Math.min(espera, 15_000));
      const r = await this.pedir('Emitir', cnpj, 'SITFIS', 'RELATORIOSITFIS92', { protocoloRelatorio }, '2.0'), pdf = um(r.dados).pdf;
      if (r.status === 200 && pdf) return Buffer.from(pdf, 'base64');
      if (r.status !== 202) throw this.falha(r.mensagem);
      espera = Number(um(r.dados).tempoEspera) || 4_000;
    }
    throw this.falha('A Receita ainda está preparando o relatório de situação fiscal. O app tenta de novo na próxima atualização.');
  }
  async parcelamentos(cnpj: string, sistema = 'PARCMEI', n = 20): Promise<{ numero: number; dataDoPedido: string; situacao: string }[]> {
    const d = await this.chamar('Consultar', cnpj, sistema, `PEDIDOSPARC${n}3`, '');
    return this.lista(Array.isArray(d) ? d : d?.parcelamentos?.parcelamentos ?? d?.parcelamentos);
  }
  async ccmei(cnpj: string) {
    const d = await this.chamar('Emitir', cnpj, 'CCMEI', 'EMITIRCCMEI121', '');
    if (!d?.pdf) throw this.falha();
    return Buffer.from(d.pdf, 'base64');
  }
}
/** Mês de referência de um pagamento, qualquer que seja o documento. */
export const mesDoPagamento = (p: any) => (/^\d{4}-\d{2}$/.test(mesDe(p?.periodoApuracao)) ? mesDe(p.periodoApuracao) : null);
/**
 * Competência de um DAS mensal do MEI entre os pagamentos da Receita; null para qualquer outro documento.
 * Só aceita quando o tipo diz DAS (e não é parcelamento) e o principal bate com o valor do mês: na dúvida, não confirma.
 */
export function competenciaPaga(p: any, valorDoMes: (comp: string) => number | null): string | null {
  const tipo = JSON.stringify(p?.tipo ?? '').toUpperCase(), n = String(p?.periodoApuracao ?? '').replace(/\D/g, '');
  if (!/\bDAS\b/.test(tipo) || /PARC/.test(tipo) || n.length < 6 || !p?.dataArrecadacao) return null;
  const comp = `${n.slice(0, 4)}-${n.slice(4, 6)}`, v = valorDoMes(comp);
  return v !== null && Math.abs(v - Number(p.valorPrincipal)) < 0.011 ? comp : null;
}
export const integra = config.integra ? new IntegraContador(config.integra) : null;
