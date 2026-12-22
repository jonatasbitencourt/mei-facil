import { useRouter } from 'expo-router';
import { useState } from 'react';
import { api } from '../../api';
import { aparelho, ligarProtecao } from '../../aparelho';
import { useAcao } from '../../dados';
import { useSessao } from '../../sessao';
import { Botao, Campo, Tela, Txt } from '../../ui';

export default function Acesso() {
  const r = useRouter(), { entrar } = useSessao(), { ocupado, agir } = useAcao(), [enviado, setEnviado] = useState(false), [email, setEmail] = useState(''), [codigo, setCodigo] = useState('');
  return (
    <Tela titulo="Recuperar acesso">
      {!enviado ? <>
        <Txt>Informe o e-mail de recuperação que você cadastrou no app. Enviaremos um código de 6 números.</Txt>
        <Campo rotulo="E-mail" valor={email} aoMudar={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        <Botao ocupado={ocupado} desligado={!email} aoTocar={() => agir(async () => { await api('/auth/recuperar', 'POST', { email: email.trim() }); setEnviado(true); })}>Enviar código</Botao>
        <Txt t="menor">Não cadastrou e-mail? Volte e digite o CNPJ. O que você lançou no outro celular não pode ser recuperado.</Txt>
        <Botao tipo="texto" aoTocar={() => r.push('/entrar')}>Minha conta tem senha</Botao>
      </> : <>
        <Txt>{`Se ${email.trim()} estiver cadastrado, o código chega em instantes. Ele vale por 15 minutos.`}</Txt>
        <Campo rotulo="Código" valor={codigo} aoMudar={(v) => setCodigo(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" />
        <Botao ocupado={ocupado} desligado={codigo.length !== 6} aoTocar={() => agir(async () => { const { token } = await api('/auth/acesso', 'POST', { email: email.trim(), codigo, dispositivo: aparelho() }); await ligarProtecao(); await entrar(token); })}>Entrar</Botao>
        <Botao tipo="texto" aoTocar={() => { setEnviado(false); setCodigo(''); }}>Pedir outro código</Botao>
      </>}
    </Tela>
  );
}
