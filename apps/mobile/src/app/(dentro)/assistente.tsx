import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { api } from '../../api';
import { abrirPortal } from '../../arquivos';
import { useAcao, useDados } from '../../dados';
import { useSessao } from '../../sessao';
import { cor } from '../../tema';
import { Aviso, Bloco, Botao, Campo, confirmar, Conteudo, Pilha, Tela, Txt } from '../../ui';

const IDEIAS = ['Até quando devo pagar o DAS?', 'O que acontece se eu passar do limite?', 'Posso contratar mais de um empregado?', 'Como funciona a declaração anual?'];
export default function Assistente() {
  const { eu, recarregar } = useSessao(), d = useDados<any[]>('/assistente'), { ocupado, agir } = useAcao(), [p, setP] = useState(''), [indo, setIndo] = useState('');
  const pedir = async (q: string) => { const t = q.trim(); if (t.length < 3 || ocupado) return; setIndo(t); setP(''); if (!(await agir(() => api('/assistente', 'POST', { pergunta: t })))) setP(t); else await d.recarregar(); setIndo(''); };
  if (eu.iaAtiva && !eu.consentimentoIa) return (
    <Tela titulo="Assistente" rodape={<Botao ocupado={ocupado} aoTocar={async () => { if (await agir(() => api('/eu/consentimentos/assistente', 'PUT', { aceito: true }))) await recarregar(); }}>Autorizar e continuar</Botao>}>
      <Txt t="titulo">Antes de começar</Txt><Txt>O assistente usa inteligência artificial de um provedor no exterior. Sua pergunta e as últimas mensagens são enviadas a ele.</Txt><Txt>Antes do envio, retiramos CPF, CNPJ, telefone e e-mail. Mesmo assim, não escreva nomes, salários ou dados de saúde.</Txt><Txt>Você pode retirar a autorização em Segurança e privacidade.</Txt>
    </Tela>);
  return (
    <Tela titulo="Assistente" sub="Só MEI, SIMEI e eSocial Simplificado" rodape={<><Campo rotulo="Sua pergunta" valor={p} aoMudar={setP} multiline maxLength={600} style={{ minHeight: 60 }} /><Botao icone="send" ocupado={ocupado} desligado={p.trim().length < 3} aoTocar={() => pedir(p)}>Perguntar</Botao></>}>
      <Aviso>{`${eu.iaAtiva ? 'As respostas são geradas por IA e podem ter erro.' : 'As respostas vêm de textos revisados sobre MEI.'} São orientações gerais: valores da sua empresa estão nas telas de DAS e folha. Em caso complexo, procure um contador.`}</Aviso>
      <Conteudo d={d}>{(l) => <Pilha v={14}>
        {!l.length && !indo && <Pilha><Txt t="secao">Perguntas comuns</Txt>{IDEIAS.map((q) => <Botao key={q} tipo="claro" aoTocar={() => pedir(q)}>{q}</Botao>)}</Pilha>}
        {l.map((m) => m.papel === 'usuario' ? <View key={m.id} style={{ alignSelf: 'flex-end', maxWidth: '88%', backgroundColor: cor.marca, borderRadius: 16, padding: 14 }}><Txt c={cor.branco}>{m.texto}</Txt></View>
          : <Bloco key={m.id} style={{ alignSelf: 'flex-start', width: '96%' }}><Txt selectable>{m.texto}</Txt>{m.incerto && <Aviso c="amarelo">Há incerteza nesta resposta. Confirme na fonte oficial ou com um contador.</Aviso>}{m.fontes?.length ? <Pilha v={0}><Txt t="menor">Fontes</Txt>{m.fontes.map((f: any) => <Botao key={f.url} tipo="texto" style={{ justifyContent: 'flex-start', paddingHorizontal: 0 }} aoTocar={() => abrirPortal(f.url)}>{f.nome}</Botao>)}</Pilha> : null}</Bloco>)}
        {indo ? <><View style={{ alignSelf: 'flex-end', maxWidth: '88%', backgroundColor: cor.marca, borderRadius: 16, padding: 14 }}><Txt c={cor.branco}>{indo}</Txt></View><ActivityIndicator color={cor.marca} accessibilityLabel="Preparando resposta" /></> : null}
        {l.length > 0 && <Botao tipo="texto" aoTocar={async () => { if (await confirmar('Apagar conversa?', 'As mensagens serão excluídas de vez.', 'Apagar', true) && await agir(() => api('/assistente', 'DELETE'))) await d.recarregar(); }}>Apagar conversa</Botao>}
      </Pilha>}</Conteudo>
    </Tela>
  );
}
