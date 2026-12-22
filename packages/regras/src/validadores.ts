export const soDigitos = (s: string) => s.replace(/\D/g, '');

export function cpfValido(v: string): boolean {
  const c = soDigitos(v);
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  const dv = (n: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += +c[i] * (n + 1 - i);
    return ((s * 10) % 11) % 10;
  };
  return dv(9) === +c[9] && dv(10) === +c[10];
}
/** Aceita também o CNPJ alfanumérico (IN RFB 2.229/2024): valor do caractere = código ASCII - 48. */
export const limparCnpj = (v: string) => v.toUpperCase().replace(/[^0-9A-Z]/g, '');
export function cnpjValido(v: string): boolean {
  const c = limparCnpj(v);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c) || /^(.)\1+$/.test(c)) return false;
  const dv = (n: number) => {
    let s = 0;
    for (let i = n - 1, p = 2; i >= 0; i--, p = p === 9 ? 2 : p + 1) s += (c.charCodeAt(i) - 48) * p;
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === +c[12] && dv(13) === +c[13];
}
