/** Dados FICTÍCIOS para demonstração. As empresas criadas aqui ficam marcadas como teste em todas as telas. */
import { hojeBrasil, somarDias, somarMeses } from '@meifacil/regras';
import { producao } from './config.ts';
import { abrirBanco } from './db.ts';
import { criarApp } from './app.ts';
import { consultarCnpj } from './cnpj.ts';

if (producao) throw new Error('A carga de demonstração não roda em produção.');
const SENHA = 'demonstracao-2026';
const db = await abrirBanco(), agora = new Date(), hoje = hojeBrasil(agora);
await db.q(`DELETE FROM usuarios WHERE demo`);
const app = await criarApp({ consultarCnpj, db, agora: () => agora, enviarEmail: async () => {} }, { limite: 10_000 });
const chamar = async (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object, token?: string) => {
  const r = await app.inject({ method, url: `/v1${url}`, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  if (r.statusCode >= 400) throw new Error(`${method} ${url}: ${r.body}`);
  return r.json();
};
const base = { endereco: { cep: '90000000', logradouro: 'Rua Fictícia', numero: '100', bairro: 'Centro', cidade: 'Porto Alegre', uf: 'RS' }, telefone: '51900000000', abertura: '2024-03-15' };
async function conta(nome: string, email: string, empresa: object) {
  const { token } = await chamar('POST', '/auth/cadastro', { nome, email, senha: SENHA, aceitaTermos: true });
  await db.q('UPDATE usuarios SET demo=true WHERE email=$1', [email]);
  const { id } = await chamar('POST', '/empresas', { ...base, email, ...empresa }, token);
  // Cadastro antigo, para o histórico aparecer.
  await db.q(`UPDATE empresas SET criado_em = now() - interval '70 days' WHERE id=$1`, [id]);
  return { token, e: `/empresas/${id}` };
}
async function historico(c: { token: string; e: string }, comercio: number, servicos: number) {
  const atual = hoje.slice(0, 7), semDebito = [];
  for (let n = 3; n <= 33; n++) semDebito.push(somarMeses(atual, -n));
  await chamar('POST', `${c.e}/simei/das/conferencia`, { emAberto: [], semDebito }, c.token);
  for (let m = `${hoje.slice(0, 4)}-01`, n = 0; m <= atual; m = somarMeses(m, 1), n++) await chamar('PUT', `${c.e}/simei/receitas/${m}`, { comercio: comercio && comercio + (n % 4) * 380, servicos: servicos && servicos + (n % 3) * 240 }, c.token);
  await chamar('POST', `${c.e}/simei/dasn/${+hoje.slice(0, 4) - 1}/entrega`, { data: `${hoje.slice(0, 4)}-05-12` > hoje ? hoje : `${hoje.slice(0, 4)}-05-12`, recibo: 'TESTE-0001' }, c.token);
}

const a = await conta('Ana (teste)', 'ana@demo.meifacil.test', { cnpj: '11222333000181', cpf: '52998224725', nome: 'Ana Fictícia 52998224725', fantasia: 'Ateliê da Ana (teste)', cnae: '1412602', descricaoAtividade: 'Confecção sob medida', atividade: 'comercio_e_servicos', possuiEmpregado: false });
await historico(a, 2600, 1500);

const b = await conta('Bruno (teste)', 'bruno@demo.meifacil.test', { cnpj: '11444777000161', cpf: '11144477735', nome: 'Bruno Fictício 11144477735', fantasia: 'Padaria do Bruno (teste)', cnae: '1091102', descricaoAtividade: 'Padaria', atividade: 'comercio_industria', possuiEmpregado: true });
await historico(b, 5200, 0);
// Segundo CNPJ na mesma conta, para testar a escolha ao entrar.
await chamar('POST', '/empresas', { ...base, email: 'bruno@demo.meifacil.test', cnpj: '99888777000100', cpf: '11144477735', nome: 'Bruno Fictício 11144477735', fantasia: 'Consertos do Bruno (teste)', cnae: '9521500', descricaoAtividade: 'Reparação de eletrodomésticos', atividade: 'servicos', possuiEmpregado: false }, b.token);
const { id } = await chamar('POST', `${b.e}/trabalhista/empregados`, { nome: 'Carla Fictícia', cpf: '12345678909', nascimento: '1998-04-10', endereco: 'Rua Fictícia, 200', telefone: '51900000001', admissao: somarDias(`${+hoje.slice(0, 4) - 1}${hoje.slice(4)}`, -100), cargo: 'Atendente', cbo: '521110', salario: 1621, jornadaSemanal: 44, horario: 'Seg a sex, 8h às 17h48', tipoContrato: 'indeterminado', filhosSalarioFamilia: 1, valeTransporte: true, documentosConferidos: true }, b.token);
const [ev] = await chamar('GET', `${b.e}/trabalhista/eventos`, undefined, b.token);
await chamar('POST', `${b.e}/trabalhista/eventos/${ev.id}/registro`, { data: hoje, recibo: 'TESTE-1.1.0000001' }, b.token);
const mes = somarMeses(hoje.slice(0, 7), -2);
await chamar('PUT', `${b.e}/trabalhista/folhas/${mes}`, { lancamentos: { [id]: { horasExtras: 6 } } }, b.token);
await chamar('POST', `${b.e}/trabalhista/folhas/${mes}/confirmar`, { confirmo: true, origemEventos: 'simplificado' }, b.token);
await chamar('POST', `${b.e}/trabalhista/folhas/${mes}/encerramento`, { data: hoje, recibo: 'TESTE-F1' }, b.token);

console.log(`Dados de TESTE criados.\n  Sem empregado: ana@demo.meifacil.test\n  Com empregado e dois CNPJs: bruno@demo.meifacil.test\n  Senha das duas: ${SENHA}`);
await app.close();
await db.fechar();
