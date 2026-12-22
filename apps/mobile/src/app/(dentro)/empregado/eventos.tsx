import { useState } from 'react';
import { abrirDocumento, abrirPortal } from '../../../arquivos';
import { useAcao, useDados } from '../../../dados';
import { dataBr, diasAte } from '../../../formato';
import { RegistroEvento } from '../../../Registro';
import { EVENTO } from '../../../rotulos';
import { useEmpresa } from '../../../sessao';
import { avisar, Aviso, Bloco, Botao, Conteudo, Etiqueta, Pilha, Tela, Txt } from '../../../ui';

export default function Eventos() {
  const { base } = useEmpresa(), d = useDados<any[]>(`${base}/trabalhista/eventos`), links = useDados('/links'), { agir } = useAcao(), [reg, setReg] = useState<string | null>(null);
  return (
    <Tela titulo="Eventos do eSocial" aoAtualizar={d.recarregar}>
      <Aviso>O app prepara os dados. O envio é feito por você no portal do eSocial, e depois registrado aqui.</Aviso>
      {links.dados && <Botao tipo="claro" icone="open-outline" aoTocar={() => abrirPortal(links.dados.esocial.url)}>Abrir eSocial</Botao>}
      <Conteudo d={d} vazio={{ quando: (l) => !l.length, icone: 'cloud-done-outline', titulo: 'Nenhum evento', texto: 'Admissão, férias, afastamento e desligamento aparecem aqui.' }}>{(l) => <Pilha>{l.map((e) => <Bloco key={e.id}><Txt t="forte">{EVENTO[e.tipo]}{e.empregado ? `: ${e.empregado}` : ''}</Txt><Txt t="menor">Data: {dataBr(e.data)}{e.prazo ? `. Prazo: ${dataBr(e.prazo)}` : ''}</Txt>
        <Etiqueta c={e.status === 'registrado' ? 'neutro' : e.prazo && diasAte(e.prazo) < 0 ? 'vermelho' : 'amarelo'}>{e.status === 'registrado' ? `Registro informado em ${dataBr(e.registradoEm)}` : 'Falta registrar no eSocial'}</Etiqueta>{e.recibo ? <Txt t="menor">Recibo {e.recibo}</Txt> : null}
        {e.documentoId && <Botao tipo="texto" icone="document-outline" aoTocar={() => agir(() => abrirDocumento(base, e.documentoId))}>Abrir recibo</Botao>}
        {e.status !== 'registrado' && (reg === e.id ? <RegistroEvento id={e.id} aoConcluir={() => { setReg(null); avisar('Registro informado.', 'verde'); void d.recarregar(); }} /> : <Botao tipo="claro" aoTocar={() => setReg(e.id)}>Informar registro</Botao>)}</Bloco>)}</Pilha>}</Conteudo>
    </Tela>
  );
}
