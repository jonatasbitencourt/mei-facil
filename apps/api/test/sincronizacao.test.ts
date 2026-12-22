import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar } from './apoio.ts';
import { IntegraContador } from '../src/integra.ts';
import { aguardarSincronias, interpretarFiscal, sincronizarTodas } from '../src/sincronizacao.ts';

const LIMPO = 'Diagnóstico Fiscal na Receita Federal\nNão foram detectadas pendências/exigibilidades suspensas nos controles da\nReceita Federal e da Procuradoria-Geral da Fazenda Nacional.';
/** PDF mínimo de uma página com o texto dado, em Latin-1. */
function pdf(linhas: string[]) {
  const fluxo = `BT /F1 10 Tf 40 780 Td 14 TL ${linhas.map((l) => `(${l.replace(/[()\\]/g, '\\$&')}) Tj T*`).join(' ')} ET`, partes = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${fluxo.length}>>stream\n${fluxo}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>'];
  let s = '%PDF-1.4\n'; const pos = partes.map((p, i) => { const x = s.length; s += `${i + 1} 0 obj\n${p}\nendobj\n`; return x; }), x = s.length;
  return Buffer.from(`${s}xref\n0 6\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`, 'latin1').toString('base64');
}
/** Serpro falso: `resp` troca a resposta de um serviço. */
function serpro(resp: Record<string, any> = {}) {
  const chamadas: string[] = [];
  const padrao: Record<string, any> = {
    DADOSCCMEI122: { situacaoCadastralVigente: 'ATIVA', enquadramento: { optanteMei: true } }, DIVIDAATIVA24: [], PAGAMENTOS71: [], PEDIDOSPARC203: { parcelamentos: [] }, PEDIDOSPARC213: { parcelamentos: [] }, PEDIDOSPARC223: '', PEDIDOSPARC233: '',
    SOLICITARPROTOCOLO91: { protocoloRelatorio: 'p', tempoEspera: 0 }, RELATORIOSITFIS92: { pdf: pdf(LIMPO.split('\n')) } };
  const api = new IntegraContador({ key: 'k', secret: 's', cnpj: '00000000000191' }, async (url, _h, corpo) => {
    if (url.endsWith('/authenticate')) return { status: 200, corpo: JSON.stringify({ access_token: 'a', jwt_token: 'j', expires_in: 3600 }) };
    const s = JSON.parse(corpo).pedidoDados.idServico; chamadas.push(s);
    const d = s in resp ? resp[s] : padrao[s];
    if (d?.erro) return { status: d.http ?? 200, corpo: JSON.stringify({ status: 400, dados: null, mensagens: [{ texto: d.erro }] }) };
    return { status: 200, corpo: JSON.stringify({ status: '200', mensagens: [], dados: JSON.stringify(d) }) };
  });
  return { api, chamadas, resp };
}
const pago = (mes: string, valor: number, tipo = 'DAS') => ({ tipo: { descricaoAbreviada: tipo }, periodoApuracao: `${mes}-01T00:00:00-03:00`, dataArrecadacao: `${mes}-28T00:00:00-03:00`, valorPrincipal: valor, valorTotal: valor });
async function cenario(resp: Record<string, any> = {}) {
  const s = serpro(resp), a = await montar('2026-12-22T15:00:00Z', s.api), t = await a.conta(), id = await a.empresa(t, { abertura: '2024-03-15' });
  assert.equal((await a.chamar('PUT', `/empresas/${id}/integracao`, { autorizar: true }, t)).status, 400);
  assert.equal((await a.chamar('POST', `/empresas/${id}/integracao/codigo`, {}, t)).corpo.email, 'do**@exemplo.com');
  assert.equal((await a.chamar('PUT', `/empresas/${id}/integracao`, { autorizar: true, codigo: '000000' === a.emails.at(-1)!.match(/\d{6}/)![0] ? '111111' : '000000' }, t)).status, 400);
  assert.equal(s.chamadas.length, 0);
  assert.equal((await a.chamar('PUT', `/empresas/${id}/integracao`, { autorizar: true, codigo: a.emails.at(-1)!.match(/\d{6}/)![0] }, t)).status, 200);
  await aguardarSincronias();
  const ver = async (r: string) => (await a.chamar('GET', `/empresas/${id}${r}`, undefined, t)).corpo;
  return { ...s, a, t, id, ver, das: async (m: string) => (await ver(`/simei/das/${m}`)).situacao };
}

test('ao autorizar, tudo é trazido sem conferência nem anexo', async () => {
  const c = await cenario();
  const valor = (await c.ver('/simei/das/2026-10')).valor; c.resp.PAGAMENTOS71 = [pago('2026-10', valor), pago('2026-09', valor + 4), pago('2026-08', 999), pago('2026-07', valor, 'DARF')];
  c.a.relogio.agora = new Date('2026-12-30T15:00:00Z');
  assert.equal(await c.das('2026-06'), 'vencido');
  await c.ver('/painel'); await aguardarSincronias();
  assert.equal(await c.das('2026-10'), 'confirmado');
  const s = (await c.ver('/simei/sincronizacao'));
  assert.equal(s.emAndamento, false); assert.ok(s.dados.partes.every((p: any) => p.ok), JSON.stringify(s.dados.partes));
  const dasn = await c.ver('/simei/dasn');
  assert.deepEqual(dasn.map((d: any) => [d.ano, d.situacao]), [[2026, 'ano_em_andamento'], [2025, 'sem_pendencia'], [2024, 'sem_pendencia']]);
  assert.equal((await c.ver('/documentos')).filter((d: any) => d.tipo === 'situacao_fiscal').length, 1);
  assert.equal((await c.ver('/painel')).cnpj.situacao, 'regular');
  await c.a.fechar();
});
test('CPF diferente do titular na Receita bloqueia tudo e retira a autorização', async () => {
  const c = await cenario({ DADOSCCMEI122: { empresario: { cpf: '11144477735' }, situacaoCadastralVigente: 'ATIVA' } });
  assert.deepEqual(c.chamadas, ['DADOSCCMEI122']);
  const s = await c.ver('/simei/sincronizacao'); assert.equal(s.autorizada, false); assert.match(s.dados.partes[0].erro, /CPF/); assert.equal(s.dados.fiscal, null);
  await c.a.fechar();
});
test('pagamento com valor estranho não confirma nem vira dívida', async () => {
  const c = await cenario({ PAGAMENTOS71: [pago('2026-08', 999)] });
  assert.equal(await c.das('2026-08'), 'nao_verificado'); assert.equal(await c.das('2026-07'), 'vencido');
  await c.a.fechar();
});
test('erro dentro de resposta 200 nunca vira "nenhum débito"', async () => {
  const c = await cenario({ PAGAMENTOS71: { erro: 'Não existe procuração para este serviço.' }, DIVIDAATIVA24: { erro: 'Dados inválidos.' }, PEDIDOSPARC203: { erro: 'Não há parcelamentos para o contribuinte.' }, RELATORIOSITFIS92: { erro: 'Falha.' } });
  const p = Object.fromEntries((await c.ver('/simei/sincronizacao')).dados.partes.map((x: any) => [x.nome, x.ok]));
  assert.deepEqual(p, { 'Situação cadastral': true, Parcelamentos: true, 'Pagamentos de DAS': false, 'Dívida ativa': false, 'Situação fiscal e declarações': false });
  assert.equal(await c.das('2026-07'), 'nao_verificado');
  assert.equal((await c.ver('/simei/dasn')).find((d: any) => d.ano === 2024).situacao, 'nao_verificada');
  await c.a.fechar();
});
test('mês parcelado não aparece como em aberto; sem saber dos parcelamentos, nada é marcado', async () => {
  const PEDIDOSPARC203 = { parcelamentos: [{ numero: 2, dataDoPedido: 20260601, situacao: 'Em parcelamento' }] };
  const c = await cenario({ PEDIDOSPARC203, OBTERPARC204: { consolidacaoOriginal: { detalhesConsolidacao: [{ periodoApuracao: 202604 }] } }, PARCELASPARAGERAR202: { listaParcelas: [{ parcela: 202612, valor: 53.81 }] } });
  assert.equal(await c.das('2026-04'), 'parcelado'); assert.equal(await c.das('2026-05'), 'vencido');
  assert.deepEqual((await c.ver('/simei/sincronizacao')).dados.parcelamentos[0].parcelasAbertas, [{ mes: '2026-12', valor: 53.81 }]);
  await c.a.fechar();
  const d = await cenario({ PEDIDOSPARC213: { erro: 'Serviço indisponível.' } });
  assert.equal(await d.das('2026-05'), 'nao_verificado');
  await d.a.fechar();
});
test('dívida ativa repetida conta uma vez e tira o verde do início', async () => {
  const c = await cenario({ DIVIDAATIVA24: [{ periodoApuracao: '202405', tributo: 'INSS', valor: 70.6, situacaoDebito: 'ENVIADO A  PFN' }] }), s = (await c.ver('/simei/sincronizacao')).dados, p = await c.ver('/painel');
  assert.deepEqual(s.dividaAtiva, [{ competencia: '2024-05', tributo: 'INSS', valor: 70.6, situacao: 'ENVIADO A PFN' }]); assert.equal(p.pendenciaReceita, true); assert.equal(p.semaforo, 'vermelho');
  await c.a.fechar();
});
test('repetição é controlada, desligar para tudo e outra conta não vê', async () => {
  const c = await cenario(), n = c.chamadas.length;
  assert.equal((await c.a.chamar('POST', `/empresas/${c.id}/simei/sincronizar`, {}, c.t)).corpo.comecou, false);
  await c.ver('/painel'); await sincronizarTodas({ db: c.a.db, agora: () => c.a.relogio.agora, integra: c.api });
  assert.equal(c.chamadas.length, n);
  c.a.relogio.agora = new Date('2027-01-05T15:00:00Z'); await c.a.chamar('PUT', `/empresas/${c.id}/integracao`, { autorizar: false }, c.t);
  await sincronizarTodas({ db: c.a.db, agora: () => c.a.relogio.agora, integra: c.api });
  assert.equal(c.chamadas.length, n);
  const o = await c.a.conta('outra@exemplo.com');
  assert.equal((await c.a.chamar('GET', `/empresas/${c.id}/simei/sincronizacao`, undefined, o)).status, 404);
  await c.a.fechar();
});
test('relatório fiscal: só conclui o que está escrito', () => {
  assert.deepEqual(interpretarFiscal(LIMPO), { semPendencias: true, omissoesDasn: [] });
  assert.deepEqual(interpretarFiscal('Pendência - Omissão de Declaração\nDASN-SIMEI\nPeríodo de Apuração: 2023, 2024\nEmissão 31/05/2025'), { semPendencias: false, omissoesDasn: [2023, 2024] });
  assert.deepEqual(interpretarFiscal('Pendência - Débito SIMPLES NACIONAL DASN-SIMEI 2023'), { semPendencias: false, omissoesDasn: [] });
  assert.deepEqual(interpretarFiscal(''), { semPendencias: false, omissoesDasn: [] });
});
