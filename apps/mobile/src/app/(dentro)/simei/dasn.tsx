import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { api } from '../../../api';
import { abrirDocumento, abrirPortal, anexar } from '../../../arquivos';
import { useAcao, useDados } from '../../../dados';
import { dataBr, hoje, reais } from '../../../formato';
import { DASN } from '../../../rotulos';
import { useEmpresa } from '../../../sessao';
import { avisar, Aviso, Bloco, Botao, Campo, CampoData, CampoValor, Conteudo, Dado, Escolha, Etapas, Etiqueta, Item, Lista, Marcar, Pilha, Tela, Txt } from '../../../ui';

export default function Dasn() {
  const { base } = useEmpresa(), d = useDados<any[]>(`${base}/simei/dasn`), [ano, setAno] = useState<number | null>(null), i = d.dados?.find((x) => x.ano === ano);
  if (i) return <Declaracao key={i.ano} i={i} fechar={() => { setAno(null); void d.recarregar(); }} />;
  return (
    <Tela titulo="Declaração anual" sub="DASN-SIMEI" aoAtualizar={d.recarregar}>
      <Txt>Todo ano, até 31 de maio, o MEI informa quanto faturou no ano anterior, mesmo sem ter vendido nada.</Txt>
      <Conteudo d={d}>{(l) => <Pilha v={0}>{l.map((x, k) => <Item key={x.ano} titulo={`Ano de ${x.ano}`} sub={x.entregueEm ? `Entregue em ${dataBr(x.entregueEm)}` : `Prazo: ${dataBr(x.prazo)}`} abaixo={<Etiqueta c={x.cor}>{DASN[x.situacao]}</Etiqueta>} aoTocar={() => setAno(x.ano)} ultimo={k === l.length - 1} />)}</Pilha>}</Conteudo>
    </Tela>
  );
}
function Declaracao({ i, fechar }: { i: any; fechar: () => void }) {
  const { base, empresa } = useEmpresa(), rec = useDados(`${base}/simei/receitas/${i.ano}`), { ocupado, agir } = useAcao();
  const [x, setX] = useState(i), [etapa, setEtapa] = useState(0), [com, setCom] = useState<number | null>(i.dados?.comercio ?? null), [ser, setSer] = useState<number | null>(i.dados?.servicos ?? null), [emp, setEmp] = useState<boolean | null>(i.dados?.teveEmpregado ?? null), [ok, setOk] = useState(false), [data, setData] = useState(hoje()), [recibo, setRecibo] = useState(''), [link, setLink] = useState('');
  const c = com ?? rec.dados?.soma.comercio ?? 0, s = ser ?? rec.dados?.soma.servicos ?? 0, url = `${base}/simei/dasn/${x.ano}`;
  const guardar = async (autorizo: boolean) => { const n = await agir(() => api(url, 'PUT', { comercio: c, servicos: s, teveEmpregado: emp, autorizo })); if (n) { setX(n); if (n.link) setLink(n.link); setEtapa(autorizo ? 3 : 2); } };
  const entregar = (anexo: boolean) => agir(async () => { let documentoId: string | null = null; if (anexo && !(documentoId = await anexar(base, 'recibo_dasn'))) return; setX(await api(`${url}/entrega`, 'POST', { data, recibo: recibo || undefined, documentoId })); setEtapa(0); avisar(anexo ? 'Recibo guardado. Declaração entregue.' : 'Entrega informada. Anexe o recibo quando puder.', 'verde'); });
  const voltar = <Botao tipo="texto" aoTocar={etapa ? () => setEtapa(etapa - 1) : fechar}>Voltar</Botao>;
  if (etapa === 0) { const aberto = x.situacao === 'ano_em_andamento', fim = x.situacao === 'confirmada' || x.situacao === 'sem_pendencia'; return (
    <Tela titulo={`Declaração de ${x.ano}`} voltar={false} rodape={<>{!aberto && !fim && <Botao desligado={!rec.dados && !rec.erro} aoTocar={() => setEtapa(1)}>{x.dados ? 'Revisar e enviar' : 'Preparar declaração'}</Botao>}{voltar}</>}>
      <Etiqueta c={x.cor}>{DASN[x.situacao]}</Etiqueta><Dado nome="Prazo" valor={dataBr(x.prazo)} />
      {x.dados?.comercio != null && <><Dado nome="Comércio e indústria" valor={reais(x.dados.comercio)} /><Dado nome="Serviços" valor={reais(x.dados.servicos)} /><Dado nome="Teve empregado" valor={x.dados.teveEmpregado ? 'Sim' : 'Não'} /></>}
      {x.entregueEm && <Dado nome="Entregue em" valor={dataBr(x.entregueEm)} />}{x.recibo && <Dado nome="Recibo" valor={x.recibo} />}
      {aberto && <Aviso>{`A declaração de ${x.ano} abre em janeiro de ${x.ano + 1}. Até lá, lance suas receitas mês a mês. Se for dar baixa no CNPJ, use a situação especial no portal.`}</Aviso>}
      {x.situacao === 'atrasada' && <Aviso c="vermelho" titulo="Prazo encerrado">Há multa por atraso, a partir de R$ 50,00. A guia sai no portal quando você transmite.</Aviso>}
      {x.situacao === 'nao_verificada' && <Aviso>Este ano é anterior ao seu cadastro no app. Se já entregou, registre a entrega.</Aviso>}
      {x.situacao === 'sem_pendencia' && <Aviso c="verde" titulo="Sem pendência na Receita">O relatório oficial não aponta falta desta declaração. O recibo e os valores enviados ficam no portal da DASN-SIMEI.</Aviso>}
      {fim && <Aviso>Para corrigir valores, faça uma declaração retificadora no portal oficial.</Aviso>}
      {x.situacao === 'sem_pendencia' && !x.documentoId ? null : x.documentoId ? <Botao tipo="claro" icone="share-outline" aoTocar={() => agir(() => abrirDocumento(base, x.documentoId))}>Baixar ou compartilhar recibo</Botao> : !aberto && <Botao tipo="claro" icone="checkmark-done" aoTocar={() => setEtapa(3)}>Já entreguei esta declaração</Botao>}
    </Tela>); }
  if (etapa === 1) return (
    <Tela titulo="Quanto você faturou?" sub={`Ano de ${x.ano}`} voltar={false} rodape={<><Botao ocupado={ocupado} desligado={emp === null} aoTocar={() => guardar(false)}>Conferir</Botao>{voltar}</>}>
      <Etapas atual={1} total={3} /><Txt>Informe tudo o que recebeu no ano, com ou sem nota fiscal. {rec.dados?.meses.length ? `Somamos os ${rec.dados.meses.length} meses lançados no app.` : 'Você não lançou receitas desse ano no app.'}</Txt>
      <CampoValor rotulo="Comércio, indústria e transporte de cargas" valor={c} aoMudar={setCom} dica="Vendas de produtos. Se não teve, deixe zero." /><CampoValor rotulo="Serviços" valor={s} aoMudar={setSer} dica="Se não teve, deixe zero." />
      <Escolha rotulo={`Teve empregado em algum momento de ${x.ano}?`} valor={emp === null ? null : emp ? 's' : 'n'} aoMudar={(v) => setEmp(v === 's')} opcoes={[{ v: 'n', nome: 'Não' }, { v: 's', nome: 'Sim' }]} />
    </Tela>);
  if (etapa === 2) return (
    <Tela titulo="Confira os dados" sub={`Ano de ${x.ano}`} voltar={false} rodape={<><Botao ocupado={ocupado} desligado={!ok} aoTocar={() => guardar(true)}>Continuar para o portal</Botao>{voltar}</>}>
      <Etapas atual={2} total={3} /><Bloco><Dado nome="Comércio e indústria" valor={reais(c)} /><Dado nome="Serviços" valor={reais(s)} /><Dado nome="Total" valor={reais(c + s)} forte /><Dado nome="Teve empregado" valor={emp ? 'Sim' : 'Não'} />{x.dados?.analise && <Dado nome="Limite do ano" valor={reais(x.dados.analise.limite)} />}</Bloco>
      {x.dados?.alertas?.map((a: string) => <Aviso key={a} c="amarelo">{a}</Aviso>)}
      <Aviso>O app não transmite a declaração. Você vai enviar no portal da Receita, com estes valores.</Aviso>
      <Marcar valor={ok} aoMudar={setOk}>Sou titular do MEI, conferi os valores e autorizo o uso deles na declaração.</Marcar>
    </Tela>);
  return (
    <Tela titulo="Enviar e guardar recibo" sub={`Ano de ${x.ano}`} voltar={false} rodape={voltar}>
      {link ? <><Etapas atual={3} total={3} /><Bloco><Dado nome="Comércio e indústria" valor={reais(c)} /><Dado nome="Serviços" valor={reais(s)} /><Dado nome="Teve empregado" valor={emp ? 'Sim' : 'Não'} /></Bloco>
        <Lista itens={['Abra o portal e informe o CNPJ copiado.', `Escolha "Original" e o ano-calendário ${x.ano}.`, 'Digite os mesmos valores mostrados aqui.', 'Transmita e baixe o recibo.', 'Volte e anexe o recibo.']} />
        <Botao icone="open-outline" aoTocar={async () => { await Clipboard.setStringAsync(empresa.cnpj); avisar('CNPJ copiado.', 'verde'); await abrirPortal(link); }}>Copiar CNPJ e abrir portal</Botao></> : null}
      <Txt t="secao">Depois de transmitir</Txt><CampoData rotulo="Data da entrega" valor={data} aoMudar={setData} /><Campo rotulo="Número do recibo" opcional valor={recibo} aoMudar={setRecibo} />
      <Botao tipo={link ? 'claro' : 'cheio'} icone="attach" ocupado={ocupado} desligado={!data} aoTocar={() => entregar(true)}>Anexar recibo e concluir</Botao><Botao tipo="texto" ocupado={ocupado} desligado={!data} aoTocar={() => entregar(false)}>Registrar sem recibo</Botao>
    </Tela>);
}
