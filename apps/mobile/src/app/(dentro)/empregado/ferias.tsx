import { useState } from 'react';
import { api } from '../../../api';
import { abrirPortal } from '../../../arquivos';
import { useAcao, useDados } from '../../../dados';
import { Linhas } from '../../../demonstrativo';
import { dataBr, reais } from '../../../formato';
import { ComEmpregado } from '../../../Seletor';
import { useEmpresa } from '../../../sessao';
import { Aviso, Bloco, Botao, CampoData, CampoNumero, CampoValor, confirmar, Conteudo, Dado, Etiqueta, Pilha, Tela, Txt } from '../../../ui';

export default function Ferias() {
  const { base } = useEmpresa(), d = useDados<any[]>(`${base}/trabalhista/ferias`), links = useDados('/links'), { ocupado, agir } = useAcao(), [emp, setEmp] = useState<string | null>(null), [f, setF] = useState<any>(null), [sim, setSim] = useState<any>(null);
  const set = (p: any) => { setF({ ...f, ...p }); setSim(null); };
  if (f) { const { eid, saldo, ...corpo } = f, url = `${base}/trabalhista/empregados/${eid}/ferias`; return (
    <Tela titulo="Simular férias" sub={`Saldo de ${saldo} dias`} voltar={false} rodape={<>{sim && !sim.validacao.erros.length ? <Botao ocupado={ocupado} aoTocar={async () => { const x = await agir(() => api(url, 'POST', corpo), 'Férias programadas. Registre no eSocial.'); if (x) { setF(null); setSim(null); await d.recarregar(); } }}>Programar férias</Botao> : <Botao ocupado={ocupado} desligado={!f.inicio || f.dias < 5} aoTocar={async () => { const x = await agir(() => api(`${url}/simular`, 'POST', corpo)); if (x) setSim(x); }}>Calcular</Botao>}<Botao tipo="texto" aoTocar={() => { setF(null); setSim(null); }}>Cancelar</Botao></>}>
      <CampoData rotulo="Início das férias" valor={f.inicio} aoMudar={(inicio) => set({ inicio })} dica="Não pode começar nos 2 dias antes de feriado ou domingo." /><CampoNumero rotulo="Dias de descanso" valor={f.dias} aoMudar={(dias) => set({ dias })} /><CampoNumero rotulo="Dias vendidos (abono)" valor={f.abonoDias} aoMudar={(abonoDias) => set({ abonoDias })} dica="Até 10 dias, se o empregado pedir." /><CampoNumero rotulo="Faltas sem justificativa no período" valor={f.faltas} aoMudar={(faltas) => set({ faltas })} dica="Mais de 5 faltas reduzem os dias de férias." /><CampoValor rotulo="Média de horas extras e adicionais" valor={f.mediaVariaveis} aoMudar={(mediaVariaveis) => set({ mediaVariaveis })} dica="Deixe zero se não houve." />
      {sim && <>{sim.validacao.erros.map((x: string) => <Aviso key={x} c="vermelho">{x}</Aviso>)}{sim.validacao.avisos.map((x: string) => <Aviso key={x} c="amarelo">{x}</Aviso>)}
        {!sim.validacao.erros.length && <Bloco><Linhas linhas={sim.calculo.linhas} /><Dado nome="Valor líquido" valor={reais(sim.calculo.liquido)} forte /><Dado nome="Avisar o empregado até" valor={dataBr(sim.validacao.avisarAte)} /><Dado nome="Pagar até" valor={dataBr(sim.validacao.pagarAte)} /><Dado nome="Volta ao trabalho" valor={dataBr(sim.validacao.retorno)} /></Bloco>}</>}
    </Tela>); }
  return (
    <Tela titulo="Férias" aoAtualizar={d.recarregar}>
      <ComEmpregado key={d.dados?.length ?? 0} id={emp} aoMudar={setEmp}>{(e) => <Pilha><Txt t="secao">Períodos de {e.nome.split(' ')[0]}</Txt>{[...e.periodos].reverse().filter((p: any) => p.saldo > 0 || p.diasUsados > 0).map((p: any) => <Bloco key={p.inicio}><Txt t="forte">{dataBr(p.inicio)} a {dataBr(p.fim)}</Txt><Etiqueta c={p.vencido ? 'vermelho' : p.completo && p.saldo ? 'amarelo' : p.completo ? 'verde' : 'neutro'}>{p.vencido ? 'Vencidas, devidas em dobro' : !p.completo ? 'Período em formação' : p.saldo ? `${p.saldo} dias a conceder` : 'Férias concedidas'}</Etiqueta>
        {p.completo && p.saldo > 0 && <><Txt t="menor">O descanso deve terminar até {dataBr(p.concessivoFim)}.</Txt><Botao tipo="claro" aoTocar={() => setF({ eid: e.id, saldo: p.saldo, periodoInicio: p.inicio, inicio: '', dias: p.saldo, abonoDias: 0, faltas: e.faltasPorPeriodo?.[p.inicio] ?? 0, mediaVariaveis: 0 })}>Simular e programar</Botao></>}</Bloco>)}</Pilha>}</ComEmpregado>
      <Conteudo d={d}>{(l) => l.length ? <Pilha><Txt t="secao">Férias programadas</Txt>{l.map((x) => <Bloco key={x.id}><Txt t="forte">{x.empregado}</Txt><Txt>{dataBr(x.inicio)} a {dataBr(x.fim)}, {x.dias} dias{x.abonoDias ? ` e ${x.abonoDias} vendidos` : ''}. Líquido de {reais(x.calculo.liquido)}.</Txt><Etiqueta c={x.status === 'registrado' ? 'neutro' : 'amarelo'}>{x.status === 'registrado' ? 'Registro informado' : 'Falta registrar no eSocial'}</Etiqueta>
        {x.status !== 'registrado' && <>{links.dados && <Botao tipo="claro" icone="open-outline" aoTocar={() => abrirPortal(links.dados.esocial.url)}>Registrar no eSocial</Botao>}<Botao tipo="texto" aoTocar={async () => { if (await confirmar('Cancelar férias?', 'O período volta a ficar com saldo.', 'Cancelar férias', true) && await agir(() => api(`${base}/trabalhista/ferias/${x.id}`, 'DELETE'), 'Férias canceladas.')) await d.recarregar(); }}>Cancelar férias</Botao></>}</Bloco>)}</Pilha> : null}</Conteudo>
    </Tela>
  );
}
