import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../../api';
import { aparelho, levarCnpj, ligarProtecao } from '../../aparelho';
import { useAcao } from '../../dados';
import { useSessao } from '../../sessao';
import { cor } from '../../tema';
import { Botao, Campo, Icone, Linha, Pilha, Txt, type NomeIcone } from '../../ui';

const PONTOS: [NomeIcone, string, string][] = [
  ['calendar', 'Prazos em um só lugar', 'DAS, declaração anual e guias do empregado, com aviso antes de vencer.'],
  ['people', 'Tem empregado? A folha também', 'Admissão, férias, 13º e fechamento do mês explicados passo a passo.'],
  ['shield-checkmark', 'Sua senha gov.br fica com você', 'O app abre o portal oficial, e você entra lá. Nunca pedimos essa senha.'],
];
export default function Apresentacao() {
  const r = useRouter(), m = useSafeAreaInsets(), { entrar } = useSessao(), { ocupado, agir } = useAcao(), [cnpj, setCnpj] = useState('');
  const ir = () => agir(async () => {
    const { token } = await api('/auth/sem-cadastro', 'POST', { aceitaTermos: true, dispositivo: aparelho() });
    levarCnpj(cnpj); await ligarProtecao(); await entrar(token);
  });
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: cor.marca }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingTop: m.top + 28 }}>
        <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 24, gap: 14 }}>
          <Txt t="forte" c={cor.branco}>MEI Fácil</Txt>
          <Txt t="titulo" c={cor.branco} style={{ fontSize: 38, lineHeight: 42 }}>Saiba o que pagar, quando e onde.</Txt>
          <Txt c={cor.branco}>Digite seu CNPJ para começar. Sem cadastro e sem senha.</Txt>
        </View>
        <View style={{ backgroundColor: cor.fundo, marginTop: 28, flexGrow: 1, padding: 24, paddingBottom: m.bottom + 24 }}>
          <Pilha v={18} style={{ width: '100%', maxWidth: 512, alignSelf: 'center' }}>
            <Campo rotulo="CNPJ do seu MEI" valor={cnpj} aoMudar={setCnpj} mascara="cnpj" />
            <Botao ocupado={ocupado} desligado={cnpj.length !== 18} aoTocar={ir}>Entrar</Botao>
            <Txt t="menor">Ao entrar, você aceita os termos de uso e a política de privacidade.</Txt>
            <Botao tipo="texto" icone="document-text-outline" aoTocar={() => r.push('/privacidade')}>Ler termos e privacidade</Botao>
            <Botao tipo="claro" aoTocar={() => r.push('/acesso')}>Já usei em outro celular</Botao>
            {PONTOS.map(([i, t, x]) => <Linha key={t} v={15} style={{ alignItems: 'flex-start' }}><Icone nome={i} tinta={cor.marca} tam={28} /><View style={{ flex: 1 }}><Txt t="forte">{t}</Txt><Txt c={cor.suave}>{x}</Txt></View></Linha>)}
            <Txt t="menor" style={{ textAlign: 'center' }}>Aplicativo privado, sem vínculo com o governo.</Txt>
          </Pilha>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
