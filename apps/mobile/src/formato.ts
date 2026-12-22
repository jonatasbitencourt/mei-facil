export const digitos = (s: string) => s.replace(/\D/g, '');
export const reais = (n: number | null | undefined) => n == null ? '—' : `${n < 0 ? '-' : ''}R$ ${Math.abs(n).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
export const dataBr = (iso?: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—');
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const mesNome = (comp: string) => `${MESES[+comp.slice(5, 7) - 1]} de ${comp.slice(0, 4)}`;
export const mesCurto = (comp: string) => `${MESES[+comp.slice(5, 7) - 1].slice(0, 3)}/${comp.slice(0, 4)}`;
export const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
export function somarMes(comp: string, n: number) { const d = new Date(Date.UTC(+comp.slice(0, 4), +comp.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 7); }
export const diasAte = (iso: string, de = hoje()) => Math.round((Date.parse(iso) - Date.parse(de)) / 86_400_000);
export const emQuantosDias = (iso: string) => { const n = diasAte(iso); return n === 0 ? 'vence hoje' : n === 1 ? 'vence amanhã' : n > 1 ? `vence em ${n} dias` : n === -1 ? 'venceu ontem' : `venceu há ${-n} dias`; };

const mascara = (d: string, m: string) => { let i = 0, r = ''; for (const c of m) { if (i >= d.length) break; r += c === '#' ? d[i++] : c; } return r; };
export const mascaras = {
  cpf: (s: string) => mascara(digitos(s).slice(0, 11), '###.###.###-##'),
  cnpj: (s: string) => mascara(s.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 14), '##.###.###/####-##'),
  cep: (s: string) => mascara(digitos(s).slice(0, 8), '#####-###'), cnae: (s: string) => mascara(digitos(s).slice(0, 7), '####-#/##'), cbo: (s: string) => mascara(digitos(s).slice(0, 6), '####-##'),
  telefone: (s: string) => { const d = digitos(s).slice(0, 11); return mascara(d, d.length > 10 ? '(##) #####-####' : '(##) ####-####'); }, data: (s: string) => mascara(digitos(s).slice(0, 8), '##/##/####'),
};
/** dd/mm/aaaa → AAAA-MM-DD, ou null se a data não existir. */
export function paraIso(br: string): string | null {
  const m = br.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`, d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}
