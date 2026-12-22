import { type Tabelas, vigente } from './tabelas.ts';
import { r2 } from './simei.ts';
import { competenciaDe, diasTrabalhoERepouso, ultimoDia } from './datas.ts';

export interface Linha {
  codigo: string; descricao: string; referencia?: string; tipo: 'provento' | 'desconto' | 'informativo'; valor: number;
}
export function calcularInss(t: Tabelas, comp: string, base: number): number {
  const { faixas } = vigente(t, 'inssEmpregado', comp).dados;
  let total = 0, piso = 0;
  for (const f of faixas) {
    const topo = f.ate ?? Infinity;
    if (base > piso) total += (Math.min(base, topo) - piso) * f.aliquota;
    piso = topo;
  }
  return r2(total);
}
export function calcularIrrf(t: Tabelas, comp: string, tributavel: number, inss: number, dependentes: number): number {
  const d = vigente(t, 'irrf', comp).dados;
  const base = Math.max(0, tributavel - Math.max(inss + dependentes * d.dependente, d.descontoSimplificado));
  const f = d.faixas.find((x) => x.ate === null || base <= x.ate)!;
  const imposto = Math.max(0, base * f.aliquota - (f.deduzir ?? 0));
  let reducao = 0;
  if (d.reducao) {
    if (tributavel <= d.reducao.ateIsencao) reducao = d.reducao.maximo;
    else if (tributavel <= d.reducao.ateParcial) reducao = d.reducao.constante - d.reducao.fator * tributavel;
  }
  return r2(Math.max(0, imposto - reducao));
}

export interface LancamentoExtra {
  descricao: string; valor: number;
  /** `variavel` = gratificação, comissão, gorjeta, abono: descumpre o limite salarial do MEI. */
  natureza?: 'indenizatoria' | 'salarial' | 'variavel';
}
export interface FeriasNaFolha { dias: number; bruto: number; inss: number; irrf: number }
export interface EntradaFolha {
  competencia: string; salario: number; jornadaSemanal: number; admissao: string;
  dependentesIr?: number; filhosSalarioFamilia?: number;
  horasExtras?: number; horasExtrasDomingo?: number; horasNoturnas?: number;
  faltasDias?: number; dsrPerdidos?: number; atrasosHoras?: number;
  insalubridade?: 0 | 10 | 20 | 40; periculosidade?: boolean; valeTransporte?: boolean;
  outrosProventos?: LancamentoExtra[]; outrosDescontos?: LancamentoExtra[];
  /** Dias da competência pagos pelo INSS, não pela empresa. */
  diasAfastadoInss?: number;
  /** Acidente de trabalho e maternidade mantêm o FGTS durante o afastamento. */
  fgtsNoAfastamento?: boolean;
  ferias?: FeriasNaFolha | null;
}
export interface Encargos { inssEmpregado: number; cppPatronal: number; fgts: number; salarioFamilia: number; total: number }
export interface ResultadoFolha {
  linhas: Linha[]; bruto: number; descontos: number; liquido: number;
  baseInss: number; baseFgts: number; baseIrrf: number;
  inss: number; irrf: number; fgts: number; cppPatronal: number; salarioFamilia: number;
  dae: Encargos; custoEmpresa: number; alertas: string[]; fontes: string[];
}
export function montarDae(inss: number, cpp: number, fgts: number, salFam: number): Encargos {
  // O salário-família é abatido da contribuição previdenciária, até o limite dela.
  const abatido = Math.min(salFam, r2(inss + cpp));
  return { inssEmpregado: inss, cppPatronal: cpp, fgts, salarioFamilia: abatido, total: r2(inss + cpp + fgts - abatido) };
}

/** Dias de salário devidos na competência (mês comercial de 30 dias). */
export function diasContratuais(comp: string, admissao: string): number {
  if (competenciaDe(admissao) !== comp) return admissao.slice(0, 7) < comp ? 30 : 0;
  const dia = +admissao.slice(8);
  return dia === 1 ? 30 : Math.min(30, ultimoDia(comp) - dia + 1);
}

export function calcularFolha(t: Tabelas, e: EntradaFolha): ResultadoFolha {
  const c = e.competencia;
  const enc = vigente(t, 'encargos', c), tr = vigente(t, 'trabalhista', c), sm = vigente(t, 'salarioMinimo', c);
  const inssTab = vigente(t, 'inssEmpregado', c), irTab = vigente(t, 'irrf', c), sf = vigente(t, 'salarioFamilia', c);
  const linhas: Linha[] = [], alertas: string[] = [];
  const add = (tipo: Linha['tipo'], codigo: string, descricao: string, valor: number, referencia?: string) => {
    const v = r2(valor);
    if (v > 0) linhas.push({ tipo, codigo, descricao, valor: v, referencia });
    return v > 0 ? v : 0;
  };
  const dia = e.salario / 30, hora = e.salario / (e.jornadaSemanal * 5); // 44h semanais = divisor 220
  const contratuais = diasContratuais(c, e.admissao);
  const diasFerias = Math.min(e.ferias?.dias ?? 0, contratuais);
  const afastado = Math.min(e.diasAfastadoInss ?? 0, contratuais - diasFerias);
  const dias = Math.max(0, contratuais - diasFerias - afastado);

  let salarial = add('provento', 'salario', 'Salário', dia * dias, `${dias} dias`);
  const variaveis =
    add('provento', 'he50', 'Horas extras', (e.horasExtras ?? 0) * hora * (1 + tr.dados.horaExtra), `${e.horasExtras ?? 0} h`) +
    add('provento', 'he100', 'Horas extras em domingos e feriados', (e.horasExtrasDomingo ?? 0) * hora * (1 + tr.dados.horaExtraDomingo), `${e.horasExtrasDomingo ?? 0} h`) +
    // Hora noturna reduzida: 52min30s (CLT, art. 73, § 1º).
    add('provento', 'noturno', 'Adicional noturno', (e.horasNoturnas ?? 0) * (60 / 52.5) * hora * tr.dados.adicionalNoturno, `${e.horasNoturnas ?? 0} h`);
  salarial += variaveis;
  if (variaveis > 0) {
    const { uteis, repouso } = diasTrabalhoERepouso(c);
    salarial += add('provento', 'dsr', 'Descanso semanal sobre horas extras e noturnas', (variaveis / uteis) * repouso, `${repouso}/${uteis} dias`);
  }
  if (e.insalubridade && e.periculosidade) alertas.push('Insalubridade e periculosidade não são acumuladas; foi aplicado só o maior adicional.');
  const insal = (sm.dados.valor * (e.insalubridade ?? 0)) / 100 / 30 * dias;
  const peric = e.periculosidade ? dia * dias * tr.dados.periculosidade : 0;
  if (peric >= insal) salarial += add('provento', 'periculosidade', 'Adicional de periculosidade', peric);
  else salarial += add('provento', 'insalubridade', 'Adicional de insalubridade', insal, `${e.insalubridade}% do mínimo`);

  let indenizatorio = 0;
  for (const p of e.outrosProventos ?? []) {
    const v = add('provento', 'outro', p.descricao, p.valor);
    if (p.natureza === 'indenizatoria') indenizatorio += v; else salarial += v;
    if (p.natureza === 'variavel') alertas.push(`"${p.descricao}": gratificação, comissão, gorjeta e abono descumprem o limite salarial do empregado do MEI (Resolução CGSN 140/2018, art. 105) e podem causar desenquadramento.`);
  }
  let reducoes = 0, descontos = 0;
  const faltas = add('desconto', 'faltas', 'Faltas', dia * (e.faltasDias ?? 0), `${e.faltasDias ?? 0} dias`)
    + add('desconto', 'dsr_perdido', 'Descanso semanal perdido por falta', dia * (e.dsrPerdidos ?? 0), `${e.dsrPerdidos ?? 0} dias`)
    + add('desconto', 'atrasos', 'Atrasos', hora * (e.atrasosHoras ?? 0), `${e.atrasosHoras ?? 0} h`);
  reducoes += faltas;
  descontos += faltas;

  const f = e.ferias;
  if (f) add('provento', 'ferias', 'Férias e 1/3', f.bruto, `${f.dias} dias`);
  const baseMes = Math.max(0, r2(salarial - reducoes));
  const baseInss = r2(baseMes + (f?.bruto ?? 0));
  const inss = calcularInss(t, c, baseInss);
  const inssMes = r2(Math.max(0, inss - (f?.inss ?? 0)));
  const irrf = calcularIrrf(t, c, baseMes, inssMes, e.dependentesIr ?? 0);
  descontos += add('desconto', 'inss', 'INSS do empregado', inss);
  descontos += add('desconto', 'irrf', 'Imposto de renda (IRRF)', irrf);
  if (f) {
    descontos += add('desconto', 'irrf_ferias', 'IRRF retido nas férias', f.irrf);
    descontos += add('desconto', 'ferias_pagas', 'Férias já pagas ao empregado', f.bruto - f.inss - f.irrf);
  }
  if (e.valeTransporte) descontos += add('desconto', 'vt', 'Vale-transporte', dia * dias * tr.dados.descontoValeTransporte, `${r2(tr.dados.descontoValeTransporte * 100)}% do salário`);
  for (const d of e.outrosDescontos ?? []) descontos += add('desconto', 'outro_desconto', d.descricao, d.valor);

  const temDireito = baseInss > 0 && baseInss <= sf.dados.limiteRemuneracao;
  // Cota proporcional nos meses de admissão.
  const salarioFamilia = temDireito && afastado < contratuais
    ? add('provento', 'sal_familia', 'Salário-família', sf.dados.cota * (e.filhosSalarioFamilia ?? 0) * (contratuais / 30), `${e.filhosSalarioFamilia ?? 0} filho(s)`) : 0;

  const bruto = r2(salarial + indenizatorio + (f?.bruto ?? 0) + salarioFamilia);
  descontos = r2(descontos);
  const liquido = r2(bruto - descontos);
  if (liquido < 0) alertas.push('Os descontos são maiores que os proventos. Revise os lançamentos.');
  if (irrf > 0 || (f?.irrf ?? 0) > 0) alertas.push('O imposto de renda retido não entra na guia DAE: é recolhido em DARF separado.');
  const baseFgts = r2(baseInss + (e.fgtsNoAfastamento ? dia * afastado : 0));
  const fgts = r2(baseFgts * enc.dados.fgts), cpp = r2(baseInss * enc.dados.cppPatronal);
  add('informativo', 'fgts', 'FGTS (pago pela empresa)', fgts);
  add('informativo', 'cpp', 'INSS patronal (pago pela empresa)', cpp);
  return {
    linhas, bruto, descontos, liquido, baseInss, baseFgts, baseIrrf: baseMes, inss, irrf, fgts, cppPatronal: cpp, salarioFamilia,
    dae: montarDae(inss, cpp, fgts, salarioFamilia), custoEmpresa: r2(bruto - faltas - salarioFamilia + fgts + cpp), alertas,
    fontes: [inssTab.fonte, irTab.fonte, sf.fonte, enc.fonte, tr.fonte],
  };
}

/** Avos de 13º no ano: mês com 15 dias ou mais de contrato vale 1/12. */
export function avosDecimo(ano: number, admissao: string, ate: string): number {
  let n = 0;
  for (let m = 1; m <= 12; m++) {
    const comp = `${ano}-${String(m).padStart(2, '0')}`;
    if (comp < admissao.slice(0, 7) || comp > ate.slice(0, 7)) continue;
    const de = comp === admissao.slice(0, 7) ? +admissao.slice(8) : 1;
    const fim = comp === ate.slice(0, 7) ? +ate.slice(8) : ultimoDia(comp);
    if (fim - de + 1 >= 15) n++;
  }
  return n;
}
export interface ResultadoDecimo {
  avos: number; integral: number; primeiraParcela: number; inss: number; irrf: number; segundaParcela: number;
  fgtsPrimeira: number; fgtsSegunda: number; cppPatronal: number; linhas: Linha[]; fontes: string[]; dae: Encargos;
}
export function calcularDecimo(t: Tabelas, ano: number, e: { salario: number; mediaVariaveis?: number; admissao: string; dependentesIr?: number }): ResultadoDecimo {
  const c = `${ano}-12`;
  const enc = vigente(t, 'encargos', c);
  const avos = avosDecimo(ano, e.admissao, `${ano}-12-31`);
  const integral = r2(((e.salario + (e.mediaVariaveis ?? 0)) * avos) / 12);
  const primeiraParcela = r2(integral / 2);
  const inss = calcularInss(t, c, integral), irrf = calcularIrrf(t, c, integral, inss, e.dependentesIr ?? 0);
  const segundaParcela = r2(integral - primeiraParcela - inss - irrf);
  const cpp = r2(integral * enc.dados.cppPatronal);
  const linhas: Linha[] = [
    { tipo: 'provento', codigo: 'decimo', descricao: '13º salário', referencia: `${avos}/12`, valor: integral },
    { tipo: 'desconto', codigo: 'decimo_adiantado', descricao: 'Primeira parcela já paga', valor: primeiraParcela },
    { tipo: 'desconto', codigo: 'inss', descricao: 'INSS sobre o 13º', valor: inss },
  ];
  if (irrf) linhas.push({ tipo: 'desconto', codigo: 'irrf', descricao: 'IRRF sobre o 13º', valor: irrf });
  return {
    avos, integral, primeiraParcela, inss, irrf, segundaParcela, linhas,
    fgtsPrimeira: r2(primeiraParcela * enc.dados.fgts), fgtsSegunda: r2((integral - primeiraParcela) * enc.dados.fgts), cppPatronal: cpp,
    // O FGTS do 13º acompanha o DAE mensal; a guia anual traz a parte previdenciária.
    dae: montarDae(inss, cpp, 0, 0),
    fontes: ['Lei 4.090/1962', 'Lei 4.749/1965', vigente(t, 'inssEmpregado', c).fonte, enc.fonte],
  };
}
