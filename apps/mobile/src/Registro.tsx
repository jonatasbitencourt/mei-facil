import { useState } from 'react';
import { api } from './api';
import { anexar } from './arquivos';
import { useAcao } from './dados';
import { hoje } from './formato';
import { useEmpresa } from './sessao';
import { Bloco, Botao, Campo, CampoData, Txt } from './ui';

/** Informa que um evento preparado no app já foi registrado no portal do eSocial. */
export function RegistroEvento({ id, aoConcluir }: { id: string; aoConcluir: () => void }) {
  const { base } = useEmpresa(), { ocupado, agir } = useAcao(), [data, setData] = useState(hoje()), [recibo, setRecibo] = useState('');
  const ir = (anexo: boolean) => agir(async () => { let documentoId: string | null = null; if (anexo && !(documentoId = await anexar(base, 'recibo_esocial'))) return; await api(`${base}/trabalhista/eventos/${id}/registro`, 'POST', { data, recibo: recibo || undefined, documentoId }); aoConcluir(); });
  return <Bloco><Txt t="secao">Já registrei no eSocial</Txt><CampoData rotulo="Data do registro" valor={data} aoMudar={setData} /><Campo rotulo="Número do recibo" opcional valor={recibo} aoMudar={setRecibo} /><Botao icone="attach" ocupado={ocupado} desligado={!data} aoTocar={() => ir(true)}>Anexar recibo e concluir</Botao><Botao tipo="texto" ocupado={ocupado} desligado={!data} aoTocar={() => ir(false)}>Concluir sem anexo</Botao></Bloco>;
}
