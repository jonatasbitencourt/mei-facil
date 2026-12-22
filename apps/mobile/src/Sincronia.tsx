import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { abrirDocumento } from './arquivos';
import { useAcao, useDados } from './dados';
import { dataBr, maiuscula, mesNome, reais } from './formato';
import { dataHora } from './rotulos';
import { useEmpresa, useSessao } from './sessao';
import { cor } from './tema';
import { Aviso, Bloco, Botao, Campo, Dado, Pilha, Txt } from './ui';

/** Atualização automática com a Receita. `aoMudar` recarrega a tela quando chegam dados novos. */
export function useSincronia(aoMudar?: () => void) {
  const { base } = useEmpresa(), s = useDados(`${base}/simei/sincronizacao`), { recarregar } = s, andando = Boolean(s.dados?.emAndamento), quando: string | null | undefined = s.dados?.atualizadaEm, antes = useRef(quando), avisar = useRef(aoMudar);
  useEffect(() => { avisar.current = aoMudar; });
  useEffect(() => {
    // Compara a hora da consulta: uma atualização rápida pode terminar sem a tela ter visto "em andamento".
    if (antes.current !== undefined && quando && quando !== antes.current) avisar.current?.();
    if (quando || antes.current === undefined) antes.current = quando;
  }, [quando]);
  useEffect(() => {
    if (!andando) return;
    const t = setInterval(() => void recarregar(), 4_000);
    return () => clearInterval(t);
  }, [andando, recarregar]);
  return s;
}
export function CartaoSincronia({ s, detalhes }: { s: ReturnType<typeof useSincronia>; detalhes?: boolean }) {
  const { base } = useEmpresa(), sessao = useSessao(), { ocupado, agir } = useAcao(), [email, setEmail] = useState<string | null>(null), [codigo, setCodigo] = useState(''), d = s.dados, x = d?.dados;
  if (!d?.disponivel) return null;
  const falhas = (x?.partes ?? []).filter((p: any) => !p.ok), bloqueio = !d.autorizada && falhas[0];
  if (!d.autorizada) return (
    <Bloco><Txt t="secao">Traga seus dados da Receita</Txt>
      {bloqueio ? <Aviso c="amarelo">{bloqueio.erro}</Aviso> : null}
      {email === null ? <><Txt>Pagamentos, débitos, parcelamentos e situação das declarações passam a chegar sozinhos, sem anexar nada. Para confirmar que a empresa é sua, enviamos um código ao e-mail que consta na Receita.</Txt>
        <Txt t="menor">Você autoriza o app a consultar esses dados e a gerar DAS e CCMEI pelo serviço oficial do Serpro. Dá para desligar em Configurações.</Txt>
        <Botao ocupado={ocupado} aoTocar={async () => { const r = await agir(() => api(`${base}/integracao/codigo`, 'POST', {})); if (r) { setCodigo(''); setEmail(r.email); } }}>Autorizar e receber código</Botao></>
      : <><Txt>{`Digite o código enviado para ${email}.`}</Txt><Campo rotulo="Código" valor={codigo} aoMudar={(v) => setCodigo(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" />
        <Botao ocupado={ocupado} desligado={codigo.length !== 6} aoTocar={async () => { if (await agir(() => api(`${base}/integracao`, 'PUT', { autorizar: true, codigo }), 'Autorizado. Buscando seus dados.')) { setEmail(null); await sessao.recarregar(); await s.recarregar(); } }}>Confirmar</Botao><Botao tipo="texto" aoTocar={() => setEmail(null)}>Voltar</Botao></>}
    </Bloco>);
  if (d.emAndamento) return <Aviso titulo="Buscando na Receita">Pode levar cerca de um minuto. Você pode continuar usando o app.</Aviso>;
  return (
    <Pilha v={10}>
      <Aviso c={falhas.length ? 'amarelo' : 'verde'} titulo={d.atualizadaEm ? `Receita consultada em ${dataHora(d.atualizadaEm)}` : 'Receita ainda não consultada'}>
        <Txt t="menor" c={cor.tinta} style={{ fontSize: 16, lineHeight: 23 }}>{falhas.length ? falhas.map((p: any) => `${p.nome}: ${p.erro}`).join('\n') : 'Pagamentos, débitos, parcelamentos e declarações atualizados.'}</Txt>
        <Botao tipo="texto" style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} ocupado={ocupado} aoTocar={async () => { const r = await agir(() => api(`${base}/simei/sincronizar`, 'POST', {})); if (r) await s.recarregar(); }}>Atualizar agora</Botao></Aviso>
      {detalhes && x && <>
        {x.fiscal && <Bloco><Txt t="secao">Situação fiscal</Txt><Txt>{x.fiscal.semPendencias ? `Nenhuma pendência na Receita nem na Procuradoria em ${dataBr(x.fiscal.em)}.` : `O relatório de ${dataBr(x.fiscal.em)} aponta pendências.${x.fiscal.omissoesDasn.length ? ` Declarações em falta: ${x.fiscal.omissoesDasn.join(', ')}.` : ''}`}</Txt><Botao tipo="claro" icone="document-text-outline" ocupado={ocupado} aoTocar={() => agir(() => abrirDocumento(base, x.fiscal.documentoId))}>Abrir relatório oficial</Botao></Bloco>}
        {x.dividaAtiva.length > 0 && <Bloco><Txt t="secao">Dívida ativa</Txt>{x.dividaAtiva.map((v: any, k: number) => <Dado key={k} nome={`${maiuscula(mesNome(v.competencia))}, ${v.tributo}`} valor={reais(v.valor)} />)}<Dado nome="Total" valor={reais(x.dividaAtiva.reduce((t: number, v: any) => t + v.valor, 0))} forte /></Bloco>}
        {x.parcelamentos.map((p: any) => <Bloco key={`${p.modalidade}${p.numero}`}><Txt t="forte">{`${p.modalidade} nº ${p.numero}`}</Txt><Dado nome="Situação" valor={p.situacao} /><Dado nome="Pedido em" valor={dataBr(p.pedidoEm)} />{p.parcelasAbertas.map((v: any) => <Dado key={v.mes} nome={`Parcela de ${mesNome(v.mes)}`} valor={reais(v.valor)} />)}</Bloco>)}
      </>}
    </Pilha>);
}
