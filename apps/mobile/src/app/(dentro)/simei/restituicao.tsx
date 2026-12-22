import { useState } from 'react';
import { api } from '../../../api';
import { abrirPortal } from '../../../arquivos';
import { useAcao, useDados } from '../../../dados';
import { mesNome, reais } from '../../../formato';
import { useEmpresa } from '../../../sessao';
import type { Situacao } from '../../../tema';
import { Aviso, Bloco, Botao, Campo, CampoValor, Conteudo, Dado, Escolha, Etiqueta, Tela, Txt } from '../../../ui';

const ST: Record<string, [string, Situacao]> = { preparada: ['Preparada, falta pedir', 'amarelo'], solicitada: ['Pedido feito', 'neutro'], deferida: ['Aceita', 'verde'], indeferida: ['Negada', 'vermelho'], paga: ['Paga', 'verde'] };
export default function Restituicao() {
  const { base } = useEmpresa(), d = useDados<any[]>(`${base}/simei/restituicoes`), links = useDados('/links'), { ocupado, agir } = useAcao();
  const [novo, setNovo] = useState<{ mes: string; valor: number; motivo: string } | null>(null), [ed, setEd] = useState<any>(null), m = novo?.mes.match(/^(0[1-9]|1[0-2])\/(20\d\d)$/);
  if (novo) return <Tela titulo="Preparar pedido" voltar={false} rodape={<><Botao ocupado={ocupado} desligado={!m || !novo.valor || novo.motivo.length < 5} aoTocar={async () => { if (await agir(() => api(`${base}/simei/restituicoes`, 'POST', { competencia: `${m![2]}-${m![1]}`, valor: novo.valor, motivo: novo.motivo }), 'Pedido preparado.')) { setNovo(null); await d.recarregar(); } }}>Salvar</Botao><Botao tipo="texto" aoTocar={() => setNovo(null)}>Cancelar</Botao></>}>
    <Campo rotulo="Mês do DAS" valor={novo.mes} placeholder="mm/aaaa" keyboardType="number-pad" aoMudar={(v) => { const n = v.replace(/\D/g, '').slice(0, 6); setNovo({ ...novo, mes: n.length > 2 ? `${n.slice(0, 2)}/${n.slice(2)}` : n }); }} /><CampoValor rotulo="Valor pago a mais" valor={novo.valor} aoMudar={(valor) => setNovo({ ...novo, valor })} /><Campo rotulo="Motivo" multiline valor={novo.motivo} aoMudar={(motivo) => setNovo({ ...novo, motivo })} placeholder="Ex.: paguei a mesma guia duas vezes" /></Tela>;
  if (ed) return <Tela titulo="Atualizar pedido" voltar={false} rodape={<><Botao ocupado={ocupado} desligado={ed.status === 'solicitada' && !ed.protocolo} aoTocar={async () => { if (await agir(() => api(`${base}/simei/restituicoes/${ed.id}`, 'PATCH', { status: ed.status, protocolo: ed.protocolo || undefined, resultado: ed.resultado || undefined }), 'Pedido atualizado.')) { setEd(null); await d.recarregar(); } }}>Salvar</Botao><Botao tipo="texto" aoTocar={() => setEd(null)}>Cancelar</Botao></>}>
    <Escolha rotulo="Situação" valor={ed.status} aoMudar={(status) => setEd({ ...ed, status })} opcoes={Object.entries(ST).map(([v, x]) => ({ v, nome: x[0] }))} /><Campo rotulo="Protocolo" valor={ed.protocolo ?? ''} aoMudar={(protocolo) => setEd({ ...ed, protocolo })} /><Campo rotulo="Resultado" opcional multiline valor={ed.resultado ?? ''} aoMudar={(resultado) => setEd({ ...ed, resultado })} /></Tela>;
  return (
    <Tela titulo="Restituição" aoAtualizar={d.recarregar} rodape={<Botao icone="add" aoTocar={() => setNovo({ mes: '', valor: 0, motivo: '' })}>Preparar pedido</Botao>}>
      <Txt>Se pagou um DAS em duplicidade ou a mais, é possível pedir a devolução. O pedido é feito no portal, com sua conta gov.br. Aqui você organiza e acompanha.</Txt>
      <Aviso>A parte do INSS é devolvida pela Receita Federal. ICMS e ISS são pedidos ao estado e ao município.</Aviso>
      <Conteudo d={d}>{(l) => <>{l.map((x) => <Bloco key={x.id}><Txt t="forte">DAS de {mesNome(x.competencia)}</Txt><Etiqueta c={ST[x.status][1]}>{ST[x.status][0]}</Etiqueta><Dado nome="Valor" valor={reais(x.valor)} /><Txt>{x.motivo}</Txt>{x.protocolo ? <Dado nome="Protocolo" valor={x.protocolo} /> : null}{x.resultado ? <Txt>{x.resultado}</Txt> : null}<Botao tipo="claro" aoTocar={() => setEd(x)}>Atualizar situação</Botao></Bloco>)}</>}</Conteudo>
      {links.dados && <Botao tipo="claro" icone="open-outline" aoTocar={() => abrirPortal(links.dados.restituicao.url)}>Abrir portal da restituição</Botao>}
    </Tela>
  );
}
