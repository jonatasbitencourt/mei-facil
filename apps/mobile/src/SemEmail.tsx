import { useRouter } from 'expo-router';
import { Aviso, Botao, Txt } from './ui';

export function SemEmail() {
  const r = useRouter();
  return <Aviso c="amarelo" titulo="Só este celular abre seus dados"><Txt t="menor" style={{ fontSize: 16, lineHeight: 23 }}>Se ele for perdido ou trocado, não há como recuperar o acesso. Um e-mail resolve isso.</Txt><Botao tipo="texto" style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} aoTocar={() => r.push('/seguranca?aba=email')}>Cadastrar e-mail de recuperação</Botao></Aviso>;
}
