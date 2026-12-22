import type { FastifyInstance, FastifyRequest } from 'fastify';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { ErroApi, ler } from '../erros.ts';
import { conferirSenha, gerarHashSenha, indice, novoToken, sha256 } from '../seguranca.ts';
import { auditar } from '../contexto.ts';
import { VERSAO_TERMOS } from '../config.ts';
import type { Consulta } from '../db.ts';

export const Senha = z.string().min(10, 'A senha precisa ter pelo menos 10 caracteres.').max(128)
  .refine((s) => new Set(s).size >= 5, 'Escolha uma senha menos repetitiva.');
export const Email = z.email('Confira o e-mail digitado.').max(200).transform((e) => e.toLowerCase());
const Dispositivo = z.string().max(80).default('Aparelho não identificado');
/** Dias sem uso até a sessão vencer. Sem e-mail não há como entrar de novo, então o prazo é longo. */
export const diasSessao = (temEmail: boolean) => (temEmail ? 30 : 365);
const novoCodigo = () => String(randomInt(1_000_000)).padStart(6, '0');
/** Guarda um código de 6 números, válido por 15 minutos. O anterior deixa de valer. */
export async function criarCodigo(db: Consulta, usuarioId: string, agora: Date, assunto = '') {
  const codigo = novoCodigo();
  await db.q('UPDATE recuperacoes SET usado_em=now() WHERE usuario_id=$1 AND usado_em IS NULL', [usuarioId]);
  await db.q('INSERT INTO recuperacoes (usuario_id, codigo_hash, expira_em) VALUES ($1,$2,$3)', [usuarioId, indice(`${usuarioId}:${assunto}${codigo}`), new Date(agora.getTime() + 900_000)]);
  return codigo;
}
/** Confere o código, contando a tentativa. São no máximo cinco. Devolve o id do código, ainda sem gastar. */
export async function conferirCodigo(db: Consulta, usuarioId: string, codigo: string, agora: Date, assunto = '') {
  const [r] = await db.q('UPDATE recuperacoes SET tentativas = tentativas + 1 WHERE usuario_id=$1 AND usado_em IS NULL AND expira_em > $2 AND tentativas < 5 RETURNING *', [usuarioId, agora]);
  if (!r || r.codigo_hash !== indice(`${usuarioId}:${assunto}${codigo}`)) throw codigoInvalido();
  return r.id as string;
}
export async function gastarCodigo(c: Consulta, id: string) { if (!(await c.q('UPDATE recuperacoes SET usado_em=now() WHERE id=$1 AND usado_em IS NULL RETURNING id', [id])).length) throw codigoInvalido(); }
export const Codigo = z.string().regex(/^\d{6}$/, 'O código tem 6 números.');
const codigoInvalido = () => new ErroApi(400, 'codigo_invalido', 'Código inválido ou vencido. Peça um novo.');

export async function rotasAuth(app: FastifyInstance) {
  const { db, agora, enviarEmail } = app.deps;
  const limite = { config: { rateLimit: { max: 20, timeWindow: '15 minutes' } } };
  // Hash fixo para gastar o mesmo tempo quando o e-mail não existe.
  const hashFalso = await gerarHashSenha(novoToken());

  async function abrirSessao(c: Consulta, usuarioId: string, dispositivo: string, temEmail = true) {
    const token = novoToken(), expira = new Date(agora().getTime() + diasSessao(temEmail) * 86_400_000);
    await c.q('INSERT INTO sessoes (usuario_id, token_hash, dispositivo, expira_em, ultimo_uso) VALUES ($1,$2,$3,$4,$5)', [usuarioId, sha256(token), dispositivo, expira, agora()]);
    return { token, expiraEm: expira.toISOString() };
  }
  app.post('/cadastro', limite, async (req, res) => {
    const d = ler(z.object({ nome: z.string().trim().min(2, 'Informe seu nome.').max(120), email: Email, senha: Senha, dispositivo: Dispositivo,
      aceitaTermos: z.literal(true, 'Para criar a conta é preciso aceitar os termos e a política de privacidade.') }), req.body);
    const hash = await gerarHashSenha(d.senha);
    const s = await db.tx(async (c) => {
      const [u] = await c.q('INSERT INTO usuarios (nome, email, senha_hash) VALUES ($1,$2,$3) ON CONFLICT (email) DO NOTHING RETURNING id', [d.nome, d.email, hash]);
      if (!u) throw new ErroApi(409, 'email_em_uso', 'Já existe uma conta com este e-mail. Entre ou recupere a senha.');
      for (const doc of ['termos', 'privacidade']) await c.q('INSERT INTO consentimentos (usuario_id, documento, versao) VALUES ($1,$2,$3)', [u.id, doc, VERSAO_TERMOS]);
      await c.q('INSERT INTO assinaturas (usuario_id) VALUES ($1)', [u.id]);
      req.usuario = u;
      await auditar(c, req, 'conta.criada');
      return abrirSessao(c, u.id, d.dispositivo);
    });
    return res.status(201).send(s);
  });

  /** Entrada só com o CNPJ: cria uma conta sem e-mail e sem senha, que só este aparelho abre. */
  app.post('/sem-cadastro', limite, async (req, res) => {
    const d = ler(z.object({ dispositivo: Dispositivo, aceitaTermos: z.literal(true, 'Para continuar é preciso aceitar os termos e a política de privacidade.') }), req.body), h = agora().getTime();
    // Contas sem e-mail que ninguém mais consegue abrir, ou que nunca chegaram a ter empresa.
    await db.q(`DELETE FROM usuarios u WHERE u.email IS NULL AND ((u.criado_em < $1 AND NOT EXISTS (SELECT 1 FROM empresas e WHERE e.usuario_id=u.id)) OR (u.criado_em < $2 AND NOT EXISTS (SELECT 1 FROM sessoes s WHERE s.usuario_id=u.id AND s.expira_em > $2)))`, [new Date(h - 86_400_000), new Date(h - 30 * 86_400_000)]);
    const s = await db.tx(async (c) => {
      const [u] = await c.q(`INSERT INTO usuarios (nome, criado_em) VALUES ('', $1) RETURNING id`, [agora()]);
      for (const doc of ['termos', 'privacidade']) await c.q('INSERT INTO consentimentos (usuario_id, documento, versao) VALUES ($1,$2,$3)', [u.id, doc, VERSAO_TERMOS]);
      await c.q('INSERT INTO assinaturas (usuario_id) VALUES ($1)', [u.id]);
      req.usuario = u;
      await auditar(c, req, 'conta.criada');
      return abrirSessao(c, u.id, d.dispositivo, false);
    });
    return res.status(201).send(s);
  });
  /** Abre a conta em outro aparelho com o código enviado ao e-mail de recuperação. */
  app.post('/acesso', limite, async (req) => {
    const d = ler(z.object({ email: Email, codigo: Codigo, dispositivo: Dispositivo }), req.body);
    const [u] = await db.q('SELECT id FROM usuarios WHERE email=$1', [d.email]);
    if (!u) throw codigoInvalido();
    const id = await conferirCodigo(db, u.id, d.codigo, agora());
    return db.tx(async (c) => {
      await gastarCodigo(c, id);
      req.usuario = u;
      await auditar(c, req, 'acesso.recuperado', null, { dispositivo: d.dispositivo });
      return abrirSessao(c, u.id, d.dispositivo);
    });
  });

  app.post('/entrar', limite, async (req) => {
    const d = ler(z.object({ email: Email, senha: z.string().max(128), dispositivo: Dispositivo }), req.body);
    const [u] = await db.q('SELECT * FROM usuarios WHERE email=$1', [d.email]);
    const ok = await conferirSenha(d.senha, u?.senha_hash ?? hashFalso);
    if (u?.bloqueado_ate && new Date(u.bloqueado_ate) > agora()) throw new ErroApi(429, 'conta_bloqueada', 'Muitas tentativas erradas. Aguarde 15 minutos ou recupere a senha.');
    if (!u || !ok) {
      if (u) {
        await db.q(`UPDATE usuarios SET tentativas = CASE WHEN tentativas >= 4 THEN 0 ELSE tentativas + 1 END, bloqueado_ate = CASE WHEN tentativas >= 4 THEN $2::timestamptz ELSE NULL END WHERE id=$1`, [u.id, new Date(agora().getTime() + 900_000)]);
        req.usuario = u;
        await auditar(db, req, 'login.falhou');
      }
      throw new ErroApi(401, 'credenciais_invalidas', 'E-mail ou senha incorretos.');
    }
    await db.q('UPDATE usuarios SET tentativas=0, bloqueado_ate=NULL WHERE id=$1', [u.id]);
    req.usuario = u;
    await auditar(db, req, 'login.ok', null, { dispositivo: d.dispositivo });
    return abrirSessao(db, u.id, d.dispositivo);
  });

  app.post('/recuperar', limite, async (req) => {
    const { email } = ler(z.object({ email: Email }), req.body);
    const [u] = await db.q('SELECT id FROM usuarios WHERE email=$1', [email]);
    if (u) {
      const codigo = await criarCodigo(db, u.id, agora());
      // Sem await: o tempo de resposta não pode revelar se o e-mail existe.
      enviarEmail(email, 'Código para recuperar sua conta', `Seu código é ${codigo}. Ele vale por 15 minutos.\nSe não foi você, ignore esta mensagem.`).catch((e) => console.error('Falha ao enviar e-mail:', e.message));
    }
    return { mensagem: 'Se o e-mail estiver cadastrado, você receberá um código em instantes.' };
  });

  app.post('/redefinir', limite, async (req) => {
    const d = ler(z.object({ email: Email, codigo: Codigo, senha: Senha }), req.body);
    const [u] = await db.q('SELECT id FROM usuarios WHERE email=$1', [d.email]);
    if (!u) throw codigoInvalido();
    const id = await conferirCodigo(db, u.id, d.codigo, agora());
    const hash = await gerarHashSenha(d.senha);
    await db.tx(async (c) => {
      await gastarCodigo(c, id);
      await c.q('UPDATE usuarios SET senha_hash=$2, tentativas=0, bloqueado_ate=NULL WHERE id=$1', [u.id, hash]);
      await c.q('DELETE FROM sessoes WHERE usuario_id=$1', [u.id]);
      (req as FastifyRequest).usuario = { id: u.id };
      await auditar(c, req, 'senha.redefinida');
    });
    return { mensagem: 'Senha alterada. Entre com a nova senha.' };
  });
}
