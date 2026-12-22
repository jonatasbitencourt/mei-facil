import { useState } from 'react';
import { View } from 'react-native';
import { api } from '../../../api';
import { useAcao, useDados } from '../../../dados';
import { hoje, maiuscula, mesNome, reais } from '../../../formato';
import { useEmpresa } from '../../../sessao';
import { cor } from '../../../tema';
import { Aviso, Bloco, Botao, CampoValor, Conteudo, Dado, Item, Linha, Pilha, Tela, Txt } from '../../../ui';

export default function Receitas() {
  const { base, empresa } = useEmpresa(), h = hoje(), [ano, setAno] = useState(+h.slice(0, 4)), d = useDados(`${base}/simei/receitas/${ano}`), { ocupado, agir } = useAcao(), [ed, setEd] = useState<{ comp: string; comercio: number; servicos: number } | null>(null), ini = Math.max(2021, +empresa.abertura.slice(0, 4));
  if (ed) return (
    <Tela titulo={maiuscula(mesNome(ed.comp))} sub="Receita bruta do mês" voltar={false} rodape={<><Botao ocupado={ocupado} aoTocar={async () => { if (await agir(() => api(`${base}/simei/receitas/${ed.comp}`, 'PUT', { comercio: ed.comercio, servicos: ed.servicos }), 'Receita salva.')) { setEd(null); await d.recarregar(); } }}>Salvar</Botao><Botao tipo="texto" aoTocar={() => setEd(null)}>Cancelar</Botao></>}>
      <Txt>Some tudo o que recebeu no mês, com ou sem nota, sem descontar despesas.</Txt>
      <CampoValor rotulo="Vendas de produtos" valor={ed.comercio} aoMudar={(comercio) => setEd({ ...ed, comercio })} /><CampoValor rotulo="Serviços prestados" valor={ed.servicos} aoMudar={(servicos) => setEd({ ...ed, servicos })} />
      <Dado nome="Total do mês" valor={reais(ed.comercio + ed.servicos)} forte />
    </Tela>);
  return (
    <Tela titulo="Receitas do mês" aoAtualizar={d.recarregar}>
      <Linha style={{ justifyContent: 'space-between' }}><Botao tipo="claro" desligado={ano <= ini} style={{ minHeight: 44 }} aoTocar={() => setAno(ano - 1)}>{String(ano - 1)}</Botao><Txt t="titulo">{String(ano)}</Txt><Botao tipo="claro" desligado={ano >= +h.slice(0, 4)} style={{ minHeight: 44 }} aoTocar={() => setAno(ano + 1)}>{String(ano + 1)}</Botao></Linha>
      <Conteudo d={d}>{(x) => <>
        <Bloco><Dado nome="Recebido no ano" valor={reais(x.soma.comercio + x.soma.servicos)} forte /><View style={{ height: 12, borderRadius: 6, backgroundColor: cor.lilasForte, overflow: 'hidden' }}><View style={{ height: 12, width: `${Math.min(100, x.analise.percentual * 100)}%`, backgroundColor: x.analise.percentual > 1 ? '#A61B12' : cor.marca }} /></View><Dado nome={x.analise.mesesConsiderados < 12 ? `Limite proporcional a ${x.analise.mesesConsiderados} meses` : 'Limite do ano'} valor={reais(x.analise.limite)} /></Bloco>
        {x.analise.situacao !== 'dentro' && <Aviso c={x.analise.situacao === 'atencao' ? 'amarelo' : 'vermelho'}>{x.analise.orientacao}</Aviso>}
        <Pilha v={0}>{Array.from({ length: 12 }, (_, i) => `${ano}-${String(12 - i).padStart(2, '0')}`).filter((c) => c <= h.slice(0, 7) && c >= empresa.abertura.slice(0, 7)).map((c, k, a) => { const m = x.meses.find((y: any) => y.competencia === c); return <Item key={c} titulo={maiuscula(mesNome(c).split(' de ')[0])} sub={m ? undefined : 'Não lançado'} direita={m ? reais(m.comercio + m.servicos) : undefined} aoTocar={() => setEd({ comp: c, comercio: m?.comercio ?? 0, servicos: m?.servicos ?? 0 })} ultimo={k === a.length - 1} />; })}</Pilha>
      </>}</Conteudo>
    </Tela>
  );
}
