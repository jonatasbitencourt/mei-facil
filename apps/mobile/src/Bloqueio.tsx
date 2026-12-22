import * as Local from 'expo-local-authentication';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, View } from 'react-native';
import { ler } from './cofre';
import { cor } from './tema';
import { Botao, Icone, Txt } from './ui';

/** Pede biometria ou senha do aparelho ao abrir e ao voltar depois de 1 minuto fora. */
export function Bloqueio({ children }: { children: ReactNode }) {
  const [trancado, setTrancado] = useState(Platform.OS !== 'web'), saiu = useRef(0), pedindo = useRef(false);
  const pedir = useCallback(async () => {
    if (pedindo.current) return;
    pedindo.current = true;
    try {
      if ((await ler('biometria')) !== '1' || (await Local.getEnrolledLevelAsync()) === Local.SecurityLevel.NONE) return setTrancado(false);
      const r = await Local.authenticateAsync({ promptMessage: 'Abrir o MEI Fácil', cancelLabel: 'Cancelar' });
      if (r.success) setTrancado(false);
    } finally { pedindo.current = false; }
  }, []);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    void pedir();
    const s = AppState.addEventListener('change', async (e) => {
      if (e === 'background') saiu.current = Date.now();
      else if (e === 'active' && saiu.current && Date.now() - saiu.current > 60_000 && (await ler('biometria')) === '1') { saiu.current = 0; setTrancado(true); void pedir(); }
    });
    return () => s.remove();
  }, [pedir]);
  return <>{children}{trancado && <View accessibilityViewIsModal style={{ position: 'absolute', inset: 0, backgroundColor: cor.marca, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 30 }}><Icone nome="lock-closed" tam={52} tinta={cor.branco} /><Txt t="secao" c={cor.branco}>MEI Fácil protegido</Txt><Botao tipo="inverso" aoTocar={pedir}>Desbloquear</Botao></View>}</>;
}
