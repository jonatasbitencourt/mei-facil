import { useRouter } from 'expo-router';
import { useState } from 'react';
import { api } from '../../api';
import { useAcao } from '../../dados';
import { Botao, Campo, Tela, Txt } from '../../ui';

export default function Recuperar() {
  const r = useRouter(), { ocupado, agir } = useAcao(), [enviado, setEnviado] = useState(false), [email, setEmail] = useState(''), [codigo, setCodigo] = useState(''), [senha, setSenha] = useState('');
  const pedir = () => agir(async () => { await api('/auth/recuperar', 'POST', { email: email.trim() }); setEnviado(true); });
  return (
    <Tela titulo="Recuperar conta">
      {!enviado ? <>
        <Txt>Informe o e-mail da conta. Se ele estiver cadastrado, enviaremos um código de 6 números.</Txt>
        <Campo rotulo="E-mail" valor={email} aoMudar={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        <Botao ocupado={ocupado} desligado={!email} aoTocar={pedir}>Enviar código</Botao>
      </> : <>
        <Txt>{`Digite o código enviado para ${email.trim()}. Ele vale por 15 minutos.`}</Txt>
        <Campo rotulo="Código" valor={codigo} aoMudar={(v) => setCodigo(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" />
        <Campo rotulo="Nova senha" valor={senha} aoMudar={setSenha} secureTextEntry autoComplete="new-password" dica="Pelo menos 10 caracteres." />
        <Botao ocupado={ocupado} desligado={codigo.length !== 6 || senha.length < 10} aoTocar={async () => { if (await agir(() => api('/auth/redefinir', 'POST', { email: email.trim(), codigo, senha }), 'Senha alterada. Entre com a nova senha.')) r.replace('/entrar'); }}>Salvar nova senha</Botao>
        <Botao tipo="texto" aoTocar={() => setEnviado(false)}>Pedir outro código</Botao>
      </>}
    </Tela>
  );
}
