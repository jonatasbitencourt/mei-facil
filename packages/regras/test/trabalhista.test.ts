import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/index.ts';
const T = R.TABELAS_PADRAO;
const base = { competencia: '2026-11', salario: 1621, jornadaSemanal: 44, admissao: '2025-03-10' };

test('INSS progressivo e teto', () => {
  assert.equal(R.calcularInss(T, '2026-11', 1621), 121.58);
  assert.equal(R.calcularInss(T, '2026-11', 5000), 501.51);
  assert.equal(R.calcularInss(T, '2026-11', 20000), 988.09);
});
test('IRRF com a redução da Lei 15.270/2025', () => {
  assert.equal(R.calcularIrrf(T, '2026-11', 5000, 501.51, 0), 0);
  assert.equal(R.calcularIrrf(T, '2026-11', 6000, 641.51, 0), 385.1);
  assert.equal(R.calcularIrrf(T, '2026-11', 8000, 921.51, 0), R.r2((8000 - 921.51) * 0.275 - 908.73));
});
test('folha de um salário mínimo e composição do DAE', () => {
  const f = R.calcularFolha(T, base);
  assert.equal(f.liquido, 1499.42);
  assert.deepEqual(f.dae, { inssEmpregado: 121.58, cppPatronal: 48.63, fgts: 129.68, salarioFamilia: 0, total: 299.89 });
  assert.equal(f.irrf, 0);
});
test('horas extras geram DSR e faltas reduzem a base', () => {
  const f = R.calcularFolha(T, { ...base, horasExtras: 10, faltasDias: 1, dsrPerdidos: 1 });
  const v = (c: string) => f.linhas.find((l) => l.codigo === c)!.valor;
  assert.equal(v('he50'), 110.52);
  const { uteis, repouso } = R.diasTrabalhoERepouso('2026-11'); // Finados e Consciência Negra caem em dia útil
  assert.deepEqual([uteis, repouso], [23, 7]);
  assert.equal(v('dsr'), R.r2((110.52 / 23) * 7));
  assert.equal(f.baseInss, R.r2(1621 + 110.52 + v('dsr') - 108.06));
});
test('salário-família abate o DAE', () => {
  const f = R.calcularFolha(T, { ...base, filhosSalarioFamilia: 2 });
  assert.equal(f.salarioFamilia, 135.08);
  assert.equal(f.dae.total, R.r2(299.89 - 135.08));
});
test('admissão no meio do mês e rubrica variável', () => {
  assert.equal(R.calcularFolha(T, { ...base, admissao: '2026-11-16' }).bruto, 810.5);
  assert.match(R.calcularFolha(T, { ...base, outrosProventos: [{ descricao: 'Comissão', valor: 50, natureza: 'variavel' }] }).alertas[0], /desenquadramento/);
});
test('maternidade: sem salário pela empresa, com FGTS', () => {
  const f = R.calcularFolha(T, { ...base, diasAfastadoInss: 30, fgtsNoAfastamento: true });
  assert.equal(f.bruto, 0);
  assert.equal(f.fgts, 129.68);
  assert.equal(f.dae.total, 129.68);
});
test('folha sem tabela vigente é recusada', () => {
  assert.throws(() => R.calcularFolha(T, { ...base, competencia: '2027-01' }), R.TabelaAusente);
});
test('férias na folha não alteram o total recebido pelo empregado', () => {
  const fe = R.calcularFerias(T, { salario: 1621, inicio: '2026-11-03', dias: 20 });
  const parte = R.feriasNaCompetencia({ inicio: '2026-11-03', dias: 20, ...fe }, '2026-11')!;
  assert.equal(parte.dias, 20);
  const f = R.calcularFolha(T, { ...base, ferias: parte });
  assert.equal(f.baseInss, R.r2(540.33 + fe.bruto));
  assert.ok(Math.abs(f.liquido + fe.liquido - (540.33 + fe.bruto - f.inss)) < 0.02);
});
test('13º: avos, parcelas e INSS separado', () => {
  const d = R.calcularDecimo(T, 2026, { salario: 1621, admissao: '2026-03-18' });
  assert.equal(d.avos, 9); // março teve 14 dias
  assert.equal(d.integral, 1215.75);
  assert.equal(R.r2(d.primeiraParcela + d.segundaParcela + d.inss), 1215.75);
});
test('férias: períodos, validação e dobro', () => {
  const p = R.periodosAquisitivos('2024-01-10', '2026-12-22');
  assert.equal(p.length, 3);
  assert.deepEqual([p[0].fim, p[0].concessivoFim, p[0].vencido], ['2025-01-09', '2026-01-09', true]);
  assert.deepEqual([p[1].vencido, p[2].completo], [false, false]);
  const v = (inicio: string, dias = 30, periodo = p[1]) => R.validarFerias({ inicio, dias, abonoDias: 0, hoje: '2026-10-01', periodo, parcelasAnteriores: [] });
  assert.ok(v('2026-11-06').erros.length); // sexta-feira: domingo está a 2 dias
  assert.deepEqual(v('2026-11-09').erros, []);
  assert.equal(v('2026-11-09').dobro, false);
  assert.equal(v('2026-11-09', 30, p[0]).dobro, true);
  const c = R.calcularFerias(T, { salario: 1621, inicio: '2026-11-09', dias: 20, abonoDias: 10 });
  assert.equal(c.ferias, 1080.67);
  assert.equal(c.terco, 360.22);
  assert.equal(c.abono, 720.44);
});
test('rescisão sem justa causa com aviso indenizado', () => {
  const r = R.calcularRescisao(T, { admissao: '2025-03-10', desligamento: '2026-06-15', motivo: 'sem_justa_causa', aviso: 'indenizado', salario: 1621,
    inicioAquisitivo: '2026-03-10', feriasVencidas: [{ dias: 30, dobro: false }], saldoFgts: 1900 });
  const v = (c: string) => r.linhas.find((l) => l.codigo === c)?.valor;
  assert.equal(r.diasAviso, 33);
  assert.equal(r.projecao, '2026-07-18');
  assert.equal(v('saldo_salario'), 810.5);
  assert.equal(v('aviso'), 1783.1);
  assert.equal(v('decimo'), 945.58);
  assert.equal(v('ferias_prop'), 720.44);
  assert.equal(v('ferias_vencidas'), 2161.33);
  assert.equal(r.multaFgts, 873.25);
  assert.equal(r.pagarAte, '2026-06-25');
  assert.equal(r.guiaFgts, 'rescisoria');
});
test('rescisão: justa causa, pedido e acordo', () => {
  const b = { admissao: '2025-03-10', desligamento: '2026-06-15', aviso: 'dispensado' as const, salario: 1621, inicioAquisitivo: '2026-03-10', saldoFgts: 1000 };
  const j = R.calcularRescisao(T, { ...b, motivo: 'justa_causa' });
  assert.equal(j.bruto, 810.5);
  assert.equal(j.multaFgts, 0);
  const p = R.calcularRescisao(T, { ...b, motivo: 'pedido_demissao', aviso: 'nao_cumprido' });
  assert.ok(p.linhas.some((l) => l.codigo === 'aviso_nao_cumprido' && l.valor === 1621));
  assert.equal(p.guiaFgts, 'dae_mensal');
  const a = R.calcularRescisao(T, { ...b, motivo: 'acordo', aviso: 'indenizado' });
  assert.equal(a.diasAviso, 16.5);
  assert.equal(a.multaFgts, R.r2((1000 + a.fgtsRescisao) * 0.2));
});
test('limite de empregados muda em 2027', () => {
  const um = [{ id: 'a', admissao: '2025-01-01', desligamento: null, afastado: false }];
  assert.equal(R.podeContratar(T, '2026-12-31', []).permitido, true);
  assert.equal(R.podeContratar(T, '2026-12-31', um).permitido, false);
  assert.equal(R.podeContratar(T, '2027-01-04', um).permitido, true);
  assert.equal(R.podeContratar(T, '2027-01-04', [...um, { ...um[0], id: 'b' }]).permitido, false);
  assert.equal(R.podeContratar(T, '2026-12-31', [{ ...um[0], afastado: true }]).porSubstituicao, true);
});
test('contrato: salário limitado ao mínimo ou piso', () => {
  const c = { cpf: '52998224725', nascimento: '1995-05-05', admissao: '2026-12-28', salario: 1621, jornadaSemanal: 44, tipoContrato: 'indeterminado' as const, cbo: '521110' };
  assert.deepEqual(R.validarContrato(T, c, '2026-12-22').erros, []);
  assert.match(R.validarContrato(T, { ...c, salario: 2000 }, '2026-12-22').erros[0], /piso da categoria/);
  assert.deepEqual(R.validarContrato(T, { ...c, salario: 2000, pisoCategoria: 2000 }, '2026-12-22').erros, []);
  assert.match(R.validarContrato(T, { ...c, salario: 1500 }, '2026-12-22').erros[0], /abaixo/);
  assert.match(R.validarContrato(T, { ...c, nascimento: '2012-01-01' }, '2026-12-22').erros[0], /16 anos/);
});
test('afastamento por doença: empresa paga 15 dias', () => {
  const a = { motivo: 'doenca' as const, inicio: '2026-11-01', fim: null };
  assert.equal(R.diasSemSalario(T, a, '2026-11', '2026-11-30'), 15);
  assert.equal(R.diasSemSalario(T, a, '2026-12', '2026-12-31'), 30);
});
