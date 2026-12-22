import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useDados } from '../../../dados';
import { dataBr, maiuscula, mesNome, reais } from '../../../formato';
import { acaoNome, dataHora, DASN, situacaoDas } from '../../../rotulos';
import { useEmpresa } from '../../../sessao';
import { Botao, Conteudo, Etiqueta, Item, Linha, Pilha, Tela, Txt } from '../../../ui';

const ABAS = { das: 'DAS', declaracoes: 'Declarações', operacoes: 'Operações' } as const;
export default function Historico() {
  const r = useRouter(), { base } = useEmpresa(), d = useDados(`${base}/simei/historico`), [aba, setAba] = useState<keyof typeof ABAS>('das');
  return (
    <Tela titulo="Histórico" aoAtualizar={d.recarregar}>
      <Linha style={{ flexWrap: 'wrap' }}>{Object.entries(ABAS).map(([k, n]) => <Botao key={k} tipo={aba === k ? 'cheio' : 'claro'} style={{ minHeight: 44 }} aoTocar={() => setAba(k as keyof typeof ABAS)}>{n}</Botao>)}</Linha>
      <Conteudo d={d}>{(x) => !x[aba].length ? <Txt>Nada registrado ainda.</Txt> : <Pilha v={0}>
        {aba === 'das' && x.das.map((i: any) => <Item key={i.competencia} titulo={maiuscula(mesNome(i.competencia))} sub={i.valorPago != null ? `${reais(i.valorPago)} em ${dataBr(i.pagoInformadoEm)}` : reais(i.valorGuia ?? i.valor)} abaixo={<Etiqueta c={i.cor}>{situacaoDas(i)}</Etiqueta>} aoTocar={() => r.push(`/simei/das/${i.competencia}`)} />)}
        {aba === 'declaracoes' && x.declaracoes.map((i: any) => <Item key={i.ano} titulo={`Ano de ${i.ano}`} sub={i.entregueEm ? `Entregue em ${dataBr(i.entregueEm)}` : null} abaixo={<Etiqueta c={i.cor}>{DASN[i.situacao]}</Etiqueta>} aoTocar={() => r.push('/simei/dasn')} />)}
        {aba === 'operacoes' && x.operacoes.map((i: any, k: number) => <Item key={k} titulo={acaoNome(i.acao)} sub={dataHora(i.criado_em)} />)}
      </Pilha>}</Conteudo>
    </Tela>
  );
}
