import { api } from './api';
import { useAcao } from './dados';
import { mascaras } from './formato';
import { avisar, Aviso, Botao, Campo, CampoData, Escolha, Linha, Marcar, Txt } from './ui';
import { useState } from 'react';
import { View } from 'react-native';

export const VAZIA = { cnpj: '', cpf: '', nome: '', fantasia: '', abertura: '', opcaoSimei: '', telefone: '', email: '', cnae: '', descricaoAtividade: '', secundarios: '', inscricaoEstadual: '', inscricaoMunicipal: '', atividade: '' as string, caminhoneiro: false, endereco: { cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' } };
export type FEmpresa = typeof VAZIA;
type P = { f: FEmpresa; set: (p: Partial<FEmpresa>) => void };
export const paraApi = ({ secundarios, opcaoSimei, ...f }: FEmpresa) => ({ ...f, opcaoSimei: opcaoSimei || undefined, cnaesSecundarios: secundarios.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean) });
export const daApi = (e: any): FEmpresa => ({ ...VAZIA, ...Object.fromEntries(Object.keys(VAZIA).filter((k) => e[k] != null).map((k) => [k, e[k]])), opcaoSimei: e.opcaoSimei === e.abertura ? '' : e.opcaoSimei, secundarios: (e.cnaesSecundarios ?? []).join(', ') });

/** Preenche o formulário com os dados públicos da Receita. O que a base não traz continua como estava. */
export const dePublico = (c: any, f: FEmpresa): Partial<FEmpresa> => ({
  nome: c.nome || f.nome, fantasia: c.fantasia || f.fantasia, abertura: c.abertura || f.abertura, opcaoSimei: c.optanteMei && c.opcaoSimei !== c.abertura ? c.opcaoSimei ?? '' : '', telefone: c.telefone.length >= 10 ? mascaras.telefone(c.telefone) : f.telefone, email: c.email || f.email,
  cnae: mascaras.cnae(c.cnae), descricaoAtividade: c.descricaoAtividade, secundarios: c.cnaesSecundarios.map(mascaras.cnae).join(', '),
  endereco: { ...f.endereco, ...Object.fromEntries(Object.entries(c.endereco).filter(([, v]) => v)), cep: c.endereco.cep ? mascaras.cep(c.endereco.cep) : f.endereco.cep },
});
/** Diz o que veio e o que a pessoa ainda precisa preencher na etapa de contato. */
const contatoFalta = (c: any) => [!c.endereco.logradouro && 'rua', !c.endereco.numero && 'número', !c.telefone && 'telefone', !c.email && 'e-mail'].filter(Boolean).join(', ');
function Buscar({ f, set }: P) {
  const { ocupado, agir } = useAcao(), [r, setR] = useState<any>(null);
  const buscar = async () => { const c = await agir(() => api(`/cnpj/${f.cnpj.replace(/\W/g, '')}`)); if (c) { set(dePublico(c, f)); setR(c); const x = contatoFalta(c); avisar(x ? `Dados preenchidos. A base pública não informa: ${x}.` : 'Dados, contato e endereço preenchidos. Confira antes de salvar.', x ? 'neutro' : 'verde'); } };
  return <><Botao tipo="claro" icone="cloud-download-outline" ocupado={ocupado} desligado={f.cnpj.length !== 18} aoTocar={buscar}>Trazer dados da Receita</Botao>
    {r && r.cnpj === f.cnpj.replace(/\W/g, '') && <SituacaoPublica c={r} />}</>;
}
export const SituacaoPublica = ({ c }: { c: any }) => <>
  {c.situacao && c.situacao !== 'ATIVA' ? <Aviso c="vermelho">{`Este CNPJ consta como ${c.situacao.toLowerCase()} na Receita.`}</Aviso> : c.optanteMei === false ? <Aviso c="amarelo">Este CNPJ não aparece como MEI na base pública. O app atende só MEI.</Aviso> : null}
  <Txt t="menor">Fonte: {c.fonte}. A base é atualizada cerca de uma vez por mês.</Txt></>;
export const Identificacao = ({ f, set, fixo }: P & { fixo?: boolean }) => <>
  <Campo rotulo="CNPJ" valor={f.cnpj} aoMudar={(cnpj) => set({ cnpj })} mascara="cnpj" editable={!fixo} dica={fixo ? 'O CNPJ não pode ser trocado.' : 'Está no seu certificado de MEI (CCMEI).'} />
  <Buscar f={f} set={set} />
  <Campo rotulo="CPF do titular" valor={f.cpf} aoMudar={(cpf) => set({ cpf })} mascara="cpf" />
  <Campo rotulo="Nome empresarial" valor={f.nome} aoMudar={(nome) => set({ nome })} dica="Como aparece no CNPJ." />
  <Campo rotulo="Nome fantasia" opcional valor={f.fantasia} aoMudar={(fantasia) => set({ fantasia })} />
  <CampoData rotulo="Data de abertura" valor={f.abertura} aoMudar={(abertura) => set({ abertura })} />
  <CampoData rotulo="Data de opção pelo SIMEI" opcional valor={f.opcaoSimei} aoMudar={(opcaoSimei) => set({ opcaoSimei })} dica="Preencha só se virou MEI depois de abrir a empresa." />
</>;
export function Contato({ f, set }: P) {
  const e = f.endereco, m = (k: keyof typeof e) => (v: string) => set({ endereco: { ...e, [k]: v } });
  return <>
    <Campo rotulo="Telefone" opcional valor={f.telefone} aoMudar={(telefone) => set({ telefone })} mascara="telefone" />
    <Campo rotulo="E-mail da empresa" opcional valor={f.email} aoMudar={(email) => set({ email })} keyboardType="email-address" autoCapitalize="none" />
    <Campo rotulo="CEP" valor={e.cep} aoMudar={m('cep')} mascara="cep" />
    <Campo rotulo="Rua" valor={e.logradouro} aoMudar={m('logradouro')} />
    <Linha style={{ alignItems: 'flex-start' }}><View style={{ flex: 1 }}><Campo rotulo="Número" valor={e.numero} aoMudar={m('numero')} /></View><View style={{ flex: 2 }}><Campo rotulo="Complemento" valor={e.complemento} aoMudar={m('complemento')} /></View></Linha>
    <Campo rotulo="Bairro" valor={e.bairro} aoMudar={m('bairro')} />
    <Linha style={{ alignItems: 'flex-start' }}><View style={{ flex: 3 }}><Campo rotulo="Cidade" valor={e.cidade} aoMudar={m('cidade')} /></View><View style={{ flex: 1 }}><Campo rotulo="UF" valor={e.uf} aoMudar={(v) => m('uf')(v.toUpperCase().slice(0, 2))} autoCapitalize="characters" /></View></Linha>
  </>;
}
/** A Receita não publica se a atividade paga ICMS, ISS ou os dois, e isso muda o valor do DAS. */
export const Ramo = ({ f, set }: P) => <>
  <Escolha rotulo="O que a sua empresa faz?" valor={f.atividade} aoMudar={(atividade) => set({ atividade })} opcoes={[
    { v: 'comercio_industria', nome: 'Vende ou fabrica produtos', sub: 'Comércio e indústria', icone: 'storefront-outline' }, { v: 'servicos', nome: 'Presta serviços', sub: 'Beleza, reparos, aulas, entregas', icone: 'construct-outline' }, { v: 'comercio_e_servicos', nome: 'As duas coisas', sub: 'Paga ICMS e ISS no DAS', icone: 'layers-outline' }]} />
  <Marcar valor={f.caminhoneiro} aoMudar={(caminhoneiro) => set({ caminhoneiro })}>Sou MEI caminhoneiro (transportador autônomo de cargas)</Marcar>
</>;
export const Atividade = ({ f, set }: P) => <>
  <Ramo f={f} set={set} />
  <Campo rotulo="Atividade principal (CNAE)" valor={f.cnae} aoMudar={(cnae) => set({ cnae })} mascara="cnae" dica="7 números, no cartão CNPJ." />
  <Campo rotulo="Descrição da atividade" opcional valor={f.descricaoAtividade} aoMudar={(descricaoAtividade) => set({ descricaoAtividade })} />
  <Campo rotulo="Atividades secundárias" opcional valor={f.secundarios} aoMudar={(secundarios) => set({ secundarios })} dica="CNAEs separados por vírgula." />
  <Campo rotulo="Inscrição estadual" opcional valor={f.inscricaoEstadual} aoMudar={(inscricaoEstadual) => set({ inscricaoEstadual })} />
  <Campo rotulo="Inscrição municipal" opcional valor={f.inscricaoMunicipal} aoMudar={(inscricaoMunicipal) => set({ inscricaoMunicipal })} />
</>;
export const PerguntaEmpregado = ({ valor, aoMudar, curta }: { valor: boolean | null; aoMudar: (v: boolean) => void; curta?: boolean }) => <>
  <Txt t={curta ? 'forte' : 'titulo'}>Você possui empregado registrado atualmente?</Txt>
  {!curta && <Txt>Sua resposta define o que aparece no app. Você pode mudar depois em Mais.</Txt>}
  <Escolha valor={valor === null ? null : valor ? 's' : 'n'} aoMudar={(v) => aoMudar(v === 's')} opcoes={[{ v: 'n', nome: 'Não possuo empregado', sub: 'DAS, declaração anual e pendências', icone: 'person-outline' }, { v: 's', nome: 'Sim, possuo empregado', sub: 'Tudo isso, mais folha, férias e eSocial', icone: 'people-outline' }]} />
</>;
