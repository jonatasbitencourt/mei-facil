import type { ReactNode } from 'react';
import { useDados } from './dados';
import { useEmpresa } from './sessao';
import { Botao, Conteudo, Escolha, Vazio } from './ui';
import { useRouter } from 'expo-router';

/** Escolhe o empregado quando há mais de um (possível desde 2027) e trata a lista vazia. */
export function ComEmpregado({ id, aoMudar, children }: { id: string | null; aoMudar: (id: string) => void; children: (e: any) => ReactNode }) {
  const { base } = useEmpresa(), d = useDados<any[]>(`${base}/trabalhista/empregados`), r = useRouter();
  return <Conteudo d={d}>{(l) => { const at = l.filter((x) => !x.desligamento), e = at.find((x) => x.id === id) ?? at[0]; return e ? <>{at.length > 1 && <Escolha rotulo="Empregado" valor={e.id} aoMudar={aoMudar} opcoes={at.map((x) => ({ v: x.id, nome: x.nome, sub: x.cargo }))} />}{children(e)}</> : <Vazio icone="person-add-outline" titulo="Nenhum empregado ativo" texto="Cadastre o empregado para usar esta tela." acao={<Botao aoTocar={() => r.push('/empregado/cadastro')}>Cadastrar empregado</Botao>} />; }}</Conteudo>;
}
