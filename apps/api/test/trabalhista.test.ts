import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPREGADO, montar, pdf } from './apoio.ts';

let a: Awaited<ReturnType<typeof montar>>, t: string, id: string, joao: string;
const g = (m: string, u: string, c?: unknown) => a.chamar(m, `/empresas/${id}${u}`, c, t);
const tr = (m: string, u: string, c?: unknown) => g(m, `/trabalhista${u}`, c);
const registrar = async () => { for (const e of (await tr('GET', '/eventos')).corpo) if (e.status === 'preparado') await tr('POST', `/eventos/${e.id}/registro`, { data: '2026-12-22', recibo: '1.2.3' }); };
before(async () => { a = await montar(); t = await a.conta(); id = await a.empresa(t); });
after(() => a.fechar());

test('sem empregado, a área trabalhista é bloqueada; ao mudar o perfil, abre', async () => {
  assert.equal((await tr('GET', '/empregados')).status, 403);
  await g('PUT', '/perfil', { possuiEmpregado: true });
  assert.equal((await tr('GET', '/empregados')).status, 200);
  assert.equal((await a.chamar('GET', '/eu', undefined, t)).corpo.assinatura.status, 'teste');
});
test('admissão valida contrato e respeita o limite de 1 empregado em 2026', async () => {
  assert.equal((await tr('POST', '/empregados', { ...EMPREGADO, salario: 3000 })).corpo.erro, 'contrato_invalido');
  assert.equal((await tr('POST', '/empregados', { ...EMPREGADO, documentosConferidos: false })).corpo.erro, 'documentos_pendentes');
  const r = await tr('POST', '/empregados', EMPREGADO);
  assert.equal(r.status, 201);
  joao = r.corpo.id;
  assert.equal((await tr('POST', '/empregados', { ...EMPREGADO, cpf: '52998224725', admissao: '2026-12-28' })).corpo.erro, 'limite_empregados');
  const v = (await tr('POST', '/empregados/validar', { ...EMPREGADO, cpf: '52998224725', admissao: '2027-01-04' })).corpo;
  assert.deepEqual(v.erros, []); // em 2027 o segundo é permitido
});
test('folha não fecha com evento pendente nem com eventos de outro sistema', async () => {
  const f = (await tr('GET', '/folhas/2026-11')).corpo;
  assert.equal(f.dae.total, 299.89);
  assert.equal(f.vencimentoDae, '2026-12-18');
  assert.equal(f.eventosPendentes.length, 1);
  const c = (origemEventos: string) => tr('POST', '/folhas/2026-11/confirmar', { confirmo: true, origemEventos });
  assert.equal((await c('outro_sistema')).corpo.erro, 'modulo_incompativel');
  assert.equal((await c('nao_sei')).corpo.erro, 'modulo_incompativel');
  assert.equal((await c('simplificado')).corpo.erro, 'eventos_pendentes');
});
test('fluxo completo da folha e do DAE', async () => {
  await registrar();
  const l = await tr('PUT', '/folhas/2026-11', { lancamentos: { [joao]: { horasExtras: 10 } } });
  assert.ok(l.corpo.dae.total > 299.89);
  const conf = () => tr('POST', '/folhas/2026-11/confirmar', { confirmo: true, origemEventos: 'simplificado' });
  assert.equal((await conf()).corpo.status, 'confirmada');
  assert.equal((await conf()).corpo.erro, 'folha_duplicada');
  assert.equal((await tr('PUT', '/folhas/2026-11', { lancamentos: {} })).status, 409);
  assert.equal((await tr('POST', '/folhas/2026-11/encerramento', { data: '2026-12-22', recibo: 'R1' })).corpo.status, 'encerrada');
  const [d] = (await tr('GET', '/dae')).corpo;
  assert.equal(d.situacao, 'vencido');
  await tr('POST', `/dae/${d.id}/guia`, { valor: 400 });
  assert.ok((await tr('GET', '/dae')).corpo[0].diferenca !== null);
  await tr('POST', `/dae/${d.id}/pagamento`, { data: '2026-12-22' });
  assert.equal((await tr('GET', '/dae')).corpo[0].situacao, 'pago_informado');
  const guia = (await g('POST', '/documentos', { tipo: 'guia_dae', nome: 'g.pdf', base64: pdf() })).corpo.id;
  assert.equal((await tr('POST', `/dae/${d.id}/confirmacao`, { documentoId: guia })).status, 422);
  const rec = (await g('POST', '/documentos', { tipo: 'recibo_esocial', nome: 'r.pdf', base64: pdf() })).corpo.id;
  assert.equal((await tr('POST', `/dae/${d.id}/confirmacao`, { documentoId: rec })).status, 200);
  assert.equal((await tr('GET', '/dae')).corpo[0].situacao, 'confirmado');
});
test('duas confirmações simultâneas: só uma passa', async () => {
  const r = await Promise.all([1, 2].map(() => tr('POST', '/folhas/2026-10/confirmar', { confirmo: true, origemEventos: 'simplificado' })));
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 409]);
});
test('mês em andamento não fecha antes da hora', async () => {
  assert.equal((await tr('POST', '/folhas/2026-12/confirmar', { confirmo: true, origemEventos: 'simplificado' })).corpo.erro, 'mes_em_andamento');
});
test('afastamento em mês confirmado exige reabertura', async () => {
  const f = { motivo: 'doenca', inicio: '2026-11-10' };
  assert.equal((await tr('POST', `/empregados/${joao}/afastamentos`, f)).corpo.erro, 'folha_fechada');
  assert.equal((await tr('POST', '/folhas/2026-10/reabrir', { motivo: 'Corrigir horas extras' })).corpo.status, 'rascunho');
  const n = await tr('POST', `/empregados/${joao}/afastamentos`, { motivo: 'doenca', inicio: '2026-12-01' });
  assert.equal(n.status, 201);
  assert.ok(!JSON.stringify(await a.db.q('SELECT * FROM afastamentos')).includes('doenca')); // dado de saúde cifrado
  assert.equal((await tr('GET', '/folhas/2026-12')).corpo.itens[0].resultado.linhas[0].referencia, '15 dias');
  assert.equal((await tr('POST', `/afastamentos/${n.corpo.id}/retorno`, { ultimoDia: '2026-12-10' })).status, 200);
});
test('férias só após o período aquisitivo', async () => {
  const r = (await tr('POST', `/empregados/${joao}/ferias/simular`, { periodoInicio: '2026-10-01', inicio: '2026-12-28', dias: 30 })).corpo;
  assert.match(r.validacao.erros[0], /12 meses/);
});
test('13º: segunda parcela depois da primeira', async () => {
  const d = (await tr('GET', '/decimo/2026')).corpo;
  assert.equal(d.itens[0].resultado.avos, 3);
  assert.equal((await tr('POST', '/decimo/2026/pagamento', { parcela: 'segunda', data: '2026-12-18' })).status, 409);
  await tr('POST', '/decimo/2026/pagamento', { parcela: 'primeira', data: '2026-11-30' });
  assert.equal((await tr('POST', '/decimo/2026/pagamento', { parcela: 'segunda', data: '2026-12-18' })).status, 200);
});
test('desligamento, folha do mês e troca de perfil', async () => {
  const d = { data: '2026-12-22', motivo: 'sem_justa_causa', aviso: 'indenizado', saldoFgts: 390 };
  assert.equal((await g('PUT', '/perfil', { possuiEmpregado: false })).corpo.erro, 'empregado_ativo');
  assert.equal((await tr('POST', `/empregados/${joao}/desligamento`, d)).corpo.erro, 'estabilidade');
  const r = await tr('POST', `/empregados/${joao}/desligamento`, { ...d, semEstabilidade: true });
  assert.equal(r.status, 201);
  const f = (await tr('GET', '/folhas/2026-12')).corpo;
  assert.equal(f.itens[0].origem, 'rescisao');
  assert.equal(f.dae.fgts, 0); // FGTS vai na guia rescisória
  assert.equal((await tr('POST', `/empregados/${joao}/desligamento`, d)).corpo.erro, 'empregado_desligado');
  assert.equal((await g('GET', '/painel')).corpo.trabalhista.eventos > 0, true);
});
test('calendário trabalhista traz DAE, folha e rescisão', async () => {
  const tipos = new Set((await g('GET', '/calendario')).corpo.map((i: any) => i.tipo));
  for (const x of ['das', 'dasn', 'folha', 'dae', 'salario', 'desligamento', 'evento']) assert.ok(tipos.has(x), x);
});
