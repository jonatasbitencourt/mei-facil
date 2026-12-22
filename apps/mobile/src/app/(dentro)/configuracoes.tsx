import { useRouter } from 'expo-router';
import { useState } from 'react';
import { api } from '../../api';
import { useAcao, useDados } from '../../dados';
import { PerguntaEmpregado } from '../../FormEmpresa';
import { ativarPush } from '../../push';
import { useEmpresa, useSessao } from '../../sessao';
import { avisar, Aviso, Bloco, Botao, Campo, confirmar, Conteudo, Dado, Item, Marcar, Pilha, Tela, Txt } from '../../ui';

const MODO: Record<string, string> = { direta: 'Feito pelo app', portal: 'No portal oficial', preparada: 'Preparado aqui, enviado por você' };
export default function Configuracoes() {
  const r = useRouter(), { eu, recarregar } = useSessao(), { empresa, base } = useEmpresa(), op = useDados(`${base}/operacoes`), { ocupado, agir } = useAcao(), [nome, setNome] = useState(eu.nome), [perfil, setPerfil] = useState<boolean | null>(null);
  const salvar = async (c: any, msg?: string) => { if (await agir(() => api('/eu', 'PATCH', c), msg)) await recarregar(); };
  if (perfil !== null) return <Tela titulo="Perfil do MEI" voltar={false} rodape={<><Botao ocupado={ocupado} desligado={perfil === empresa.possuiEmpregado} aoTocar={async () => { if (await agir(() => api(`${base}/perfil`, 'PUT', { possuiEmpregado: perfil }), 'Perfil atualizado.')) { await recarregar(); setPerfil(null); } }}>Salvar perfil</Botao><Botao tipo="texto" aoTocar={() => setPerfil(null)}>Cancelar</Botao></>}><PerguntaEmpregado valor={perfil} aoMudar={setPerfil} />{empresa.possuiEmpregado && !perfil && <Aviso>Os dados já lançados ficam guardados. A mudança só é aceita sem empregado ativo e sem folha ou evento em aberto.</Aviso>}</Tela>;
  return (
    <Tela titulo="Configurações">
      <Pilha v={0}><Item icone="people-outline" titulo="Perfil do MEI" sub={empresa.possuiEmpregado ? 'Com empregado registrado' : 'Sem empregado'} aoTocar={() => setPerfil(empresa.possuiEmpregado)} /><Item icone="business-outline" titulo="Dados da empresa" aoTocar={() => r.push('/empresa')} /><Item icone="add-circle-outline" titulo="Cadastrar outra empresa" aoTocar={() => r.push('/empresa-nova')} ultimo /></Pilha>
      <Bloco><Txt t="secao">Lembretes</Txt><Txt>Avisar antes de cada vencimento:</Txt>{[10, 5, 3, 1].map((n) => <Marcar key={n} valor={eu.lembretes.includes(n)} aoMudar={(v) => salvar({ lembretes: v ? [...eu.lembretes, n] : eu.lembretes.filter((x: number) => x !== n) })}>{n === 1 ? '1 dia antes' : `${n} dias antes`}</Marcar>)}
        <Marcar valor={eu.pushAtivo} aoMudar={async (v) => { if (v) { const m = await agir(async () => (await ativarPush()) ?? ''); if (m === undefined) return; if (m) return avisar(m); } await salvar({ pushAtivo: v }); }}>Receber avisos no aparelho</Marcar></Bloco>
      <Bloco><Txt t="secao">Seu nome</Txt><Campo rotulo="Nome" valor={nome} aoMudar={setNome} /><Botao tipo="claro" ocupado={ocupado} desligado={nome.trim().length < 2 || nome === eu.nome} aoTocar={() => salvar({ nome: nome.trim() }, 'Nome salvo.')}>Salvar nome</Botao></Bloco>
      <Pilha><Txt t="secao">O que o app faz e o que é no portal</Txt><Conteudo d={op}>{(x) => <Pilha>{x.operacoes.map((o: any) => <Dado key={o.nome} nome={o.nome} valor={MODO[o.modo]} />)}
        {!x.integracaoDisponivel ? <Txt t="menor">A atualização automática com a Receita não está contratada nesta versão.</Txt> : x.autorizada ? <Botao tipo="claro" ocupado={ocupado} aoTocar={async () => { if (await confirmar('Desligar a atualização automática?', 'O app deixa de consultar a Receita. O que já foi trazido continua guardado. Para religar, será preciso um novo código.', 'Desligar') && await agir(() => api(`${base}/integracao`, 'PUT', { autorizar: false }), 'Atualização automática desligada.')) await op.recarregar(); }}>Desligar atualização automática</Botao> : <Botao tipo="claro" aoTocar={() => r.push('/')}>Ligar atualização automática</Botao>}</Pilha>}</Conteudo></Pilha>
    </Tela>
  );
}
