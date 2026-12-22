import { Tabs } from 'expo-router';
import { useSessao } from '../../../sessao';
import { cor, fonte } from '../../../tema';
import { Icone, type NomeIcone } from '../../../ui';

export default function Abas() {
  const { empresa } = useSessao();
  const aba = (title: string, i: string) => ({ title, tabBarIcon: ({ color, focused }: { color: any; focused: boolean }) => <Icone nome={(focused ? i : `${i}-outline`) as NomeIcone} tinta={color} tam={24} /> });
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: cor.marca, tabBarInactiveTintColor: cor.suave, tabBarLabelStyle: { fontFamily: fonte.media, fontSize: 12 }, tabBarStyle: { borderColor: cor.linha, minHeight: 60 } }}>
      <Tabs.Screen name="index" options={aba('Início', 'home')} />
      <Tabs.Screen name="impostos" options={aba('SIMEI', 'receipt')} />
      <Tabs.Screen name="equipe" options={{ ...aba('Empregado', 'people'), href: empresa?.possuiEmpregado ? '/equipe' : null }} />
      <Tabs.Screen name="calendario" options={aba('Calendário', 'calendar')} />
      <Tabs.Screen name="mais" options={aba('Mais', 'menu')} />
    </Tabs>
  );
}
