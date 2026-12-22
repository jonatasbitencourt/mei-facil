import { Redirect, Stack } from 'expo-router';
import { useSessao } from '../../../sessao';
/** Perfil sem empregado não chega a nenhuma tela trabalhista, nem digitando o endereço. */
export default function AreaEmpregado() {
  const { empresa } = useSessao();
  return empresa?.possuiEmpregado ? <Stack screenOptions={{ headerShown: false }} /> : <Redirect href="/" />;
}
