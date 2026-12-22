/** Datas em texto AAAA-MM-DD e competências em AAAA-MM, sempre em UTC, sem surpresa de fuso. */
const MS = 86_400_000;
export const paraData = (iso: string) => new Date(`${iso}T00:00:00Z`);
export const paraIso = (d: Date) => d.toISOString().slice(0, 10);
export const somarDias = (iso: string, n: number) => paraIso(new Date(paraData(iso).getTime() + n * MS));
export const diasEntre = (a: string, b: string) => Math.round((paraData(b).getTime() - paraData(a).getTime()) / MS);
export const diaSemana = (iso: string) => paraData(iso).getUTCDay();
export const competenciaDe = (iso: string) => iso.slice(0, 7);
export const ultimoDia = (comp: string) => new Date(Date.UTC(+comp.slice(0, 4), +comp.slice(5, 7), 0)).getUTCDate();
export const fimDoMes = (comp: string) => `${comp}-${String(ultimoDia(comp)).padStart(2, '0')}`;

export function dataValida(iso: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(paraData(iso).getTime()) && paraIso(paraData(iso)) === iso;
}
export function somarMeses(comp: string, n: number): string {
  const d = new Date(Date.UTC(+comp.slice(0, 4), +comp.slice(5, 7) - 1 + n, 1));
  return paraIso(d).slice(0, 7);
}
/** Soma meses preservando o dia; 31/01 + 1 mês = 28/02. */
export function somarMesesData(iso: string, n: number): string {
  const comp = somarMeses(iso.slice(0, 7), n);
  return `${comp}-${String(Math.min(+iso.slice(8), ultimoDia(comp))).padStart(2, '0')}`;
}
export function competenciasEntre(ini: string, fim: string): string[] {
  const r: string[] = [];
  for (let c = ini; c <= fim; c = somarMeses(c, 1)) r.push(c);
  return r;
}
/** Data de hoje no fuso de Brasília. */
export const hojeBrasil = (agora = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);

function pascoa(ano: number): string {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = b >> 2, e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}
export interface Feriado { data: string; nome: string; tipo: 'nacional' | 'bancario' }
const cache = new Map<number, Feriado[]>();
export function feriados(ano: number): Feriado[] {
  let r = cache.get(ano);
  if (r) return r;
  const p = pascoa(ano);
  const n = (data: string, nome: string): Feriado => ({ data: `${ano}-${data}`, nome, tipo: 'nacional' });
  r = [
    n('01-01', 'Confraternização Universal'), n('04-21', 'Tiradentes'), n('05-01', 'Dia do Trabalho'),
    n('09-07', 'Independência'), n('10-12', 'Nossa Senhora Aparecida'), n('11-02', 'Finados'),
    n('11-15', 'Proclamação da República'), n('12-25', 'Natal'),
    { data: somarDias(p, -2), nome: 'Paixão de Cristo', tipo: 'nacional' },
    { data: somarDias(p, -48), nome: 'Carnaval (segunda)', tipo: 'bancario' },
    { data: somarDias(p, -47), nome: 'Carnaval (terça)', tipo: 'bancario' },
    { data: somarDias(p, 60), nome: 'Corpus Christi', tipo: 'bancario' },
  ];
  if (ano >= 2024) r.push(n('11-20', 'Consciência Negra'));
  r.sort((x, y) => x.data.localeCompare(y.data));
  cache.set(ano, r);
  return r;
}
/** `extras`: feriados estaduais/municipais informados. */
export const ehFeriado = (iso: string, extras: string[] = [], soNacional = false) =>
  extras.includes(iso) || feriados(+iso.slice(0, 4)).some((f) => f.data === iso && (!soNacional || f.tipo === 'nacional'));
export const ehDiaUtilBancario = (iso: string, extras: string[] = []) =>
  diaSemana(iso) !== 0 && diaSemana(iso) !== 6 && !ehFeriado(iso, extras);
export function ajustarDiaUtil(iso: string, regra: 'prorroga' | 'antecipa', extras: string[] = []): string {
  let d = iso;
  while (!ehDiaUtilBancario(d, extras)) d = somarDias(d, regra === 'prorroga' ? 1 : -1);
  return d;
}

/** DAS-MEI: dia 20 do mês seguinte; sem expediente bancário, passa para o próximo dia útil. */
export const vencimentoDas = (comp: string, extras: string[] = []) =>
  ajustarDiaUtil(`${somarMeses(comp, 1)}-20`, 'prorroga', extras);
/** DAE do MEI: dia 20 do mês seguinte; em dia não útil, ANTECIPA (Manual Web MEI, item 4.3.1). */
export const vencimentoDae = (comp: string, extras: string[] = []) =>
  ajustarDiaUtil(`${somarMeses(comp, 1)}-20`, 'antecipa', extras);
/** 13º (segunda parcela e guia anual): 20/12, antecipado. */
export const vencimentoDecimo = (ano: number, extras: string[] = []) => ajustarDiaUtil(`${ano}-12-20`, 'antecipa', extras);
/** DASN-SIMEI: último dia de maio do ano seguinte. */
export const prazoDasn = (anoCalendario: number) => `${anoCalendario + 1}-05-31`;
/** Salário: até o 5º dia útil do mês seguinte (CLT, art. 459, § 1º). Sábado conta como útil. */
export function prazoSalario(comp: string, extras: string[] = []): string {
  let d = `${somarMeses(comp, 1)}-01`;
  for (let n = 0; ; d = somarDias(d, 1)) {
    if (diaSemana(d) !== 0 && !ehFeriado(d, extras, true) && ++n === 5) return d;
  }
}
/** Dias úteis (segunda a sábado) e de repouso (domingos e feriados nacionais) da competência, para o DSR. */
export function diasTrabalhoERepouso(comp: string, extras: string[] = []) {
  let uteis = 0, repouso = 0;
  for (let i = 1; i <= ultimoDia(comp); i++) {
    const d = `${comp}-${String(i).padStart(2, '0')}`;
    if (diaSemana(d) === 0 || ehFeriado(d, extras, true)) repouso++; else uteis++;
  }
  return { uteis, repouso };
}
