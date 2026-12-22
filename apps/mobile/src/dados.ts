import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { api } from './api';
import { avisar } from './ui';

/** Busca ao abrir e ao voltar para a tela, sem piscar o conteúdo que já existe. */
export function useDados<T = any>(url: string | null) {
  const [caixa, setCaixa] = useState<{ url: string | null; d: T | null }>({ url: null, d: null }), [erro, setErro] = useState<string | null>(null), n = useRef(0);
  const setDados = useCallback((d: T) => setCaixa({ url, d }), [url]);
  const recarregar = useCallback(async () => {
    if (!url) return;
    const k = ++n.current;
    try { const d = await api<T>(url); if (k === n.current) { setDados(d); setErro(null); } } catch (e) { if (k === n.current) setErro((e as Error).message); }
  }, [url, setDados]);
  useFocusEffect(useCallback(() => { void recarregar(); return () => { n.current++; }; }, [recarregar]));
  return { dados: caixa.url === url ? caixa.d : null, erro, recarregar, setDados };
}
/** Executa uma ação com indicador de espera e mensagem de erro. Devolve o resultado ou undefined. */
export function useAcao() {
  const [ocupado, setOcupado] = useState(false), trava = useRef(false);
  const agir = useCallback(async <T,>(f: () => Promise<T>, sucesso?: string): Promise<T | undefined> => {
    if (trava.current) return;
    trava.current = true; setOcupado(true);
    try { const r = await f(); if (sucesso) avisar(sucesso, 'verde'); return (r ?? (true as T)); }
    catch (e) { avisar((e as Error).message, 'vermelho'); return undefined; }
    finally { trava.current = false; setOcupado(false); }
  }, []);
  return { ocupado, agir };
}
