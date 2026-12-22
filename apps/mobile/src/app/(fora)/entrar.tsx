import { useRouter } from 'expo-router';
import { useState } from 'react';
import { api } from '../../api';
import { aparelho } from '../../aparelho';
import { useAcao } from '../../dados';
import { useSessao } from '../../sessao';
import { Botao, Campo, Tela } from '../../ui';

export default function Entrar() {
  const r = useRouter(), { entrar } = useSessao(), { ocupado, agir } = useAcao(), [email, setEmail] = useState(''), [senha, setSenha] = useState('');
  const ir = () => agir(async () => entrar((await api('/auth/entrar', 'POST', { email: email.trim(), senha, dispositivo: aparelho() })).token));
  return (
    <Tela titulo="Entrar com senha">
      <Campo rotulo="E-mail" valor={email} aoMudar={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="username" />
      <Campo rotulo="Senha" valor={senha} aoMudar={setSenha} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={ir} dica="É a senha do MEI Fácil, não a do gov.br." />
      <Botao aoTocar={ir} ocupado={ocupado} desligado={!email || !senha}>Entrar</Botao>
      <Botao tipo="texto" aoTocar={() => r.push('/recuperar')}>Esqueci minha senha</Botao>
    </Tela>
  );
}
