import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api } from '../../../../api';
import { abrirDocumento, abrirPortal, anexar, compartilharTexto } from '../../../../arquivos';
import { useAcao, useDados } from '../../../../dados';
import { dataBr, hoje, maiuscula, mesNome, reais } from '../../../../formato';
import { situacaoDas } from '../../../../rotulos';
import { useEmpresa } from '../../../../sessao';
import { useSincronia } from '../../../../Sincronia';
import { cor } from '../../../../tema';
import { avisar, Aviso, Bloco, Botao, CampoData, CampoValor, confirmar, Conteudo, Dado, Guia, Lista, Pilha, Tela, Txt } from '../../../../ui';

const PARCELAS: Record<string, string> = { inss: 'INSS', icms: 'ICMS (comércio e indústria)', iss: 'ISS (serviços)', cbs: 'CBS', ibs: 'IBS' };
export default function DasMes() {
  const { comp } = useLocalSearchParams<{ comp: string }>(), { base, empresa } = useEmpresa(), url = `${base}/simei/das/${comp}`, d = useDados(url), { ocupado, agir } = useAcao();
  const [pagar, setPagar] = useState(false), [data, setData] = useState(hoje()), [valor, setValor] = useState(0), [rot, setRot] = useState<any>(null), s = useSincronia(() => void d.recarregar()), auto = Boolean(s.dados?.autorizada);
  const fazer = (f: () => Promise<any>, msg: string) => agir(async () => { const x = await f(); if (x) { d.setDados(x); avisar(msg, 'verde'); } });
  const gerar = () => agir(async () => { const x = await api(`${base}/simei/das/emitir`, 'POST', { competencias: [comp] }); if (x.modo === 'portal') setRot(x); else { avisar('Guia gerada.', 'verde'); await d.recarregar(); } });
  return (
    <Tela titulo={`DAS de ${mesNome(comp)}`} aoAtualizar={d.recarregar}>
      <Conteudo d={d}>{(x) => { const fechado = Boolean(x.confirmadoEm), informado = Boolean(x.pagoInformadoEm); return <>
        <Bloco style={{ backgroundColor: cor.lilas, padding: 10 }}><Guia nome="DAS" competencia={maiuscula(mesNome(comp))} valor={reais(x.valorGuia ?? x.valor)} vencimento={dataBr(x.vencimento)} prazo={x.prorrogado ? 'Vencimento prorrogado' : undefined} c={x.cor} estado={situacaoDas(x)} obs={x.motivoSemValor ?? (x.valorGuia ? 'Valor da guia oficial.' : 'Valor calculado. A guia oficial é a que vale.')}>
          {x.guiaDocumentoId ? <Botao icone="share-outline" ocupado={ocupado} aoTocar={() => agir(() => abrirDocumento(base, x.guiaDocumentoId))}>Baixar ou compartilhar guia</Botao> : !fechado && !informado && <Botao icone="receipt-outline" ocupado={ocupado} aoTocar={gerar}>Gerar guia</Botao>}
        </Guia></Bloco>
        {rot && !fechado && <Bloco><Txt t="secao">Como gerar no PGMEI</Txt><Lista itens={rot.passos} /><Botao icone="open-outline" aoTocar={async () => { await Clipboard.setStringAsync(rot.cnpj); avisar('CNPJ copiado.', 'verde'); await abrirPortal(rot.link); }}>Copiar CNPJ e abrir PGMEI</Botao></Bloco>}
        {x.atraso && !fechado && !informado && <Aviso c="vermelho" titulo={`${x.atraso.dias} dia${x.atraso.dias > 1 ? 's' : ''} de atraso`}>{`Multa estimada de ${reais(x.atraso.multa)}, mais juros pela Selic. A guia gerada no PGMEI já traz o total atualizado.`}</Aviso>}
        {informado && !fechado && <Aviso titulo={x.valorPago == null ? 'Sem débito segundo sua conferência' : `Pagamento informado em ${dataBr(x.pagoInformadoEm)}`}>{`${x.valorPago == null ? '' : `Valor de ${reais(x.valorPago)}. `}${auto ? 'A confirmação da Receita chega sozinha, em geral alguns dias depois.' : 'Ainda não é uma confirmação oficial. Anexe o extrato do PGMEI para confirmar.'}`}</Aviso>}
        {fechado && <Aviso c="verde" titulo="Pagamento confirmado">{x.confirmacaoOrigem === 'documento_oficial' ? 'Confirmado pelo extrato oficial que você anexou.' : 'Confirmado pela integração oficial.'}</Aviso>}
        {pagar ? <Bloco><Txt t="secao">Informar pagamento</Txt><CampoData rotulo="Data do pagamento" valor={data} aoMudar={setData} /><CampoValor rotulo="Valor pago" valor={valor} aoMudar={setValor} />
          <Botao ocupado={ocupado} desligado={!data || !valor} aoTocar={async () => { await fazer(() => api(`${url}/pagamento`, 'POST', { data, valor }), 'Pagamento informado.'); setPagar(false); }}>Salvar sem comprovante</Botao>
          <Botao tipo="claro" icone="attach" ocupado={ocupado} desligado={!data || !valor} aoTocar={() => fazer(async () => { const id = await anexar(base, 'comprovante_pagamento'); if (!id) return null; const n = await api(`${url}/pagamento`, 'POST', { data, valor, comprovanteId: id }); setPagar(false); return n; }, 'Pagamento e comprovante guardados.')}>Salvar com comprovante</Botao>
          <Botao tipo="texto" aoTocar={() => setPagar(false)}>Cancelar</Botao></Bloco>
        : !fechado && <Pilha v={10}>
          {!informado && <Botao tipo="claro" icone="checkmark" aoTocar={() => { setValor(x.valorGuia ?? x.valor ?? 0); setPagar(true); }}>Já paguei este DAS</Botao>}
          {!auto && <Botao tipo="claro" icone="document-attach-outline" ocupado={ocupado} aoTocar={() => fazer(async () => { const id = await anexar(base, 'guia_das'); return id && api(`${url}/guia`, 'POST', { documentoId: id }); }, 'Guia guardada.')}>{x.guiaDocumentoId ? 'Trocar guia guardada' : 'Guardar guia em PDF'}</Botao>}
          {!auto && <Botao tipo="claro" icone="shield-checkmark-outline" ocupado={ocupado} aoTocar={() => fazer(async () => { const id = await anexar(base, 'extrato_pgmei'); return id && api(`${url}/confirmacao`, 'POST', { documentoId: id }); }, 'Pagamento confirmado.')}>Confirmar com extrato do PGMEI</Botao>}
          {informado && <Botao tipo="texto" aoTocar={async () => { if (await confirmar('Desfazer pagamento?', 'O mês volta a ficar sem pagamento informado.', 'Desfazer')) await fazer(() => api(`${url}/pagamento`, 'DELETE'), 'Pagamento desfeito.'); }}>Desfazer pagamento informado</Botao>}
        </Pilha>}
        {x.composicao && <Pilha><Txt t="secao">O que está incluído</Txt>{Object.entries(x.composicao).filter(([k, v]) => PARCELAS[k] && Number(v) > 0).map(([k, v]) => <Dado key={k} nome={PARCELAS[k]} valor={reais(v as number)} />)}<Dado nome="Total" valor={reais(x.valor)} forte /></Pilha>}
        {x.comprovanteId && <Botao tipo="texto" icone="document-outline" aoTocar={() => agir(() => abrirDocumento(base, x.comprovanteId))}>Abrir comprovante</Botao>}
        <Botao tipo="texto" icone="chatbox-outline" aoTocar={() => compartilharTexto(`DAS de ${mesNome(comp)} (${empresa.fantasia || empresa.nome}): ${reais(x.valorGuia ?? x.valor)}, vence em ${dataBr(x.vencimento)}. ${situacaoDas(x)}.`)}>Enviar resumo</Botao>
      </>; }}</Conteudo>
    </Tela>
  );
}
