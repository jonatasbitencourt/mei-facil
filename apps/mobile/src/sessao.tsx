import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, definirAoExpirar, definirToken, ErroApi } from './api';
import { gravar, ler } from './cofre';

export interface Empresa { id: string; cnpj: string; cpf: string; nome: string; fantasia: string; abertura: string; opcaoSimei: string; atividade: string; caminhoneiro: boolean; possuiEmpregado: boolean; esocialOrigem: string; integraAutorizado: boolean; demo: boolean; [k: string]: any }
interface Sessao {
  estado: 'carregando' | 'fora' | 'dentro' | 'erro'; eu: any; empresas: Empresa[]; empresa: Empresa | null;
  /** Entrou agora na conta com mais de um CNPJ e ainda não disse qual abrir. */
  escolhaPendente: boolean;
  entrar: (token: string) => Promise<void>; sair: () => Promise<void>; recarregar: () => Promise<void>; escolher: (id: string) => Promise<void>;
}
const Ctx = createContext<Sessao>(null as never);
export const useSessao = () => useContext(Ctx);
/** Telas internas: a empresa existe porque a navegação só libera depois do cadastro. */
export const useEmpresa = () => { const { empresa } = useSessao(); return { empresa: empresa!, base: `/empresas/${empresa?.id}` }; };

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Sessao['estado']>('carregando');
  const [eu, setEu] = useState<any>(null), [empresas, setEmpresas] = useState<Empresa[]>([]), [ativa, setAtiva] = useState<string | null>(null), [recemEntrou, setRecemEntrou] = useState(false);

  const limpar = useCallback(async () => { definirToken(null); setEstado('fora'); setRecemEntrou(false); setEu(null); setEmpresas([]); setAtiva(null); await gravar('token', null); await gravar('empresa', null); }, []);
  const recarregar = useCallback(async () => {
    try {
      const [u, e, a] = [await api('/eu'), await api<Empresa[]>('/empresas'), await ler('empresa')];
      setEu(u); setEmpresas(e); setAtiva(e.some((x) => x.id === a) ? a : (e[0]?.id ?? null)); setEstado('dentro');
    } catch (x) { if (!(x instanceof ErroApi && x.status === 401)) setEstado((s) => (s === 'dentro' ? s : 'erro')); }
  }, []);
  useEffect(() => {
    definirAoExpirar(() => { void limpar(); });
    void (async () => { const t = await ler('token'); if (!t) return setEstado('fora'); definirToken(t); await recarregar(); })();
  }, [limpar, recarregar]);

  const valor = useMemo<Sessao>(() => ({
    estado, eu, empresas, empresa: empresas.find((e) => e.id === ativa) ?? null, escolhaPendente: recemEntrou && empresas.length > 1, recarregar,
    entrar: async (t) => { definirToken(t); await gravar('token', t); setRecemEntrou(true); await recarregar(); },
    sair: async () => { await api('/push', 'DELETE').catch(() => {}); await api('/eu/sessoes/atual', 'DELETE').catch(() => {}); await limpar(); },
    escolher: async (id) => { await gravar('empresa', id); setAtiva(id); setRecemEntrou(false); },
  }), [estado, eu, empresas, ativa, recemEntrou, recarregar, limpar]);
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}
