import type { FastifyInstance, FastifyRequest } from 'fastify';
import { hojeBrasil } from '@meifacil/regras';
import { type Banco, type Consulta, type Linha, carregarTabelas } from './db.ts';
import { ErroApi, naoEncontrado } from './erros.ts';
import { decifrar } from './seguranca.ts';
import type { Ctx } from './obrigacoes.ts';
import { config } from './config.ts';

export interface Deps { integra?: IntegraContador | null; consultarCnpj: ConsultaCnpj; db: Banco; agora: () => Date; enviarEmail: (para: string, assunto: string, texto: string) => Promise<void> }
import type { IntegraContador } from './integra.ts';
import type { ConsultaCnpj } from './cnpj.ts';
declare module 'fastify' {
  interface FastifyRequest { usuario: Linha; sessaoId: string; empresa: Linha }
  interface FastifyInstance { deps: Deps }
}
export const hoje = (app: FastifyInstance) => hojeBrasil(app.deps.agora());
export const ctx = async (app: FastifyInstance, req: FastifyRequest, db: Consulta = app.deps.db): Promise<Ctx> =>
  ({ db, hoje: hoje(app), t: await carregarTabelas(db), empresa: req.empresa });

export async function auditar(db: Consulta, req: FastifyRequest, acao: string, entidadeId: string | null = null, detalhe: object = {}) {
  await db.q('INSERT INTO auditoria (usuario_id, empresa_id, acao, entidade_id, detalhe, ip) VALUES ($1,$2,$3,$4,$5::jsonb,$6)',
    [req.usuario?.id ?? null, req.empresa?.id ?? null, acao, entidadeId, JSON.stringify(detalhe), req.ip]);
}
/** Empresas de outra pessoa respondem 404, sem revelar que existem. */
export async function carregarEmpresa(app: FastifyInstance, req: FastifyRequest) {
  const { empresaId } = req.params as { empresaId: string };
  if (!/^[0-9a-f-]{36}$/i.test(empresaId)) throw naoEncontrado('Empresa');
  const [e] = await app.deps.db.q('SELECT * FROM empresas WHERE id=$1 AND usuario_id=$2', [empresaId, req.usuario.id]);
  if (!e) throw naoEncontrado('Empresa');
  req.empresa = e;
}
export async function exigirEmpregado(app: FastifyInstance, req: FastifyRequest) {
  if (!req.empresa.possui_empregado) throw new ErroApi(403, 'perfil_sem_empregado', 'Esta área só existe para MEI com empregado. Altere o perfil em Configurações se você contratou alguém.');
  // Consulta nunca é bloqueada: documentos e dados já gerados ficam sempre acessíveis.
  if (config.cobrancaAtiva && req.method !== 'GET') {
    const [a] = await app.deps.db.q('SELECT * FROM assinaturas WHERE usuario_id=$1', [req.usuario.id]);
    const h = hoje(app), ok = a?.plano === 'empregado' && ((a.status === 'teste' && a.teste_ate >= h) || (a.status === 'ativa' && a.valida_ate >= h));
    if (!ok) throw new ErroApi(402, 'assinatura_necessaria', 'O período de teste terminou. Você continua vendo tudo o que já registrou; para novos lançamentos, ative o plano.');
  }
}
export async function documentoDaEmpresa(db: Consulta, empresaId: string, id: string | null | undefined, oficial = false) {
  if (!id) return null;
  const [d] = await db.q('SELECT id, tipo, oficial FROM documentos WHERE id=$1 AND empresa_id=$2', [id, empresaId]);
  if (!d) throw naoEncontrado('Documento');
  if (oficial && !d.oficial) throw new ErroApi(422, 'documento_nao_oficial', 'Para confirmar, anexe um documento emitido pelo portal oficial (extrato ou recibo). O comprovante do banco serve apenas como pagamento informado.');
  return d;
}
export const empresaPublica = (e: Linha) => ({ id: e.id, ...decifrar<any>(e.dados, `empresa:${e.id}`), abertura: e.abertura, opcaoSimei: e.opcao_simei, atividade: e.atividade,
  caminhoneiro: e.caminhoneiro, possuiEmpregado: e.possui_empregado, esocialOrigem: e.esocial_origem, integraAutorizado: Boolean(e.integra_autorizado_em), demo: e.demo });

export const gravarSituacao = (db: Consulta, empresaId: string, tipo: string, situacao: string, origem: 'informada' | 'dados_abertos' | 'integracao', observacao: string | null, em: Date) =>
  db.q(`INSERT INTO situacoes (empresa_id,tipo,situacao,origem,observacao,verificado_em) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (empresa_id,tipo) DO UPDATE SET situacao=EXCLUDED.situacao, origem=EXCLUDED.origem, observacao=EXCLUDED.observacao, verificado_em=EXCLUDED.verificado_em`,
    [empresaId, tipo, situacao, origem, observacao, em]);
