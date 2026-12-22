import { useRouter } from 'expo-router';
import { mascaras } from '../../../formato';
import { SemEmail } from '../../../SemEmail';
import { useSessao } from '../../../sessao';
import { Bloco, Botao, confirmar, Item, Pilha, Tela, Txt } from '../../../ui';

export default function Mais() {
  const r = useRouter(), { eu, empresa, empresas, sair } = useSessao(), ir = (u: string) => () => r.push(u as never);
  return (
    <Tela titulo="Mais" voltar={false}>
      <Bloco style={{ gap: 2 }}>{eu.nome ? <Txt t="menor">{eu.nome}</Txt> : null}<Txt t="secao">{empresa!.fantasia || empresa!.nome}</Txt><Txt t="menor">CNPJ {mascaras.cnpj(empresa!.cnpj)}</Txt></Bloco>
      <Botao tipo="claro" icone="swap-horizontal" aoTocar={ir('/empresas')}>{empresas.length > 1 ? 'Trocar de CNPJ' : 'Adicionar outro CNPJ'}</Botao>
      {!eu.email && <SemEmail />}
      <Pilha v={0}>
        <Item icone="apps-outline" titulo="Todos os serviços" sub={empresa!.possuiEmpregado ? 'Receita Federal e eSocial' : 'Receita Federal'} aoTocar={ir('/servicos')} />
        <Item icone="chatbubble-ellipses-outline" titulo="Assistente" sub="Dúvidas sobre MEI e eSocial" aoTocar={ir('/assistente')} />
        <Item icone="folder-open-outline" titulo="Documentos" sub="Guias, recibos e comprovantes" aoTocar={ir('/documentos')} />
        <Item icone="notifications-outline" titulo="Notificações" aoTocar={ir('/notificacoes')} />
        <Item icone="settings-outline" titulo="Configurações" sub="Perfil do MEI, empresa e lembretes" aoTocar={ir('/configuracoes')} />
        <Item icone="lock-closed-outline" titulo="Segurança e privacidade" sub="Recuperação, aparelhos e seus dados" aoTocar={ir('/seguranca')} />
        <Item icone="card-outline" titulo="Plano" aoTocar={ir('/plano')} ultimo />
      </Pilha>
      {eu.email && <Botao tipo="claro" icone="log-out-outline" aoTocar={async () => { if (await confirmar('Sair da conta?', eu.temSenha ? 'Você vai precisar da senha para entrar de novo.' : `Para entrar de novo, use o código enviado para ${eu.email}.`, 'Sair')) await sair(); }}>Sair</Botao>}
    </Tela>
  );
}
