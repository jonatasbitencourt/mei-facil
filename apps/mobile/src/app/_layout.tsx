import { AtkinsonHyperlegibleNext_400Regular, AtkinsonHyperlegibleNext_600SemiBold, AtkinsonHyperlegibleNext_800ExtraBold, useFonts } from '@expo-google-fonts/atkinson-hyperlegible-next';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Image, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Bloqueio } from '../Bloqueio';
import { aoTocarPush } from '../push';
import { ProvedorSessao, useSessao } from '../sessao';
import { cor } from '../tema';
import { Botao, Mensagens, Txt } from '../ui';

void SplashScreen.preventAutoHideAsync();

function Navegacao() {
  const { estado, recarregar } = useSessao(), r = useRouter();
  useEffect(() => (estado === 'dentro' ? aoTocarPush((rota) => r.push(rota as never)) : undefined), [estado, r]);
  if (estado === 'carregando' || estado === 'erro') return (
    <View style={{ flex: 1, backgroundColor: cor.marca, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 28 }}>
      <Image source={require('../../assets/splash-icon.png')} style={{ width: 150, height: 150 }} accessibilityLabel="MEI Fácil" />
      <Txt t="titulo" c={cor.branco}>MEI Fácil</Txt>
      {estado === 'erro' && <><Txt c={cor.branco} style={{ textAlign: 'center' }}>Não conseguimos falar com o servidor. Verifique a internet.</Txt><Botao tipo="inverso" icone="refresh" aoTocar={recarregar}>Tentar de novo</Botao></>}
    </View>);
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cor.fundo } }} />;
}
export default function Raiz() {
  const [ok, erro] = useFonts({ AtkinsonHyperlegibleNext_400Regular, AtkinsonHyperlegibleNext_600SemiBold, AtkinsonHyperlegibleNext_800ExtraBold });
  useEffect(() => { if (ok || erro) void SplashScreen.hideAsync(); }, [ok, erro]);
  if (!ok && !erro) return null;
  return <SafeAreaProvider><StatusBar style="light" /><ProvedorSessao><Bloqueio><Navegacao /></Bloqueio><Mensagens /></ProvedorSessao></SafeAreaProvider>;
}
