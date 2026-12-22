import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { api } from '../../../api';
import { abrirPortal } from '../../../arquivos';
import { useAcao, useDados } from '../../../dados';
import { dataBr, hoje, maiuscula, mesNome, reais } from '../../../formato';
import { DASN } from '../../../rotulos';
import { useEmpresa } from '../../../sessao';
import { CartaoSincronia, useSincronia } from '../../../Sincronia';
import { cor } from '../../../tema';
import { avisar, Aviso, Bloco, Botao, Campo, CampoData, CampoNumero, CampoValor, Conteudo, Etiqueta, Icone, Item, Pilha, Tela, Txt, Vazio } from '../../../ui';

const PARC = { descricao: '', protocolo: '', parcelas: 0, valor: 0, primeiroVencimento: '' };
export default function Pendencias() {
  const r = useRouter(), { base, empresa } = useEmpresa(), d = useDados(`${base}/simei/pendencias`), { ocupado, agir } = useAcao();
  const [conf, setConf] = useState<Record<string, boolean> | null>(null), [novo, setNovo] = useState<typeof PARC | null>(null), s = useSincronia(() => void d.recarregar()), auto = Boolean(s.dados?.autorizada);
  const salvar = async (l: any[]) => {
    const abertos = l.filter((x) => conf![x.competencia]).map((x) => x.competencia), sem = l.filter((x) => !conf![x.competencia]).map((x) => x.competencia);
    for (let i = 0; i < l.length; i += 80) if (!(await agir(() => api(`${base}/simei/das/conferencia`, 'POST', { emAberto: abertos.slice(i, i + 80), semDebito: sem.slice(i, i + 80) })))) return;
    avisar('Conferência salva.', 'verde'); setConf(null); await d.recarregar();
  };
  return (
    <Tela titulo="Pendências" aoAtualizar={d.recarregar}>
      <CartaoSincronia s={s} detalhes />
      <Conteudo d={d}>{(p) => { const cad = p.situacoes.filter((s: any) => s.situacao === 'pendente'), divida = s.dados?.dados?.dividaAtiva.length || s.dados?.dados?.fiscal?.semPendencias === false || s.dados?.dados?.parcelamentos.some((x: any) => x.ativo), completa = !auto || (!s.dados?.emAndamento && s.dados?.dados?.partes.length && s.dados.dados.partes.every((x: any) => x.ok)), nada = completa && !divida && !p.dasVencidos.length && !p.dasNaoVerificados.length && !p.declaracoes.length && !p.parcelamentos.length && !cad.length; return <>
        {nada && <Vazio icone="checkmark-circle-outline" titulo="Nenhuma pendência conhecida" texto={auto ? 'Segundo a última consulta à Receita.' : 'O app só conhece o que você registrou aqui. Confira o PGMEI de vez em quando.'} />}
        {p.dasVencidos.length > 0 && <Pilha v={2}><Txt t="secao">DAS em aberto</Txt>{p.dasVencidos.map((x: any) => <Item key={x.competencia} titulo={maiuscula(mesNome(x.competencia))} sub={`Venceu em ${dataBr(x.vencimento)}. ${reais(x.valor)} sem acréscimos`} direita={<Icone nome="alert-circle" tinta="#A61B12" />} aoTocar={() => r.push(`/simei/das/${x.competencia}`)} />)}<Botao style={{ marginTop: 12 }} aoTocar={() => r.push('/simei/das')}>Gerar guias em atraso</Botao></Pilha>}
        {p.dasNaoVerificados.length > 0 && auto && <Aviso titulo={`${p.dasNaoVerificados.length} DAS sem resposta da Receita`}>{`Ainda sem conclusão: ${p.dasNaoVerificados.map((x: any) => mesNome(x.competencia)).join(', ')}. Um pagamento leva alguns dias para aparecer. O app confere de novo na próxima atualização.`}</Aviso>}
        {p.dasNaoVerificados.length > 0 && !auto && (conf ? <Bloco><Txt t="secao">O que o PGMEI mostrou?</Txt><Txt>Marque só os meses que aparecem como devedores. Os outros ficam como sem débito, pela sua conferência.</Txt>
          <Pilha v={0}>{p.dasNaoVerificados.map((x: any) => <Item key={x.competencia} titulo={maiuscula(mesNome(x.competencia))} selecionado={Boolean(conf[x.competencia])} direita={<Icone nome={conf[x.competencia] ? 'checkbox' : 'square-outline'} tinta={cor.marca} tam={26} />} aoTocar={() => setConf({ ...conf, [x.competencia]: !conf[x.competencia] })} />)}</Pilha>
          <Botao ocupado={ocupado} aoTocar={() => salvar(p.dasNaoVerificados)}>Salvar conferência</Botao><Botao tipo="texto" aoTocar={() => setConf(null)}>Cancelar</Botao></Bloco>
          : <Aviso titulo={`${p.dasNaoVerificados.length} DAS anteriores ao app`}><Txt t="menor" style={{ fontSize: 16, lineHeight: 23 }}>Não sabemos se foram pagos. No PGMEI, abra “Consulta Extrato/Pendências” e volte aqui para registrar o que viu.</Txt>
            <Pilha v={8} style={{ marginTop: 10 }}><Botao tipo="claro" icone="open-outline" aoTocar={async () => { await Clipboard.setStringAsync(empresa.cnpj); avisar('CNPJ copiado.', 'verde'); await abrirPortal(p.links.pgmei.url); }}>Copiar CNPJ e abrir PGMEI</Botao><Botao aoTocar={() => setConf({})}>Registrar o que vi</Botao></Pilha></Aviso>)}
        {p.declaracoes.length > 0 && <Pilha v={2}><Txt t="secao">Declarações anuais</Txt>{p.declaracoes.map((x: any) => <Item key={x.ano} titulo={`Ano de ${x.ano}`} sub={`Prazo: ${dataBr(x.prazo)}`} abaixo={<Etiqueta c={x.cor}>{DASN[x.situacao]}</Etiqueta>} aoTocar={() => r.push('/simei/dasn')} />)}</Pilha>}
        {cad.map((s: any) => <Aviso key={s.tipo} c="vermelho" titulo={`Pendência no ${s.tipo.toUpperCase()}`}>{s.observacao || 'Você registrou uma pendência cadastral. Veja no portal oficial.'}</Aviso>)}
        <Pilha v={10}><Txt t="secao">Parcelamentos</Txt>
          {p.parcelamentos.map((m: any) => { const ab = m.parcelas.filter((x: any) => !x.pagoInformadoEm), v = ab.filter((x: any) => x.vencida).length; return <Bloco key={m.id}><Txt t="forte">{m.descricao}</Txt><Etiqueta c={v ? 'vermelho' : ab.length ? 'amarelo' : 'neutro'}>{v ? `${v} parcela${v > 1 ? 's' : ''} em atraso` : ab.length ? `${m.parcelas.length - ab.length} de ${m.parcelas.length} pagas (informado)` : 'Todas pagas (informado)'}</Etiqueta>
            {ab[0] && <Item ultimo titulo={`Parcela ${ab[0].numero}: ${reais(ab[0].valor)}`} sub={`Vence ${dataBr(ab[0].vencimento)}`} direita={<Botao tipo="claro" ocupado={ocupado} style={{ minHeight: 44 }} aoTocar={async () => { if (await agir(() => api(`${base}/simei/parcelas/${ab[0].id}/pagamento`, 'POST', { data: hoje() }), 'Pagamento informado com a data de hoje.')) await d.recarregar(); }}>Paguei</Botao>} />}{m.protocolo ? <Txt t="menor">Protocolo {m.protocolo}</Txt> : null}</Bloco>; })}
          {novo ? <Bloco><Txt>Cadastre aqui um parcelamento já feito no portal, para acompanhar as parcelas.</Txt><Campo rotulo="Nome do parcelamento" valor={novo.descricao} aoMudar={(descricao) => setNovo({ ...novo, descricao })} placeholder="Ex.: Parcelamento DAS 2025" /><Campo rotulo="Protocolo" opcional valor={novo.protocolo} aoMudar={(protocolo) => setNovo({ ...novo, protocolo })} /><CampoNumero rotulo="Quantidade de parcelas" valor={novo.parcelas} aoMudar={(parcelas) => setNovo({ ...novo, parcelas })} /><CampoValor rotulo="Valor da parcela" valor={novo.valor} aoMudar={(valor) => setNovo({ ...novo, valor })} /><CampoData rotulo="Primeiro vencimento" valor={novo.primeiroVencimento} aoMudar={(primeiroVencimento) => setNovo({ ...novo, primeiroVencimento })} />
            <Botao ocupado={ocupado} desligado={!novo.descricao || !novo.parcelas || !novo.valor || !novo.primeiroVencimento} aoTocar={async () => { if (await agir(() => api(`${base}/simei/parcelamentos`, 'POST', { ...novo, protocolo: novo.protocolo || undefined }), 'Parcelamento cadastrado.')) { setNovo(null); await d.recarregar(); } }}>Salvar</Botao><Botao tipo="texto" aoTocar={() => setNovo(null)}>Cancelar</Botao></Bloco>
          : <><Txt c={cor.suave}>O pedido é feito no portal, com sua conta gov.br. A regularização evita a dívida ativa.</Txt><Botao tipo="claro" icone="open-outline" aoTocar={() => abrirPortal(p.links.parcelamento)}>Pedir parcelamento no portal</Botao><Botao tipo="texto" icone="add" aoTocar={() => setNovo(PARC)}>Acompanhar um parcelamento</Botao></>}
        </Pilha></>; }}</Conteudo>
    </Tela>
  );
}
