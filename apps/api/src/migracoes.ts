/** Migrações em ordem. Nunca edite uma já publicada: acrescente outra ao final. */
export const MIGRACOES: string[] = [`
CREATE TABLE usuarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nome text NOT NULL, email text NOT NULL UNIQUE, senha_hash text NOT NULL,
  tentativas int NOT NULL DEFAULT 0, bloqueado_ate timestamptz, demo boolean NOT NULL DEFAULT false,
  lembretes int[] NOT NULL DEFAULT '{1,3,5,10}', push_ativo boolean NOT NULL DEFAULT true, criado_em timestamptz NOT NULL DEFAULT now());
CREATE TABLE sessoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), usuario_id uuid NOT NULL REFERENCES usuarios ON DELETE CASCADE, token_hash text NOT NULL UNIQUE,
  dispositivo text NOT NULL, criado_em timestamptz NOT NULL DEFAULT now(), ultimo_uso timestamptz NOT NULL DEFAULT now(), expira_em timestamptz NOT NULL);
CREATE TABLE recuperacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), usuario_id uuid NOT NULL REFERENCES usuarios ON DELETE CASCADE, codigo_hash text NOT NULL,
  expira_em timestamptz NOT NULL, tentativas int NOT NULL DEFAULT 0, usado_em timestamptz);
CREATE TABLE consentimentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), usuario_id uuid NOT NULL REFERENCES usuarios ON DELETE CASCADE, documento text NOT NULL,
  versao text NOT NULL, aceito_em timestamptz NOT NULL DEFAULT now(), revogado_em timestamptz);
CREATE TABLE assinaturas (
  usuario_id uuid PRIMARY KEY REFERENCES usuarios ON DELETE CASCADE, plano text NOT NULL DEFAULT 'gratuito' CHECK (plano IN ('gratuito','empregado')),
  ciclo text CHECK (ciclo IN ('mensal','anual')), status text NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa','teste','encerrada')),
  teste_ate date, valida_ate date);
CREATE TABLE empresas (
  id uuid PRIMARY KEY, usuario_id uuid NOT NULL REFERENCES usuarios ON DELETE CASCADE, cnpj_hash text NOT NULL, dados text NOT NULL,
  abertura date NOT NULL, opcao_simei date NOT NULL, atividade text NOT NULL CHECK (atividade IN ('comercio_industria','servicos','comercio_e_servicos')),
  caminhoneiro boolean NOT NULL DEFAULT false, possui_empregado boolean NOT NULL, esocial_origem text NOT NULL DEFAULT 'nao_sei'
  CHECK (esocial_origem IN ('simplificado','outro_sistema','nao_sei')), integra_autorizado_em timestamptz, demo boolean NOT NULL DEFAULT false,
  criado_em timestamptz NOT NULL DEFAULT now(), UNIQUE (usuario_id, cnpj_hash));
CREATE TABLE documentos (
  id uuid PRIMARY KEY, empresa_id uuid NOT NULL REFERENCES empresas ON DELETE CASCADE, tipo text NOT NULL, nome text NOT NULL, mime text NOT NULL,
  tamanho int NOT NULL, sha256 text NOT NULL, conteudo bytea NOT NULL, oficial boolean NOT NULL DEFAULT false, criado_em timestamptz NOT NULL DEFAULT now());
CREATE INDEX ON documentos (empresa_id, criado_em DESC);
CREATE TABLE situacoes (
  empresa_id uuid NOT NULL REFERENCES empresas ON DELETE CASCADE, tipo text NOT NULL CHECK (tipo IN ('cnpj','simei')),
  situacao text NOT NULL CHECK (situacao IN ('regular','pendente')), origem text NOT NULL, observacao text, verificado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, tipo));
CREATE TABLE das (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), empresa_id uuid NOT NULL REFERENCES empresas ON DELETE CASCADE, competencia text NOT NULL,
  guia_em timestamptz, valor_guia numeric(12,2), em_aberto_em timestamptz, pago_informado_em date, valor_pago numeric(12,2),
  confirmado_em timestamptz, confirmacao_origem text CHECK (confirmacao_origem IN ('integracao','documento_oficial')),
  guia_documento_id uuid REFERENCES documentos ON DELETE SET NULL, comprovante_id uuid REFERENCES documentos ON DELETE SET NULL,
  UNIQUE (empresa_id, competencia));
CREATE TABLE receitas (empresa_id uuid NOT NULL REFERENCES empresas ON DELETE CASCADE, competencia text NOT NULL, dados text NOT NULL, PRIMARY KEY (empresa_id, competencia));
CREATE TABLE declaracoes (
  id uuid PRIMARY KEY, empresa_id uuid NOT NULL REFERENCES empresas ON DELETE CASCADE, ano int NOT NULL, dados text NOT NULL,
  status text NOT NULL CHECK (status IN ('preparada','entrega_informada','confirmada')), autorizada_em timestamptz, recibo text, entregue_em date,
  documento_id uuid REFERENCES documentos ON DELETE SET NULL, UNIQUE (empresa_id, ano));
CREATE TABLE parcelamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), empresa_id uuid NOT NULL REFERENCES empresas ON DELETE CASCADE, descricao text NOT NULL, protocolo text, criado_em timestamptz NOT NULL DEFAULT now());
CREATE TABLE parcelas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), parcelamento_id uuid NOT NULL REFERENCES parcelamentos ON DELETE CASCADE, numero int NOT NULL,
  vencimento date NOT NULL, valor numeric(12,2) NOT NULL, pago_informado_em date, UNIQUE (parcelamento_id, numero));
CREATE TABLE restituicoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), empresa_id uuid NOT NULL REFERENCES empresas ON DELETE CASCADE, competencia text NOT NULL, valor numeric(12,2) NOT NULL,
  motivo text NOT NULL, protocolo text, status text NOT NULL DEFAULT 'preparada' CHECK (status IN ('preparada','solicitada','deferida','indeferida','paga')),
  resultado text, criado_em timestamptz NOT NULL DEFAULT now(), atualizado_em timestamptz NOT NULL DEFAULT now());
CREATE TABLE empregados (
  id uuid PRIMARY KEY, empresa_id uuid NOT NULL REFERENCES empresas ON DELETE CASCADE, cpf_hash text NOT NULL, dados text NOT NULL,
  admissao date NOT NULL, desligamento date, criado_em timestamptz NOT NULL DEFAULT now());
CREATE INDEX ON empregados (empresa_id);
CREATE TABLE ferias (
  id uuid PRIMARY KEY, empresa_id uuid NOT NULL REFERENCES empresas ON DELETE CASCADE, empregado_id uuid NOT NULL REFERENCES empregados ON DELETE CASCADE,
  periodo_inicio date NOT NULL, inicio date NOT NULL, dias int NOT NULL, abono_dias int NOT NULL, dados text NOT NULL, criado_em timestamptz NOT NULL DEFAULT now());
CREATE TABLE afastamentos (
  id uuid PRIMARY KEY, empresa_id uuid NOT NULL REFERENCES empresas ON DELETE CASCADE, empregado_id uuid NOT NULL REFERENCES empregados ON DELETE CASCADE,
  dados text NOT NULL, inicio date NOT NULL, previsao date, fim date, criado_em timestamptz NOT NULL DEFAULT now());
CREATE TABLE desligamentos (
  id uuid PRIMARY KEY, empresa_id uuid NOT NULL REFERENCES empresas ON DELETE CASCADE, empregado_id uuid NOT NULL UNIQUE REFERENCES empregados ON DELETE CASCADE,
  data date NOT NULL, dados text NOT NULL, criado_em timestamptz NOT NULL DEFAULT now());
CREATE TABLE folhas (
  id uuid PRIMARY KEY, empresa_id uuid NOT NULL REFERENCES empresas ON DELETE CASCADE, competencia text NOT NULL, tipo text NOT NULL CHECK (tipo IN ('mensal','decimo')),
  status text NOT NULL CHECK (status IN ('rascunho','confirmada','encerrada')), dados text NOT NULL, confirmada_em timestamptz, encerrada_em date, recibo text,
  valor_dae numeric(12,2), vencimento_dae date, dae_valor_oficial numeric(12,2), dae_guia_em timestamptz, dae_documento_id uuid REFERENCES documentos ON DELETE SET NULL,
  dae_pago_informado_em date, dae_confirmado_em timestamptz, dae_comprovante_id uuid REFERENCES documentos ON DELETE SET NULL,
  UNIQUE (empresa_id, competencia, tipo));
CREATE TABLE eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), empresa_id uuid NOT NULL REFERENCES empresas ON DELETE CASCADE, empregado_id uuid NOT NULL REFERENCES empregados ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('admissao','ferias','afastamento','retorno','desligamento')), referencia_id uuid NOT NULL, data date NOT NULL, prazo date,
  status text NOT NULL DEFAULT 'preparado' CHECK (status IN ('preparado','registrado')), recibo text, registrado_em date,
  documento_id uuid REFERENCES documentos ON DELETE SET NULL, criado_em timestamptz NOT NULL DEFAULT now(), UNIQUE (tipo, referencia_id));
CREATE TABLE notificacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), usuario_id uuid NOT NULL REFERENCES usuarios ON DELETE CASCADE, empresa_id uuid REFERENCES empresas ON DELETE CASCADE,
  chave text NOT NULL, titulo text NOT NULL, corpo text NOT NULL, cor text NOT NULL, rota text, criado_em timestamptz NOT NULL DEFAULT now(), lida_em timestamptz, push_em timestamptz,
  UNIQUE (usuario_id, chave));
CREATE TABLE push_tokens (token text PRIMARY KEY, usuario_id uuid NOT NULL REFERENCES usuarios ON DELETE CASCADE);
CREATE TABLE mensagens (
  id uuid PRIMARY KEY, usuario_id uuid NOT NULL REFERENCES usuarios ON DELETE CASCADE, papel text NOT NULL CHECK (papel IN ('usuario','assistente')), conteudo text NOT NULL, criado_em timestamptz NOT NULL DEFAULT now());
CREATE TABLE auditoria (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, usuario_id uuid REFERENCES usuarios ON DELETE SET NULL, empresa_id uuid REFERENCES empresas ON DELETE SET NULL,
  acao text NOT NULL, entidade_id text, detalhe jsonb, ip text, criado_em timestamptz NOT NULL DEFAULT now());
CREATE INDEX ON auditoria (usuario_id, id DESC);
CREATE TABLE tabelas_legais (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, nome text NOT NULL, inicio text NOT NULL, fim text, fonte text NOT NULL, url text NOT NULL, dados jsonb NOT NULL,
  atualizado_em timestamptz NOT NULL DEFAULT now(), UNIQUE (nome, inicio));
CREATE TABLE prorrogacoes (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, obrigacao text NOT NULL CHECK (obrigacao IN ('das','dae','dasn')), competencia text NOT NULL, vencimento date NOT NULL,
  uf text, municipio text, fonte text NOT NULL, url text NOT NULL)
`, `
-- Entrada sem cadastro: a conta nasce sem e-mail e sem senha, presa ao aparelho.
ALTER TABLE usuarios ALTER COLUMN email DROP NOT NULL;
ALTER TABLE usuarios ALTER COLUMN senha_hash DROP NOT NULL
`, `
-- Último retorno da Receita por empresa, cifrado.
CREATE TABLE sincronizacoes (empresa_id uuid PRIMARY KEY REFERENCES empresas ON DELETE CASCADE, iniciada_em timestamptz NOT NULL, terminada_em timestamptz, dados text)
`];
