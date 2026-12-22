import { Redirect, Stack } from 'expo-router';
import { useSessao } from '../../sessao';
export default function Fora() {
  const { estado } = useSessao();
  return estado === 'dentro' ? <Redirect href="/" /> : <Stack screenOptions={{ headerShown: false }} />;
}
