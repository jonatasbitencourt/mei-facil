import { abrirBanco } from '../src/db.ts';
import { criarApp } from '../src/app.ts';
import { traduzir } from '../src/cnpj.ts';
import type { IntegraContador } from '../src/integra.ts';

export const CNPJ_PUBLICO = { cnpj: '11222333000181', razao_social: 'MARIA TESTE 52998224725', nome_fantasia: '', data_inicio_atividade: '2024-03-15', opcao_pelo_mei: true, data_opcao_pelo_mei: '2024-03-15', data_exclusao_do_mei: null, descricao_situacao_cadastral: 'ATIVA',
  ddd_telefone_1: '51999990000', email: null, cnae_fiscal: 1091102, cnae_fiscal_descricao: 'Padaria', cnaes_secundarios: [{ codigo: 0, descricao: '' }], cep: '1001000', descricao_tipo_de_logradouro: 'RUA', logradouro: 'TESTE', numero: '10', bairro: 'CENTRO', municipio: 'PORTO ALEGRE', uf: 'RS' };

export const EMPRESA = {
  cnpj: '11.222.333/0001-81', cpf: '529.982.247-25', nome: 'Maria Teste 52998224725', fantasia: 'Doces da Maria',
  endereco: { cep: '90000-000', logradouro: 'Rua Teste', numero: '10', bairro: 'Centro', cidade: 'Porto Alegre', uf: 'rs' },
  cnae: '1091-1/02', telefone: '(51) 99999-0000', email: 'maria@exemplo.com', abertura: '2024-03-15', atividade: 'comercio_industria', possuiEmpregado: false,
};
export const EMPREGADO = {
  nome: 'João Teste', cpf: '111.444.777-35', nascimento: '1995-05-05', endereco: 'Rua B, 20', telefone: '51988887777', admissao: '2026-10-01', cargo: 'Confeiteiro', cbo: '848310',
  salario: 1621, jornadaSemanal: 44, horario: 'Seg a sex, 8h às 17h48', tipoContrato: 'indeterminado', documentosConferidos: true,
};
export async function montar(data = '2026-12-22T15:00:00Z', integra: IntegraContador | null = null) {
  const db = await abrirBanco({ memoria: true }), relogio = { agora: new Date(data) }, emails: string[] = [];
  const app = await criarApp({ integra, consultarCnpj: async (c) => ({ ...traduzir({ ...CNPJ_PUBLICO, cnpj: c }, 'teste'), email: integra ? 'dona@exemplo.com' : '' }), db, agora: () => relogio.agora, enviarEmail: async (_p, _a, t) => { emails.push(t); } }, { limite: 100_000 });
  let ip = 0;
  const chamar = async (metodo: string, url: string, corpo?: unknown, token?: string) => {
    // IP diferente por chamada: o limite de tentativas tem teste próprio.
    const r = await app.inject({ method: metodo as 'GET', url: `/v1${url}`, payload: corpo as object, remoteAddress: `10.0.${ip >> 8}.${ip++ & 255}`, headers: token ? { authorization: `Bearer ${token}` } : {} });
    return { status: r.statusCode, corpo: r.json() as any };
  };
  const conta = async (email = 'maria@exemplo.com') => (await chamar('POST', '/auth/cadastro', { nome: 'Maria', email, senha: 'senha-forte-123', aceitaTermos: true })).corpo.token as string;
  const empresa = async (token: string, extra = {}) => (await chamar('POST', '/empresas', { ...EMPRESA, ...extra }, token)).corpo.id as string;
  return { app, db, relogio, emails, chamar, conta, empresa, fechar: async () => { await app.close(); await db.fechar(); } };
}
export const pdf = (t = 'teste') => Buffer.from(`%PDF-1.4 ${t}`).toString('base64');
