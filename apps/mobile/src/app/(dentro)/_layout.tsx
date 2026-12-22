import { Redirect, Stack } from 'expo-router';
import { useSessao } from '../../sessao';
export default function Dentro() {
  const { estado, empresa, escolhaPendente } = useSessao();
  if (estado !== 'dentro') return <Redirect href="/apresentacao" />;
  if (!empresa) return <Redirect href="/empresa-nova" />;
  if (escolhaPendente) return <Redirect href="/empresas" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
