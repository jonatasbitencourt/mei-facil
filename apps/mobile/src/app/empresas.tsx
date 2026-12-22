import { Redirect, useRouter } from 'expo-router';
import { mascaras } from '../formato';
import { useSessao } from '../sessao';
import { Aviso, Botao, Etiqueta, Item, Pilha, Tela } from '../ui';

/** Escolha do CNPJ: aparece ao entrar na conta com mais de uma empresa e pelo botão de troca. */
export default function Empresas() {
  const r = useRouter(), { estado, empresa, empresas, escolher, escolhaPendente } = useSessao();
  if (estado !== 'dentro') return <Redirect href="/apresentacao" />;
  if (!empresas.length) return <Redirect href="/empresa-nova" />;
  return (
    <Tela titulo={escolhaPendente ? 'Qual empresa você quer abrir?' : 'Trocar de CNPJ'} voltar={!escolhaPendente}>
      <Pilha v={0}>{empresas.map((e, k) => <Item key={e.id} icone="business-outline" titulo={e.fantasia || e.nome} sub={`CNPJ ${mascaras.cnpj(e.cnpj)}`} ultimo={k === empresas.length - 1}
        abaixo={!escolhaPendente && e.id === empresa?.id ? <Etiqueta c="verde">Aberta agora</Etiqueta> : undefined} aoTocar={async () => { await escolher(e.id); r.replace('/'); }} />)}</Pilha>
      <Botao tipo="claro" icone="add" aoTocar={() => r.push('/empresa-nova')}>Adicionar outro CNPJ</Botao>
      <Aviso>Informe cada CNPJ uma vez. A Receita não permite que o app busque seus CNPJs pelo CPF.</Aviso>
    </Tela>
  );
}
