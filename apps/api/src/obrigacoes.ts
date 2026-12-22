import * as R from '@meifacil/regras';
import { type Consulta, type Linha } from './db.ts';
import { decifrar } from './seguranca.ts';
import type { Sincronia } from './sincronizacao.ts';

export type Cor = 'verde' | 'amarelo' | 'vermelho' | 'neutro';
export interface Ctx { db: Consulta; hoje: string; t: R.Tabelas; empresa: Linha }
export interface Prorrogacao { obrigacao: string; competencia: string; vencimento: string; fonte: string; url: string }

export async function prorrogacoes(c: Ctx): Promise<Map<string, Prorrogacao>> {
  const end = (decifrar<any>(c.empresa.dados, `empresa:${c.empresa.id}`).endereco ?? {}) as { uf?: string; cidade?: string };
  const l = await c.db.q<any>(`SELECT * FROM prorrogacoes WHERE (uf IS NULL OR uf = $1) AND (municipio IS NULL OR lower(municipio) = lower($2)) ORDER BY id`, [end.uf ?? '', end.cidade ?? '']);
  return new Map(l.map((p) => [`${p.obrigacao}:${p.competencia}`, p]));
}
async function daReceita(c: Ctx): Promise<Sincronia | null> {
  const [l] = await c.db.q('SELECT dados FROM sincronizacoes WHERE empresa_id=$1', [c.empresa.id]);
  return l?.dados ? decifrar<Sincronia>(l.dados, `sincronizacao:${c.empresa.id}`) : null;
}
const corPrazo = (vence: string, hoje: string): Cor => (vence < hoje ? 'vermelho' : R.diasEntre(hoje, vence) <= 10 ? 'amarelo' : 'verde');

export type SituacaoDas = 'parcelado' | 'confirmado' | 'pago_informado' | 'vencido' | 'nao_verificado' | 'vence_em_breve' | 'a_vencer';
export async function listarDas(c: Ctx) {
  const pr = await prorrogacoes(c), e = c.empresa, atual = c.hoje.slice(0, 7);
  const cadastro = R.hojeBrasil(new Date(e.criado_em)), parcelados = new Set((await daReceita(c))?.parcelados ?? []);
  const registros = new Map((await c.db.q('SELECT * FROM das WHERE empresa_id = $1', [e.id])).map((l) => [l.competencia, l]));
  // Débitos prescrevem em 5 anos: não faz sentido listar competências anteriores.
  const inicio = [e.opcao_simei.slice(0, 7), R.somarMeses(atual, -60), '2021-01'].sort().at(-1)!;
  return R.competenciasEntre(inicio, atual).reverse().map((comp) => {
    const l = registros.get(comp), p = pr.get(`das:${comp}`), vencimento = p?.vencimento ?? R.vencimentoDas(comp);
    let composicao: R.ComposicaoDas | null = null, motivoSemValor: string | null = null;
    try { composicao = R.calcularDas(c.t, comp, { atividade: e.atividade, caminhoneiro: e.caminhoneiro }); }
    catch (x) { if (!(x instanceof R.TabelaAusente)) throw x; motivoSemValor = x.message; }
    let situacao: SituacaoDas, cor: Cor;
    if (l?.confirmado_em) [situacao, cor] = ['confirmado', 'verde'];
    else if (l?.pago_informado_em) [situacao, cor] = ['pago_informado', 'neutro'];
    else if (parcelados.has(comp)) [situacao, cor] = ['parcelado', 'neutro'];
    else if (vencimento < c.hoje) {
      // Vencido antes do cadastro e sem consulta oficial: o app não sabe se foi pago, e diz isso.
      [situacao, cor] = l?.em_aberto_em || vencimento >= cadastro ? ['vencido', 'vermelho'] : ['nao_verificado', 'neutro'];
    } else { cor = corPrazo(vencimento, c.hoje); situacao = cor === 'amarelo' ? 'vence_em_breve' : 'a_vencer'; }
    const atraso = composicao && vencimento < c.hoje && (situacao === 'vencido' || situacao === 'nao_verificado') ? R.multaAtraso(c.t, comp, composicao.total, vencimento, c.hoje) : null;
    return { competencia: comp, vencimento, prorrogado: p ? { fonte: p.fonte, url: p.url } : null, valor: composicao?.total ?? null, composicao, motivoSemValor, situacao, cor,
      atraso, guiaEm: l?.guia_em ?? null, valorGuia: l?.valor_guia ?? null, pagoInformadoEm: l?.pago_informado_em ?? null, valorPago: l?.valor_pago ?? null,
      confirmadoEm: l?.confirmado_em ?? null, confirmacaoOrigem: l?.confirmacao_origem ?? null, guiaDocumentoId: l?.guia_documento_id ?? null, comprovanteId: l?.comprovante_id ?? null };
  });
}
export type ItemDas = Awaited<ReturnType<typeof listarDas>>[number];

export async function listarDasn(c: Ctx) {
  const e = c.empresa, atual = +c.hoje.slice(0, 4), pr = await prorrogacoes(c);
  const regs = new Map((await c.db.q('SELECT * FROM declaracoes WHERE empresa_id=$1', [e.id])).map((l) => [l.ano, l]));
  const cadastro = R.hojeBrasil(new Date(e.criado_em)), r = [], fiscal = (await daReceita(c))?.fiscal ?? null;
  for (let ano = atual; ano >= Math.max(+e.opcao_simei.slice(0, 4), atual - 5); ano--) {
    const l = regs.get(ano), prazo = pr.get(`dasn:${ano}`)?.vencimento ?? R.prazoDasn(ano);
    let situacao: string, cor: Cor;
    if (l?.status === 'confirmada') [situacao, cor] = ['confirmada', 'verde'];
    // O relatório da Receita vale para prazos já vencidos na data dele. Entrega informada depois dele espera o próximo.
    else if (fiscal?.omissoesDasn.includes(ano) && !(l?.entregue_em && l.entregue_em >= fiscal.em)) [situacao, cor] = ['atrasada', 'vermelho'];
    else if (fiscal?.semPendencias && prazo < fiscal.em) [situacao, cor] = ['sem_pendencia', 'verde'];
    else if (l?.status === 'entrega_informada') [situacao, cor] = ['entrega_informada', 'neutro'];
    else if (ano === atual) [situacao, cor] = ['ano_em_andamento', 'verde'];
    else if (prazo < c.hoje) [situacao, cor] = prazo >= cadastro || l ? ['atrasada', 'vermelho'] : ['nao_verificada', 'neutro'];
    else [situacao, cor] = [l ? 'preparada' : 'a_entregar', R.diasEntre(c.hoje, prazo) <= 30 ? 'amarelo' : 'verde'];
    r.push({ ano, prazo, situacao, cor, id: l?.id ?? null, dados: l ? decifrar<any>(l.dados, `declaracao:${l.id}`) : null, recibo: l?.recibo ?? null, entregueEm: l?.entregue_em ?? null, documentoId: l?.documento_id ?? null });
  }
  return r;
}

export interface ItemCalendario { id: string; tipo: string; titulo: string; data: string; cor: Cor; concluido: boolean; rota: string; detalhe?: string }
const comp = (c: string) => `${c.slice(5)}/${c.slice(0, 4)}`;

/** Fonte única de prazos: alimenta calendário, painel e notificações. */
export async function calendario(c: Ctx): Promise<ItemCalendario[]> {
  const e = c.empresa, itens: ItemCalendario[] = [];
  const add = (i: Omit<ItemCalendario, 'cor'> & { cor?: Cor }) => itens.push({ ...i, cor: i.cor ?? (i.concluido ? 'verde' : corPrazo(i.data, c.hoje)) });
  for (const d of await listarDas(c)) {
    if (['nao_verificado', 'parcelado'].includes(d.situacao)) continue;
    add({ id: `das:${d.competencia}`, tipo: 'das', titulo: `DAS de ${comp(d.competencia)}`, data: d.vencimento, cor: d.cor, concluido: Boolean(d.pagoInformadoEm || d.confirmadoEm), rota: `/simei/das/${d.competencia}` });
  }
  for (const d of await listarDasn(c)) {
    if (d.situacao === 'nao_verificada') continue;
    add({ id: `dasn:${d.ano}`, tipo: 'dasn', titulo: `Declaração anual de ${d.ano}`, data: d.prazo, cor: d.cor, concluido: ['confirmada', 'sem_pendencia', 'entrega_informada'].includes(d.situacao), rota: '/simei/dasn' });
  }
  for (const p of await c.db.q(`SELECT p.*, m.descricao FROM parcelas p JOIN parcelamentos m ON m.id = p.parcelamento_id WHERE m.empresa_id = $1`, [e.id])) {
    add({ id: `parcela:${p.id}`, tipo: 'parcela', titulo: `Parcela ${p.numero}: ${p.descricao}`, data: p.vencimento, concluido: Boolean(p.pago_informado_em), rota: '/simei/pendencias' });
  }
  if (e.possui_empregado) await calendarioTrabalhista(c, add);
  return itens.sort((a, b) => a.data.localeCompare(b.data));
}

async function calendarioTrabalhista(c: Ctx, add: (i: Omit<ItemCalendario, 'cor'> & { cor?: Cor }) => void) {
  const e = c.empresa, atual = c.hoje.slice(0, 7), pr = await prorrogacoes(c);
  const emp = (await c.db.q('SELECT * FROM empregados WHERE empresa_id=$1', [e.id])).map((l) => ({ ...l, d: decifrar<any>(l.dados, `empregado:${l.id}`) })) as any[];
  const nome = new Map(emp.map((x) => [x.id, x.d.nome.split(' ')[0]]));
  const folhas = new Map((await c.db.q('SELECT * FROM folhas WHERE empresa_id=$1', [e.id])).map((l) => [`${l.tipo}:${l.competencia}`, l]));
  if (emp.length) {
    const cadastro = R.hojeBrasil(new Date(e.criado_em)).slice(0, 7);
    const primeira = [emp.map((x) => x.admissao.slice(0, 7)).sort()[0], R.somarMeses(cadastro, -1)].sort().at(-1)!;
    for (const k of R.competenciasEntre(primeira, atual)) {
      const ativos = emp.filter((x) => x.admissao.slice(0, 7) <= k && (!x.desligamento || x.desligamento.slice(0, 7) >= k));
      if (!ativos.length) continue;
      const f = folhas.get(`mensal:${k}`), venc = pr.get(`dae:${k}`)?.vencimento ?? R.vencimentoDae(k);
      const encerrada = f?.status === 'encerrada', prox = R.somarMeses(k, 1);
      add({ id: `folha:${k}`, tipo: 'folha', titulo: `Fechar a folha de ${comp(k)}`, data: R.ajustarDiaUtil(`${prox}-07`, 'antecipa'), concluido: encerrada, rota: `/empregado/folha/${k}`, detalhe: 'Data de organização sugerida pelo app para dar tempo de emitir a guia.' });
      if (ativos.some((x) => !x.desligamento || x.desligamento.slice(0, 7) > k)) add({ id: `salario:${k}`, tipo: 'salario', titulo: `Pagar o salário de ${comp(k)}`, data: R.prazoSalario(k), concluido: Boolean(f && decifrar<any>(f.dados, `folha:${f.id}`).salarioPagoEm), rota: `/empregado/folha/${k}` });
      add({ id: `dae:${k}`, tipo: 'dae', titulo: `DAE de ${comp(k)}`, data: venc, concluido: Boolean(f?.dae_pago_informado_em || f?.dae_confirmado_em), rota: '/empregado/dae' });
    }
    const ano = c.hoje.slice(0, 4);
    if (emp.some((x) => !x.desligamento && x.admissao < `${ano}-12-17`)) {
      const f = folhas.get(`decimo:${ano}-12`), d = f ? decifrar<any>(f.dados, `folha:${f.id}`) : null;
      if (ano >= cadastro.slice(0, 4)) {
        if (`${ano}-11-30` >= R.hojeBrasil(new Date(e.criado_em)) && emp.some((x) => !x.desligamento && x.admissao <= `${ano}-11-30`))
          add({ id: `decimo1:${ano}`, tipo: 'decimo', titulo: `1ª parcela do 13º de ${ano}`, data: R.ajustarDiaUtil(`${ano}-11-30`, 'antecipa'), concluido: Boolean(d?.primeiraPagaEm), rota: '/empregado/decimo' });
        add({ id: `decimo2:${ano}`, tipo: 'decimo', titulo: `2ª parcela do 13º de ${ano}`, data: R.vencimentoDecimo(+ano), concluido: Boolean(d?.segundaPagaEm), rota: '/empregado/decimo' });
      }
    }
  }
  const NOMES: Record<string, string> = { admissao: 'Registrar admissão', ferias: 'Registrar férias', afastamento: 'Registrar afastamento', retorno: 'Registrar retorno', desligamento: 'Registrar desligamento' };
  for (const v of await c.db.q('SELECT * FROM eventos WHERE empresa_id=$1', [e.id]))
    add({ id: `evento:${v.id}`, tipo: 'evento', titulo: `${NOMES[v.tipo]} de ${nome.get(v.empregado_id)} no eSocial`, data: v.prazo ?? v.data, concluido: v.status === 'registrado', rota: `/empregado/eventos` });
  for (const f of await c.db.q('SELECT * FROM ferias WHERE empresa_id=$1', [e.id]))
    add({ id: `ferias:${f.id}`, tipo: 'ferias', titulo: `Pagar as férias de ${nome.get(f.empregado_id)}`, data: R.somarDias(f.inicio, -2), concluido: f.inicio <= c.hoje, rota: '/empregado/ferias', detalhe: `Início em ${f.inicio.split('-').reverse().join('/')}` });
  for (const a of await c.db.q('SELECT * FROM afastamentos WHERE empresa_id=$1 AND previsao IS NOT NULL', [e.id]))
    add({ id: `retorno:${a.id}`, tipo: 'afastamento', titulo: `Retorno previsto de ${nome.get(a.empregado_id)}`, data: a.previsao, concluido: Boolean(a.fim), rota: '/empregado/afastamentos' });
  for (const d of await c.db.q('SELECT * FROM desligamentos WHERE empresa_id=$1', [e.id]))
    add({ id: `rescisao:${d.id}`, tipo: 'desligamento', titulo: `Pagar a rescisão de ${nome.get(d.empregado_id)}`, data: R.somarDias(d.data, 10), concluido: Boolean(decifrar<any>(d.dados, `desligamento:${d.id}`).pagoEm), rota: '/empregado/desligamento' });
  for (const x of emp.filter((y) => !y.desligamento)) {
    for (const p of await periodosDoEmpregado(c, x)) {
      if (p.completo && p.saldo > 0) add({ id: `concessivo:${x.id}:${p.inicio}`, tipo: 'ferias', titulo: `Prazo final das férias de ${nome.get(x.id)} (${p.saldo} dias)`, data: p.concessivoFim, concluido: false, rota: '/empregado/ferias' });
    }
  }
}

export async function periodosDoEmpregado(c: Pick<Ctx, 'db' | 'hoje'>, x: Linha) {
  const usados: Record<string, number> = {};
  for (const f of await c.db.q('SELECT periodo_inicio, dias, abono_dias FROM ferias WHERE empregado_id=$1', [x.id])) usados[f.periodo_inicio] = (usados[f.periodo_inicio] ?? 0) + f.dias + f.abono_dias;
  const d = x.d ?? decifrar<any>(x.dados, `empregado:${x.id}`);
  return R.periodosAquisitivos(x.admissao, c.hoje, usados, d.faltasPorPeriodo ?? {});
}

export async function gerarNotificacoes(db: Consulta, usuario: Linha, empresa: Linha, itens: ItemCalendario[], hoje: string) {
  const br = (d: string) => d.split('-').reverse().join('/');
  for (const i of itens) {
    if (i.concluido || i.cor === 'neutro') continue;
    const dias = R.diasEntre(hoje, i.data);
    let chave: string, titulo: string, cor: Cor;
    if (dias < 0) [chave, titulo, cor] = [`${i.id}:vencido`, `${i.titulo}: prazo vencido`, 'vermelho'];
    else {
      // Usa a menor antecedência já atingida: se o app ficou fechado, o aviso não se perde.
      const marco = [0, ...(usuario.lembretes as number[])].sort((a, b) => a - b).find((n) => dias <= n);
      if (marco === undefined) continue;
      [chave, titulo, cor] = [`${i.id}:${i.data}:${marco}`, dias === 0 ? `${i.titulo}: vence hoje` : `${i.titulo}: ${dias === 1 ? 'falta 1 dia' : `faltam ${dias} dias`}`, 'amarelo'];
    }
    await db.q(`INSERT INTO notificacoes (usuario_id, empresa_id, chave, titulo, corpo, cor, rota) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (usuario_id, chave) DO NOTHING`,
      [usuario.id, empresa.id, `${empresa.id}:${chave}`, titulo, `Prazo: ${br(i.data)}.${i.detalhe ? ` ${i.detalhe}` : ''}`, cor, i.rota]);
  }
}
