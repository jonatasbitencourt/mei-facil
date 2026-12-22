import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { abrirPortal } from '../../../arquivos';
import { useDados } from '../../../dados';
import { useEmpresa } from '../../../sessao';
import { Aviso, Botao, Campo, Conteudo, Etiqueta, Item, Linha, Pilha, Tela, Txt, Vazio } from '../../../ui';

export interface Servico { id: string; portal: 'receita' | 'esocial'; grupo: string; nome: string; desc: string; url: string; login: boolean; rota?: string; caminho?: string; guardar?: string; destaque?: boolean }
const limpo = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export default function Servicos() {
  const r = useRouter(), { base, empresa } = useEmpresa(), q = useLocalSearchParams<{ portal?: string }>(), d = useDados<Servico[]>(`${base}/servicos`), links = useDados('/links');
  const [portal, setPortal] = useState<'receita' | 'esocial'>(q.portal === 'esocial' ? 'esocial' : 'receita'), [busca, setBusca] = useState('');
  return (
    <Tela titulo="Todos os serviços" sub={empresa.possuiEmpregado ? 'Receita Federal e eSocial' : 'Receita Federal, aba MEI'} aoAtualizar={d.recarregar}>
      <Aviso titulo="Entre uma vez no gov.br">O login é feito no site do governo, que abre daqui. O MEI Fácil não vê sua senha.</Aviso>
      {links.dados && <Botao icone="log-in-outline" aoTocar={() => abrirPortal(links.dados.receita_servicos)}>Entrar com gov.br na Receita</Botao>}
      <Campo rotulo="Buscar serviço" valor={busca} aoMudar={setBusca} placeholder="Ex.: certidão, parcelamento" />
      {empresa.possuiEmpregado && !busca && <Linha>{(['receita', 'esocial'] as const).map((p) => <View key={p} style={{ flex: 1 }}><Botao tipo={portal === p ? 'cheio' : 'claro'} aoTocar={() => setPortal(p)}>{p === 'receita' ? 'Receita' : 'eSocial'}</Botao></View>)}</Linha>}
      <Conteudo d={d}>{(l) => {
        const v = busca ? l.filter((s) => limpo(`${s.nome} ${s.desc} ${s.grupo}`).includes(limpo(busca.trim()))) : l.filter((s) => s.portal === portal), grupos = [...new Set(v.map((s) => s.grupo))];
        if (!v.length) return <Vazio icone="search-outline" titulo="Nada encontrado" texto="Tente outra palavra." />;
        return <Pilha v={22}>{grupos.map((g) => { const x = v.filter((s) => s.grupo === g); return <Pilha v={2} key={g}><Txt t="secao">{g}</Txt>{x.map((s, k) => <Item key={s.id} titulo={s.nome} sub={s.desc} ultimo={k === x.length - 1} abaixo={s.rota ? <Etiqueta c="verde">Também no app</Etiqueta> : undefined} aoTocar={() => r.push(`/servicos/${s.id}`)} />)}</Pilha>; })}</Pilha>;
      }}</Conteudo>
    </Tela>
  );
}
