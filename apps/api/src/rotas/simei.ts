import type { FastifyInstance, FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import * as R from '@meifacil/regras';
import { ErroApi, ler, naoEncontrado } from '../erros.ts';
import { cifrar, decifrar } from '../seguranca.ts';
import { auditar, carregarEmpresa, ctx, documentoDaEmpresa, hoje } from '../contexto.ts';
import { listarDas, listarDasn } from '../obrigacoes.ts';
import { salvarDocumento } from '../documentos.ts';
import { iniciar, lerSincronia } from '../sincronizacao.ts';
import { LINKS } from '../links.ts';

export const Comp = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Competência inválida.');
export const Valor = z.number('Informe um valor.').nonnegative('O valor não pode ser negativo.').max(99_999_999).transform(R.r2);
export const dataPassada = (h: string) => z.iso.date('Informe a data.').refine((d) => d <= h, 'A data não pode estar no futuro.');

export async function rotasSimei(app: FastifyInstance) {
  const { db } = app.deps, integra = app.deps.integra ?? null;
  app.addHook('preHandler', (req) => carregarEmpresa(app, req));
  const compDe = (req: FastifyRequest) => ler(z.object({ comp: Comp }), req.params).comp;
  async function itemDas(req: FastifyRequest) {
    const comp = compDe(req), i = (await listarDas(await ctx(app, req))).find((d) => d.competencia === comp);
    if (!i) throw naoEncontrado('Competência');
    return i;
  }
  const gravarDas = (id: string, comp: string, campos: Record<string, unknown>) => {
    const k = Object.keys(campos);
    return db.q(`INSERT INTO das (empresa_id, competencia, ${k.join(',')}) VALUES ($1,$2,${k.map((_, i) => `$${i + 3}`)}) ON CONFLICT (empresa_id, competencia) DO UPDATE SET ${k.map((x) => `${x}=EXCLUDED.${x}`)}`, [id, comp, ...Object.values(campos)]);
  };

  app.get('/das', async (req) => listarDas(await ctx(app, req)));
  app.get('/das/:comp', itemDas);

  /** Emissão: direta só com integração contratada e autorizada; senão devolve o roteiro para o PGMEI. */
  app.post('/das/emitir', async (req) => {
    const { competencias } = ler(z.object({ competencias: z.array(Comp).min(1, 'Escolha ao menos um mês.').max(24) }), req.body);
    const validas = new Set((await listarDas(await ctx(app, req))).map((d) => d.competencia));
    if (competencias.some((c) => !validas.has(c))) throw naoEncontrado('Competência');
    const cnpj = decifrar<any>(req.empresa.dados, `empresa:${req.empresa.id}`).cnpj;
    if (!integra || !req.empresa.integra_autorizado_em) {
      await auditar(db, req, 'das.portal', null, { competencias });
      return { modo: 'portal', link: LINKS.pgmei, cnpj, competencias, passos: ['Toque em "Abrir PGMEI" e informe o CNPJ copiado.', 'Escolha "Emitir Guia de Pagamento (DAS)" e o ano.',
        `Marque ${competencias.length > 1 ? 'os meses escolhidos' : 'o mês'} e toque em "Apurar/Gerar DAS".`, 'Baixe o PDF, volte ao app e guarde a guia aqui.'] };
    }
    const guias = [];
    for (const comp of competencias) {
      const g = await integra.gerarDas(cnpj, comp), id = await salvarDocumento(db, req.empresa.id, 'guia_das', `DAS ${comp}.pdf`, g.pdf);
      await gravarDas(req.empresa.id, comp, { guia_em: app.deps.agora(), valor_guia: g.total, guia_documento_id: id });
      guias.push({ competencia: comp, documentoId: id, valor: g.total });
    }
    await auditar(db, req, 'das.emitido', null, { competencias });
    return { modo: 'direta', guias };
  });
  app.post('/das/:comp/guia', async (req) => {
    const i = await itemDas(req), d = ler(z.object({ documentoId: z.uuid(), valor: Valor.optional() }), req.body);
    const doc = await documentoDaEmpresa(db, req.empresa.id, d.documentoId);
    if (doc!.tipo !== 'guia_das') throw new ErroApi(422, 'tipo_errado', 'Envie a guia DAS em PDF.');
    await gravarDas(req.empresa.id, i.competencia, { guia_em: app.deps.agora(), guia_documento_id: d.documentoId, valor_guia: d.valor ?? null });
    await auditar(db, req, 'das.guia_guardada', i.competencia);
    return itemDas(req);
  });
  app.post('/das/:comp/pagamento', async (req) => {
    const i = await itemDas(req), d = ler(z.object({ data: dataPassada(hoje(app)), valor: Valor, comprovanteId: z.uuid().nullish() }), req.body);
    if (i.confirmadoEm) throw new ErroApi(409, 'ja_confirmado', 'Este pagamento já está confirmado.');
    if (d.data < `${i.competencia}-01`) throw new ErroApi(400, 'data_invalida', 'A data é anterior ao mês da guia.');
    await documentoDaEmpresa(db, req.empresa.id, d.comprovanteId);
    await gravarDas(req.empresa.id, i.competencia, { pago_informado_em: d.data, valor_pago: d.valor, comprovante_id: d.comprovanteId ?? null });
    await auditar(db, req, 'das.pagamento_informado', i.competencia, { data: d.data, valor: d.valor });
    return itemDas(req);
  });
  app.delete('/das/:comp/pagamento', async (req) => {
    const i = await itemDas(req);
    if (i.confirmadoEm) throw new ErroApi(409, 'ja_confirmado', 'Pagamento confirmado não pode ser desfeito.');
    await gravarDas(req.empresa.id, i.competencia, { pago_informado_em: null, valor_pago: null, comprovante_id: null });
    await auditar(db, req, 'das.pagamento_desfeito', i.competencia);
    return itemDas(req);
  });
  app.post('/das/:comp/confirmacao', async (req) => {
    const i = await itemDas(req), d = ler(z.object({ documentoId: z.uuid('Anexe o extrato oficial.') }), req.body);
    const doc = await documentoDaEmpresa(db, req.empresa.id, d.documentoId, true);
    if (doc!.tipo !== 'extrato_pgmei') throw new ErroApi(422, 'tipo_errado', 'A guia não prova o pagamento. Anexe o extrato do PGMEI que mostra o mês como pago.');
    await gravarDas(req.empresa.id, i.competencia, { confirmado_em: app.deps.agora(), confirmacao_origem: 'documento_oficial', comprovante_id: d.documentoId, em_aberto_em: null });
    await auditar(db, req, 'das.confirmado', i.competencia, { origem: 'documento_oficial' });
    return itemDas(req);
  });
  /** Resultado da conferência no PGMEI: marca vários meses como em aberto ou pagos (informado). */
  app.post('/das/conferencia', async (req) => {
    const d = ler(z.object({ emAberto: z.array(Comp).max(80), semDebito: z.array(Comp).max(80) }), req.body);
    const itens = new Map((await listarDas(await ctx(app, req))).map((x) => [x.competencia, x]));
    for (const c of d.emAberto) if (itens.has(c) && !itens.get(c)!.confirmadoEm) await gravarDas(req.empresa.id, c, { em_aberto_em: app.deps.agora(), pago_informado_em: null, valor_pago: null });
    for (const c of d.semDebito) if (itens.has(c) && !itens.get(c)!.confirmadoEm && !itens.get(c)!.pagoInformadoEm) await gravarDas(req.empresa.id, c, { em_aberto_em: null, pago_informado_em: hoje(app), valor_pago: null });
    await auditar(db, req, 'das.conferencia', null, { emAberto: d.emAberto.length, semDebito: d.semDebito.length });
    return listarDas(await ctx(app, req));
  });

  // Receitas mensais: alimentam a declaração anual e o controle do limite.
  const ctxReceita = (id: string, comp: string) => `receita:${id}:${comp}`;
  async function receitas(req: FastifyRequest, ano: number) {
    const l = await db.q('SELECT competencia, dados FROM receitas WHERE empresa_id=$1 AND competencia LIKE $2 ORDER BY competencia', [req.empresa.id, `${ano}-%`]);
    return l.map((r) => ({ competencia: r.competencia, ...decifrar<{ comercio: number; servicos: number }>(r.dados, ctxReceita(req.empresa.id, r.competencia)) }));
  }
  const Ano = z.object({ ano: z.coerce.number().int().min(2021).max(2100) });
  app.get('/receitas/:ano', async (req) => {
    const { ano } = ler(Ano, req.params), meses = await receitas(req, ano), c = await ctx(app, req);
    const soma = { comercio: R.r2(meses.reduce((s, m) => s + m.comercio, 0)), servicos: R.r2(meses.reduce((s, m) => s + m.servicos, 0)) };
    return { ano, meses, soma, analise: R.analisarReceita(c.t, ano, soma, req.empresa.abertura, req.empresa.caminhoneiro) };
  });
  app.put('/receitas/:comp', async (req) => {
    const comp = compDe(req), d = ler(z.object({ comercio: Valor, servicos: Valor }), req.body);
    if (comp > hoje(app).slice(0, 7)) throw new ErroApi(400, 'data_invalida', 'Ainda não dá para lançar receita de mês futuro.');
    if (comp < req.empresa.abertura.slice(0, 7)) throw new ErroApi(400, 'data_invalida', 'Esse mês é anterior à abertura da empresa.');
    await db.q('INSERT INTO receitas (empresa_id,competencia,dados) VALUES ($1,$2,$3) ON CONFLICT (empresa_id,competencia) DO UPDATE SET dados=EXCLUDED.dados', [req.empresa.id, comp, cifrar(d, ctxReceita(req.empresa.id, comp))]);
    await auditar(db, req, 'receita.lancada', comp);
    return { ok: true };
  });

  app.get('/dasn', async (req) => listarDasn(await ctx(app, req)));
  async function dasn(req: FastifyRequest) {
    const { ano } = ler(Ano, req.params), i = (await listarDasn(await ctx(app, req))).find((d) => d.ano === ano);
    if (!i) throw naoEncontrado('Declaração');
    return i;
  }
  app.put('/dasn/:ano', async (req) => {
    const i = await dasn(req), c = await ctx(app, req);
    const d = ler(z.object({ comercio: Valor, servicos: Valor, teveEmpregado: z.boolean('Informe se teve empregado no ano.'), autorizo: z.boolean().default(false) }), req.body);
    if (i.situacao === 'ano_em_andamento') throw new ErroApi(409, 'ano_aberto', 'A declaração só pode ser preparada depois que o ano terminar. Em caso de baixa do CNPJ, use a declaração de situação especial no portal.');
    if (i.situacao === 'confirmada') throw new ErroApi(409, 'ja_entregue', 'Esta declaração já foi confirmada. Para corrigir, faça uma retificadora no portal oficial.');
    const id = i.id ?? randomUUID(), analise = R.analisarReceita(c.t, i.ano, d, req.empresa.abertura, req.empresa.caminhoneiro);
    const [emp] = await db.q(`SELECT count(*)::int AS n FROM empregados WHERE empresa_id=$1 AND admissao <= $2 AND (desligamento IS NULL OR desligamento >= $3)`, [req.empresa.id, `${i.ano}-12-31`, `${i.ano}-01-01`]);
    const alertas = [];
    if (emp.n && !d.teveEmpregado) alertas.push('Há empregado registrado no app nesse ano, mas você informou que não teve.');
    if (analise.situacao.startsWith('excesso')) alertas.push(analise.orientacao);
    const dados = { comercio: d.comercio, servicos: d.servicos, teveEmpregado: d.teveEmpregado, analise, alertas };
    await db.q(`INSERT INTO declaracoes (id,empresa_id,ano,dados,status,autorizada_em) VALUES ($1,$2,$3,$4,'preparada',$5) ON CONFLICT (empresa_id,ano) DO UPDATE SET dados=EXCLUDED.dados, status='preparada', autorizada_em=EXCLUDED.autorizada_em`,
      [id, req.empresa.id, i.ano, cifrar(dados, `declaracao:${id}`), d.autorizo ? app.deps.agora() : null]);
    await auditar(db, req, 'dasn.preparada', String(i.ano), { autorizo: d.autorizo });
    // A transmissão é feita pelo titular no portal; o app nunca transmite.
    return { ...(await dasn(req)), link: d.autorizo ? LINKS.dasn : null };
  });
  app.post('/dasn/:ano/entrega', async (req) => {
    const i = await dasn(req), d = ler(z.object({ data: dataPassada(hoje(app)), recibo: z.string().trim().max(60).optional(), documentoId: z.uuid().nullish() }), req.body);
    if (i.situacao === 'ano_em_andamento') throw new ErroApi(409, 'ano_aberto', 'Esse ano ainda não terminou.');
    const doc = await documentoDaEmpresa(db, req.empresa.id, d.documentoId, true);
    if (doc && doc.tipo !== 'recibo_dasn') throw new ErroApi(422, 'tipo_errado', 'Anexe o recibo de entrega da DASN-SIMEI.');
    const id = i.id ?? randomUUID();
    await db.q(`INSERT INTO declaracoes (id,empresa_id,ano,dados,status,recibo,entregue_em,documento_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (empresa_id,ano) DO UPDATE SET status=EXCLUDED.status, recibo=EXCLUDED.recibo, entregue_em=EXCLUDED.entregue_em, documento_id=EXCLUDED.documento_id`,
      [id, req.empresa.id, i.ano, cifrar(i.dados ?? {}, `declaracao:${id}`), doc ? 'confirmada' : 'entrega_informada', d.recibo ?? null, d.data, d.documentoId ?? null]);
    await auditar(db, req, 'dasn.entrega', String(i.ano), { comRecibo: Boolean(doc) });
    return dasn(req);
  });

  app.get('/pendencias', async (req) => {
    const c = await ctx(app, req), das = await listarDas(c), dasn = await listarDasn(c);
    const parc = await db.q('SELECT * FROM parcelamentos WHERE empresa_id=$1 ORDER BY criado_em DESC', [req.empresa.id]);
    const parcelas = await db.q('SELECT p.* FROM parcelas p JOIN parcelamentos m ON m.id=p.parcelamento_id WHERE m.empresa_id=$1 ORDER BY numero', [req.empresa.id]);
    return {
      dasVencidos: das.filter((d) => d.situacao === 'vencido'), dasNaoVerificados: das.filter((d) => d.situacao === 'nao_verificado'),
      declaracoes: dasn.filter((d) => ['atrasada', 'nao_verificada'].includes(d.situacao)),
      parcelamentos: parc.map((p) => ({ id: p.id, descricao: p.descricao, protocolo: p.protocolo, parcelas: parcelas.filter((x) => x.parcelamento_id === p.id).map((x) => ({ id: x.id, numero: x.numero, vencimento: x.vencimento, valor: x.valor, pagoInformadoEm: x.pago_informado_em, vencida: !x.pago_informado_em && x.vencimento < c.hoje })) })),
      situacoes: await db.q('SELECT tipo, situacao, observacao, verificado_em FROM situacoes WHERE empresa_id=$1', [req.empresa.id]), links: LINKS,
    };
  });
  app.post('/divida-ativa', async (req) => {
    if (!integra || !req.empresa.integra_autorizado_em) throw new ErroApi(409, 'integracao_inativa', 'A consulta direta não está disponível. Use o portal oficial.');
    const { ano } = ler(Ano, req.body), cnpj = decifrar<any>(req.empresa.dados, `empresa:${req.empresa.id}`).cnpj;
    await auditar(db, req, 'divida.consultada', String(ano));
    return integra.dividaAtiva(cnpj, ano);
  });
  /** Estado e resultado da atualização automática com a Receita. */
  app.get('/sincronizacao', async (req) => {
    const s = await lerSincronia(db, req.empresa.id), ligada = Boolean(integra && req.empresa.integra_autorizado_em);
    return { disponivel: Boolean(integra) && !req.empresa.demo, autorizada: ligada, emAndamento: ligada && Boolean(s && !s.terminadaEm), atualizadaEm: s?.terminadaEm ?? null, dados: s?.dados ?? null };
  });
  app.post('/sincronizar', async (req, res) => {
    if (!integra || !req.empresa.integra_autorizado_em) throw new ErroApi(409, 'integracao_inativa', 'A atualização automática exige o Integra Contador contratado e autorizado. Use o portal oficial.');
    // Cada consulta é cobrada pelo Serpro: um pedido manual por hora.
    const comecou = await iniciar({ db, agora: app.deps.agora, integra }, req.empresa, 1);
    return res.status(202).send({ comecou });
  });
  app.post('/ccmei', async (req) => {
    if (!integra || !req.empresa.integra_autorizado_em) return { modo: 'portal', link: LINKS.ccmei };
    const id = await salvarDocumento(db, req.empresa.id, 'ccmei', 'CCMEI.pdf', await integra.ccmei(decifrar<any>(req.empresa.dados, `empresa:${req.empresa.id}`).cnpj));
    await auditar(db, req, 'ccmei.emitido', id);
    return { modo: 'direta', documentoId: id };
  });

  app.post('/parcelamentos', async (req, res) => {
    const d = ler(z.object({ descricao: z.string().trim().min(3, 'Dê um nome ao parcelamento.').max(100), protocolo: z.string().trim().max(60).optional(), parcelas: z.number().int().min(1).max(180), valor: Valor, primeiroVencimento: z.iso.date() }), req.body);
    const id = await db.tx(async (c) => {
      const [p] = await c.q('INSERT INTO parcelamentos (empresa_id,descricao,protocolo) VALUES ($1,$2,$3) RETURNING id', [req.empresa.id, d.descricao, d.protocolo ?? null]);
      for (let n = 0; n < d.parcelas; n++) await c.q('INSERT INTO parcelas (parcelamento_id,numero,vencimento,valor) VALUES ($1,$2,$3,$4)', [p.id, n + 1, R.somarMesesData(d.primeiroVencimento, n), d.valor]);
      await auditar(c, req, 'parcelamento.criado', p.id);
      return p.id;
    });
    return res.status(201).send({ id });
  });
  app.post('/parcelas/:id/pagamento', async (req) => {
    const { id } = ler(z.object({ id: z.uuid() }), req.params), d = ler(z.object({ data: dataPassada(hoje(app)) }), req.body);
    const r = await db.q('UPDATE parcelas p SET pago_informado_em=$3 FROM parcelamentos m WHERE p.id=$1 AND m.id=p.parcelamento_id AND m.empresa_id=$2 RETURNING p.id', [id, req.empresa.id, d.data]);
    if (!r.length) throw naoEncontrado('Parcela');
    await auditar(db, req, 'parcela.pagamento_informado', id);
    return { ok: true };
  });

  app.get('/restituicoes', (req) => db.q('SELECT id,competencia,valor,motivo,protocolo,status,resultado,criado_em,atualizado_em FROM restituicoes WHERE empresa_id=$1 ORDER BY criado_em DESC', [req.empresa.id]));
  app.post('/restituicoes', async (req, res) => {
    const d = ler(z.object({ competencia: Comp, valor: Valor, motivo: z.string().trim().min(5, 'Explique o motivo.').max(300) }), req.body);
    const [r] = await db.q('INSERT INTO restituicoes (empresa_id,competencia,valor,motivo) VALUES ($1,$2,$3,$4) RETURNING id', [req.empresa.id, d.competencia, d.valor, d.motivo]);
    await auditar(db, req, 'restituicao.preparada', r.id);
    return res.status(201).send({ id: r.id });
  });
  app.patch('/restituicoes/:id', async (req) => {
    const { id } = ler(z.object({ id: z.uuid() }), req.params);
    const d = ler(z.object({ status: z.enum(['preparada', 'solicitada', 'deferida', 'indeferida', 'paga']), protocolo: z.string().trim().max(60).optional(), resultado: z.string().trim().max(300).optional() })
      .refine((x) => x.status !== 'solicitada' || x.protocolo, 'Informe o protocolo do pedido.'), req.body);
    const r = await db.q('UPDATE restituicoes SET status=$3, protocolo=COALESCE($4,protocolo), resultado=COALESCE($5,resultado), atualizado_em=now() WHERE id=$1 AND empresa_id=$2 RETURNING id', [id, req.empresa.id, d.status, d.protocolo ?? null, d.resultado ?? null]);
    if (!r.length) throw naoEncontrado('Pedido');
    await auditar(db, req, 'restituicao.atualizada', id, { status: d.status });
    return { ok: true };
  });
  app.get('/historico', async (req) => {
    const c = await ctx(app, req);
    return { das: (await listarDas(c)).filter((d) => d.pagoInformadoEm || d.confirmadoEm || d.guiaEm), declaracoes: (await listarDasn(c)).filter((d) => d.entregueEm || d.id),
      operacoes: await db.q('SELECT acao, entidade_id, criado_em FROM auditoria WHERE empresa_id=$1 ORDER BY id DESC LIMIT 60', [req.empresa.id]) };
  });
}
