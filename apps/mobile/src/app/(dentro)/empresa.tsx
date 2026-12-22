import { useRouter } from 'expo-router';
import { useState } from 'react';
import { api } from '../../api';
import { useAcao } from '../../dados';
import { Atividade, Contato, daApi, Identificacao, paraApi, type FEmpresa } from '../../FormEmpresa';
import { useEmpresa, useSessao } from '../../sessao';
import { Botao, Tela, Txt } from '../../ui';

export default function EditarEmpresa() {
  const r = useRouter(), { empresa, base } = useEmpresa(), { recarregar } = useSessao(), { ocupado, agir } = useAcao(), [f, setF] = useState<FEmpresa>(() => daApi(empresa)), set = (p: Partial<FEmpresa>) => setF((x) => ({ ...x, ...p }));
  return <Tela titulo="Dados da empresa" rodape={<Botao ocupado={ocupado} aoTocar={async () => { if (await agir(() => api(base, 'PUT', paraApi(f)), 'Dados salvos.')) { await recarregar(); r.back(); } }}>Salvar</Botao>}>
    <Identificacao f={f} set={set} fixo /><Txt t="secao">Contato e endereço</Txt><Contato f={f} set={set} /><Txt t="secao">Atividade</Txt><Atividade f={f} set={set} /></Tela>;
}
