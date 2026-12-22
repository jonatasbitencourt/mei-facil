import { type Tabelas, vigente } from './tabelas.ts';
import { r2 } from './simei.ts';
import { calcularInss, calcularIrrf, type FeriasNaFolha, type Linha } from './folha.ts';
import { competenciaDe, diaSemana, diasEntre, ehFeriado, fimDoMes, somarDias, somarMesesData } from './datas.ts';

export interface PeriodoAquisitivo {
  numero: number; inicio: string; fim: string; concessivoFim: string; completo: boolean; vencido: boolean; diasUsados: number; saldo: number;
}
/** CLT, art. 130: dias de férias conforme as faltas injustificadas do período. */
export const diasPorFaltas = (faltas: number) => (faltas <= 5 ? 30 : faltas <= 14 ? 24 : faltas <= 23 ? 18 : faltas <= 32 ? 12 : 0);

export function periodosAquisitivos(admissao: string, hoje: string, usados: Record<string, number> = {}, faltas: Record<string, number> = {}): PeriodoAquisitivo[] {
  const r: PeriodoAquisitivo[] = [];
  for (let n = 0; n < 60; n++) {
    const inicio = somarMesesData(admissao, 12 * n);
    if (inicio > hoje) break;
    const fim = somarDias(somarMesesData(admissao, 12 * (n + 1)), -1);
    const concessivoFim = somarDias(somarMesesData(admissao, 12 * (n + 2)), -1);
    const direito = diasPorFaltas(faltas[inicio] ?? 0), diasUsados = usados[inicio] ?? 0;
    const completo = fim < hoje, saldo = Math.max(0, direito - diasUsados);
    r.push({ numero: n + 1, inicio, fim, concessivoFim, completo, diasUsados, saldo, vencido: completo && saldo > 0 && concessivoFim < hoje });
  }
  return r;
}

export interface ValidacaoFerias { erros: string[]; avisos: string[]; dobro: boolean; pagarAte: string; avisarAte: string; fim: string; retorno: string }
export function validarFerias(e: { inicio: string; dias: number; abonoDias: number; hoje: string; periodo: PeriodoAquisitivo; parcelasAnteriores: number[]; ultimaParcelaPlanejada?: boolean }): ValidacaoFerias {
  const erros: string[] = [], avisos: string[] = [];
  const fim = somarDias(e.inicio, e.dias - 1);
  if (e.inicio <= e.periodo.fim) erros.push('As férias só podem começar depois que o período aquisitivo de 12 meses terminar.');
  if (e.dias < 5) erros.push('Cada período de férias precisa ter no mínimo 5 dias corridos.');
  if (e.abonoDias < 0 || e.abonoDias > 10) erros.push('O empregado pode vender no máximo 10 dias (1/3 das férias).');
  if (e.dias + e.abonoDias > e.periodo.saldo) erros.push(`O saldo deste período é de ${e.periodo.saldo} dias.`);
  const parcelas = [...e.parcelasAnteriores, e.dias];
  if (parcelas.length > 3) erros.push('As férias podem ser divididas em até 3 períodos.');
  const resta = e.periodo.saldo - e.dias - e.abonoDias;
  if (parcelas.length > 1 || resta > 0) {
    if (!parcelas.some((d) => d >= 14) && resta < 14) erros.push('Ao dividir as férias, um dos períodos precisa ter pelo menos 14 dias corridos.');
    if (resta > 0 && resta < 5) erros.push(`Sobrariam ${resta} dias, e o menor período permitido é de 5 dias.`);
    avisos.push('Dividir as férias depende da concordância do empregado.');
  }
  for (let i = 1; i <= 2; i++) {
    const d = somarDias(e.inicio, i);
    if (diaSemana(d) === 0 || ehFeriado(d, [], true)) { erros.push('As férias não podem começar nos 2 dias antes de feriado ou do descanso semanal.'); break; }
  }
  if (diaSemana(e.inicio) === 0 || ehFeriado(e.inicio, [], true)) erros.push('As férias não podem começar em domingo ou feriado.');
  const avisarAte = somarDias(e.inicio, -30), pagarAte = somarDias(e.inicio, -2);
  if (avisarAte < e.hoje) avisos.push('O aviso de férias deve ser entregue com 30 dias de antecedência, e esse prazo já passou.');
  if (pagarAte < e.hoje) avisos.push('O pagamento deve ser feito até 2 dias antes do início, e esse prazo já passou.');
  const dobro = fim > e.periodo.concessivoFim;
  if (dobro) avisos.push('Parte das férias cai fora do período concessivo. O valor é devido em dobro (CLT, art. 137).');
  return { erros, avisos, dobro, pagarAte, avisarAte, fim, retorno: somarDias(fim, 1) };
}

export interface ResultadoFerias {
  linhas: Linha[]; ferias: number; terco: number; abono: number; dobra: number; bruto: number; inss: number; irrf: number; liquido: number; fgts: number; fontes: string[];
}
export function calcularFerias(t: Tabelas, e: { salario: number; mediaVariaveis?: number; inicio: string; dias: number; abonoDias?: number; dependentesIr?: number; dobro?: boolean }): ResultadoFerias {
  const c = competenciaDe(e.inicio);
  const tr = vigente(t, 'trabalhista', c), enc = vigente(t, 'encargos', c);
  const dia = (e.salario + (e.mediaVariaveis ?? 0)) / 30;
  const ferias = r2(dia * e.dias), terco = r2(ferias * tr.dados.tercoFerias);
  const abono = r2(dia * (e.abonoDias ?? 0) * (1 + tr.dados.tercoFerias));
  const dobra = e.dobro ? r2(ferias + terco) : 0;
  const tributavel = r2(ferias + terco);
  const inss = calcularInss(t, c, tributavel), irrf = calcularIrrf(t, c, tributavel, inss, e.dependentesIr ?? 0);
  const linhas: Linha[] = [
    { tipo: 'provento', codigo: 'ferias', descricao: 'Férias', referencia: `${e.dias} dias`, valor: ferias },
    { tipo: 'provento', codigo: 'terco', descricao: '1/3 constitucional', valor: terco },
  ];
  if (abono) linhas.push({ tipo: 'provento', codigo: 'abono', descricao: 'Dias vendidos com 1/3', referencia: `${e.abonoDias} dias`, valor: abono });
  if (dobra) linhas.push({ tipo: 'provento', codigo: 'dobra', descricao: 'Dobra por atraso (CLT, art. 137)', valor: dobra });
  if (inss) linhas.push({ tipo: 'desconto', codigo: 'inss', descricao: 'INSS', valor: inss });
  if (irrf) linhas.push({ tipo: 'desconto', codigo: 'irrf', descricao: 'IRRF', valor: irrf });
  const bruto = r2(tributavel + abono + dobra);
  return { linhas, ferias, terco, abono, dobra, bruto, inss, irrf, liquido: r2(bruto - inss - irrf), fgts: r2(tributavel * enc.dados.fgts),
    fontes: ['CLT, arts. 129 a 145', 'CF, art. 7º, XVII', vigente(t, 'inssEmpregado', c).fonte] };
}

/** Rateia as férias pela competência (só a parte tributável; abono e dobra não têm INSS nem FGTS). */
export function feriasNaCompetencia(f: { inicio: string; dias: number; ferias: number; terco: number; inss: number; irrf: number }, comp: string): FeriasNaFolha | null {
  const fim = somarDias(f.inicio, f.dias - 1);
  const de = f.inicio > `${comp}-01` ? f.inicio : `${comp}-01`, ate = fim < fimDoMes(comp) ? fim : fimDoMes(comp);
  if (de > ate) return null;
  const dias = diasEntre(de, ate) + 1, p = dias / f.dias;
  return { dias, bruto: r2((f.ferias + f.terco) * p), inss: r2(f.inss * p), irrf: r2(f.irrf * p) };
}
