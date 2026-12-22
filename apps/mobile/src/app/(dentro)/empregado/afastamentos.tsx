import { useState } from 'react';
import { api } from '../../../api';
import { abrirPortal } from '../../../arquivos';
import { useAcao, useDados } from '../../../dados';
import { dataBr, hoje } from '../../../formato';
import { ComEmpregado } from '../../../Seletor';
import { useEmpresa } from '../../../sessao';
import { Aviso, Bloco, Botao, Campo, CampoData, Conteudo, Escolha, Etiqueta, Pilha, Tela, Txt } from '../../../ui';

export default function Afastamentos() {
  const { base } = useEmpresa(), b = `${base}/trabalhista`, d = useDados<any[]>(`${b}/afastamentos`), links = useDados('/links'), { ocupado, agir } = useAcao(), [emp, setEmp] = useState<string | null>(null), [f, setF] = useState<any>(null), [ret, setRet] = useState<{ id: string; ultimoDia: string } | null>(null), [ori, setOri] = useState('');
  return (
    <Tela titulo="Afastamentos" aoAtualizar={d.recarregar}>
      {ori ? <Aviso c="amarelo" titulo="Agora registre no eSocial">{ori}</Aviso> : null}{ori && links.dados ? <Botao tipo="claro" icone="open-outline" aoTocar={() => abrirPortal(links.dados.esocial.url)}>Abrir eSocial</Botao> : null}
      <ComEmpregado id={emp} aoMudar={setEmp}>{(e) => f ? <Bloco><Txt t="secao">Afastar {e.nome.split(' ')[0]}</Txt><Escolha rotulo="Motivo" valor={f.motivo} aoMudar={(motivo) => setF({ ...f, motivo })} opcoes={[{ v: 'doenca', nome: 'Doença ou acidente fora do trabalho' }, { v: 'acidente_trabalho', nome: 'Acidente ou doença do trabalho', sub: 'Exige CAT' }, { v: 'maternidade', nome: 'Licença-maternidade' }, { v: 'licenca_nao_remunerada', nome: 'Licença sem remuneração' }]} /><CampoData rotulo="Primeiro dia afastado" valor={f.inicio} aoMudar={(inicio) => setF({ ...f, inicio })} /><CampoData rotulo="Previsão de retorno" opcional valor={f.previsao} aoMudar={(previsao) => setF({ ...f, previsao })} /><Campo rotulo="Observação" opcional valor={f.observacao} aoMudar={(observacao) => setF({ ...f, observacao })} dica="Não escreva diagnóstico nem CID." />
        <Botao ocupado={ocupado} desligado={!f.motivo || !f.inicio} aoTocar={async () => { const x = await agir(() => api(`${b}/empregados/${e.id}/afastamentos`, 'POST', { ...f, previsao: f.previsao || null }), 'Afastamento registrado no app.'); if (x) { setOri(x.orientacao); setF(null); await d.recarregar(); } }}>Salvar</Botao><Botao tipo="texto" aoTocar={() => setF(null)}>Cancelar</Botao></Bloco> : <Botao icone="add" aoTocar={() => { setF({ motivo: null, inicio: '', previsao: '', observacao: '' }); setOri(''); }}>Registrar afastamento</Botao>}</ComEmpregado>
      <Conteudo d={d}>{(l) => l.length ? <Pilha><Txt t="secao">Registrados</Txt>{l.map((x) => <Bloco key={x.id}><Txt t="forte">{x.empregado}</Txt><Txt>{x.motivoNome}</Txt><Etiqueta c={x.fim ? 'neutro' : 'amarelo'}>{x.fim ? `${dataBr(x.inicio)} a ${dataBr(x.fim)}` : `Afastado desde ${dataBr(x.inicio)}`}</Etiqueta><Txt t="menor">{x.orientacao}</Txt>
        {!x.fim && (ret?.id === x.id ? <><CampoData rotulo="Último dia de afastamento" valor={ret!.ultimoDia} aoMudar={(ultimoDia) => setRet({ id: x.id, ultimoDia })} /><Botao ocupado={ocupado} desligado={!ret!.ultimoDia} aoTocar={async () => { if (await agir(() => api(`${b}/afastamentos/${x.id}/retorno`, 'POST', { ultimoDia: ret!.ultimoDia }), 'Retorno registrado. Informe também no eSocial.')) { setRet(null); await d.recarregar(); } }}>Salvar retorno</Botao><Botao tipo="texto" aoTocar={() => setRet(null)}>Cancelar</Botao></> : <Botao tipo="claro" aoTocar={() => setRet({ id: x.id, ultimoDia: hoje() })}>Registrar retorno</Botao>)}</Bloco>)}</Pilha> : <Txt>Nenhum afastamento registrado.</Txt>}</Conteudo>
    </Tela>
  );
}
