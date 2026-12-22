import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { api } from '../../../../api';
import { abrirPortal } from '../../../../arquivos';
import { useAcao, useDados } from '../../../../dados';
import { dataBr, hoje, mesNome, reais } from '../../../../formato';
import { EVENTO, FOLHA } from '../../../../rotulos';
import { useEmpresa } from '../../../../sessao';
import { avisar, Aviso, Bloco, Botao, Campo, CampoData, CampoNumero, CampoValor, confirmar, Conteudo, Dado, Escolha, Etapas, Etiqueta, Item, Lista, Marcar, Pilha, Tela, Txt } from '../../../../ui';

const PASSOS = ['Ocorrências do mês', 'Conferir valores', 'Origem dos eventos', 'Confirmar'];
export default function Folha() {
  const { comp } = useLocalSearchParams<{ comp: string }>(), r = useRouter(), { base } = useEmpresa(), url = `${base}/trabalhista/folhas/${comp}`, d = useDados(url), links = useDados('/links'), { ocupado, agir } = useAcao();
  const [n, setN] = useState(0), [lanc, setLanc] = useState<Record<string, any> | null>(null), [origem, setOrigem] = useState<string | null>(null), [ok, setOk] = useState(false), [data, setData] = useState(hoje()), [recibo, setRecibo] = useState(''), [motivo, setMotivo] = useState<string | null>(null);
  const x = d.dados, lancs = lanc ?? Object.fromEntries((x?.itens ?? []).filter((i: any) => i.lancamentos).map((i: any) => [i.empregadoId, i.lancamentos])), mudar = (id: string, p: any) => setLanc({ ...lancs, [id]: { ...lancs[id], ...p } });
  const fazer = async (sub: string, corpo: any, msg: string) => { const v = await agir(() => api(`${url}/${sub}`, 'POST', corpo)); if (v) { d.setDados(v); avisar(v.aviso ?? msg, v.aviso ? 'amarelo' : 'verde'); } return v; };
  const seguir = async () => {
    if (n === 0) { const v = await agir(() => api(url, 'PUT', { lancamentos: lancs })); if (!v) return; d.setDados(v); setLanc(null); }
    if (n < 3) return setN(n + 1);
    if (await fazer('confirmar', { confirmo: true, origemEventos: origem }, 'Folha confirmada. Agora encerre no eSocial.')) { setN(0); setOk(false); }
  };
  const aberta = x?.status === 'rascunho', trava = n === 2 && origem !== 'simplificado';
  return (
    <Tela passo={n} titulo={`Folha de ${mesNome(comp)}`} sub={aberta ? PASSOS[n] : undefined} aoAtualizar={d.recarregar} rodape={aberta ? <><Botao ocupado={ocupado} desligado={trava || (n === 3 && !ok)} aoTocar={seguir}>{n === 3 ? 'Confirmar folha' : 'Continuar'}</Botao>{n > 0 && <Botao tipo="texto" aoTocar={() => setN(n - 1)}>Voltar uma etapa</Botao>}</> : undefined}>
      <Conteudo d={d}>{(f) => { const lista = <>{f.itens.map((i: any) => <Bloco key={i.empregadoId}><Txt t="secao">{i.nome}</Txt>{i.origem === 'rescisao' && <Etiqueta c="neutro">Rescisão neste mês</Etiqueta>}<Dado nome="Total a receber" valor={reais(i.resultado.bruto)} /><Dado nome="Descontos" valor={reais(i.resultado.descontos)} /><Dado nome="Salário líquido" valor={reais(i.resultado.liquido)} forte />{i.resultado.alertas.map((a: string) => <Aviso key={a} c="amarelo">{a}</Aviso>)}<Botao tipo="claro" aoTocar={() => r.push(`/empregado/demonstrativo/${comp}?id=${i.empregadoId}`)}>Ver demonstrativo</Botao></Bloco>)}</>;
        const dae = <Bloco><Txt t="secao">Guia DAE estimada</Txt><Dado nome="INSS do empregado" valor={reais(f.dae.inssEmpregado)} /><Dado nome="INSS da empresa (3%)" valor={reais(f.dae.cppPatronal)} /><Dado nome="FGTS (8%)" valor={reais(f.dae.fgts)} />{f.dae.salarioFamilia > 0 && <Dado nome="Abate salário-família" valor={`-${reais(f.dae.salarioFamilia)}`} />}<Dado nome="Total" valor={reais(f.dae.total)} forte /><Txt t="menor">Vence em {dataBr(f.vencimentoDae)}. A guia do eSocial é a que vale.</Txt></Bloco>;
        if (f.status === 'rascunho') return <>
          <Etapas atual={n + 1} total={4} />
          {f.folhaAnteriorAberta && <Aviso c="amarelo">{`A folha de ${mesNome(f.folhaAnteriorAberta)} ainda não foi encerrada.`}</Aviso>}
          {n === 0 && f.itens.map((i: any) => { const l = lancs[i.empregadoId]; return l ? <Pilha key={i.empregadoId} v={16}><Txt t="secao">{i.nome}</Txt><Txt>Preencha só o que aconteceu no mês. Se não houve nada, continue.</Txt>
            <CampoNumero decimal rotulo="Horas extras em dias comuns" valor={l.horasExtras} aoMudar={(v) => mudar(i.empregadoId, { horasExtras: v })} /><CampoNumero decimal rotulo="Horas extras em domingos e feriados" valor={l.horasExtrasDomingo} aoMudar={(v) => mudar(i.empregadoId, { horasExtrasDomingo: v })} /><CampoNumero decimal rotulo="Horas entre 22h e 5h" valor={l.horasNoturnas} aoMudar={(v) => mudar(i.empregadoId, { horasNoturnas: v })} />
            <CampoNumero decimal rotulo="Faltas sem justificativa (dias)" valor={l.faltasDias} aoMudar={(v) => mudar(i.empregadoId, { faltasDias: v })} /><CampoNumero rotulo="Descansos semanais perdidos por falta" valor={l.dsrPerdidos} aoMudar={(v) => mudar(i.empregadoId, { dsrPerdidos: v })} /><CampoNumero decimal rotulo="Atrasos (horas)" valor={l.atrasosHoras} aoMudar={(v) => mudar(i.empregadoId, { atrasosHoras: v })} />
            <Escolha rotulo="Adicional de insalubridade" valor={String(l.insalubridade)} aoMudar={(v) => mudar(i.empregadoId, { insalubridade: +v })} opcoes={['0', '10', '20', '40'].map((v) => ({ v, nome: v === '0' ? 'Não recebe' : `${v}% do salário mínimo` }))} /><Marcar valor={l.periculosidade} aoMudar={(v) => mudar(i.empregadoId, { periculosidade: v })}>Recebe adicional de periculosidade</Marcar>
            <Extras titulo="Outros valores a pagar" itens={l.outrosProventos} natureza aoMudar={(v) => mudar(i.empregadoId, { outrosProventos: v })} /><Extras titulo="Outros descontos" itens={l.outrosDescontos} aoMudar={(v) => mudar(i.empregadoId, { outrosDescontos: v })} />
            <Campo rotulo="Observação" opcional multiline valor={l.observacao} aoMudar={(v) => mudar(i.empregadoId, { observacao: v })} /></Pilha> : <Aviso key={i.empregadoId}>{`${i.nome} foi desligado neste mês. Os valores vêm da rescisão.`}</Aviso>; })}
          {n === 1 && <>{lista}{dae}</>}
          {n === 2 && <><Txt>O módulo simplificado não mostra eventos enviados por contador ou outro sistema. Fechar a folha sem conferir pode gerar guia errada.</Txt>
            <Escolha rotulo="Quem envia as informações deste empregado?" valor={origem} aoMudar={setOrigem} opcoes={[{ v: 'simplificado', nome: 'Só eu, pelo eSocial Simplificado' }, { v: 'outro_sistema', nome: 'Contador ou outro sistema também envia' }, { v: 'nao_sei', nome: 'Não sei' }]} />
            {origem && trava && <Aviso c="vermelho" titulo="Não feche por aqui">{origem === 'outro_sistema' ? 'Eventos de outro sistema não aparecem no módulo simplificado. Peça o fechamento a quem enviou, ou use "Trocar Perfil/Módulo" e abra "Geral Pessoa Jurídica" no eSocial.' : 'No eSocial, use "Trocar Perfil/Módulo", abra "Geral Pessoa Jurídica" e veja se há envios que você não reconhece. Depois volte aqui.'}</Aviso>}</>}
          {n === 3 && <>{f.eventosPendentes.length > 0 && <Aviso c="vermelho" titulo="Registre estes eventos antes"><Pilha v={4}>{f.eventosPendentes.map((e: any) => <Item key={e.id} titulo={EVENTO[e.tipo]} sub={`${e.empregado ?? ''} ${dataBr(e.data)}`} aoTocar={() => r.push('/empregado/eventos')} ultimo />)}</Pilha></Aviso>}
            {f.mesEmAndamento && <Aviso c="amarelo">O mês ainda não terminou. Feche a folha só nos últimos dias, quando não houver mais mudança.</Aviso>}
            <Bloco><Dado nome="Salário líquido" valor={reais(f.itens.reduce((s: number, i: any) => s + i.resultado.liquido, 0))} forte /><Dado nome="Pagar até" valor={dataBr(f.pagarSalarioAte)} /><Dado nome="Guia DAE estimada" valor={reais(f.dae.total)} /></Bloco><Marcar valor={ok} aoMudar={setOk}>Conferi os valores desta folha</Marcar></>}
        </>;
        return <><Etiqueta c={f.status === 'encerrada' ? 'verde' : 'amarelo'}>{f.status === 'encerrada' ? `Encerramento informado em ${dataBr(f.encerradaEm)}` : FOLHA[f.status]}</Etiqueta>
          {f.status === 'confirmada' && <Bloco><Txt t="secao">Encerre no eSocial</Txt><Lista itens={['Entre no eSocial com sua conta gov.br.', `Abra "Folha/Recebimentos e Pagamentos" e escolha ${mesNome(comp)}.`, 'Digite as mesmas ocorrências e compare o líquido e a guia.', 'Toque em "Encerrar Folha" e depois em "Emitir Guia".']} />{links.dados && <Botao icone="open-outline" aoTocar={() => abrirPortal(links.dados.esocial.url)}>Abrir eSocial</Botao>}
            <CampoData rotulo="Data do encerramento" valor={data} aoMudar={setData} /><Campo rotulo="Número do recibo" opcional valor={recibo} aoMudar={setRecibo} /><Botao tipo="claro" ocupado={ocupado} desligado={!data} aoTocar={() => fazer('encerramento', { data, recibo: recibo || undefined }, 'Encerramento informado.')}>Já encerrei no eSocial</Botao></Bloco>}
          {lista}{dae}
          {f.status === 'encerrada' && <Botao icone="receipt-outline" aoTocar={() => r.push('/empregado/dae')}>Ir para a guia DAE</Botao>}
          {f.salarioPagoEm ? <Dado nome="Salário pago em" valor={dataBr(f.salarioPagoEm)} /> : <Botao tipo="claro" icone="cash-outline" ocupado={ocupado} aoTocar={async () => { if (await confirmar('Registrar pagamento do salário?', `Vamos guardar a data de hoje, ${dataBr(hoje())}. Peça a assinatura do empregado no demonstrativo.`, 'Registrar')) await fazer('salario-pago', { data: hoje() }, 'Pagamento registrado.'); }}>Paguei o salário hoje</Botao>}
          {motivo === null ? <Botao tipo="texto" aoTocar={() => setMotivo('')}>Reabrir folha para corrigir</Botao> : <Bloco><Txt t="secao">Reabrir folha</Txt><Txt>Se já encerrou no eSocial, reabra lá também e emita nova guia.</Txt><Campo rotulo="Motivo" valor={motivo} aoMudar={setMotivo} /><Botao tipo="perigo" ocupado={ocupado} desligado={motivo.length < 5} aoTocar={async () => { if (await fazer('reabrir', { motivo }, 'Folha reaberta.')) { setMotivo(null); setN(0); setOrigem(null); } }}>Reabrir</Botao><Botao tipo="texto" aoTocar={() => setMotivo(null)}>Cancelar</Botao></Bloco>}
          {f.reaberturas.map((x: any, k: number) => <Txt key={k} t="menor">Reaberta em {dataBr(x.em)}: {x.motivo}</Txt>)}</>;
      }}</Conteudo>
    </Tela>
  );
}
function Extras({ titulo, itens, natureza, aoMudar }: { titulo: string; itens: any[]; natureza?: boolean; aoMudar: (l: any[]) => void }) {
  const [n, setN] = useState<any>(null);
  return <Pilha v={10}><Txt t="forte">{titulo}</Txt>{itens.map((x, i) => <Item key={i} titulo={x.descricao} direita={<Botao tipo="texto" aoTocar={() => aoMudar(itens.filter((_, k) => k !== i))}>{`${reais(x.valor)}, remover`}</Botao>} />)}
    {n ? <Bloco><Campo rotulo="Descrição" valor={n.descricao} aoMudar={(descricao) => setN({ ...n, descricao })} /><CampoValor rotulo="Valor" valor={n.valor} aoMudar={(valor) => setN({ ...n, valor })} />{natureza && <Escolha rotulo="Tipo de valor" valor={n.natureza} aoMudar={(v) => setN({ ...n, natureza: v })} opcoes={[{ v: 'indenizatoria', nome: 'Ajuda ou reembolso', sub: 'Sem INSS e FGTS' }, { v: 'salarial', nome: 'Adicional previsto em lei', sub: 'Com INSS e FGTS' }, { v: 'variavel', nome: 'Comissão, gorjeta, gratificação ou abono', sub: 'Pode causar desenquadramento do MEI' }]} />}<Botao tipo="claro" desligado={n.descricao.length < 2 || !n.valor} aoTocar={() => { aoMudar([...itens, natureza ? n : { descricao: n.descricao, valor: n.valor }]); setN(null); }}>Adicionar</Botao><Botao tipo="texto" aoTocar={() => setN(null)}>Cancelar</Botao></Bloco>
    : <Botao tipo="claro" icone="add" aoTocar={() => setN({ descricao: '', valor: 0, natureza: 'indenizatoria' })}>Adicionar</Botao>}</Pilha>;
}
