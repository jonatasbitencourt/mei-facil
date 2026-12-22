import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useDados } from '../../../dados';
import { dataBr, diasAte, emQuantosDias, hoje, maiuscula, mesNome, somarMes } from '../../../formato';
import { useEmpresa } from '../../../sessao';
import { cor, fonte, situacao, type Situacao } from '../../../tema';
import { Conteudo, Icone, Item, Linha, Pilha, Tela, Txt } from '../../../ui';

const ORDEM: Situacao[] = ['vermelho', 'amarelo', 'neutro', 'verde'];
export default function Calendario() {
  const r = useRouter(), { base } = useEmpresa(), d = useDados<any[]>(`${base}/calendario`), h = hoje(), [mes, setMes] = useState(h.slice(0, 7)), [dia, setDia] = useState<string | null>(null);
  const total = new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5), 0)).getUTCDate(), vazio = new Date(`${mes}-01T00:00:00Z`).getUTCDay();
  const mudar = (n: number) => { setMes(somarMes(mes, n)); setDia(null); };
  return (
    <Tela titulo="Calendário" voltar={false} aoAtualizar={d.recarregar}>
      <Conteudo d={d}>{(l) => { const doMes = l.filter((i) => i.data.startsWith(mes)), lista = dia ? doMes.filter((i) => i.data === dia) : doMes; return <>
        <Linha style={{ justifyContent: 'space-between' }}>
          <Pressable onPress={() => mudar(-1)} accessibilityRole="button" accessibilityLabel="Mês anterior" style={{ padding: 12 }}><Icone nome="chevron-back" /></Pressable><Txt t="secao">{maiuscula(mesNome(mes))}</Txt><Pressable onPress={() => mudar(1)} accessibilityRole="button" accessibilityLabel="Próximo mês" style={{ padding: 12 }}><Icone nome="chevron-forward" /></Pressable>
        </Linha>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((x, i) => <View key={i} style={{ width: `${100 / 7}%`, alignItems: 'center', paddingBottom: 6 }}><Txt t="menor">{x}</Txt></View>)}
          {Array.from({ length: vazio }, (_, i) => <View key={`v${i}`} style={{ width: `${100 / 7}%` }} />)}
          {Array.from({ length: total }, (_, i) => {
            const iso = `${mes}-${String(i + 1).padStart(2, '0')}`, its = doMes.filter((x) => x.data === iso), pior = ORDEM.find((c) => its.some((x) => x.cor === c)), on = dia === iso, ehHoje = iso === h;
            return <Pressable key={iso} disabled={!its.length} onPress={() => setDia(on ? null : iso)} accessibilityRole="button" accessibilityLabel={`Dia ${i + 1}${its.length ? `, ${its.length} compromisso${its.length > 1 ? 's' : ''}` : ''}`} style={{ width: `${100 / 7}%`, height: 52, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? cor.marca : pior ? situacao[pior].fundo : 'transparent', borderWidth: ehHoje ? 2 : 0, borderColor: cor.marca }}><Txt c={on ? cor.branco : pior ? situacao[pior].texto : cor.tinta} style={pior ? { fontFamily: fonte.forte } : null}>{String(i + 1)}</Txt></View></Pressable>;
          })}
        </View>
        <Pilha v={2}><Txt t="secao">{dia ? dataBr(dia) : 'Neste mês'}</Txt>
          {lista.length ? lista.map((i, k) => <Item key={i.id} titulo={i.titulo} sub={`${dataBr(i.data)}${i.concluido ? ', concluído' : `, ${emQuantosDias(i.data)}`}${i.detalhe && diasAte(i.data) >= 0 && !i.concluido ? `. ${i.detalhe}` : ''}`} direita={<Icone nome={situacao[i.cor as Situacao].icone} tinta={situacao[i.cor as Situacao].texto} />} aoTocar={() => r.push(i.rota)} ultimo={k === lista.length - 1} />) : <Txt c={cor.suave}>Nenhum prazo registrado.</Txt>}
        </Pilha></>; }}</Conteudo>
    </Tela>
  );
}
