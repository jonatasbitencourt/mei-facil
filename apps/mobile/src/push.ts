import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { api } from './api';

if (Platform.OS !== 'web') Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });

/** Devolve o motivo quando não é possível ativar. */
export async function ativarPush(): Promise<string | null> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (Platform.OS === 'web' || !Device.isDevice) return 'Avisos no aparelho funcionam só no celular. Aqui eles aparecem dentro do app.';
  if (!projectId) return 'Avisos no aparelho ainda não foram configurados nesta versão. Eles aparecem dentro do app.';
  // eslint-disable-next-line import/namespace -- enum exportado, que o plugin não reconhece
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'Prazos e obrigações', importance: Notifications.AndroidImportance.HIGH });
  let p = await Notifications.getPermissionsAsync();
  if (!p.granted) p = await Notifications.requestPermissionsAsync();
  if (!p.granted) return 'Permita as notificações do MEI Fácil nos ajustes do celular.';
  await api('/push', 'POST', { token: (await Notifications.getExpoPushTokenAsync({ projectId })).data });
  return null;
}
export function aoTocarPush(abrir: (rota: string) => void) {
  if (Platform.OS === 'web') return () => {};
  const s = Notifications.addNotificationResponseReceivedListener((r) => { const rota = r.notification.request.content.data?.rota; if (typeof rota === 'string' && rota.startsWith('/')) abrir(rota); });
  return () => s.remove();
}
