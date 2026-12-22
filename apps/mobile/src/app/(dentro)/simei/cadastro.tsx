import { useRouter } from 'expo-router';
import { useState } from 'react';
import { api } from '../../../api';
import { abrirDocumento, abrirPortal, anexar } from '../../../arquivos';
import { useAcao, useDados } from '../../../dados';
import { dataBr, mascaras } from '../../../formato';
import { dataHora } from '../../../rotulos';
import { useEmpresa } from '../../../sessao';
import { Aviso, Bloco, Botao, Campo, Conteudo, Dado, Escolha, Etiqueta, Pilha, Tela, Txt } from '../../../ui';

const AT: Record<string, string> = { comercio_industria: 'Comércio ou indústria', servicos: 'Serviços', comercio_e_servicos: 'Comércio e serviços' };
const ORIGEM: Record<string, string> = { informada: 'Informado por você', dados_abertos: 'Dados públicos da Receita, consultados', integracao: 'Consultado na Receita' };
export default function Cadastro() {
  const r = useRouter(), { base, empresa: e } = useEmpresa(), d = useDados(`${base}/painel`), docs = useDados<any[]>(`${base}/documentos`), links = useDados('/links'), { ocupado, agir } = useAcao(), [ed, setEd] = useState<{ tipo: 'cnpj' | 'simei'; situacao: string; observacao: string } | null>(null), [pub, setPub] = useState<any>(null), cc = docs.dados?.find((x) => x.tipo === 'ccmei'), n = e.endereco;
  if (ed) return <Tela titulo={`Situação do ${ed.tipo.toUpperCase()}`} voltar={false} rodape={<><Botao ocupado={ocupado} desligado={!ed.situacao} aoTocar={async () => { if (await agir(() => api(`${base}/situacao/${ed.tipo}`, 'PUT', { situacao: ed.situacao, observacao: ed.observacao || undefined }), 'Situação registrada.')) { setEd(null); await d.recarregar(); } }}>Salvar</Botao><Botao tipo="texto" aoTocar={() => setEd(null)}>Cancelar</Botao></>}>
    <Txt>Consulte no portal oficial e registre o que viu. Lembramos de conferir de novo depois de 90 dias.</Txt>
    <Escolha valor={ed.situacao} aoMudar={(situacao) => setEd({ ...ed, situacao })} opcoes={[{ v: 'regular', nome: ed.tipo === 'cnpj' ? 'CNPJ ativo' : 'Optante pelo SIMEI', sub: 'Tudo certo na consulta' }, { v: 'pendente', nome: 'Há pendência', sub: ed.tipo === 'cnpj' ? 'Suspenso, inapto ou baixado' : 'Desenquadrado ou com aviso de exclusão' }]} />
    <Campo rotulo="Observação" opcional multiline valor={ed.observacao} aoMudar={(observacao) => setEd({ ...ed, observacao })} /></Tela>;
  return (
    <Tela titulo="Cadastro e CCMEI" aoAtualizar={d.recarregar}>
      <Botao icone="cloud-download-outline" ocupado={ocupado} aoTocar={async () => { const x = await agir(() => api(`${base}/consulta-publica`, 'POST', {}), 'Situação atualizada.'); if (x) { setPub(x); await d.recarregar(); } }}>Atualizar com dados da Receita</Botao>
      {pub && (pub.diferencas.length ? <Aviso c="amarelo" titulo="Diferente da Receita">{pub.diferencas.map((x: any) => `${x.campo}: ${x.naReceita}`).join('\n')}</Aviso> : <Aviso c="verde">Seu cadastro confere com a base pública da Receita.</Aviso>)}
      <Conteudo d={d}>{(p) => <>{(['cnpj', 'simei'] as const).map((t) => <Bloco key={t}><Txt t="secao">{t === 'cnpj' ? 'Situação do CNPJ' : 'Opção pelo SIMEI'}</Txt><Etiqueta c={p[t].cor}>{p[t].situacao === 'regular' ? 'Regular' : p[t].situacao === 'pendente' ? 'Com pendência' : 'Ainda não consultado'}</Etiqueta><Txt t="menor">{p[t].verificadoEm ? `${ORIGEM[p[t].origem]} em ${dataHora(p[t].verificadoEm)}` : 'Atualize com os dados públicos ou registre o que viu no portal.'}</Txt>{p[t].observacao ? <Txt>{p[t].observacao}</Txt> : null}<Botao tipo="claro" aoTocar={() => setEd({ tipo: t, situacao: '', observacao: '' })}>Registrar consulta</Botao></Bloco>)}</>}</Conteudo>
      {links.dados && <Botao tipo="claro" icone="open-outline" aoTocar={() => abrirPortal(links.dados.receita_servicos)}>Consultar no portal oficial</Botao>}
      <Bloco><Txt t="secao">Certificado de MEI (CCMEI)</Txt><Txt>É o documento que comprova sua inscrição. Emita no portal da Receita e guarde aqui.</Txt>
        {cc && <Botao icone="share-outline" ocupado={ocupado} aoTocar={() => agir(() => abrirDocumento(base, cc.id))}>Baixar ou compartilhar</Botao>}
        <Botao tipo="claro" icone="open-outline" ocupado={ocupado} aoTocar={() => agir(async () => { const x = await api(`${base}/simei/ccmei`, 'POST', {}); if (x.modo === 'portal') await abrirPortal(x.link); else await docs.recarregar(); })}>Emitir CCMEI</Botao>
        <Botao tipo="texto" icone="attach" ocupado={ocupado} aoTocar={() => agir(async () => { if (await anexar(base, 'ccmei')) await docs.recarregar(); })}>Guardar PDF do CCMEI</Botao></Bloco>
      <Pilha><Txt t="secao">Dados da empresa</Txt><Dado nome="CNPJ" valor={mascaras.cnpj(e.cnpj)} /><Dado nome="Nome" valor={e.nome} /><Dado nome="CPF do titular" valor={mascaras.cpf(e.cpf)} /><Dado nome="Abertura" valor={dataBr(e.abertura)} /><Dado nome="Opção pelo SIMEI" valor={dataBr(e.opcaoSimei)} /><Dado nome="Atividade" valor={e.caminhoneiro ? 'MEI caminhoneiro' : AT[e.atividade]} /><Dado nome="CNAE principal" valor={mascaras.cnae(e.cnae)} />{e.cnaesSecundarios?.length ? <Dado nome="CNAEs secundários" valor={e.cnaesSecundarios.map(mascaras.cnae).join(', ')} /> : null}<Dado nome="Endereço" valor={`${n.logradouro}, ${n.numero}, ${n.bairro}, ${n.cidade}/${n.uf}`} /></Pilha>
      <Botao tipo="claro" icone="create-outline" aoTocar={() => r.push('/empresa')}>Editar dados no app</Botao>
      <Txt t="menor">Mudar aqui não altera o CNPJ na Receita. Para isso, use a alteração cadastral no Portal do Empreendedor.</Txt>
    </Tela>
  );
}
