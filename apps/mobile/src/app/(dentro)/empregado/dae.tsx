import { useState } from 'react';
import { api } from '../../../api';
import { abrirDocumento, abrirPortal, anexar } from '../../../arquivos';
import { useAcao, useDados } from '../../../dados';
import { dataBr, hoje, maiuscula, mesNome, reais } from '../../../formato';
import { DAE } from '../../../rotulos';
import { useEmpresa } from '../../../sessao';
import { cor } from '../../../tema';
import { avisar, Aviso, Bloco, Botao, CampoData, CampoValor, Conteudo, Guia, Item, Etiqueta, Pilha, Tela, Txt } from '../../../ui';

export default function Dae() {
  const { base } = useEmpresa(), d = useDados<any[]>(`${base}/trabalhista/dae`), links = useDados('/links'), { ocupado, agir } = useAcao(), [id, setId] = useState<string | null>(null), [form, setForm] = useState<'guia' | 'pago' | null>(null), [valor, setValor] = useState(0), [data, setData] = useState(hoje());
  const enviar = (g: any, sub: string, corpo: any, msg: string, tipo?: string, campo = 'documentoId') => agir(async () => { let doc: string | null = null; if (tipo && !(doc = await anexar(base, tipo))) return; await api(`${base}/trabalhista/dae/${g.id}/${sub}`, 'POST', { ...corpo, ...(doc ? { [campo]: doc } : {}) }); setId(g.id); avisar(msg, 'verde'); setForm(null); await d.recarregar(); });
  return (
    <Tela titulo="Guia DAE" sub="INSS e FGTS do empregado" aoAtualizar={d.recarregar}>
      <Conteudo d={d} vazio={{ quando: (l) => !l.length, icone: 'receipt-outline', titulo: 'Nenhuma guia ainda', texto: 'A guia aparece depois que você confirma a folha do mês.' }}>{(l) => {
        const g = l.find((x) => x.id === id) ?? [...l].reverse().find((x) => !['confirmado', 'pago_informado'].includes(x.situacao)) ?? l[0], pagavel = !['confirmado', 'pago_informado'].includes(g.situacao), nome = (x: any) => (x.tipo === 'decimo' ? `13º de ${x.competencia.slice(0, 4)}` : maiuscula(mesNome(x.competencia)));
        return <>
          <Bloco style={{ backgroundColor: cor.lilas, padding: 10 }}><Guia nome="DAE" competencia={nome(g)} valor={reais(g.valorOficial ?? g.valorEstimado)} vencimento={dataBr(g.vencimento)} c={g.cor} estado={DAE[g.situacao]} obs={g.valorOficial != null ? 'Valor da guia oficial.' : 'Valor estimado. A guia do eSocial é a que vale.'}>
            {g.documentoId ? <Botao icone="share-outline" ocupado={ocupado} aoTocar={() => agir(() => abrirDocumento(base, g.documentoId))}>Baixar ou compartilhar guia</Botao> : pagavel && links.dados && <Botao icone="open-outline" aoTocar={() => abrirPortal(links.dados.esocial.url)}>Gerar guia no eSocial</Botao>}</Guia></Bloco>
          {g.situacao === 'vencido' && <Aviso c="vermelho">O prazo passou. Gere a guia de novo no eSocial para sair com multa e juros atualizados.</Aviso>}
          {g.diferenca != null && <Aviso c="amarelo" titulo={`Diferença de ${reais(g.diferenca)}`}>A guia oficial é diferente do cálculo do app. Compare as ocorrências lançadas nos dois lugares antes de pagar.</Aviso>}
          {g.situacao === 'pago_informado' && <Aviso titulo={`Pagamento informado em ${dataBr(g.pagoInformadoEm)}`}>Ainda não é confirmação oficial. Anexe a tela do eSocial que mostra a guia como paga.</Aviso>}
          {form ? <Bloco><Txt t="secao">{form === 'guia' ? 'Registrar guia gerada' : 'Informar pagamento'}</Txt>{form === 'guia' ? <CampoValor rotulo="Valor que saiu na guia" valor={valor} aoMudar={setValor} /> : <CampoData rotulo="Data do pagamento" valor={data} aoMudar={setData} />}
            <Botao icone="attach" ocupado={ocupado} desligado={form === 'guia' ? !valor : !data} aoTocar={() => (form === 'guia' ? enviar(g, 'guia', { valor }, 'Guia guardada.', 'guia_dae') : enviar(g, 'pagamento', { data }, 'Pagamento informado.', 'comprovante_pagamento', 'comprovanteId'))}>{form === 'guia' ? 'Salvar com PDF' : 'Salvar com comprovante'}</Botao><Botao tipo="claro" ocupado={ocupado} desligado={form === 'guia' ? !valor : !data} aoTocar={() => (form === 'guia' ? enviar(g, 'guia', { valor }, 'Guia registrada.') : enviar(g, 'pagamento', { data }, 'Pagamento informado.'))}>Salvar sem anexo</Botao><Botao tipo="texto" aoTocar={() => setForm(null)}>Cancelar</Botao></Bloco>
          : g.situacao !== 'confirmado' && <Pilha v={10}>{pagavel && <><Botao tipo="claro" icone="document-attach-outline" aoTocar={() => { setValor(g.valorOficial ?? g.valorEstimado); setForm('guia'); }}>Registrar guia gerada</Botao><Botao tipo="claro" icone="checkmark" aoTocar={() => setForm('pago')}>Já paguei esta guia</Botao></>}<Botao tipo="claro" icone="shield-checkmark-outline" ocupado={ocupado} aoTocar={() => enviar(g, 'confirmacao', {}, 'Pagamento confirmado.', 'recibo_esocial')}>Confirmar com tela do eSocial</Botao></Pilha>}
          {l.length > 1 && <Pilha v={0}><Txt t="secao">Todas as guias</Txt>{l.map((x, k) => <Item key={x.id} titulo={nome(x)} sub={`${reais(x.valorOficial ?? x.valorEstimado)}, vence ${dataBr(x.vencimento)}`} abaixo={<Etiqueta c={x.cor}>{DAE[x.situacao]}</Etiqueta>} aoTocar={() => { setId(x.id); setForm(null); }} ultimo={k === l.length - 1} />)}</Pilha>}
          <Txt t="menor">Quando há imposto de renda retido, ele não entra na DAE: é pago em DARF separado.</Txt>
        </>; }}</Conteudo>
    </Tela>
  );
}
