import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, pdf } from './apoio.ts';
import { IntegraContador } from '../src/integra.ts';
import { rodarLembretes } from '../src/tarefas.ts';

let a: Awaited<ReturnType<typeof montar>>, t: string, id: string;
const g = (m: string, u: string, c?: unknown) => a.chamar(m, `/empresas/${id}${u}`, c, t);
const doc = async (tipo: string) => (await g('POST', '/documentos', { tipo, nome: 'd.pdf', base64: pdf(tipo) })).corpo.id;
before(async () => { a = await montar('2026-12-10T15:00:00Z'); t = await a.conta(); id = await a.empresa(t); });
after(() => a.fechar());

test('competências antigas aparecem como não verificadas, não como vencidas', async () => {
  const { corpo } = await g('GET', '/simei/das');
  assert.equal(corpo[0].competencia, '2026-12');
  assert.equal(corpo.at(-1).competencia, '2024-03');
  assert.equal(corpo.find((d: any) => d.competencia === '2026-10').situacao, 'nao_verificado');
  const nov = corpo.find((d: any) => d.competencia === '2026-11');
  assert.deepEqual([nov.vencimento, nov.valor, nov.situacao], ['2026-12-21', 82.05, 'a_vencer']);
});
test('pagamento informado não é confirmado; só extrato oficial confirma', async () => {
  const p = await g('POST', '/simei/das/2026-11/pagamento', { data: '2026-12-10', valor: 82.05 });
  assert.equal(p.corpo.situacao, 'pago_informado');
  assert.equal((await g('POST', '/simei/das/2026-11/confirmacao', { documentoId: await doc('comprovante_pagamento') })).status, 422);
  assert.equal((await g('POST', '/simei/das/2026-11/confirmacao', { documentoId: await doc('guia_das') })).status, 422);
  const c = await g('POST', '/simei/das/2026-11/confirmacao', { documentoId: await doc('extrato_pgmei') });
  assert.deepEqual([c.corpo.situacao, c.corpo.confirmacaoOrigem], ['confirmado', 'documento_oficial']);
  assert.equal((await g('DELETE', '/simei/das/2026-11/pagamento')).status, 409);
});
test('pagamento com data futura é recusado', async () => {
  assert.equal((await g('POST', '/simei/das/2026-10/pagamento', { data: '2027-01-01', valor: 1 })).status, 400);
});
test('emissão sem integração leva ao portal e não finge guia', async () => {
  const r = await g('POST', '/simei/das/emitir', { competencias: ['2026-10', '2026-12'] });
  assert.equal(r.corpo.modo, 'portal');
  assert.equal((await g('GET', '/simei/das/2026-10')).corpo.guiaEm, null);
});
test('conferência marca débito e o painel fica vermelho', async () => {
  await g('POST', '/simei/das/conferencia', { emAberto: ['2026-09'], semDebito: ['2026-10'] });
  assert.equal((await g('GET', '/simei/das/2026-09')).corpo.situacao, 'vencido');
  const p = (await g('GET', '/painel')).corpo;
  assert.equal(p.semaforo, 'vermelho');
  assert.deepEqual(p.dasPendentes, { quantidade: 1, valor: 82.05 });
  assert.equal(p.trabalhista, null);
});
test('receitas somam no ano e a declaração segue o fluxo', async () => {
  assert.equal((await g('PUT', '/simei/receitas/2027-01', { comercio: 1, servicos: 0 })).status, 400);
  await g('PUT', '/simei/receitas/2026-11', { comercio: 5000, servicos: 100.5 });
  assert.equal((await g('GET', '/simei/receitas/2026')).corpo.analise.total, 5100.5);
  assert.equal((await g('PUT', '/simei/dasn/2026', { comercio: 1, servicos: 0, teveEmpregado: false })).status, 409);
  const p = await g('PUT', '/simei/dasn/2025', { comercio: 90000, servicos: 0, teveEmpregado: false });
  assert.equal(p.corpo.link, null); // sem autorização do titular não há direcionamento para transmitir
  assert.equal(p.corpo.dados.analise.situacao, 'excesso_ate_20');
  const s = await g('PUT', '/simei/dasn/2025', { comercio: 50000, servicos: 0, teveEmpregado: false, autorizo: true });
  assert.match(s.corpo.link.url, /DASNSIMEI/);
  assert.equal((await g('POST', '/simei/dasn/2025/entrega', { data: '2026-05-10' })).corpo.situacao, 'entrega_informada');
  assert.equal((await g('POST', '/simei/dasn/2025/entrega', { data: '2026-05-10', documentoId: await doc('recibo_dasn') })).corpo.situacao, 'confirmada');
});
test('parcelamento gera parcelas e a restituição exige protocolo', async () => {
  await g('POST', '/simei/parcelamentos', { descricao: 'DAS 2025', parcelas: 3, valor: 60, primeiroVencimento: '2026-10-31' });
  const [p] = (await g('GET', '/simei/pendencias')).corpo.parcelamentos;
  assert.deepEqual(p.parcelas.map((x: any) => [x.vencimento, x.vencida]), [['2026-10-31', true], ['2026-11-30', true], ['2026-12-31', false]]);
  const r = await g('POST', '/simei/restituicoes', { competencia: '2026-08', valor: 82.05, motivo: 'Paguei duas vezes' });
  assert.equal((await g('PATCH', `/simei/restituicoes/${r.corpo.id}`, { status: 'solicitada' })).status, 400);
  assert.equal((await g('PATCH', `/simei/restituicoes/${r.corpo.id}`, { status: 'solicitada', protocolo: '123' })).status, 200);
});
test('lembretes não duplicam e o push não expõe dados', async () => {
  await a.chamar('POST', '/push', { token: 'ExponentPushToken[abc]' }, t);
  const enviados: any[] = [];
  const falso = (async (_u: string, o: any) => { enviados.push(...JSON.parse(o.body)); return new Response('{"data":[]}'); }) as unknown as typeof fetch;
  a.relogio.agora = new Date('2027-01-15T15:00:00Z');
  await rodarLembretes(a.db, a.relogio.agora, falso);
  const n = (await a.db.q('SELECT chave, titulo FROM notificacoes')).length;
  assert.ok((await a.db.q(`SELECT titulo FROM notificacoes WHERE titulo='DAS de 12/2026: faltam 5 dias'`)).length === 1);
  const q = enviados.length;
  assert.ok(q > 0 && enviados.every((m) => !/\d/.test(m.body)));
  await rodarLembretes(a.db, a.relogio.agora, falso);
  assert.equal((await a.db.q('SELECT chave FROM notificacoes')).length, n);
  assert.equal(enviados.length, q);
  assert.equal((await g('GET', '/simei/das')).status, 401); // a sessão de 30 dias venceu
  t = (await a.chamar('POST', '/auth/entrar', { email: 'maria@exemplo.com', senha: 'senha-forte-123' })).corpo.token;
  // Janeiro de 2027: sem salário mínimo publicado, o valor não é inventado.
  const jan = (await g('GET', '/simei/das/2027-01')).corpo;
  assert.equal(jan.valor, null);
  assert.match(jan.motivoSemValor, /ainda não está cadastrado/);
  a.relogio.agora = new Date('2026-12-10T15:00:00Z');
});
test('cliente do Integra Contador monta o pedido e renova o token', async () => {
  const pedidos: any[] = [];
  let n = 0;
  const c = new IntegraContador({ key: 'k', secret: 's', cnpj: '00000000000191' }, async (url, h, corpo) => {
    pedidos.push({ url, h, corpo });
    if (url.endsWith('/authenticate')) return { status: 200, corpo: JSON.stringify({ access_token: 'a', jwt_token: 'j', expires_in: 3600 }) };
    if (n++ === 0) return { status: 401, corpo: '{}' };
    return { status: 200, corpo: JSON.stringify({ dados: JSON.stringify([{ pdf: pdf('das'), detalhamento: { numeroDocumento: '1', valores: { total: 82.05 } } }]) }) };
  });
  const r = await c.gerarDas('11222333000181', '2026-11');
  assert.equal(r.total, 82.05);
  const p = JSON.parse(pedidos.at(-1).corpo);
  assert.ok(pedidos.at(-1).url.endsWith('/Emitir'));
  assert.equal(p.pedidoDados.idServico, 'GERARDASPDF21');
  assert.equal(p.pedidoDados.dados, '{"periodoApuracao":"202611"}');
  assert.equal(pedidos.filter((x) => x.url.endsWith('/authenticate')).length, 2);
});
