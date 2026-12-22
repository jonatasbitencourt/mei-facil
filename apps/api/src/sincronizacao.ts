import { extractText, getDocumentProxy } from 'unpdf';
import * as R from '@meifacil/regras';
import { type Banco, type Consulta, type Linha, carregarTabelas } from './db.ts';
import { gravarSituacao } from './contexto.ts';
import { config } from './config.ts';
import { salvarDocumento } from './documentos.ts';
import { ErroApi } from './erros.ts';
import { competenciaPaga, type IntegraContador, mesDoPagamento, type Parcelamento } from './integra.ts';
import { listarDas } from './obrigacoes.ts';
import { cifrar, decifrar } from './seguranca.ts';

export interface Fiscal { em: string; semPendencias: boolean; omissoesDasn: number[]; documentoId: string }
export interface Sincronia {
  partes: { nome: string; ok: boolean; erro: string | null }[]; confirmados: number; emAberto: number; parcelados: string[];
  dividaAtiva: { competencia: string; tributo: string; valor: number; situacao: string }[]; parcelamentos: Parcelamento[]; fiscal: Fiscal | null;
}
export interface DepsSinc { db: Banco; agora: () => Date; integra: IntegraContador | null }
const VAZIA: Sincronia = { partes: [], confirmados: 0, emAberto: 0, parcelados: [], dividaAtiva: [], parcelamentos: [], fiscal: null };
const chave = (id: string) => `sincronizacao:${id}`;

export async function lerSincronia(db: Consulta, empresaId: string) {
  const [l] = await db.q('SELECT * FROM sincronizacoes WHERE empresa_id=$1', [empresaId]);
  return l ? { iniciadaEm: l.iniciada_em as Date, terminadaEm: l.terminada_em as Date | null, dados: l.dados ? { ...VAZIA, ...decifrar<Sincronia>(l.dados, chave(empresaId)) } : null } : null;
}
/**
 * Lê o relatório de situação fiscal da Receita. Só conclui o que o texto afirma: a frase de "nenhuma pendência" ou a lista de DASN omissas.
 * Qualquer outra coisa fica como "há pendências, abra o relatório".
 */
export function interpretarFiscal(texto: string) {
  const t = texto.replace(/\s+/g, ' '), semPendencias = /Não foram detectadas pendências\s?\/\s?exigibilidades suspensas nos controles da Receita Federal e da Procuradoria/i.test(t);
  const i = t.search(/omiss[ãa]o|aus[êe]ncia de declara/i), anos = new Set<number>();
  if (!semPendencias && i >= 0) for (const m of t.slice(i).matchAll(/DASN[- ]?SIMEI((?:[\s:,;()/-]|PA|Per[ií]odos?|Apura[çc][ãa]o|Exerc[ií]cios?|Anos?|calend[áa]rio|de|20\d\d(?!\d))*)/gi)) for (const a of m[1].match(/20\d\d/g) ?? []) anos.add(+a);
  return { semPendencias, omissoesDasn: [...anos].sort() };
}
const textoDoPdf = async (b: Buffer) => (await extractText(await getDocumentProxy(new Uint8Array(b)), { mergePages: true })).text;

/** Traz tudo da Receita e grava. Uma parte que falhe não derruba as outras e mantém o último resultado conhecido dela. */
export async function executar(d: DepsSinc, empresa: Linha): Promise<Sincronia> {
  const { db } = d, api = d.integra!, id = empresa.id as string, h = R.hojeBrasil(d.agora()), t = await carregarTabelas(db), cnpj = decifrar<any>(empresa.dados, `empresa:${id}`).cnpj as string, cpf = decifrar<any>(empresa.dados, `empresa:${id}`).cpf as string;
  const antes = (await lerSincronia(db, id))?.dados ?? VAZIA, r: Sincronia = { ...antes, partes: [], confirmados: 0, emAberto: 0 };
  const parte = async <T,>(nome: string, f: () => Promise<T>): Promise<T | null> => {
    try { const x = await f(); r.partes.push({ nome, ok: true, erro: null }); return x; }
    catch (e) { if (!(e instanceof ErroApi)) console.error(`Sincronização, ${nome}:`, (e as Error).message); r.partes.push({ nome, ok: false, erro: e instanceof ErroApi ? e.message : 'Não foi possível ler a resposta da Receita.' }); return null; }
  };
  let outroTitular = false;
  await parte('Situação cadastral', async () => {
    const c = await api.dadosCcmei(cnpj), titular = String(c.empresario?.cpf ?? '').replace(/\D/g, '');
    if (titular.length === 11 && titular !== cpf) { outroTitular = true; throw new ErroApi(403, 'titular_diferente', 'O CPF informado no app não é o do titular na Receita. Corrija em Dados da empresa e autorize de novo.'); }
    const o = c.enquadramento?.optanteMei, s: [string, boolean][] = [];
    if (c.situacaoCadastralVigente) s.push(['cnpj', /^ativ[ao]$/i.test(c.situacaoCadastralVigente.trim())]);
    if (o !== undefined && o !== null) s.push(['simei', o === true || /^(true|sim)$/i.test(String(o))]);
    for (const [tipo, ok] of s) await gravarSituacao(db, id, tipo, ok ? 'regular' : 'pendente', 'integracao', ok ? null : 'Informado pela Receita na última consulta.', d.agora());
  });
  // Nada fiscal é buscado para quem não é o titular, e a autorização cai.
  if (outroTitular) { await db.q('UPDATE empresas SET integra_autorizado_em=NULL WHERE id=$1', [id]); return { ...VAZIA, partes: r.partes }; }
  const parc = await parte('Parcelamentos', () => api.parcelamentosDetalhados(cnpj));
  if (parc) { r.parcelamentos = parc; r.parcelados = [...new Set(parc.filter((p) => p.ativo).flatMap((p) => p.competencias))]; }
  await parte('Pagamentos de DAS', async () => {
    const pagos = await api.pagamentos(cnpj, R.somarDias(h, -5 * 365 - 60), h), itens = new Map((await listarDas({ db, hoje: h, t, empresa })).map((i) => [i.competencia, i])), vistos = new Set<string>();
    const gravar = (comp: string, c: Record<string, unknown>) => { const k = Object.keys(c); return db.q(`INSERT INTO das (empresa_id,competencia,${k.join(',')}) VALUES ($1,$2,${k.map((_, i) => `$${i + 3}`)}) ON CONFLICT (empresa_id,competencia) DO UPDATE SET ${k.map((x) => `${x}=EXCLUDED.${x}`)}`, [id, comp, ...Object.values(c)]); };
    // O perfil no app pode estar com a atividade errada: aceita o valor de qualquer um dos três tipos de MEI.
    const valores = (comp: string) => (['comercio_industria', 'servicos', 'comercio_e_servicos'] as const).map((atividade) => { try { return R.calcularDas(t, comp, { atividade, caminhoneiro: empresa.caminhoneiro }).total; } catch (e) { if (e instanceof R.TabelaAusente) return null; throw e; } });
    for (const p of pagos) {
      const mes = mesDoPagamento(p); if (mes) vistos.add(mes);
      const comp = mes && valores(mes).some((v) => competenciaPaga(p, () => v)) ? mes : null, i = comp ? itens.get(comp) : undefined;
      if (!i || i.confirmadoEm) continue;
      await gravar(i.competencia, { confirmado_em: d.agora(), confirmacao_origem: 'integracao', pago_informado_em: String(p.dataArrecadacao).slice(0, 10), valor_pago: Number(p.valorTotal) || null, em_aberto_em: null });
      i.confirmadoEm = d.agora(); r.confirmados++;
    }
    // Sem nenhum pagamento na Receita: em aberto. Espera 5 dias pela compensação e não conclui nada se não sabe dos parcelamentos.
    if (parc) for (const i of itens.values()) if (!i.confirmadoEm && !i.pagoInformadoEm && !vistos.has(i.competencia) && !r.parcelados.includes(i.competencia) && R.somarDias(i.vencimento, 5) < h) { await gravar(i.competencia, { em_aberto_em: d.agora() }); r.emAberto++; }
  });
  const div = await parte('Dívida ativa', async () => {
    const l: Sincronia['dividaAtiva'] = [], ano = +h.slice(0, 4);
    for (let a = Math.max(+empresa.opcao_simei.slice(0, 4), ano - 5); a <= ano; a++) for (const x of await api.dividaAtiva(cnpj, a)) l.push({ competencia: String(x.periodoApuracao).replace(/^(\d{4})(\d{2}).*$/, '$1-$2'), tributo: String(x.tributo ?? ''), valor: Number(x.valor) || 0, situacao: String(x.situacaoDebito ?? '').replace(/\s+/g, ' ').trim() });
    // A consulta de um ano pode repetir débitos de outro.
    return [...new Map(l.map((x) => [JSON.stringify(x), x])).values()];
  });
  if (div) r.dividaAtiva = div;
  const fis = await parte('Situação fiscal e declarações', async () => {
    const pdf = await api.situacaoFiscal(cnpj), lido = interpretarFiscal(await textoDoPdf(pdf));
    return { em: h, ...lido, documentoId: await salvarDocumento(db, id, 'situacao_fiscal', `Situação fiscal ${h}.pdf`, pdf) };
  });
  if (fis) { if (antes.fiscal) await db.q(`DELETE FROM documentos WHERE id=$1 AND empresa_id=$2 AND tipo='situacao_fiscal'`, [antes.fiscal.documentoId, id]); r.fiscal = fis; }
  return r;
}

const rodando = new Set<Promise<unknown>>();
/** Para o encerramento do servidor não cortar uma gravação ao meio. */
export const aguardarSincronias = () => Promise.allSettled([...rodando]);
/** Começa em segundo plano. Devolve false se outra já está em andamento ou se a última ainda é recente. */
export async function iniciar(d: DepsSinc, empresa: Linha, minHoras: number): Promise<boolean> {
  if (!d.integra || !empresa.integra_autorizado_em || empresa.demo) return false;
  const agora = d.agora(), atras = (ms: number) => new Date(agora.getTime() - ms);
  const l = await d.db.q(`INSERT INTO sincronizacoes (empresa_id, iniciada_em) VALUES ($1,$2) ON CONFLICT (empresa_id) DO UPDATE SET iniciada_em=EXCLUDED.iniciada_em, terminada_em=NULL
    WHERE (sincronizacoes.terminada_em IS NOT NULL AND sincronizacoes.terminada_em <= $3) OR (sincronizacoes.terminada_em IS NULL AND sincronizacoes.iniciada_em < $4) RETURNING empresa_id`, [empresa.id, agora, atras(minHoras * 3_600_000), atras(15 * 60_000)]);
  if (!l.length) return false;
  const p = executar(d, empresa).then(async (r) => {
    await d.db.q('UPDATE sincronizacoes SET terminada_em=$2, dados=$3 WHERE empresa_id=$1', [empresa.id, d.agora(), cifrar(r, chave(empresa.id))]);
    await d.db.q(`INSERT INTO auditoria (usuario_id,empresa_id,acao,detalhe) VALUES ($1,$2,'integracao.sincronizada',$3::jsonb)`, [empresa.usuario_id, empresa.id, JSON.stringify({ confirmados: r.confirmados, emAberto: r.emAberto, falhas: r.partes.filter((x) => !x.ok).map((x) => x.nome) })]);
  }).catch((e) => { console.error('Sincronização interrompida:', (e as Error).message); return d.db.q('UPDATE sincronizacoes SET terminada_em=$2 WHERE empresa_id=$1', [empresa.id, d.agora()]).catch(() => {}); });
  rodando.add(p); void p.finally(() => rodando.delete(p));
  return true;
}
export const HORAS_AUTO = config.diasSincronia * 24;
/** Rotina periódica: atualiza as empresas autorizadas cuja última consulta ficou velha, uma por vez. */
export async function sincronizarTodas(d: DepsSinc) {
  if (!d.integra) return;
  for (const e of await d.db.q('SELECT * FROM empresas WHERE integra_autorizado_em IS NOT NULL AND NOT demo')) if (await iniciar(d, e, HORAS_AUTO)) await aguardarSincronias();
}
