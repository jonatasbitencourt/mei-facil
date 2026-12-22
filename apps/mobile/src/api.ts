import Constants from 'expo-constants';

/** Em desenvolvimento usa o computador que serve o app; em produção defina EXPO_PUBLIC_API_URL (https). */
const host = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost';
export const API = process.env.EXPO_PUBLIC_API_URL ?? `http://${host}:3333`;
export class ErroApi extends Error {
  codigo: string; status: number; detalhes: any;
  constructor(status: number, codigo: string, mensagem: string, detalhes?: any) { super(mensagem); this.status = status; this.codigo = codigo; this.detalhes = detalhes; }
}
let token: string | null = null, aoExpirar = () => {};
export const definirToken = (t: string | null) => { token = t; };
export const definirAoExpirar = (f: () => void) => { aoExpirar = f; };

export async function api<T = any>(url: string, metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET', corpo?: unknown): Promise<T> {
  const ctl = new AbortController(), relogio = setTimeout(() => ctl.abort(), 75_000), usado = token;
  let r: Response;
  try {
    r = await fetch(`${API}/v1${url}`, { method: metodo, signal: ctl.signal, headers: { ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(usado ? { Authorization: `Bearer ${usado}` } : {}) }, body: corpo !== undefined ? JSON.stringify(corpo) : undefined });
  } catch { throw new ErroApi(0, 'sem_conexao', 'Sem conexão com o servidor. Verifique a internet e tente de novo.'); }
  finally { clearTimeout(relogio); }
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    if (r.status === 401 && usado && usado === token) aoExpirar();
    throw new ErroApi(r.status, j?.erro ?? 'erro', j?.mensagem ?? 'Algo deu errado. Tente de novo.', j?.detalhes);
  }
  return j as T;
}
