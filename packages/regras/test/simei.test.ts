import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/index.ts';
const T = R.TABELAS_PADRAO;

test('DAS 2026 por atividade', () => {
  assert.equal(R.calcularDas(T, '2026-11', { atividade: 'comercio_industria' }).total, 82.05);
  assert.equal(R.calcularDas(T, '2026-11', { atividade: 'servicos' }).total, 86.05);
  assert.equal(R.calcularDas(T, '2026-11', { atividade: 'comercio_e_servicos' }).total, 87.05);
  assert.equal(R.calcularDas(T, '2026-11', { atividade: 'comercio_industria', caminhoneiro: true }).inss, 194.52);
});
test('DAS 2027 é recusado enquanto o salário mínimo não for publicado', () => {
  assert.throws(() => R.calcularDas(T, '2027-01', { atividade: 'servicos' }), R.TabelaAusente);
});
test('DAS 2027 inclui CBS e IBS quando o mínimo é cadastrado', () => {
  const t = structuredClone(T);
  t.salarioMinimo.push({ inicio: '2027-01', fim: '2027-12', fonte: 'teste', url: '', dados: { valor: 1743 } });
  assert.equal(R.calcularDas(t, '2027-01', { atividade: 'servicos' }).total, 93.15);
});
test('vencimentos: DAS prorroga, DAE antecipa', () => {
  assert.equal(R.vencimentoDas('2026-11'), '2026-12-21'); // 20/12 é domingo
  assert.equal(R.vencimentoDas('2026-10'), '2026-11-23'); // 20/11 é feriado, sexta
  assert.equal(R.vencimentoDas('2027-01'), '2027-02-22');
  assert.equal(R.vencimentoDae('2027-01'), '2027-02-19');
  assert.equal(R.vencimentoDae('2026-11'), '2026-12-18');
});
test('feriados móveis de 2027', () => {
  const f = R.feriados(2027).map((x) => x.data);
  for (const d of ['2027-02-08', '2027-02-09', '2027-03-26', '2027-05-27']) assert.ok(f.includes(d), d);
});
test('5º dia útil conta sábado e pula domingo e feriado', () => {
  assert.equal(R.prazoSalario('2026-11'), '2026-12-05');
  assert.equal(R.prazoSalario('2026-12'), '2027-01-07');
});
test('receita: limite, proporcional e excesso', () => {
  const a = (ano: number, v: number, ab = '2020-01-01') => R.analisarReceita(T, ano, { comercio: v, servicos: 0 }, ab);
  assert.equal(a(2026, 50000).situacao, 'dentro');
  assert.equal(a(2026, 70000).situacao, 'atencao');
  assert.equal(a(2026, 97200).situacao, 'excesso_ate_20');
  assert.equal(a(2026, 97200.01).situacao, 'excesso_acima_20');
  assert.equal(a(2026, 1, '2026-07-31').limite, 40500);
  assert.equal(a(2027, 1).limite, 110000);
  assert.equal(a(2028, 1).limite, 140000);
});
test('multa de atraso limitada a 20%', () => {
  assert.deepEqual(R.multaAtraso(T, '2026-10', 100, '2026-11-23', '2026-12-03'), { dias: 10, multa: 3.3 });
  assert.equal(R.multaAtraso(T, '2026-01', 100, '2026-02-20', '2026-12-20').multa, 20);
});
test('documentos', () => {
  assert.ok(R.cpfValido('529.982.247-25'));
  assert.ok(!R.cpfValido('111.111.111-11'));
  assert.ok(R.cnpjValido('11.222.333/0001-81'));
  assert.ok(!R.cnpjValido('11.222.333/0001-82'));
  assert.ok(R.cnpjValido('12.ABC.345/01DE-35')); // exemplo oficial do CNPJ alfanumérico
});
