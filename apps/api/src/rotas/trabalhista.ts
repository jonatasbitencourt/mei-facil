import type { FastifyInstance, FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import * as R from '@meifacil/regras';
import { ErroApi, ler, naoEncontrado } from '../erros.ts';
import { cifrar, decifrar, indice } from '../seguranca.ts';
import { auditar, carregarEmpresa, ctx, documentoDaEmpresa, exigirEmpregado, hoje } from '../contexto.ts';
import { periodosDoEmpregado, type Ctx } from '../obrigacoes.ts';
import { Comp, dataPassada, Valor } from './simei.ts';
import { LINKS } from '../links.ts';
import type { Consulta, Linha } from '../db.ts';

const txt = (min: number, max: number, m: string) => z.string().trim().min(min, m).max(max);
const Empregado = z.object({
  nome: txt(5, 120, 'Informe o nome completo.').refine((n) => n.includes(' '), 'Informe nome e sobrenome.'),
  cpf: z.string().transform(R.soDigitos).refine(R.cpfValido, 'CPF inválido. Confira os números.'), nascimento: z.iso.date('Informe a data de nascimento.'),
  endereco: txt(5, 200, 'Informe o endereço.'), telefone: z.string().transform(R.soDigitos).refine((s) => s.length >= 10 && s.length <= 11, 'Informe o telefone com DDD.'),
  email: z.union([z.email('Confira o e-mail.'), z.literal('')]).default(''), admissao: z.iso.date('Informe a data de admissão.'),
  cargo: txt(2, 80, 'Informe o cargo.'), cbo: z.string().transform(R.soDigitos), salario: Valor, pisoCategoria: Valor.nullish(),
  jornadaSemanal: z.number('Informe a jornada semanal.').min(1).max(44, 'A jornada vai até 44 horas por semana.'), horario: txt(3, 120, 'Informe o horário de trabalho.'),
  tipoContrato: z.enum(['indeterminado', 'determinado', 'experiencia']), fimContrato: z.iso.date().nullish(),
  dependentesIr: z.number().int().min(0).max(20).default(0), filhosSalarioFamilia: z.number().int().min(0).max(20).default(0), valeTransporte: z.boolean().default(false),
  documentosConferidos: z.boolean().default(false),
});
type DadosEmpregado = z.infer<typeof Empregado> & { faltasPorPeriodo?: Record<string, number> };
const Lanc = z.object({
  horasExtras: z.number().min(0).max(200).default(0), horasExtrasDomingo: z.number().min(0).max(100).default(0), horasNoturnas: z.number().min(0).max(250).default(0),
  faltasDias: z.number().min(0).max(30).default(0), dsrPerdidos: z.number().min(0).max(6).default(0), atrasosHoras: z.number().min(0).max(100).default(0),
  insalubridade: z.union([z.literal(0), z.literal(10), z.literal(20), z.literal(40)]).default(0), periculosidade: z.boolean().default(false),
  outrosProventos: z.array(z.object({ descricao: txt(2, 60, 'Descreva o valor.'), valor: Valor, natureza: z.enum(['indenizatoria', 'salarial', 'variavel']) })).max(10).default([]),
  outrosDescontos: z.array(z.object({ descricao: txt(2, 60, 'Descreva o desconto.'), valor: Valor })).max(10).default([]), observacao: z.string().trim().max(300).default(''),
});
type Lancamentos = z.infer<typeof Lanc>;
interface ItemFolha { empregadoId: string; nome: string; cargo: string; origem: 'mensal' | 'rescisao' | 'decimo'; lancamentos: Lancamentos | null; resultado: any }
interface DadosFolha { itens: ItemFolha[]; lancamentos: Record<string, Lancamentos>; dae: R.Encargos; salarioPagoEm?: string; primeiraPagaEm?: string; segundaPagaEm?: string; reaberturas?: { em: string; motivo: string }[] }
const Id = z.object({ empresaId: z.string(), id: z.uuid() });
const zerado = (): R.Encargos => ({ inssEmpregado: 0, cppPatronal: 0, fgts: 0, salarioFamilia: 0, total: 0 });
const somar = (l: R.Encargos[]) => l.reduce((s, x) => ({ inssEmpregado: R.r2(s.inssEmpregado + x.inssEmpregado), cppPatronal: R.r2(s.cppPatronal + x.cppPatronal), fgts: R.r2(s.fgts + x.fgts), salarioFamilia: R.r2(s.salarioFamilia + x.salarioFamilia), total: R.r2(s.total + x.total) }), zerado());

export async function rotasTrabalhista(app: FastifyInstance) {
  const { db } = app.deps;
  app.addHook('preHandler', async (req) => { await carregarEmpresa(app, req); await exigirEmpregado(app, req); });

  const abrir = (l: Linha) => ({ ...l, d: decifrar<DadosEmpregado>(l.dados, `empregado:${l.id}`) }) as Linha & { id: string; admissao: string; desligamento: string | null; d: DadosEmpregado };
  const empregados = async (c: Consulta, empresaId: string) => (await c.q('SELECT * FROM empregados WHERE empresa_id=$1 ORDER BY admissao', [empresaId])).map(abrir);
  async function empregado(c: Consulta, req: FastifyRequest, id: string) {
    const [l] = await c.q('SELECT * FROM empregados WHERE id=$1 AND empresa_id=$2', [id, req.empresa.id]);
    if (!l) throw naoEncontrado('Empregado');
    return abrir(l);
  }
  const abrirFolha = (f: Linha): DadosFolha => decifrar(f.dados, `folha:${f.id}`);
  const criarEvento = (c: Consulta, req: FastifyRequest, tipo: string, empregadoId: string, ref: string, data: string, prazo: string | null) =>
    c.q('INSERT INTO eventos (empresa_id,empregado_id,tipo,referencia_id,data,prazo) VALUES ($1,$2,$3,$4,$5,$6)', [req.empresa.id, empregadoId, tipo, ref, data, prazo]);
  /** Mês com folha confirmada não aceita ocorrência nova: primeiro reabre, no app e no eSocial. */
  async function exigirFolhaAberta(c: Consulta, req: FastifyRequest, de: string, ate: string) {
    const [f] = await c.q(`SELECT competencia FROM folhas WHERE empresa_id=$1 AND tipo='mensal' AND status<>'rascunho' AND competencia BETWEEN $2 AND $3`, [req.empresa.id, de.slice(0, 7), ate.slice(0, 7)]);
    if (f) throw new ErroApi(409, 'folha_fechada', `A folha de ${f.competencia.slice(5)}/${f.competencia.slice(0, 4)} já foi confirmada. Reabra a folha antes de lançar esta ocorrência.`);
  }
  async function vinculos(c: Consulta, empresaId: string, ignorar?: string): Promise<R.VinculoAtivo[]> {
    const af = new Set((await c.q('SELECT empregado_id FROM afastamentos WHERE empresa_id=$1 AND fim IS NULL', [empresaId])).map((a) => a.empregado_id));
    return (await empregados(c, empresaId)).filter((e) => e.id !== ignorar).map((e) => ({ id: e.id, admissao: e.admissao, desligamento: e.desligamento, afastado: af.has(e.id) }));
  }

  // ---------- Empregados e admissão ----------
  app.get('/empregados', async (req) => {
    const c = await ctx(app, req), ev = await db.q(`SELECT * FROM eventos WHERE empresa_id=$1 AND tipo='admissao'`, [req.empresa.id]);
    return Promise.all((await empregados(db, req.empresa.id)).map(async (e) => {
      const a = ev.find((x) => x.empregado_id === e.id);
      return { id: e.id, ...e.d, desligamento: e.desligamento, admissaoStatus: a?.status ?? 'preparado', eventoAdmissaoId: a?.id ?? null, prazoAdmissao: a?.prazo ?? null, periodos: await periodosDoEmpregado(c, e) };
    }));
  });
  app.get('/limite', async (req) => {
    const { data } = ler(z.object({ data: z.iso.date().default(hoje(app)) }), req.query);
    return R.podeContratar((await ctx(app, req)).t, data, await vinculos(db, req.empresa.id));
  });
  app.post('/empregados/validar', async (req) => {
    const d = ler(Empregado, req.body), c = await ctx(app, req), v = R.validarContrato(c.t, d, c.hoje), l = R.podeContratar(c.t, d.admissao, await vinculos(db, req.empresa.id));
    return { ...v, erros: l.permitido ? v.erros : [l.mensagem, ...v.erros], avisos: l.porSubstituicao ? [l.mensagem, ...v.avisos] : v.avisos };
  });
  app.post('/empregados', async (req, res) => {
    const d = ler(Empregado, req.body), id = randomUUID();
    if (!d.documentosConferidos) throw new ErroApi(422, 'documentos_pendentes', 'Confirme que você conferiu os documentos do trabalhador.');
    await db.tx(async (t) => {
      // Trava a empresa para que dois cadastros simultâneos não passem do limite legal.
      await t.q('SELECT id FROM empresas WHERE id=$1 FOR UPDATE', [req.empresa.id]);
      const c = await ctx(app, req, t), v = R.validarContrato(c.t, d, c.hoje), l = R.podeContratar(c.t, d.admissao, await vinculos(t, req.empresa.id));
      if (!l.permitido) throw new ErroApi(422, 'limite_empregados', l.mensagem, { fonte: l.fonte });
      if (v.erros.length) throw new ErroApi(422, 'contrato_invalido', v.erros[0], v.erros);
      const [dup] = await t.q('SELECT id FROM empregados WHERE empresa_id=$1 AND cpf_hash=$2 AND desligamento IS NULL', [req.empresa.id, indice(d.cpf)]);
      if (dup) throw new ErroApi(409, 'empregado_repetido', 'Já existe empregado ativo com este CPF.');
      await t.q('INSERT INTO empregados (id,empresa_id,cpf_hash,dados,admissao) VALUES ($1,$2,$3,$4,$5)', [id, req.empresa.id, indice(d.cpf), cifrar(d, `empregado:${id}`), d.admissao]);
      await criarEvento(t, req, 'admissao', id, id, d.admissao, R.somarDias(d.admissao, -1));
      await auditar(t, req, 'empregado.cadastrado', id);
    });
    return res.status(201).send({ id, link: LINKS.esocial });
  });
  app.put('/empregados/:id', async (req) => {
    const { id } = ler(Id, req.params), e = await empregado(db, req, id), d = ler(Empregado, req.body), c = await ctx(app, req);
    if (e.desligamento) throw new ErroApi(409, 'empregado_desligado', 'O cadastro de empregado desligado não pode ser alterado.');
    if (indice(d.cpf) !== e.cpf_hash) throw new ErroApi(409, 'cpf_fixo', 'O CPF não pode ser trocado.');
    if (d.admissao !== e.admissao) {
      const [ev] = await db.q(`SELECT status FROM eventos WHERE tipo='admissao' AND referencia_id=$1`, [id]);
      if (ev?.status === 'registrado') throw new ErroApi(409, 'admissao_registrada', 'A admissão já foi registrada no eSocial. Corrija a data primeiro no portal.');
    }
    const v = R.validarContrato(c.t, d, c.hoje);
    if (v.erros.length) throw new ErroApi(422, 'contrato_invalido', v.erros[0], v.erros);
    await db.tx(async (t) => {
      await t.q('UPDATE empregados SET dados=$2, admissao=$3 WHERE id=$1', [id, cifrar({ ...e.d, ...d }, `empregado:${id}`), d.admissao]);
      await t.q(`UPDATE eventos SET data=$2, prazo=$3 WHERE tipo='admissao' AND referencia_id=$1`, [id, d.admissao, R.somarDias(d.admissao, -1)]);
      await auditar(t, req, 'empregado.alterado', id);
    });
    const [adm] = await db.q(`SELECT status FROM eventos WHERE tipo='admissao' AND referencia_id=$1`, [id]), mudou = d.salario !== e.d.salario ? 'salário' : d.cargo !== e.d.cargo || d.jornadaSemanal !== e.d.jornadaSemanal ? 'contrato' : null;
    return { ok: true, avisos: adm?.status === 'registrado' && mudou ? [`Mudança de ${mudou}: registre também no eSocial, em ${mudou === 'salário' ? 'Reajustar Salário' : 'Dados Contratuais'}.`, ...v.avisos] : v.avisos };
  });
  app.delete('/empregados/:id', async (req) => {
    const { id } = ler(Id, req.params);
    await empregado(db, req, id);
    const [ev] = await db.q(`SELECT 1 AS x FROM eventos WHERE empregado_id=$1 AND status='registrado'`, [id]);
    const [f] = await db.q(`SELECT 1 AS x FROM folhas WHERE empresa_id=$1 AND status<>'rascunho'`, [req.empresa.id]);
    if (ev || f) throw new ErroApi(409, 'historico_existente', 'Este cadastro já tem registro no eSocial ou folha confirmada. Use o desligamento.');
    await db.q('DELETE FROM empregados WHERE id=$1', [id]);
    await auditar(db, req, 'empregado.excluido', id);
    return { ok: true };
  });

  // ---------- Eventos preparados para o eSocial ----------
  app.get('/eventos', async (req) => {
    const nomes = new Map((await empregados(db, req.empresa.id)).map((e) => [e.id, e.d.nome]));
    return (await db.q('SELECT * FROM eventos WHERE empresa_id=$1 ORDER BY status, data DESC', [req.empresa.id])).map((e) => ({ id: e.id, tipo: e.tipo, empregado: nomes.get(e.empregado_id), data: e.data, prazo: e.prazo, status: e.status, recibo: e.recibo, registradoEm: e.registrado_em, documentoId: e.documento_id }));
  });
  app.post('/eventos/:id/registro', async (req) => {
    const { id } = ler(Id, req.params), d = ler(z.object({ data: dataPassada(hoje(app)), recibo: z.string().trim().max(60).optional(), documentoId: z.uuid().nullish() }), req.body);
    await documentoDaEmpresa(db, req.empresa.id, d.documentoId);
    const [e] = await db.q(`UPDATE eventos SET status='registrado', registrado_em=$3, recibo=$4, documento_id=$5 WHERE id=$1 AND empresa_id=$2 RETURNING tipo`, [id, req.empresa.id, d.data, d.recibo ?? null, d.documentoId ?? null]);
    if (!e) throw naoEncontrado('Evento');
    await auditar(db, req, 'evento.registro_informado', id, { tipo: e.tipo, recibo: Boolean(d.recibo) });
    return { ok: true };
  });

  // ---------- Folha ----------
  async function calcularItens(c: Ctx, comp: string, lanc: Record<string, Lancamentos>): Promise<ItemFolha[]> {
    const itens: ItemFolha[] = [], ultimo = R.fimDoMes(comp);
    const ferias = await c.db.q('SELECT * FROM ferias WHERE empresa_id=$1', [c.empresa.id]);
    const afast = (await c.db.q('SELECT * FROM afastamentos WHERE empresa_id=$1', [c.empresa.id])).map((a) => ({ ...a, d: decifrar<any>(a.dados, `afastamento:${a.id}`) })) as any[];
    for (const e of await empregados(c.db, c.empresa.id)) {
      if (e.admissao.slice(0, 7) > comp || (e.desligamento && e.desligamento.slice(0, 7) < comp)) continue;
      const base = { empregadoId: e.id, nome: e.d.nome, cargo: e.d.cargo };
      if (e.desligamento?.slice(0, 7) === comp) {
        const [r] = await c.db.q('SELECT * FROM desligamentos WHERE empregado_id=$1', [e.id]);
        itens.push({ ...base, origem: 'rescisao', lancamentos: null, resultado: decifrar<any>(r.dados, `desligamento:${r.id}`).calculo });
        continue;
      }
      const l = lanc[e.id] ?? Lanc.parse({});
      let fer: R.FeriasNaFolha | null = null;
      for (const f of ferias.filter((x) => x.empregado_id === e.id)) {
        const p = R.feriasNaCompetencia({ inicio: f.inicio, dias: f.dias, ...decifrar<any>(f.dados, `ferias:${f.id}`) }, comp);
        if (p) fer = fer ? { dias: fer.dias + p.dias, bruto: R.r2(fer.bruto + p.bruto), inss: R.r2(fer.inss + p.inss), irrf: R.r2(fer.irrf + p.irrf) } : p;
      }
      let dias = 0, fgts = false;
      for (const a of afast.filter((x) => x.empregado_id === e.id && x.inicio <= ultimo && (!x.fim || x.fim >= `${comp}-01`))) {
        dias += R.diasSemSalario(c.t, { motivo: a.d.motivo, inicio: a.inicio, fim: a.fim }, comp, ultimo);
        fgts ||= R.MOTIVOS_AFASTAMENTO[a.d.motivo as R.MotivoAfastamento].fgts;
      }
      itens.push({ ...base, origem: 'mensal', lancamentos: l, resultado: R.calcularFolha(c.t, { competencia: comp, salario: e.d.salario, jornadaSemanal: e.d.jornadaSemanal, admissao: e.admissao, dependentesIr: e.d.dependentesIr,
        filhosSalarioFamilia: e.d.filhosSalarioFamilia, valeTransporte: e.d.valeTransporte, ...l, diasAfastadoInss: dias, fgtsNoAfastamento: fgts, ferias: fer }) });
    }
    return itens;
  }
  const compDe = (req: FastifyRequest) => ler(z.object({ comp: Comp }), req.params).comp;
  async function verFolha(req: FastifyRequest, comp: string, c: Consulta = db) {
    const [f] = await c.q(`SELECT * FROM folhas WHERE empresa_id=$1 AND competencia=$2 AND tipo='mensal'`, [req.empresa.id, comp]);
    const k = await ctx(app, req, c), d = f ? abrirFolha(f) : null, status = f?.status ?? 'rascunho';
    if (comp > k.hoje.slice(0, 7)) throw new ErroApi(400, 'competencia_futura', 'Essa competência ainda não começou.');
    // Rascunho recalcula sempre; folha confirmada mostra exatamente o que foi confirmado.
    const itens = status === 'rascunho' ? await calcularItens(k, comp, d?.lancamentos ?? {}) : d!.itens;
    if (!itens.length) throw new ErroApi(404, 'sem_empregado_no_mes', 'Não há empregado com contrato ativo nesse mês.');
    const nomes = new Map(itens.map((i) => [i.empregadoId, i.nome]));
    const pend = (await c.q(`SELECT id, tipo, empregado_id, data FROM eventos WHERE empresa_id=$1 AND status='preparado' AND data <= $2`, [req.empresa.id, R.fimDoMes(comp)])).map((e) => ({ id: e.id, tipo: e.tipo, data: e.data, empregado: nomes.get(e.empregado_id) ?? null }));
    const [ant] = await c.q(`SELECT competencia FROM folhas WHERE empresa_id=$1 AND tipo='mensal' AND competencia<$2 AND status<>'encerrada' ORDER BY competencia LIMIT 1`, [req.empresa.id, comp]);
    return { competencia: comp, status, itens, dae: somar(itens.map((i) => i.resultado.dae)), vencimentoDae: R.vencimentoDae(comp), pagarSalarioAte: R.prazoSalario(comp), eventosPendentes: pend, folhaAnteriorAberta: ant?.competencia ?? null,
      esocialOrigem: req.empresa.esocial_origem, confirmadaEm: f?.confirmada_em ?? null, encerradaEm: f?.encerrada_em ?? null, recibo: f?.recibo ?? null, salarioPagoEm: d?.salarioPagoEm ?? null, reaberturas: d?.reaberturas ?? [], mesEmAndamento: comp === k.hoje.slice(0, 7) };
  }
  app.get('/folhas', async (req) => (await db.q('SELECT * FROM folhas WHERE empresa_id=$1 ORDER BY competencia DESC', [req.empresa.id])).map((f) => {
    const d = abrirFolha(f);
    return { competencia: f.competencia, tipo: f.tipo, status: f.status, liquido: R.r2(d.itens.reduce((s, i) => s + (i.resultado.liquido ?? i.resultado.segundaParcela ?? 0), 0)), dae: d.dae.total };
  }));
  app.get('/folhas/:comp', (req) => verFolha(req, compDe(req)));
  app.put('/folhas/:comp', async (req) => {
    const comp = compDe(req), { lancamentos } = ler(z.object({ lancamentos: z.record(z.uuid(), Lanc) }), req.body);
    const atual = await verFolha(req, comp);
    if (atual.status !== 'rascunho') throw new ErroApi(409, 'folha_fechada', 'Esta folha já foi confirmada. Reabra para alterar.');
    const validos = Object.fromEntries(Object.entries(lancamentos).filter(([id]) => atual.itens.some((i) => i.empregadoId === id)));
    const itens = await calcularItens(await ctx(app, req), comp, validos), dae = somar(itens.map((i) => i.resultado.dae)), [f] = await db.q(`SELECT * FROM folhas WHERE empresa_id=$1 AND competencia=$2 AND tipo='mensal'`, [req.empresa.id, comp]);
    const id = f?.id ?? randomUUID(), dados: DadosFolha = { ...(f ? abrirFolha(f) : {}), itens, lancamentos: validos, dae };
    await db.q(`INSERT INTO folhas (id,empresa_id,competencia,tipo,status,dados) VALUES ($1,$2,$3,'mensal','rascunho',$4) ON CONFLICT (empresa_id,competencia,tipo) DO UPDATE SET dados=EXCLUDED.dados WHERE folhas.status='rascunho'`, [id, req.empresa.id, comp, cifrar(dados, `folha:${id}`)]);
    await auditar(db, req, 'folha.lancamentos', comp);
    return verFolha(req, comp);
  });
  app.post('/folhas/:comp/confirmar', async (req) => {
    const comp = compDe(req), d = ler(z.object({ confirmo: z.literal(true, 'Confirme que conferiu os valores.'), origemEventos: z.enum(['simplificado', 'outro_sistema', 'nao_sei'], 'Informe por onde os eventos são enviados.') }), req.body);
    await db.tx(async (t) => {
      await t.q('SELECT id FROM empresas WHERE id=$1 FOR UPDATE', [req.empresa.id]);
      const v = await verFolha(req, comp, t);
      if (v.status !== 'rascunho') throw new ErroApi(409, 'folha_duplicada', 'Esta folha já foi confirmada. Não é possível fechar duas vezes.');
      if (d.origemEventos !== 'simplificado') throw new ErroApi(409, 'modulo_incompativel', d.origemEventos === 'outro_sistema'
        ? 'Há eventos enviados por outro sistema (contador, Web Service ou Web Geral). Eles não aparecem no módulo simplificado, e fechar por lá pode gerar guia errada. No eSocial, use "Trocar Perfil/Módulo" e abra "Geral Pessoa Jurídica", ou fale com quem enviou.'
        : 'Antes de fechar, descubra por onde os eventos foram enviados. No eSocial, use "Trocar Perfil/Módulo", abra "Geral Pessoa Jurídica" e veja se existe algum envio que você não reconhece.', { link: LINKS.manual_mei });
      if (v.mesEmAndamento && v.itens.some((i) => i.origem === 'mensal') && hoje(app) < R.somarDias(R.fimDoMes(comp), -5)) throw new ErroApi(409, 'mes_em_andamento', 'O mês ainda está em andamento. Feche a folha nos últimos dias do mês ou depois.');
      if (v.eventosPendentes.length) throw new ErroApi(409, 'eventos_pendentes', 'Existem eventos que ainda não foram registrados no eSocial. Registre-os antes de fechar a folha.', v.eventosPendentes);
      if (v.itens.some((i) => i.resultado.liquido < 0)) throw new ErroApi(422, 'liquido_negativo', 'Há empregado com valor líquido negativo. Revise os descontos.');
      const [f] = await t.q(`SELECT * FROM folhas WHERE empresa_id=$1 AND competencia=$2 AND tipo='mensal'`, [req.empresa.id, comp]);
      const id = f?.id ?? randomUUID(), ant = f ? abrirFolha(f) : { lancamentos: {} }, dados: DadosFolha = { ...ant, itens: v.itens, dae: v.dae };
      await t.q(`INSERT INTO folhas (id,empresa_id,competencia,tipo,status,dados,confirmada_em,valor_dae,vencimento_dae) VALUES ($1,$2,$3,'mensal','confirmada',$4,$5,$6,$7) ON CONFLICT (empresa_id,competencia,tipo) DO UPDATE SET status='confirmada', dados=EXCLUDED.dados, confirmada_em=EXCLUDED.confirmada_em, valor_dae=EXCLUDED.valor_dae, vencimento_dae=EXCLUDED.vencimento_dae`,
        [id, req.empresa.id, comp, cifrar(dados, `folha:${id}`), app.deps.agora(), v.dae.total, v.vencimentoDae]);
      await t.q('UPDATE empresas SET esocial_origem=$2 WHERE id=$1', [req.empresa.id, d.origemEventos]);
      await auditar(t, req, 'folha.confirmada', comp, { dae: v.dae.total });
    });
    return { ...(await verFolha(req, comp)), link: LINKS.esocial };
  });
  app.post('/folhas/:comp/encerramento', async (req) => {
    const comp = compDe(req), d = ler(z.object({ data: dataPassada(hoje(app)), recibo: z.string().trim().max(60).optional() }), req.body);
    const r = await db.q(`UPDATE folhas SET status='encerrada', encerrada_em=$3, recibo=$4 WHERE empresa_id=$1 AND competencia=$2 AND tipo='mensal' AND status='confirmada' RETURNING id`, [req.empresa.id, comp, d.data, d.recibo ?? null]);
    if (!r.length) throw new ErroApi(409, 'folha_nao_confirmada', 'Confirme a folha no app antes de informar o encerramento, ou ela já foi encerrada.');
    await auditar(db, req, 'folha.encerramento_informado', comp, { recibo: Boolean(d.recibo) });
    return verFolha(req, comp);
  });
  app.post('/folhas/:comp/reabrir', async (req) => {
    const comp = compDe(req), { motivo } = ler(z.object({ motivo: txt(5, 200, 'Explique por que vai reabrir.') }), req.body);
    const [f] = await db.q(`SELECT * FROM folhas WHERE empresa_id=$1 AND competencia=$2 AND tipo='mensal' AND status<>'rascunho'`, [req.empresa.id, comp]);
    if (!f) throw new ErroApi(409, 'folha_aberta', 'Esta folha já está aberta.');
    const d = abrirFolha(f);
    d.reaberturas = [...(d.reaberturas ?? []), { em: hoje(app), motivo }];
    await db.q(`UPDATE folhas SET status='rascunho', dados=$2, confirmada_em=NULL, encerrada_em=NULL, recibo=NULL, valor_dae=NULL WHERE id=$1`, [f.id, cifrar(d, `folha:${f.id}`)]);
    await auditar(db, req, 'folha.reaberta', comp, { motivo, estavaEncerrada: f.status === 'encerrada', guiaPaga: Boolean(f.dae_pago_informado_em) });
    return { ...(await verFolha(req, comp)), aviso: f.status === 'encerrada' ? 'Reabra também no eSocial, encerre de novo e emita outra guia. Se a guia anterior foi paga, faça o abatimento lá.' : null };
  });
  app.post('/folhas/:comp/salario-pago', async (req) => {
    const comp = compDe(req), { data } = ler(z.object({ data: dataPassada(hoje(app)) }), req.body), [f] = await db.q(`SELECT * FROM folhas WHERE empresa_id=$1 AND competencia=$2 AND tipo='mensal' AND status<>'rascunho'`, [req.empresa.id, comp]);
    if (!f) throw new ErroApi(409, 'folha_nao_confirmada', 'Confirme a folha antes de registrar o pagamento do salário.');
    await db.q('UPDATE folhas SET dados=$2 WHERE id=$1', [f.id, cifrar({ ...abrirFolha(f), salarioPagoEm: data }, `folha:${f.id}`)]);
    await auditar(db, req, 'salario.pagamento_informado', comp);
    return verFolha(req, comp);
  });

  // ---------- 13º ----------
  const Ano = z.object({ ano: z.coerce.number().int().min(2025).max(2100) });
  app.get('/decimo/:ano', async (req) => {
    const { ano } = ler(Ano, req.params), c = await ctx(app, req), [f] = await db.q(`SELECT * FROM folhas WHERE empresa_id=$1 AND competencia=$2 AND tipo='decimo'`, [req.empresa.id, `${ano}-12`]);
    const d = f ? abrirFolha(f) : null;
    const itens = (await empregados(db, req.empresa.id)).filter((e) => !e.desligamento && e.admissao.slice(0, 4) <= String(ano)).map((e) => ({ empregadoId: e.id, nome: e.d.nome, cargo: e.d.cargo, origem: 'decimo' as const, lancamentos: null, resultado: R.calcularDecimo(c.t, ano, { salario: e.d.salario, admissao: e.admissao, dependentesIr: e.d.dependentesIr }) }));
    return { ano, status: f?.status ?? 'rascunho', itens, dae: somar(itens.map((i) => i.resultado.dae)), vencimento: R.vencimentoDecimo(ano), prazoPrimeira: R.ajustarDiaUtil(`${ano}-11-30`, 'antecipa'), primeiraPagaEm: d?.primeiraPagaEm ?? null, segundaPagaEm: d?.segundaPagaEm ?? null, aviso: 'O cálculo usa o salário atual. Se houve horas extras ou adicionais no ano, a média deles entra no 13º: confira no eSocial.' };
  });
  app.post('/decimo/:ano/pagamento', async (req) => {
    const { ano } = ler(Ano, req.params), p = ler(z.object({ parcela: z.enum(['primeira', 'segunda']), data: dataPassada(hoje(app)) }), req.body), comp = `${ano}-12`;
    const [f] = await db.q(`SELECT * FROM folhas WHERE empresa_id=$1 AND competencia=$2 AND tipo='decimo'`, [req.empresa.id, comp]), c = await ctx(app, req);
    const itens = (await empregados(db, req.empresa.id)).filter((e) => !e.desligamento && e.admissao.slice(0, 4) <= String(ano)).map((e) => ({ empregadoId: e.id, nome: e.d.nome, cargo: e.d.cargo, origem: 'decimo' as const, lancamentos: null, resultado: R.calcularDecimo(c.t, ano, { salario: e.d.salario, admissao: e.admissao, dependentesIr: e.d.dependentesIr }) }));
    if (!itens.length) throw new ErroApi(404, 'sem_empregado', 'Não há empregado ativo com direito ao 13º nesse ano.');
    const id = f?.id ?? randomUUID(), ant = f ? abrirFolha(f) : null, dae = somar(itens.map((i) => i.resultado.dae));
    if (p.parcela === 'segunda' && !ant?.primeiraPagaEm) throw new ErroApi(409, 'primeira_parcela', 'Registre antes o pagamento da primeira parcela.');
    const dados: DadosFolha = { lancamentos: {}, ...ant, itens, dae, [p.parcela === 'primeira' ? 'primeiraPagaEm' : 'segundaPagaEm']: p.data };
    await db.q(`INSERT INTO folhas (id,empresa_id,competencia,tipo,status,dados,valor_dae,vencimento_dae) VALUES ($1,$2,$3,'decimo','rascunho',$4,$5,$6) ON CONFLICT (empresa_id,competencia,tipo) DO UPDATE SET dados=EXCLUDED.dados, valor_dae=EXCLUDED.valor_dae, vencimento_dae=EXCLUDED.vencimento_dae`,
      [id, req.empresa.id, comp, cifrar(dados, `folha:${id}`), dae.total, R.vencimentoDecimo(ano)]);
    if (p.parcela === 'segunda') await db.q(`UPDATE folhas SET status='confirmada', confirmada_em=$2 WHERE id=$1`, [id, app.deps.agora()]);
    await auditar(db, req, 'decimo.pagamento_informado', comp, { parcela: p.parcela });
    return { ok: true };
  });

  // ---------- DAE ----------
  app.get('/dae', async (req) => {
    const h = hoje(app);
    return (await db.q(`SELECT * FROM folhas WHERE empresa_id=$1 AND status<>'rascunho' ORDER BY vencimento_dae DESC`, [req.empresa.id])).map((f) => {
      const situacao = f.dae_confirmado_em ? 'confirmado' : f.dae_pago_informado_em ? 'pago_informado' : f.vencimento_dae < h ? 'vencido' : f.dae_guia_em ? 'guia_gerada' : f.status === 'encerrada' ? 'aguardando_guia' : 'aguardando_encerramento';
      return { id: f.id, competencia: f.competencia, tipo: f.tipo, vencimento: f.vencimento_dae, valorEstimado: f.valor_dae, valorOficial: f.dae_valor_oficial, composicao: abrirFolha(f).dae, situacao,
        cor: situacao === 'confirmado' ? 'verde' : situacao === 'pago_informado' ? 'neutro' : situacao === 'vencido' ? 'vermelho' : R.diasEntre(h, f.vencimento_dae) <= 10 ? 'amarelo' : 'verde',
        diferenca: f.dae_valor_oficial != null && Math.abs(f.dae_valor_oficial - f.valor_dae) > 0.05 ? R.r2(f.dae_valor_oficial - f.valor_dae) : null,
        guiaEm: f.dae_guia_em, documentoId: f.dae_documento_id, pagoInformadoEm: f.dae_pago_informado_em, confirmadoEm: f.dae_confirmado_em };
    });
  });
  async function mudarDae(req: FastifyRequest, sql: string, p: unknown[], acao: string) {
    const { id } = ler(Id, req.params), r = await db.q(`UPDATE folhas SET ${sql} WHERE id=$1 AND empresa_id=$2 AND status<>'rascunho' AND dae_confirmado_em IS NULL RETURNING competencia`, [id, req.empresa.id, ...p]);
    if (!r.length) throw new ErroApi(409, 'dae_indisponivel', 'Esta guia não existe, está com a folha aberta ou já foi confirmada.');
    await auditar(db, req, acao, r[0].competencia);
    return { ok: true };
  }
  app.post('/dae/:id/guia', async (req) => {
    const d = ler(z.object({ valor: Valor, documentoId: z.uuid().nullish() }), req.body);
    await documentoDaEmpresa(db, req.empresa.id, d.documentoId);
    return mudarDae(req, 'dae_guia_em=$3, dae_valor_oficial=$4, dae_documento_id=$5', [app.deps.agora(), d.valor, d.documentoId ?? null], 'dae.guia_registrada');
  });
  app.post('/dae/:id/pagamento', async (req) => {
    const d = ler(z.object({ data: dataPassada(hoje(app)), comprovanteId: z.uuid().nullish() }), req.body);
    await documentoDaEmpresa(db, req.empresa.id, d.comprovanteId);
    return mudarDae(req, 'dae_pago_informado_em=$3, dae_comprovante_id=$4', [d.data, d.comprovanteId ?? null], 'dae.pagamento_informado');
  });
  app.post('/dae/:id/confirmacao', async (req) => {
    const d = ler(z.object({ documentoId: z.uuid('Anexe o documento oficial.') }), req.body), doc = await documentoDaEmpresa(db, req.empresa.id, d.documentoId, true);
    if (doc!.tipo !== 'recibo_esocial') throw new ErroApi(422, 'tipo_errado', 'A guia não prova o pagamento. Anexe a tela ou o extrato do eSocial que mostra a guia como paga.');
    return mudarDae(req, 'dae_confirmado_em=$3, dae_comprovante_id=$4', [app.deps.agora(), d.documentoId], 'dae.confirmado');
  });

  // ---------- Férias ----------
  const Ferias = z.object({ periodoInicio: z.iso.date(), inicio: z.iso.date('Informe o início das férias.'), dias: z.number().int().min(5, 'O mínimo é 5 dias.').max(30), abonoDias: z.number().int().min(0).max(10).default(0), mediaVariaveis: Valor.default(0), faltas: z.number().int().min(0).max(366).default(0) });
  async function simular(req: FastifyRequest, c: Consulta) {
    const { id } = ler(Id, req.params), d = ler(Ferias, req.body), k = await ctx(app, req, c), e = await empregado(c, req, id);
    if (e.desligamento) throw new ErroApi(409, 'empregado_desligado', 'Este empregado já foi desligado.');
    e.d.faltasPorPeriodo = { ...e.d.faltasPorPeriodo, [d.periodoInicio]: d.faltas };
    const p = (await periodosDoEmpregado(k, e)).find((x) => x.inicio === d.periodoInicio);
    if (!p) throw naoEncontrado('Período aquisitivo');
    const ant = await c.q('SELECT inicio, dias, periodo_inicio FROM ferias WHERE empregado_id=$1', [id]);
    const v = R.validarFerias({ inicio: d.inicio, dias: d.dias, abonoDias: d.abonoDias, hoje: k.hoje, periodo: p, parcelasAnteriores: ant.filter((a) => a.periodo_inicio === d.periodoInicio).map((a) => a.dias) });
    if (ant.some((a) => a.inicio <= v.fim && R.somarDias(a.inicio, a.dias - 1) >= d.inicio)) v.erros.push('Já existem férias registradas nesse intervalo.');
    return { e, d, v, k, calculo: R.calcularFerias(k.t, { salario: e.d.salario, mediaVariaveis: d.mediaVariaveis, inicio: d.inicio, dias: d.dias, abonoDias: d.abonoDias, dependentesIr: e.d.dependentesIr, dobro: v.dobro }) };
  }
  app.post('/empregados/:id/ferias/simular', async (req) => { const s = await simular(req, db); return { validacao: s.v, calculo: s.calculo }; });
  app.get('/ferias', async (req) => {
    const nomes = new Map((await empregados(db, req.empresa.id)).map((e) => [e.id, e.d.nome]));
    return (await db.q('SELECT f.*, v.status, v.id AS evento_id FROM ferias f LEFT JOIN eventos v ON v.tipo=$2 AND v.referencia_id=f.id WHERE f.empresa_id=$1 ORDER BY f.inicio DESC', [req.empresa.id, 'ferias'])).map((f) => ({ id: f.id, empregadoId: f.empregado_id, empregado: nomes.get(f.empregado_id), inicio: f.inicio, dias: f.dias, abonoDias: f.abono_dias, fim: R.somarDias(f.inicio, f.dias - 1), status: f.status, eventoId: f.evento_id, calculo: decifrar(f.dados, `ferias:${f.id}`) }));
  });
  app.post('/empregados/:id/ferias', async (req, res) => {
    const fid = randomUUID();
    await db.tx(async (t) => {
      await t.q('SELECT id FROM empresas WHERE id=$1 FOR UPDATE', [req.empresa.id]);
      const { e, d, v, calculo } = await simular(req, t);
      if (v.erros.length) throw new ErroApi(422, 'ferias_invalidas', v.erros[0], v.erros);
      await exigirFolhaAberta(t, req, d.inicio, v.fim);
      await t.q('UPDATE empregados SET dados=$2 WHERE id=$1', [e.id, cifrar(e.d, `empregado:${e.id}`)]);
      await t.q('INSERT INTO ferias (id,empresa_id,empregado_id,periodo_inicio,inicio,dias,abono_dias,dados) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [fid, req.empresa.id, e.id, d.periodoInicio, d.inicio, d.dias, d.abonoDias, cifrar(calculo, `ferias:${fid}`)]);
      await criarEvento(t, req, 'ferias', e.id, fid, d.inicio, d.inicio);
      await auditar(t, req, 'ferias.programadas', fid);
    });
    return res.status(201).send({ id: fid, link: LINKS.esocial });
  });
  app.delete('/ferias/:id', async (req) => {
    const { id } = ler(Id, req.params), [f] = await db.q('SELECT f.inicio, f.dias, v.status FROM ferias f LEFT JOIN eventos v ON v.tipo=$3 AND v.referencia_id=f.id WHERE f.id=$1 AND f.empresa_id=$2', [id, req.empresa.id, 'ferias']);
    if (!f) throw naoEncontrado('Férias');
    if (f.status === 'registrado') throw new ErroApi(409, 'ja_registrado', 'Estas férias já foram registradas no eSocial. Cancele primeiro no portal.');
    await exigirFolhaAberta(db, req, f.inicio, R.somarDias(f.inicio, f.dias - 1));
    await db.tx(async (t) => { await t.q(`DELETE FROM eventos WHERE tipo='ferias' AND referencia_id=$1`, [id]); await t.q('DELETE FROM ferias WHERE id=$1', [id]); await auditar(t, req, 'ferias.canceladas', id); });
    return { ok: true };
  });

  // ---------- Afastamentos ----------
  app.get('/afastamentos', async (req) => {
    const nomes = new Map((await empregados(db, req.empresa.id)).map((e) => [e.id, e.d.nome]));
    return (await db.q('SELECT * FROM afastamentos WHERE empresa_id=$1 ORDER BY inicio DESC', [req.empresa.id])).map((a) => {
      const d = decifrar<{ motivo: R.MotivoAfastamento; observacao: string }>(a.dados, `afastamento:${a.id}`);
      return { id: a.id, empregadoId: a.empregado_id, empregado: nomes.get(a.empregado_id), ...d, motivoNome: R.MOTIVOS_AFASTAMENTO[d.motivo].nome, orientacao: R.MOTIVOS_AFASTAMENTO[d.motivo].orientacao, inicio: a.inicio, previsao: a.previsao, fim: a.fim };
    });
  });
  app.post('/empregados/:id/afastamentos', async (req, res) => {
    const { id } = ler(Id, req.params), d = ler(z.object({ motivo: z.enum(Object.keys(R.MOTIVOS_AFASTAMENTO) as [R.MotivoAfastamento], 'Escolha o motivo.'), inicio: z.iso.date('Informe o início.'), previsao: z.iso.date().nullish(), observacao: z.string().trim().max(300).default('') }), req.body);
    const e = await empregado(db, req, id), aid = randomUUID();
    if (e.desligamento) throw new ErroApi(409, 'empregado_desligado', 'Este empregado já foi desligado.');
    if (d.inicio < e.admissao || d.inicio > hoje(app)) throw new ErroApi(400, 'data_invalida', 'O início deve ficar entre a admissão e hoje.');
    if (d.previsao && d.previsao < d.inicio) throw new ErroApi(400, 'data_invalida', 'A previsão de retorno deve ser depois do início.');
    await db.tx(async (t) => {
      await t.q('SELECT id FROM empresas WHERE id=$1 FOR UPDATE', [req.empresa.id]);
      const [x] = await t.q('SELECT id FROM afastamentos WHERE empregado_id=$1 AND (fim IS NULL OR fim >= $2)', [id, d.inicio]);
      if (x) throw new ErroApi(409, 'afastamento_sobreposto', 'Já existe afastamento nesse período. Registre o retorno primeiro.');
      await exigirFolhaAberta(t, req, d.inicio, hoje(app));
      await t.q('INSERT INTO afastamentos (id,empresa_id,empregado_id,dados,inicio,previsao) VALUES ($1,$2,$3,$4,$5,$6)', [aid, req.empresa.id, id, cifrar({ motivo: d.motivo, observacao: d.observacao }, `afastamento:${aid}`), d.inicio, d.previsao ?? null]);
      await criarEvento(t, req, 'afastamento', id, aid, d.inicio, null);
      await auditar(t, req, 'afastamento.registrado', aid);
    });
    return res.status(201).send({ id: aid, orientacao: R.MOTIVOS_AFASTAMENTO[d.motivo].orientacao, link: LINKS.esocial });
  });
  app.post('/afastamentos/:id/retorno', async (req) => {
    const { id } = ler(Id, req.params), { ultimoDia } = ler(z.object({ ultimoDia: dataPassada(hoje(app)) }), req.body), [a] = await db.q('SELECT * FROM afastamentos WHERE id=$1 AND empresa_id=$2', [id, req.empresa.id]);
    if (!a) throw naoEncontrado('Afastamento');
    if (a.fim) throw new ErroApi(409, 'retorno_registrado', 'O retorno já foi registrado.');
    if (ultimoDia < a.inicio) throw new ErroApi(400, 'data_invalida', 'O último dia deve ser depois do início do afastamento.');
    await exigirFolhaAberta(db, req, ultimoDia, hoje(app));
    await db.tx(async (t) => { await t.q('UPDATE afastamentos SET fim=$2 WHERE id=$1', [id, ultimoDia]); await criarEvento(t, req, 'retorno', a.empregado_id, id, ultimoDia, null); await auditar(t, req, 'afastamento.retorno', id); });
    return { ok: true };
  });

  // ---------- Desligamento ----------
  const Desl = z.object({ data: z.iso.date('Informe a data do desligamento.'), motivo: z.enum(Object.keys(R.MOTIVOS_DESLIGAMENTO) as [R.MotivoDesligamento], 'Escolha o motivo.'), aviso: z.enum(['trabalhado', 'indenizado', 'dispensado', 'nao_cumprido']), saldoFgts: Valor, mediaVariaveis: Valor.default(0), decimoAdiantado: Valor.default(0), outrosDescontos: Valor.default(0), semEstabilidade: z.boolean().default(false) });
  async function rescindir(req: FastifyRequest, c: Consulta) {
    const { id } = ler(Id, req.params), d = ler(Desl, req.body), k = await ctx(app, req, c), e = await empregado(c, req, id);
    if (e.desligamento) throw new ErroApi(409, 'empregado_desligado', 'Este empregado já foi desligado.');
    if (d.data < e.admissao) throw new ErroApi(400, 'data_invalida', 'O desligamento não pode ser antes da admissão.');
    if (d.data > R.somarDias(k.hoje, 10)) throw new ErroApi(400, 'data_invalida', 'O eSocial aceita o registro com no máximo 10 dias de antecedência.');
    const [af] = await c.q('SELECT id FROM afastamentos WHERE empregado_id=$1 AND (fim IS NULL OR fim >= $2)', [id, d.data]);
    if (af && d.motivo !== 'falecimento') throw new ErroApi(409, 'empregado_afastado', 'O empregado está afastado nessa data. Registre o retorno ou procure orientação antes do desligamento.');
    const ps = (await periodosDoEmpregado({ db: c, hoje: d.data }, e)), corrente = ps.at(-1)!;
    // Período que se completa no próprio dia do desligamento já conta como adquirido.
    const vencidas = ps.filter((p) => p.fim <= d.data && p.saldo > 0).map((p) => ({ dias: p.saldo, dobro: p.concessivoFim < d.data }));
    const inicioAquisitivo = corrente.fim <= d.data ? R.somarDias(corrente.fim, 1) : corrente.inicio;
    const calculo = R.calcularRescisao(k.t, { admissao: e.admissao, desligamento: d.data, motivo: d.motivo, aviso: d.aviso, salario: e.d.salario, mediaVariaveis: d.mediaVariaveis, dependentesIr: e.d.dependentesIr, feriasVencidas: vencidas, inicioAquisitivo,
      diasFeriasAntecipadas: corrente.fim > d.data ? corrente.diasUsados : 0, decimoAdiantado: d.decimoAdiantado, saldoFgts: d.saldoFgts, outrosDescontos: d.outrosDescontos });
    if (e.d.tipoContrato !== 'indeterminado' && d.motivo !== 'termino_contrato' && e.d.fimContrato && d.data < e.d.fimContrato) calculo.alertas.unshift('Encerrar contrato com prazo antes do fim pode gerar indenização (CLT, arts. 479 a 481), que não está neste cálculo. Procure orientação especializada.');
    return { e, d, calculo };
  }
  app.get('/desligamentos', async (req) => {
    const nomes = new Map((await empregados(db, req.empresa.id)).map((e) => [e.id, e.d.nome]));
    return (await db.q('SELECT * FROM desligamentos WHERE empresa_id=$1 ORDER BY data DESC', [req.empresa.id])).map((x) => ({ id: x.id, empregado: nomes.get(x.empregado_id), data: x.data, ...decifrar<any>(x.dados, `desligamento:${x.id}`) }));
  });
  app.post('/empregados/:id/desligamento/simular', async (req) => ({ calculo: (await rescindir(req, db)).calculo }));
  app.post('/empregados/:id/desligamento', async (req, res) => {
    const did = randomUUID();
    await db.tx(async (t) => {
      await t.q('SELECT id FROM empresas WHERE id=$1 FOR UPDATE', [req.empresa.id]);
      const { e, d, calculo } = await rescindir(req, t);
      if (!d.semEstabilidade && d.motivo === 'sem_justa_causa') throw new ErroApi(422, 'estabilidade', 'Confirme que o empregado não tem estabilidade (gestante, acidente de trabalho nos últimos 12 meses, entre outros).');
      const [f] = await t.q('SELECT id FROM ferias WHERE empregado_id=$1 AND inicio + dias > $2', [e.id, d.data]);
      if (f) throw new ErroApi(409, 'ferias_futuras', 'Há férias marcadas para depois do desligamento. Cancele as férias primeiro.');
      await exigirFolhaAberta(t, req, d.data, d.data);
      const [ant] = await t.q(`SELECT status FROM folhas WHERE empresa_id=$1 AND tipo='mensal' AND competencia=$2`, [req.empresa.id, R.somarMeses(d.data.slice(0, 7), -1)]);
      if (e.admissao.slice(0, 7) < d.data.slice(0, 7) && ant?.status !== 'encerrada') calculo.alertas.push('O eSocial exige a folha do mês anterior já enviada para aceitar o desligamento.');
      await t.q('INSERT INTO desligamentos (id,empresa_id,empregado_id,data,dados) VALUES ($1,$2,$3,$4,$5)', [did, req.empresa.id, e.id, d.data, cifrar({ motivo: d.motivo, motivoNome: R.MOTIVOS_DESLIGAMENTO[d.motivo].nome, codigo: R.MOTIVOS_DESLIGAMENTO[d.motivo].codigo, aviso: d.aviso, calculo }, `desligamento:${did}`)]);
      await t.q('UPDATE empregados SET desligamento=$2 WHERE id=$1', [e.id, d.data]);
      await criarEvento(t, req, 'desligamento', e.id, did, d.data, calculo.pagarAte);
      await auditar(t, req, 'desligamento.preparado', did, { motivo: d.motivo });
    });
    return res.status(201).send({ id: did, link: LINKS.esocial });
  });
  app.post('/desligamentos/:id/pagamento', async (req) => {
    const { id } = ler(Id, req.params), { data } = ler(z.object({ data: dataPassada(hoje(app)) }), req.body), [x] = await db.q('SELECT * FROM desligamentos WHERE id=$1 AND empresa_id=$2', [id, req.empresa.id]);
    if (!x) throw naoEncontrado('Desligamento');
    await db.q('UPDATE desligamentos SET dados=$2 WHERE id=$1', [id, cifrar({ ...decifrar<any>(x.dados, `desligamento:${id}`), pagoEm: data }, `desligamento:${id}`)]);
    await auditar(db, req, 'desligamento.pagamento_informado', id);
    return { ok: true };
  });
  app.delete('/desligamentos/:id', async (req) => {
    const { id } = ler(Id, req.params), [x] = await db.q(`SELECT d.*, v.status FROM desligamentos d LEFT JOIN eventos v ON v.tipo='desligamento' AND v.referencia_id=d.id WHERE d.id=$1 AND d.empresa_id=$2`, [id, req.empresa.id]);
    if (!x) throw naoEncontrado('Desligamento');
    if (x.status === 'registrado') throw new ErroApi(409, 'ja_registrado', 'O desligamento já foi registrado no eSocial.');
    await exigirFolhaAberta(db, req, x.data, x.data);
    await db.tx(async (t) => { await t.q(`DELETE FROM eventos WHERE tipo='desligamento' AND referencia_id=$1`, [id]); await t.q('DELETE FROM desligamentos WHERE id=$1', [id]); await t.q('UPDATE empregados SET desligamento=NULL WHERE id=$1', [x.empregado_id]); await auditar(t, req, 'desligamento.cancelado', id); });
    return { ok: true };
  });
}
