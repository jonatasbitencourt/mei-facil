import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
/** Celular: Keychain/Keystore. Web (só desenvolvimento): localStorage, porque a conta sem e-mail se perde junto com o token. */
const web = Platform.OS === 'web';
export const ler = async (k: string) => (web ? localStorage.getItem(k) : SecureStore.getItemAsync(k));
export const gravar = async (k: string, v: string | null) => {
  if (web) { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
  else if (v === null) await SecureStore.deleteItemAsync(k);
  else await SecureStore.setItemAsync(k, v, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
};
