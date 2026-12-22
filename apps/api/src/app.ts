import Fastify from 'fastify';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { TabelaAusente } from '@meifacil/regras';
import { config, producao } from './config.ts';
import { ErroApi } from './erros.ts';
import { sha256 } from './seguranca.ts';
import { type Deps } from './contexto.ts';
import { diasSessao, rotasAuth } from './rotas/auth.ts';
import { rotasConta } from './rotas/conta.ts';
import { rotasEmpresa } from './rotas/empresa.ts';
import { rotasSimei } from './rotas/simei.ts';
import { rotasTrabalhista } from './rotas/trabalhista.ts';
import { rotasAdmin } from './rotas/admin.ts';

export async function criarApp(deps: Deps, opcoes: { log?: boolean; limite?: number } = {}) {
  const app = Fastify({
    bodyLimit: 7_500_000, trustProxy: producao ? (_ip: string, salto: number) => salto === 0 : false,
    // Corpo, parâmetros e token nunca vão para o log.
    logger: opcoes.log ? { level: 'info', redact: ['req.headers.authorization'], serializers: { req: (r) => ({ method: r.method, url: r.url.split('?')[0].replace(/(\/cnpj\/)[^/]+/, '$1[oculto]') }) } } : false,
  });
  app.decorate('deps', deps);
  await app.register(helmet);
  await app.register(cors, { origin: config.origensCors, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] });
  await app.register(rateLimit, { max: opcoes.limite ?? 300, timeWindow: '1 minute',
    errorResponseBuilder: () => new ErroApi(429, 'muitas_tentativas', 'Muitas tentativas. Aguarde um pouco e tente de novo.') });

  app.setErrorHandler((e: any, _req, res) => {
    if (e instanceof ErroApi) return res.status(e.status).send({ erro: e.codigo, mensagem: e.message, detalhes: e.detalhes });
    if (e instanceof TabelaAusente) return res.status(422).send({ erro: 'tabela_ausente', mensagem: e.message });
    if (e.statusCode && e.statusCode < 500) return res.status(e.statusCode).send({ erro: 'requisicao_invalida', mensagem: e.statusCode === 413 ? 'Arquivo muito grande. O limite é 5 MB.' : 'Requisição inválida.' });
    app.log.error({ nome: e.name, mensagem: e.message, pilha: e.stack });
    if (!opcoes.log) console.error(e);
    return res.status(500).send({ erro: 'erro_interno', mensagem: 'Algo deu errado do nosso lado. Tente de novo em instantes.' });
  });
  app.setNotFoundHandler((_r, res) => res.status(404).send({ erro: 'nao_encontrado', mensagem: 'Endereço não encontrado.' }));

  app.get('/saude', async () => { await deps.db.q('SELECT 1'); return { ok: true }; });
  await app.register(rotasAuth, { prefix: '/v1/auth' });
  await app.register(rotasAdmin, { prefix: '/v1/admin' });
  await app.register(async (priv) => {
    priv.addHook('onRequest', async (req) => {
      const token = req.headers.authorization?.replace(/^Bearer /, '');
      const [s] = token ? await deps.db.q('SELECT id, usuario_id, expira_em, ultimo_uso FROM sessoes WHERE token_hash=$1', [sha256(token)]) : [];
      if (!s || new Date(s.expira_em) < deps.agora()) throw new ErroApi(401, 'sessao_expirada', 'Entre de novo para continuar.');
      [req.usuario] = await deps.db.q('SELECT id, nome, email, senha_hash, demo, lembretes, push_ativo, criado_em FROM usuarios WHERE id=$1', [s.usuario_id]);
      req.sessaoId = s.id;
      // Quem usa o app não é desconectado: cada uso renova o prazo da sessão.
      const h = deps.agora();
      if (h.getTime() - new Date(s.ultimo_uso).getTime() > 300_000) await deps.db.q('UPDATE sessoes SET ultimo_uso=$2, expira_em=$3 WHERE id=$1', [s.id, h, new Date(h.getTime() + diasSessao(Boolean(req.usuario.email)) * 86_400_000)]);
    });
    await priv.register(rotasConta);
    await priv.register(rotasEmpresa);
    await priv.register(rotasSimei, { prefix: '/empresas/:empresaId/simei' });
    await priv.register(rotasTrabalhista, { prefix: '/empresas/:empresaId/trabalhista' });
  }, { prefix: '/v1' });
  return app;
}
