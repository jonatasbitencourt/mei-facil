import { useState } from 'react';
import { api } from '../../../api';
import { abrirPortal } from '../../../arquivos';
import { useAcao, useDados } from '../../../dados';
import { Linhas } from '../../../demonstrativo';
import { dataBr, hoje, reais } from '../../../formato';
import { ComEmpregado } from '../../../Seletor';
import { useEmpresa } from '../../../sessao';
import { Aviso, Bloco, Botao, CampoData, CampoValor, confirmar, Conteudo, Dado, Escolha, Etapas, Lista, Marcar, Pilha, Tela, Txt } from '../../../ui';

const AVISOS: Record<string, [string, string][]> = {
  sem_justa_causa: [['trabalhado', 'Empregado cumpre o aviso trabalhando'], ['indenizado', 'Empresa paga o aviso sem trabalho']], pedido_demissao: [['trabalhado', 'Cumpre o aviso trabalhando'], ['dispensado', 'Empresa dispensou o aviso'], ['nao_cumprido', 'Não vai cumprir, com desconto']],
  acordo: [['indenizado', 'Aviso pago pela metade'], ['trabalhado', 'Aviso trabalhado']],
};
const NOVO = { data: '', motivo: null as string | null, aviso: 'dispensado', saldoFgts: 0, mediaVariaveis: 0, decimoAdiantado: 0, outrosDescontos: 0, semEstabilidade: false };
const Calculo = ({ c }: { c: any }) => <Bloco><Linhas linhas={c.linhas} /><Dado nome="Valor líquido" valor={reais(c.liquido)} forte /><Dado nome="Pagar até" valor={dataBr(c.pagarAte)} />{c.multaFgts > 0 && <Dado nome="Multa do FGTS, em guia separada" valor={reais(c.multaFgts)} />}</Bloco>;
export default function Desligamento() {
  const { base } = useEmpresa(), b = `${base}/trabalhista`, d = useDados<any[]>(`${b}/desligamentos`), links = useDados('/links'), { ocupado, agir } = useAcao(), [emp, setEmp] = useState<string | null>(null), [n, setN] = useState(0), [f, setF] = useState(NOVO), [calc, setCalc] = useState<any>(null), [ok, setOk] = useState(false), set = (p: Partial<typeof NOVO>) => setF({ ...f, ...p });
  const passo = (e: any) => <Pilha v={16}><Etapas atual={n} total={3} />
    {n === 1 && <><Escolha rotulo="Motivo" valor={f.motivo} aoMudar={(motivo) => set({ motivo, aviso: AVISOS[motivo]?.[0][0] ?? 'dispensado' })} opcoes={[{ v: 'sem_justa_causa', nome: 'Empresa dispensa sem justa causa' }, { v: 'pedido_demissao', nome: 'Empregado pediu demissão' }, { v: 'acordo', nome: 'Acordo entre os dois', sub: 'CLT, art. 484-A' }, { v: 'termino_contrato', nome: 'Fim do contrato com prazo' }, { v: 'justa_causa', nome: 'Justa causa', sub: 'Procure orientação jurídica antes' }, { v: 'falecimento', nome: 'Falecimento' }]} />{f.motivo && AVISOS[f.motivo] && <Escolha rotulo="Aviso prévio" valor={f.aviso} aoMudar={(aviso) => set({ aviso })} opcoes={AVISOS[f.motivo].map(([v, nome]) => ({ v, nome }))} />}<CampoData rotulo="Último dia de contrato" valor={f.data} aoMudar={(data) => set({ data })} /><Botao desligado={!f.motivo || !f.data} aoTocar={() => setN(2)}>Continuar</Botao></>}
    {n === 2 && <><CampoValor rotulo="Saldo do FGTS" valor={f.saldoFgts} aoMudar={(saldoFgts) => set({ saldoFgts })} dica="Veja no extrato do FGTS. A multa depende dele." /><CampoValor rotulo="13º já adiantado neste ano" valor={f.decimoAdiantado} aoMudar={(decimoAdiantado) => set({ decimoAdiantado })} /><CampoValor rotulo="Média de horas extras e adicionais" valor={f.mediaVariaveis} aoMudar={(mediaVariaveis) => set({ mediaVariaveis })} /><CampoValor rotulo="Outros descontos autorizados" valor={f.outrosDescontos} aoMudar={(outrosDescontos) => set({ outrosDescontos })} />
      <Botao ocupado={ocupado} aoTocar={async () => { const x = await agir(() => api(`${b}/empregados/${e.id}/desligamento/simular`, 'POST', f)); if (x) { setCalc(x.calculo); setN(3); } }}>Calcular rescisão</Botao></>}
    {n === 3 && calc && <>{calc.alertas.map((a: string) => <Aviso key={a} c="amarelo">{a}</Aviso>)}<Calculo c={calc} />{f.motivo === 'sem_justa_causa' && <Marcar valor={f.semEstabilidade} aoMudar={(semEstabilidade) => set({ semEstabilidade })}>Confirmo que não há estabilidade (gestante, acidente de trabalho no último ano, entre outras)</Marcar>}<Marcar valor={ok} aoMudar={setOk}>Conferi a data, o motivo e os valores</Marcar>
      <Botao tipo="perigo" ocupado={ocupado} desligado={!ok || (f.motivo === 'sem_justa_causa' && !f.semEstabilidade)} aoTocar={async () => { if (!(await confirmar('Preparar desligamento?', `${e.nome} deixa de aparecer como ativo a partir de ${dataBr(f.data)}. Nada é enviado ao governo: o registro é seu, no eSocial.`, 'Preparar desligamento', true))) return; if (await agir(() => api(`${b}/empregados/${e.id}/desligamento`, 'POST', f), 'Desligamento preparado.')) { setN(0); setF(NOVO); setOk(false); await d.recarregar(); } }}>Preparar desligamento</Botao></>}
    <Botao tipo="texto" aoTocar={() => setN(n - 1)}>{n === 1 ? 'Cancelar' : 'Voltar uma etapa'}</Botao></Pilha>;
  return (
    <Tela passo={n} titulo="Desligamento" aoAtualizar={d.recarregar}>
      {n === 0 && <Aviso c="amarelo">O cálculo é uma estimativa. Em caso de justa causa, estabilidade ou dúvida, procure um contador ou advogado antes de agir.</Aviso>}
      <Conteudo d={d}>{(l) => <>{n === 0 && l.map((x) => <Pilha key={x.id}><Txt t="secao">{x.empregado}</Txt><Txt>{x.motivoNome}. Código {x.codigo} no eSocial. Data: {dataBr(x.data)}.</Txt><Calculo c={x.calculo} />
        <Lista itens={['No eSocial, abra o empregado e toque em "Desligar".', `Informe a data ${dataBr(x.data)} e o motivo ${x.codigo}.`, 'Compare os valores e conclua. Imprima o termo de rescisão.', x.calculo.guiaFgts === 'rescisoria' ? 'O FGTS e a multa saem em guia rescisória separada. Confirme no eSocial qual sistema emite a guia.' : 'O FGTS sai na DAE do mês.', `Pague até ${dataBr(x.calculo.pagarAte)}.`]} />{links.dados && <Botao icone="open-outline" aoTocar={() => abrirPortal(links.dados.esocial.url)}>Abrir eSocial</Botao>}
        {x.pagoEm ? <Dado nome="Rescisão paga em" valor={dataBr(x.pagoEm)} /> : <Botao tipo="claro" ocupado={ocupado} aoTocar={async () => { if (await confirmar('Registrar pagamento?', `Vamos guardar a data de hoje, ${dataBr(hoje())}.`, 'Registrar') && await agir(() => api(`${b}/desligamentos/${x.id}/pagamento`, 'POST', { data: hoje() }), 'Pagamento registrado.')) await d.recarregar(); }}>Paguei a rescisão hoje</Botao>}
        <Botao tipo="texto" aoTocar={async () => { if (await confirmar('Cancelar desligamento?', 'O empregado volta a ficar ativo. Só é possível se ainda não registrou no eSocial.', 'Cancelar desligamento', true) && await agir(() => api(`${b}/desligamentos/${x.id}`, 'DELETE'), 'Desligamento cancelado.')) await d.recarregar(); }}>Cancelar desligamento</Botao></Pilha>)}</>}</Conteudo>
      <ComEmpregado key={d.dados?.length ?? 0} id={emp} aoMudar={setEmp}>{(e) => n === 0 ? <Bloco><Txt t="secao">{e.nome}</Txt><Txt>{e.cargo}, desde {dataBr(e.admissao)}</Txt><Botao tipo="claro" aoTocar={() => { setF(NOVO); setCalc(null); setN(1); }}>Simular desligamento</Botao></Bloco> : passo(e)}</ComEmpregado>
    </Tela>
  );
}
