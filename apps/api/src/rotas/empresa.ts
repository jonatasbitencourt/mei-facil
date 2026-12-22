import type { FastifyInstance, FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import * as R from '@meifacil/regras';
import { ErroApi, ler, naoEncontrado } from '../erros.ts';
import { cifrar, decifrar, decifrarBytes, indice } from '../seguranca.ts';
import { auditar, carregarEmpresa, ctx, empresaPublica, gravarSituacao, hoje } from '../contexto.ts';
import { calendario, gerarNotificacoes, listarDas, listarDasn, type Cor } from '../obrigacoes.ts';
import { salvarDocumento, TIPOS_DOCUMENTO, type TipoDocumento } from '../documentos.ts';
import { HORAS_AUTO, iniciar, lerSincronia } from '../sincronizacao.ts';
import { LINKS } from '../links.ts';
import { situacoesDe } from '../cnpj.ts';
import { Codigo, conferirCodigo, criarCodigo, gastarCodigo } from './auth.ts';
import { servicosPara } from '../servicos.ts';
import { config } from '../config.ts';
import type { Consulta } from '../db.ts';

const txt = (max = 120) => z.string().trim().max(max, `Encurte o texto para até ${max} letras.`);
const Cnae = z.string().transform(R.soDigitos).refine((s) => s.length === 7, 'O CNAE tem 7 números.');
export const DadosEmpresa = z.object({
  cnpj: z.string().transform(R.limparCnpj).refine(R.cnpjValido, 'CNPJ inválido. Confira os números.'),
  cpf: z.string().transform(R.soDigitos).refine(R.cpfValido, 'CPF inválido. Confira os números.'),
  nome: txt(160).min(2, 'Informe o nome empresarial.'), fantasia: txt(160).default(''),
  endereco: z.object({ cep: z.string().transform(R.soDigitos).refine((s) => s.length === 8, 'O CEP tem 8 números.'), logradouro: txt().min(2, 'Informe a rua.'), numero: txt(20).min(1, 'Informe o número.'),
    complemento: txt(200).default(''), bairro: txt(80).min(1, 'Informe o bairro.'), cidade: txt(80).min(2, 'Informe a cidade.'), uf: z.string().toUpperCase().regex(/^[A-Z]{2}$/, 'Informe a UF com 2 letras.') }),
  cnae: Cnae, descricaoAtividade: txt(160).default(''), cnaesSecundarios: z.array(Cnae).max(15, 'O MEI pode ter até 15 atividades secundárias.').default([]),
  inscricaoEstadual: txt(20).default(''), inscricaoMunicipal: txt(20).default(''),
  telefone: z.string().default('').transform(R.soDigitos).refine((s) => !s || (s.length >= 10 && s.length <= 11), 'Informe o telefone com DDD.'), email: z.union([z.email('Confira o e-mail da empresa.'), z.literal('')]).default(''),
});
const Perfil = z.object({
  abertura: z.iso.date('Informe a data de abertura.'), opcaoSimei: z.iso.date().optional(),
  atividade: z.enum(['comercio_industria', 'servicos', 'comercio_e_servicos'], 'Escolha o tipo de atividade.'), caminhoneiro: z.boolean().default(false),
  possuiEmpregado: z.boolean('Responda se você possui empregado registrado.'),
});

async function iniciarTeste(c: Consulta, req: FastifyRequest, h: string) {
  // Um único período de teste por conta.
  await c.q(`UPDATE assinaturas SET plano='empregado', status='teste', teste_ate=$2 WHERE usuario_id=$1 AND teste_ate IS NULL`, [req.usuario.id, R.somarDias(h, config.diasTeste)]);
}

export async function rotasEmpresa(app: FastifyInstance) {
  const { db } = app.deps, integra = app.deps.integra ?? null, sinc = { db, agora: app.deps.agora, integra };

  app.get('/empresas', async (req) => (await db.q('SELECT * FROM empresas WHERE usuario_id=$1 ORDER BY criado_em', [req.usuario.id])).map(empresaPublica));

  const assuntoReceita = (req: FastifyRequest) => `receita:${req.empresa.id}:`;
  async function autorizar(req: FastifyRequest, sim: boolean) {
    [req.empresa] = await db.q('UPDATE empresas SET integra_autorizado_em=$2 WHERE id=$1 RETURNING *', [req.empresa.id, sim ? app.deps.agora() : null]);
    await auditar(db, req, 'integracao.autorizacao', null, { autorizar: sim });
    if (sim) await iniciar(sinc, req.empresa, 0);
  }
  app.post('/empresas', async (req, res) => {
    const dados = ler(DadosEmpresa, req.body), p = ler(Perfil, req.body), h = hoje(app), id = randomUUID();
    if (p.abertura > h) throw new ErroApi(400, 'data_invalida', 'A data de abertura não pode estar no futuro.');
    const opcao = p.opcaoSimei ?? p.abertura;
    if (opcao < p.abertura || opcao > h) throw new ErroApi(400, 'data_invalida', 'A opção pelo SIMEI deve ficar entre a abertura e hoje.');
    await db.tx(async (c) => {
      const r = await c.q(`INSERT INTO empresas (id,usuario_id,cnpj_hash,dados,abertura,opcao_simei,atividade,caminhoneiro,possui_empregado,demo,criado_em) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT DO NOTHING RETURNING *`,
        [id, req.usuario.id, indice(dados.cnpj), cifrar(dados, `empresa:${id}`), p.abertura, opcao, p.atividade, p.caminhoneiro, p.possuiEmpregado, req.usuario.demo, app.deps.agora()]);
      if (!r.length) throw new ErroApi(409, 'cnpj_repetido', 'Este CNPJ já está na sua conta.');
      req.empresa = r[0];
      if (p.possuiEmpregado) await iniciarTeste(c, req, h);
      await auditar(c, req, 'empresa.criada', id, { possuiEmpregado: p.possuiEmpregado });
    });
    return res.status(201).send(empresaPublica(req.empresa));
  });
  app.get('/links', async () => LINKS);
  /** Preenche o cadastro com os dados públicos. Nada é gravado nesta consulta. */
  app.get('/cnpj/:cnpj', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req) => app.deps.consultarCnpj(ler(z.object({ cnpj: DadosEmpresa.shape.cnpj }), req.params).cnpj));

  await app.register(async (e) => {
    e.addHook('preHandler', (req) => carregarEmpresa(app, req));
    e.get('/', async (req) => empresaPublica(req.empresa));
    e.put('/', async (req) => {
      const dados = ler(DadosEmpresa, req.body), p = ler(Perfil.omit({ possuiEmpregado: true }), req.body);
      if (indice(dados.cnpj) !== req.empresa.cnpj_hash) throw new ErroApi(409, 'cnpj_fixo', 'O CNPJ não pode ser trocado. Cadastre outra empresa.');
      const [n] = await db.q('UPDATE empresas SET dados=$2, abertura=$3, opcao_simei=$4, atividade=$5, caminhoneiro=$6 WHERE id=$1 RETURNING *',
        [req.empresa.id, cifrar(dados, `empresa:${req.empresa.id}`), p.abertura, p.opcaoSimei ?? p.abertura, p.atividade, p.caminhoneiro]);
      await auditar(db, req, 'empresa.alterada', n.id);
      return empresaPublica(n);
    });
    e.put('/perfil', async (req) => {
      const d = ler(z.object({ possuiEmpregado: z.boolean() }), req.body);
      if (!d.possuiEmpregado) {
        const [n] = await db.q('SELECT count(*)::int AS n FROM empregados WHERE empresa_id=$1 AND (desligamento IS NULL OR desligamento > $2)', [req.empresa.id, hoje(app)]);
        if (n.n) throw new ErroApi(409, 'empregado_ativo', 'Ainda há empregado ativo no app. Registre o desligamento antes de mudar o perfil.');
        const [p] = await db.q(`SELECT count(*)::int AS n FROM folhas WHERE empresa_id=$1 AND status <> 'encerrada'`, [req.empresa.id]);
        const [v] = await db.q(`SELECT count(*)::int AS n FROM eventos WHERE empresa_id=$1 AND status = 'preparado'`, [req.empresa.id]);
        if (p.n + v.n) throw new ErroApi(409, 'pendencia_trabalhista', 'Há folha ou evento do eSocial sem conclusão. Finalize antes de mudar o perfil.');
      }
      const nova = await db.tx(async (c) => {
        const [n] = await c.q('UPDATE empresas SET possui_empregado=$2 WHERE id=$1 RETURNING *', [req.empresa.id, d.possuiEmpregado]);
        if (d.possuiEmpregado) await iniciarTeste(c, req, hoje(app));
        await auditar(c, req, 'empresa.perfil', n.id, d);
        return n;
      });
      return empresaPublica(nova);
    });
    e.put('/esocial-origem', async (req) => {
      const { origem } = ler(z.object({ origem: z.enum(['simplificado', 'outro_sistema', 'nao_sei']) }), req.body);
      const [n] = await db.q('UPDATE empresas SET esocial_origem=$2 WHERE id=$1 RETURNING *', [req.empresa.id, origem]);
      await auditar(db, req, 'esocial.origem', null, { origem });
      return empresaPublica(n);
    });
    /**
     * O app abre com qualquer CNPJ, então dados fiscais só são liberados a quem prova ser o titular:
     * código no e-mail que consta na Receita (nunca o digitado no app) e, na consulta, CPF igual ao do CCMEI.
     */
    e.post('/integracao/codigo', { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } }, async (req) => {
      if (req.empresa.demo) throw new ErroApi(409, 'empresa_teste', 'Esta é uma empresa de teste e não existe na Receita.');
      if (!integra) throw new ErroApi(409, 'integracao_inativa', 'A integração direta ainda não está contratada neste ambiente. Use o portal oficial.');
      const { email } = await app.deps.consultarCnpj(decifrar<any>(req.empresa.dados, `empresa:${req.empresa.id}`).cnpj);
      if (!email) throw new ErroApi(409, 'sem_email_receita', 'A Receita não informa um e-mail para este CNPJ, e é por ele que confirmamos o titular. Atualize seus dados no Portal do Empreendedor e tente depois.');
      const codigo = await criarCodigo(db, req.usuario.id, app.deps.agora(), assuntoReceita(req));
      await app.deps.enviarEmail(email, 'Libere os dados da sua empresa no MEI Fácil', `Seu código é ${codigo}. Ele vale por 15 minutos.\nEle libera a consulta de pagamentos, débitos e declarações do seu CNPJ. Se não foi você, não passe este código a ninguém.`);
      await auditar(db, req, 'integracao.codigo');
      const [u, d] = email.split('@');
      return { email: `${u.slice(0, 2)}${'*'.repeat(Math.max(2, u.length - 2))}@${d}` };
    });
    e.put('/integracao', async (req) => {
      const { autorizar: sim, codigo } = ler(z.object({ autorizar: z.boolean(), codigo: Codigo.optional() }), req.body);
      if (sim && req.empresa.demo) throw new ErroApi(409, 'empresa_teste', 'Esta é uma empresa de teste e não existe na Receita.');
      if (sim && !integra) throw new ErroApi(409, 'integracao_inativa', 'A integração direta ainda não está contratada neste ambiente. Use o portal oficial.');
      if (sim) await gastarCodigo(db, await conferirCodigo(db, req.usuario.id, codigo ?? '', app.deps.agora(), assuntoReceita(req)));
      await autorizar(req, sim);
      return { autorizado: sim };
    });
    // Diz, operação por operação, o que é feito pelo app e o que depende do portal.
    e.get('/operacoes', async (req) => {
      const direta = Boolean(integra && req.empresa.integra_autorizado_em);
      const op = (nome: string, modo: 'direta' | 'portal' | 'preparada') => ({ nome, modo });
      return { integracaoDisponivel: Boolean(integra), autorizada: direta, operacoes: [
        op('Gerar DAS', direta ? 'direta' : 'portal'), op('Emitir CCMEI', direta ? 'direta' : 'portal'), op('Pagamentos, débitos, parcelamentos e situação fiscal', direta ? 'direta' : 'portal'), op('Declaração anual (DASN-SIMEI)', 'preparada'),
        op('Parcelamento e restituição', 'portal'), ...(req.empresa.possui_empregado ? [op('Admissão, férias, afastamento e desligamento', 'preparada' as const), op('Fechamento da folha', 'preparada' as const), op('Guia DAE', 'portal' as const)] : [])] };
    });
    e.get('/servicos', async (req) => servicosPara(req.empresa.possui_empregado));
    /** Atualiza a situação com os dados públicos e mostra o que difere do cadastro. Não troca o cadastro sozinho. */
    e.post('/consulta-publica', async (req) => {
      if (req.empresa.demo) throw new ErroApi(409, 'empresa_teste', 'Esta é uma empresa de teste e não existe na Receita.');
      const meu = decifrar<any>(req.empresa.dados, `empresa:${req.empresa.id}`), c = await app.deps.consultarCnpj(meu.cnpj);
      for (const x of situacoesDe(c)) await gravarSituacao(db, req.empresa.id, x.tipo, x.situacao, 'dados_abertos', x.observacao, app.deps.agora());
      await auditar(db, req, 'cnpj.consultado', null, { fonte: c.fonte });
      const igual = (a: string, b: string) => a.normalize('NFD').replace(/[\u0300-\u036f\W_]/g, '').toUpperCase() === b.normalize('NFD').replace(/[\u0300-\u036f\W_]/g, '').toUpperCase();
      const pares: [string, string, string][] = [['Nome empresarial', meu.nome, c.nome], ['Data de abertura', req.empresa.abertura, c.abertura], ['Atividade principal', meu.cnae, c.cnae], ['CEP', meu.endereco.cep, c.endereco.cep], ['Cidade', meu.endereco.cidade, c.endereco.cidade]];
      return { cadastro: c, diferencas: pares.filter(([, a, b]) => b && !igual(a, b)).map(([campo, noApp, naReceita]) => ({ campo, noApp, naReceita })) };
    });
    e.put('/situacao/:tipo', async (req) => {
      const { tipo } = ler(z.object({ empresaId: z.string(), tipo: z.enum(['cnpj', 'simei']) }), req.params);
      const d = ler(z.object({ situacao: z.enum(['regular', 'pendente']), observacao: txt(300).optional() }), req.body);
      await gravarSituacao(db, req.empresa.id, tipo, d.situacao, 'informada', d.observacao ?? null, app.deps.agora());
      await auditar(db, req, 'situacao.informada', tipo, d);
      return { ok: true };
    });

    e.get('/calendario', async (req) => calendario(await ctx(app, req)));
    e.get('/painel', async (req) => {
      await iniciar(sinc, req.empresa, HORAS_AUTO);
      const c = await ctx(app, req), [das, dasn, itens] = [await listarDas(c), await listarDasn(c), await calendario(c)];
      await gerarNotificacoes(db, req.usuario, req.empresa, itens, c.hoje);
      const sit = await db.q('SELECT tipo, situacao, origem, verificado_em, observacao FROM situacoes WHERE empresa_id=$1', [req.empresa.id]);
      const situacao = (tipo: string) => {
        const s = sit.find((x) => x.tipo === tipo);
        const velha = s && c.t && app.deps.agora().getTime() - new Date(s.verificado_em).getTime() > 90 * 86_400_000;
        return s ? { situacao: s.situacao, origem: s.origem, verificadoEm: s.verificado_em, observacao: s.observacao, cor: (s.situacao === 'pendente' ? 'vermelho' : velha ? 'amarelo' : 'verde') as Cor } : { situacao: 'nao_verificada', origem: null, verificadoEm: null, observacao: null, cor: 'neutro' as Cor };
      };
      const ano = +c.hoje.slice(0, 4), soma = { comercio: 0, servicos: 0 };
      for (const r of await db.q('SELECT competencia, dados FROM receitas WHERE empresa_id=$1 AND competencia LIKE $2', [req.empresa.id, `${ano}-%`])) {
        const v = decifrar<typeof soma>(r.dados, `receita:${req.empresa.id}:${r.competencia}`); soma.comercio += v.comercio; soma.servicos += v.servicos;
      }
      const abertos = itens.filter((i) => !i.concluido), vencidos = abertos.filter((i) => i.cor === 'vermelho');
      const pendentes = das.filter((d) => d.situacao === 'vencido'), cnpj = situacao('cnpj'), simei = situacao('simei');
      const rec = (await lerSincronia(db, req.empresa.id))?.dados, naReceita = Boolean(rec && (rec.dividaAtiva.length || rec.fiscal?.semPendencias === false));
      const semaforo: Cor = vencidos.length || naReceita || [cnpj, simei].some((x) => x.cor === 'vermelho') ? 'vermelho' : abertos.some((i) => i.cor === 'amarelo') ? 'amarelo' : 'verde';
      const [nl] = await db.q('SELECT count(*)::int AS n FROM notificacoes WHERE usuario_id=$1 AND lida_em IS NULL', [req.usuario.id]);
      return {
        hoje: c.hoje, semaforo, pendenciaReceita: naReceita, cnpj, simei, naoLidas: nl.n,
        proximoDas: [...das].reverse().find((d) => ['a_vencer', 'vence_em_breve'].includes(d.situacao)) ?? null,
        dasPendentes: { quantidade: pendentes.length, valor: R.r2(pendentes.reduce((s, d) => s + (d.valor ?? 0), 0)) },
        dasNaoVerificados: das.filter((d) => d.situacao === 'nao_verificado').length,
        dasn: dasn.find((d) => d.cor === 'vermelho') ?? dasn.find((d) => d.ano === ano - 1) ?? dasn[0] ?? null,
        receita: R.analisarReceita(c.t, ano, soma, req.empresa.abertura, req.empresa.caminhoneiro),
        vencidos, proximos: abertos.filter((i) => i.data >= c.hoje).slice(0, 6),
        trabalhista: req.empresa.possui_empregado ? await resumoTrabalhista(db, req.empresa.id, itens, c.hoje) : null,
      };
    });

    e.get('/documentos', async (req) => (await db.q('SELECT id,tipo,nome,mime,tamanho,oficial,criado_em FROM documentos WHERE empresa_id=$1 ORDER BY criado_em DESC', [req.empresa.id]))
      .map((d) => ({ ...d, tipoNome: TIPOS_DOCUMENTO[d.tipo as TipoDocumento].nome })));
    e.post('/documentos', async (req, res) => {
      const d = ler(z.object({ tipo: z.enum(Object.keys(TIPOS_DOCUMENTO) as [TipoDocumento]), nome: txt(200).min(1), base64: z.base64('Arquivo inválido.') }), req.body);
      const id = await salvarDocumento(db, req.empresa.id, d.tipo, d.nome, Buffer.from(d.base64, 'base64'));
      await auditar(db, req, 'documento.enviado', id, { tipo: d.tipo });
      return res.status(201).send({ id });
    });
    e.get('/documentos/:id', async (req) => {
      const { id } = ler(z.object({ id: z.uuid() }), req.params);
      const [d] = await db.q('SELECT * FROM documentos WHERE id=$1 AND empresa_id=$2', [id, req.empresa.id]);
      if (!d) throw naoEncontrado('Documento');
      await auditar(db, req, 'documento.aberto', id);
      return { nome: d.nome, mime: d.mime, base64: decifrarBytes(Buffer.from(d.conteudo), `documento:${id}`).toString('base64') };
    });
    e.delete('/documentos/:id', async (req) => {
      const { id } = ler(z.object({ id: z.uuid() }), req.params);
      const [uso] = await db.q(`SELECT 1 AS x FROM das WHERE comprovante_id=$1 AND confirmado_em IS NOT NULL UNION SELECT 1 FROM declaracoes WHERE documento_id=$1 UNION SELECT 1 FROM folhas WHERE dae_comprovante_id=$1 UNION SELECT 1 FROM eventos WHERE documento_id=$1`, [id]);
      if (uso) throw new ErroApi(409, 'documento_em_uso', 'Este documento comprova uma obrigação e não pode ser excluído.');
      const r = await db.q('DELETE FROM documentos WHERE id=$1 AND empresa_id=$2 RETURNING id', [id, req.empresa.id]);
      if (!r.length) throw naoEncontrado('Documento');
      await auditar(db, req, 'documento.excluido', id);
      return { ok: true };
    });
  }, { prefix: '/empresas/:empresaId' });
}

async function resumoTrabalhista(db: Consulta, empresaId: string, itens: Awaited<ReturnType<typeof calendario>>, h: string) {
  const atual = h.slice(0, 7), fechar = itens.find((i) => i.tipo === 'folha' && !i.concluido);
  const comp = fechar?.id.split(':')[1] ?? atual;
  const [f] = await db.q(`SELECT status FROM folhas WHERE empresa_id=$1 AND competencia=$2 AND tipo='mensal'`, [empresaId, comp]);
  const [n] = await db.q('SELECT count(*)::int AS n FROM empregados WHERE empresa_id=$1 AND (desligamento IS NULL OR desligamento >= $2)', [empresaId, h]);
  return { empregados: n.n, competencia: comp, folha: f?.status ?? 'nao_iniciada', folhaCor: fechar?.cor ?? 'verde',
    dae: itens.find((i) => i.tipo === 'dae' && !i.concluido) ?? null, ferias: itens.find((i) => i.tipo === 'ferias' && !i.concluido) ?? null, eventos: itens.filter((i) => i.tipo === 'evento' && !i.concluido).length };
}
