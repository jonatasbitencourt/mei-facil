import { useState } from 'react';
import { api } from '../../api';
import { abrirDocumento, anexar } from '../../arquivos';
import { useAcao, useDados } from '../../dados';
import { dataHora } from '../../rotulos';
import { useEmpresa } from '../../sessao';
import { Bloco, Botao, confirmar, Conteudo, Escolha, Pilha, Tela, Txt } from '../../ui';

export default function Documentos() {
  const { base, empresa } = useEmpresa(), d = useDados<any[]>(`${base}/documentos`), { ocupado, agir } = useAcao(), [tipo, setTipo] = useState<string | null>(null), [add, setAdd] = useState(false);
  const tipos = [['ccmei', 'CCMEI'], ['comprovante_pagamento', 'Comprovante de pagamento'], ...(empresa.possuiEmpregado ? [['documento_empregado', 'Documento do empregado'], ['recibo_esocial', 'Recibo do eSocial']] : []), ['outro', 'Outro']];
  return (
    <Tela titulo="Documentos" aoAtualizar={d.recarregar}>
      {add ? <Bloco><Escolha rotulo="Que documento é?" valor={tipo} aoMudar={setTipo} opcoes={tipos.map(([v, nome]) => ({ v, nome }))} /><Txt t="menor">PDF, JPG ou PNG de até 5 MB. O arquivo é guardado cifrado.</Txt><Botao icone="attach" ocupado={ocupado} desligado={!tipo} aoTocar={() => agir(async () => { if (await anexar(base, tipo!)) { setAdd(false); await d.recarregar(); } })}>Escolher arquivo</Botao><Botao tipo="texto" aoTocar={() => setAdd(false)}>Cancelar</Botao></Bloco> : <Botao icone="add" aoTocar={() => setAdd(true)}>Guardar documento</Botao>}
      <Conteudo d={d} vazio={{ quando: (l) => !l.length, icone: 'folder-open-outline', titulo: 'Nenhum documento', texto: 'Guias, recibos e comprovantes que você anexar ficam aqui.' }}>{(l) => <Pilha>{l.map((x) => <Bloco key={x.id}><Txt t="forte">{x.tipoNome}</Txt><Txt t="menor">{x.nome}, {dataHora(x.criado_em)}</Txt><Botao tipo="claro" icone="share-outline" ocupado={ocupado} aoTocar={() => agir(() => abrirDocumento(base, x.id))}>Baixar ou compartilhar</Botao><Botao tipo="texto" aoTocar={async () => { if (await confirmar('Excluir documento?', `${x.nome} será apagado de vez.`, 'Excluir', true) && await agir(() => api(`${base}/documentos/${x.id}`, 'DELETE'), 'Documento excluído.')) await d.recarregar(); }}>Excluir</Botao></Bloco>)}</Pilha>}</Conteudo>
    </Tela>
  );
}
