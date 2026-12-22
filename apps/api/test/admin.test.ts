import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.ADMIN_TOKEN = 'token-de-teste';
const { montar } = await import('./apoio.ts');

test('publicar o salário mínimo de 2027 libera o DAS e prorrogação muda o vencimento', async () => {
  const a = await montar('2027-02-01T15:00:00Z'), t = await a.conta(), id = await a.empresa(t, { possuiEmpregado: false, atividade: 'servicos' });
  const admin = async (metodo: 'PUT' | 'POST', url: string, payload: object, token = 'token-de-teste') => (await a.app.inject({ method: metodo, url: `/v1/admin${url}`, payload, headers: { 'x-admin-token': token } })).statusCode;
  const das = async () => (await a.chamar('GET', `/empresas/${id}/simei/das/2027-01`, undefined, t)).corpo;
  assert.equal((await das()).valor, null);
  const nova = { nome: 'salarioMinimo', inicio: '2027-01', fim: '2027-12', fonte: 'Decreto de teste', url: 'https://www.gov.br/', dados: { valor: 1743 } };
  assert.equal(await admin('PUT', '/tabelas', nova, 'errado'), 404);
  assert.equal(await admin('PUT', '/tabelas', { ...nova, dados: { valor: -1 } }), 400);
  assert.equal(await admin('PUT', '/tabelas', { ...nova, inicio: '2026-06' }), 409);
  assert.equal(await admin('PUT', '/tabelas', nova), 200);
  assert.equal((await das()).valor, 93.15);
  assert.equal(await admin('POST', '/prorrogacoes', { obrigacao: 'das', competencia: '2027-01', vencimento: '2027-03-31', uf: 'RS', fonte: 'Portaria de teste', url: 'https://www.gov.br/' }), 201);
  assert.equal((await das()).vencimento, '2027-03-31');
  await a.fechar();
});
