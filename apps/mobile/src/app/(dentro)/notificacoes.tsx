import { useRouter } from 'expo-router';
import { api } from '../../api';
import { useAcao, useDados } from '../../dados';
import { dataHora } from '../../rotulos';
import { useSessao } from '../../sessao';
import { situacao, type Situacao } from '../../tema';
import { Botao, Conteudo, Icone, Item, Pilha, Tela } from '../../ui';

export default function Notificacoes() {
  const r = useRouter(), { empresa, empresas, escolher } = useSessao(), d = useDados<any[]>('/notificacoes'), { ocupado, agir } = useAcao();
  const abrir = async (n: any) => { if (!n.lida_em) await api('/notificacoes/lidas', 'POST', { ids: [n.id] }).catch(() => {}); if (n.empresa_id && n.empresa_id !== empresa?.id && empresas.some((e) => e.id === n.empresa_id)) await escolher(n.empresa_id); if (n.rota) r.push(n.rota); else void d.recarregar(); };
  return (
    <Tela titulo="Notificações" aoAtualizar={d.recarregar}>
      <Conteudo d={d} vazio={{ quando: (l) => !l.length, icone: 'notifications-outline', titulo: 'Nenhum aviso', texto: 'Quando um prazo estiver chegando, o aviso aparece aqui.' }}>{(l) => <>
        {l.some((n) => !n.lida_em) && <Botao tipo="claro" ocupado={ocupado} aoTocar={async () => { if (await agir(() => api('/notificacoes/lidas', 'POST', {}))) await d.recarregar(); }}>Marcar todas como lidas</Botao>}
        <Pilha v={0}>{l.map((n, k) => <Item key={n.id} titulo={n.lida_em ? n.titulo : `Novo: ${n.titulo}`} sub={`${n.corpo}\n${dataHora(n.criado_em)}`} direita={<Icone nome={situacao[(n.cor ?? 'neutro') as Situacao].icone} tinta={situacao[(n.cor ?? 'neutro') as Situacao].texto} />} aoTocar={() => abrir(n)} ultimo={k === l.length - 1} />)}</Pilha></>}</Conteudo>
    </Tela>
  );
}
