import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { lerSincronia } from '../sincronizacao.ts';
import { ErroApi, ler } from '../erros.ts';
import { cifrar, conferirSenha, decifrar, gerarHashSenha } from '../seguranca.ts';
import { auditar, empresaPublica, hoje } from '../contexto.ts';
import { config, VERSAO_TERMOS } from '../config.ts';
import { Codigo, conferirCodigo, criarCodigo, Email, gastarCodigo, Senha } from './auth.ts';
import { responder } from '../assistente.ts';

export async function rotasConta(app: FastifyInstance) {
  const { db } = app.deps;
  const consentiu = async (u: string, doc: string) => Boolean((await db.q('SELECT 1 AS x FROM consentimentos WHERE usuario_id=$1 AND documento=$2 AND versao=$3 AND revogado_em IS NULL', [u, doc, VERSAO_TERMOS])).length);
  /** Conta sem senha é protegida pelo bloqueio do aparelho, conferido no app. */
  async function exigirSenha(req: any, senha: string) {
    if (!req.usuario.senha_hash) return;
    if (!(await conferirSenha(senha, req.usuario.senha_hash))) { await auditar(db, req, 'senha.confirmacao_falhou'); throw new ErroApi(403, 'senha_incorreta', 'Senha incorreta.'); }
  }
  const sensivel = { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } };

  app.get('/eu', async (req) => {
    const [a] = await db.q('SELECT plano, ciclo, status, teste_ate, valida_ate FROM assinaturas WHERE usuario_id=$1', [req.usuario.id]);
    return { id: req.usuario.id, nome: req.usuario.nome, email: req.usuario.email, temSenha: Boolean(req.usuario.senha_hash), demo: req.usuario.demo, lembretes: req.usuario.lembretes, pushAtivo: req.usuario.push_ativo,
      assinatura: { ...a, cobrancaAtiva: config.cobrancaAtiva }, consentimentoIa: await consentiu(req.usuario.id, 'assistente_ia'), iaAtiva: config.iaAtiva };
  });
  app.patch('/eu', async (req) => {
    const d = ler(z.object({ nome: z.string().trim().min(2).max(120).optional(), lembretes: z.array(z.union([z.literal(1), z.literal(3), z.literal(5), z.literal(10)])).max(4).optional(), pushAtivo: z.boolean().optional() }), req.body);
    await db.q('UPDATE usuarios SET nome=COALESCE($2,nome), lembretes=COALESCE($3::int[],lembretes), push_ativo=COALESCE($4,push_ativo) WHERE id=$1', [req.usuario.id, d.nome ?? null, d.lembretes ?? null, d.pushAtivo ?? null]);
    return { ok: true };
  });
  /** E-mail de recuperação: só vale depois que a pessoa prova que recebe mensagens nele. */
  app.post('/eu/email', sensivel, async (req) => {
    const d = ler(z.object({ email: Email, senha: z.string().default('') }), req.body);
    await exigirSenha(req, d.senha);
    const codigo = await criarCodigo(db, req.usuario.id, app.deps.agora(), `${d.email}:`);
    await app.deps.enviarEmail(d.email, 'Confirme seu e-mail no MEI Fácil', `Seu código é ${codigo}. Ele vale por 15 minutos.\nSe não foi você, ignore esta mensagem.`);
    return { ok: true };
  });
  app.post('/eu/email/confirmar', sensivel, async (req) => {
    const d = ler(z.object({ email: Email, codigo: Codigo }), req.body), id = await conferirCodigo(db, req.usuario.id, d.codigo, app.deps.agora(), `${d.email}:`);
    // O aviso de e-mail repetido só aparece para quem já provou ser dono dele.
    if ((await db.q('SELECT 1 AS x FROM usuarios WHERE email=$1 AND id<>$2', [d.email, req.usuario.id])).length) throw new ErroApi(409, 'email_em_uso', 'Este e-mail já recupera outra conta do MEI Fácil. Use outro.');
    await db.tx(async (c) => { await gastarCodigo(c, id); await c.q('UPDATE usuarios SET email=$2 WHERE id=$1', [req.usuario.id, d.email]); await auditar(c, req, 'email.confirmado'); });
    return { ok: true };
  });
  app.post('/eu/senha', sensivel, async (req) => {
    const d = ler(z.object({ atual: z.string(), nova: Senha }), req.body);
    if (!req.usuario.senha_hash) throw new ErroApi(409, 'conta_sem_senha', 'Esta conta não usa senha.');
    await exigirSenha(req, d.atual);
    await db.q('UPDATE usuarios SET senha_hash=$2 WHERE id=$1', [req.usuario.id, await gerarHashSenha(d.nova)]);
    await db.q('DELETE FROM sessoes WHERE usuario_id=$1 AND id<>$2', [req.usuario.id, req.sessaoId]);
    await auditar(db, req, 'senha.alterada');
    return { ok: true };
  });
  app.get('/eu/sessoes', async (req) => (await db.q('SELECT id, dispositivo, criado_em, ultimo_uso FROM sessoes WHERE usuario_id=$1 AND expira_em > now() ORDER BY ultimo_uso DESC', [req.usuario.id])).map((s) => ({ ...s, atual: s.id === req.sessaoId })));
  app.delete('/eu/sessoes/:id', async (req) => {
    const p = z.object({ id: z.union([z.uuid(), z.literal('atual'), z.literal('outras')]) }), { id } = ler(p, req.params);
    if (!req.usuario.email && (id === 'atual' || id === req.sessaoId) && (await db.q('SELECT 1 AS x FROM empresas WHERE usuario_id=$1', [req.usuario.id])).length) throw new ErroApi(409, 'sem_recuperacao', 'Sem um e-mail de recuperação, sair faria você perder os dados. Cadastre o e-mail ou exclua os dados.');
    if (id === 'outras') await db.q('DELETE FROM sessoes WHERE usuario_id=$1 AND id<>$2', [req.usuario.id, req.sessaoId]);
    else await db.q('DELETE FROM sessoes WHERE usuario_id=$1 AND id=$2', [req.usuario.id, id === 'atual' ? req.sessaoId : id]);
    await auditar(db, req, 'sessao.encerrada', id);
    return { ok: true };
  });
  app.get('/eu/atividades', (req) => db.q('SELECT acao, entidade_id, criado_em FROM auditoria WHERE usuario_id=$1 ORDER BY id DESC LIMIT 100', [req.usuario.id]));
  app.put('/eu/consentimentos/assistente', async (req) => {
    const { aceito } = ler(z.object({ aceito: z.boolean() }), req.body);
    await db.q(`UPDATE consentimentos SET revogado_em=now() WHERE usuario_id=$1 AND documento='assistente_ia' AND revogado_em IS NULL`, [req.usuario.id]);
    if (aceito) await db.q(`INSERT INTO consentimentos (usuario_id,documento,versao) VALUES ($1,'assistente_ia',$2)`, [req.usuario.id, VERSAO_TERMOS]);
    await auditar(db, req, 'consentimento.assistente', null, { aceito });
    return { ok: true };
  });
  /** Portabilidade (LGPD, art. 18): tudo o que existe sobre a conta, já decifrado. */
  app.post('/eu/exportar', sensivel, async (req) => {
    const { senha } = ler(z.object({ senha: z.string().default('') }), req.body), u = req.usuario.id;
    await exigirSenha(req, senha);
    const empresas = [];
    for (const e of await db.q('SELECT * FROM empresas WHERE usuario_id=$1', [u])) {
      const cif = async (tabela: string, ctx: string) => (await db.q(`SELECT * FROM ${tabela} WHERE empresa_id=$1`, [e.id])).map(({ dados, cpf_hash: _h, ...r }) => ({ ...r, dados: decifrar(dados, `${ctx}:${r.id}`) }));
      empresas.push({ ...empresaPublica(e), das: await db.q('SELECT * FROM das WHERE empresa_id=$1', [e.id]), receitas: (await db.q('SELECT * FROM receitas WHERE empresa_id=$1', [e.id])).map((r) => ({ competencia: r.competencia, ...decifrar<any>(r.dados, `receita:${e.id}:${r.competencia}`) })),
        declaracoes: await cif('declaracoes', 'declaracao'), restituicoes: await db.q('SELECT * FROM restituicoes WHERE empresa_id=$1', [e.id]), parcelamentos: await db.q('SELECT m.descricao, m.protocolo, p.* FROM parcelamentos m JOIN parcelas p ON p.parcelamento_id=m.id WHERE m.empresa_id=$1', [e.id]),
        empregados: await cif('empregados', 'empregado'), folhas: await cif('folhas', 'folha'), ferias: await cif('ferias', 'ferias'), afastamentos: await cif('afastamentos', 'afastamento'), desligamentos: await cif('desligamentos', 'desligamento'),
        receitaFederal: (await lerSincronia(db, e.id))?.dados ?? null, eventos: await db.q('SELECT * FROM eventos WHERE empresa_id=$1', [e.id]), documentos: await db.q('SELECT id,tipo,nome,mime,tamanho,criado_em FROM documentos WHERE empresa_id=$1', [e.id]) });
    }
    await auditar(db, req, 'dados.exportados');
    return { geradoEm: app.deps.agora(), usuario: { nome: req.usuario.nome, email: req.usuario.email, criadoEm: req.usuario.criado_em }, empresas, consentimentos: await db.q('SELECT documento, versao, aceito_em, revogado_em FROM consentimentos WHERE usuario_id=$1', [u]),
      conversas: (await db.q('SELECT * FROM mensagens WHERE usuario_id=$1 ORDER BY criado_em', [u])).map((m) => ({ papel: m.papel, em: m.criado_em, ...decifrar<any>(m.conteudo, `mensagem:${m.id}`) })) };
  });
  app.post('/eu/excluir', sensivel, async (req) => {
    const d = ler(z.object({ senha: z.string().default(''), confirmacao: z.literal('EXCLUIR', 'Digite EXCLUIR para confirmar.') }), req.body);
    await exigirSenha(req, d.senha);
    // A auditoria sobrevive sem identificação (usuario_id e empresa_id viram NULL); IP e detalhes são apagados.
    await db.tx(async (c) => { await c.q(`UPDATE auditoria SET ip=NULL, detalhe=NULL, entidade_id=NULL WHERE usuario_id=$1`, [req.usuario.id]); await c.q('DELETE FROM usuarios WHERE id=$1', [req.usuario.id]); await c.q(`INSERT INTO auditoria (acao) VALUES ('conta.excluida')`); });
    return { ok: true };
  });

  app.get('/notificacoes', (req) => db.q('SELECT id, empresa_id, titulo, corpo, cor, rota, criado_em, lida_em FROM notificacoes WHERE usuario_id=$1 ORDER BY criado_em DESC, id LIMIT 100', [req.usuario.id]));
  app.post('/notificacoes/lidas', async (req) => {
    const { ids } = ler(z.object({ ids: z.array(z.uuid()).max(100).optional() }), req.body);
    await db.q('UPDATE notificacoes SET lida_em=now() WHERE usuario_id=$1 AND lida_em IS NULL AND ($2::uuid[] IS NULL OR id = ANY($2::uuid[]))', [req.usuario.id, ids ?? null]);
    return { ok: true };
  });
  app.post('/push', async (req) => {
    const { token } = ler(z.object({ token: z.string().regex(/^Expo(nent)?PushToken\[.+\]$/, 'Token inválido.') }), req.body);
    await db.q('INSERT INTO push_tokens (token,usuario_id) VALUES ($1,$2) ON CONFLICT (token) DO UPDATE SET usuario_id=EXCLUDED.usuario_id', [token, req.usuario.id]);
    return { ok: true };
  });
  app.delete('/push', async (req) => { await db.q('DELETE FROM push_tokens WHERE usuario_id=$1', [req.usuario.id]); return { ok: true }; });

  app.get('/assistente', async (req) => (await db.q('SELECT * FROM mensagens WHERE usuario_id=$1 ORDER BY criado_em DESC LIMIT 40', [req.usuario.id])).reverse().map((m) => ({ id: m.id, papel: m.papel, ...decifrar<any>(m.conteudo, `mensagem:${m.id}`) })));
  app.post('/assistente', { config: { rateLimit: { max: 20, timeWindow: '10 minutes' } } }, async (req) => {
    const { pergunta } = ler(z.object({ pergunta: z.string().trim().min(3, 'Escreva sua pergunta.').max(600, 'Resuma a pergunta em até 600 letras.') }), req.body);
    if (config.iaAtiva && !(await consentiu(req.usuario.id, 'assistente_ia'))) throw new ErroApi(403, 'consentimento_necessario', 'Para usar o assistente com IA, autorize o envio da pergunta ao provedor.');
    const ant = (await db.q('SELECT * FROM mensagens WHERE usuario_id=$1 ORDER BY criado_em DESC LIMIT 6', [req.usuario.id])).reverse().map((m) => ({ papel: m.papel, texto: decifrar<any>(m.conteudo, `mensagem:${m.id}`).texto }));
    const r = await responder(pergunta, ant), base = app.deps.agora().getTime(), id = randomUUID();
    for (const [mid, papel, conteudo, t] of [[randomUUID(), 'usuario', { texto: pergunta }, base], [id, 'assistente', r, base + 1]] as const)
      await db.q('INSERT INTO mensagens (id,usuario_id,papel,conteudo,criado_em) VALUES ($1,$2,$3,$4,$5)', [mid, req.usuario.id, papel, cifrar(conteudo, `mensagem:${mid}`), new Date(t)]);
    return { id, papel: 'assistente', ...r };
  });
  app.delete('/assistente', async (req) => { await db.q('DELETE FROM mensagens WHERE usuario_id=$1', [req.usuario.id]); return { ok: true }; });

  app.get('/planos', async () => ({ cobrancaAtiva: config.cobrancaAtiva, diasTeste: config.diasTeste, hoje: hoje(app), planos: [
    { id: 'gratuito', nome: 'MEI sem empregado', descricao: 'DAS, declaração anual, pendências, calendário e assistente.' }, { id: 'empregado', nome: 'MEI com empregado', descricao: 'Tudo do gratuito, mais admissão, folha, férias, afastamentos, desligamento e DAE.' }] }));
}
