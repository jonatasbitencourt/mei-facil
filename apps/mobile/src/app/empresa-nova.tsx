import { Redirect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { api } from '../api';
import { cnpjLevado, levarCnpj } from '../aparelho';
import { useAcao } from '../dados';
import { dataBr, mascaras } from '../formato';
import { Atividade, Contato, dePublico, Identificacao, paraApi, PerguntaEmpregado, Ramo, SituacaoPublica, VAZIA, type FEmpresa } from '../FormEmpresa';
import { useSessao } from '../sessao';
import { Bloco, Botao, Campo, Dado, Etapas, Linha, Tela, Txt } from '../ui';

const TITULOS = ['Dados do CNPJ', 'Contato e endereço', 'Perfil da empresa', 'Empregado'];
const enderecoOk = ({ endereco: e }: FEmpresa) => Boolean(e.cep.length === 9 && e.logradouro && e.numero && e.bairro && e.cidade && e.uf.length === 2);
/** CNPJ, depois um resumo com o que veio da Receita. O formulário completo só aparece se faltar algo ou se a pessoa quiser corrigir. */
export default function EmpresaNova() {
  const r = useRouter(), { estado, eu, empresa, empresas, recarregar, escolher, sair } = useSessao(), { ocupado, agir } = useAcao();
  const [passo, setPasso] = useState<'cnpj' | 'resumo' | 'manual'>('cnpj'), [falhou, setFalhou] = useState(false), [pedirContato, setPedirContato] = useState(false), [pub, setPub] = useState<any>(null), [n, setN] = useState(0), [emp, setEmp] = useState<boolean | null>(null);
  const [f, setF] = useState<FEmpresa>(() => ({ ...VAZIA, cnpj: cnpjLevado(), email: eu?.email ?? '', cpf: empresa ? mascaras.cpf(empresa.cpf) : '' })), comecou = useRef(false);
  const set = (p: Partial<FEmpresa>) => setF((x) => ({ ...x, ...p }));
  const buscar = useCallback(async (atual: FEmpresa) => {
    const c = await agir(() => api(`/cnpj/${atual.cnpj.replace(/\W/g, '')}`));
    if (!c) return setFalhou(true);
    const novo = { ...atual, ...dePublico(c, atual) }, noNome = /\b(\d{11})$/.exec(c.nome)?.[1];
    // MEIs antigos têm o CPF no fim do nome empresarial.
    if (!novo.cpf && noNome) novo.cpf = mascaras.cpf(noNome);
    setF(novo); setPub(c); setFalhou(false); setN(0); setPedirContato(!enderecoOk(novo)); setPasso(novo.abertura ? 'resumo' : 'manual');
  }, [agir]);
  useEffect(() => {
    if (estado !== 'dentro') return;
    const t = setTimeout(() => { if (!comecou.current && cnpjLevado()) { levarCnpj(''); void buscar(f); } comecou.current = true; }, 0);
    return () => clearTimeout(t);
  }, [estado, buscar, f]);
  if (estado !== 'dentro') return <Redirect href="/apresentacao" />;
  const salvar = async () => {
    const nova = await agir(() => api('/empresas', 'POST', { ...paraApi(f), possuiEmpregado: emp }));
    // A situação oficial é um complemento: se a consulta falhar, o cadastro continua valendo.
    if (nova && pub?.cnpj === f.cnpj.replace(/\W/g, '')) await api(`/empresas/${nova.id}/consulta-publica`, 'POST', {}).catch(() => null);
    if (nova) { await recarregar(); await escolher(nova.id); r.replace('/'); }
  };
  if (passo === 'cnpj') return (
    <Tela titulo={empresas.length ? 'Adicionar CNPJ' : 'Seu CNPJ'} voltar={empresas.length > 0}>
      <Campo rotulo="CNPJ" valor={f.cnpj} aoMudar={(cnpj) => { set({ cnpj }); setFalhou(false); }} mascara="cnpj" />
      <Botao ocupado={ocupado} desligado={f.cnpj.length !== 18} aoTocar={() => buscar(f)}>Buscar na Receita</Botao>
      {falhou && <Botao tipo="claro" aoTocar={() => { setN(0); setPasso('manual'); }}>Preencher à mão</Botao>}
      {!empresas.length && <Botao tipo="texto" aoTocar={sair}>Voltar ao início</Botao>}
    </Tela>);
  if (passo === 'resumo') return (
    <Tela titulo="Confira sua empresa" voltar={false} rodape={<Botao ocupado={ocupado} desligado={f.cpf.length !== 14 || !enderecoOk(f) || !f.atividade || emp === null} aoTocar={salvar}>{empresas.length ? 'Adicionar empresa' : 'Abrir o MEI Fácil'}</Botao>}>
      <SituacaoPublica c={pub} />
      <Bloco><Txt t="secao">{f.fantasia || f.nome}</Txt><Dado nome="CNPJ" valor={f.cnpj} />{f.fantasia ? <Dado nome="Nome" valor={f.nome} /> : null}<Dado nome="Aberta em" valor={dataBr(f.abertura)} /><Dado nome="Atividade" valor={f.descricaoAtividade || f.cnae} />{pedirContato ? <Dado nome="Cidade" valor={`${f.endereco.cidade}, ${f.endereco.uf}`} /> : <Dado nome="Endereço" valor={[`${f.endereco.logradouro}, ${f.endereco.numero}`, f.endereco.complemento, f.endereco.bairro, `${f.endereco.cidade}, ${f.endereco.uf}`, `CEP ${f.endereco.cep}`].filter(Boolean).join('\n')} />}{!pedirContato && f.telefone ? <Dado nome="Telefone" valor={f.telefone} /> : null}{!pedirContato && f.email ? <Dado nome="E-mail" valor={f.email} /> : null}
        <Botao tipo="texto" aoTocar={() => { setN(0); setPasso('manual'); }}>Corrigir dados</Botao></Bloco>
      <Txt t="secao">Falta só isto</Txt>
      <Campo rotulo="CPF do titular" valor={f.cpf} aoMudar={(cpf) => set({ cpf })} mascara="cpf" />
      {pedirContato && <Contato f={f} set={set} />}
      <Ramo f={f} set={set} />
      <PerguntaEmpregado valor={emp} aoMudar={setEmp} curta />
      {!empresas.length && <Botao tipo="texto" aoTocar={() => { setPub(null); setF((x) => ({ ...VAZIA, email: x.email })); setPasso('cnpj'); }}>Não é a minha empresa</Botao>}
    </Tela>);
  const pronto = [f.cnpj.length === 18 && f.cpf.length === 14 && f.nome.length > 1 && f.abertura, enderecoOk(f), f.atividade && f.cnae.length === 9, emp !== null][n];
  return (
    <Tela titulo={TITULOS[n]} voltar={false} rodape={<Linha><Botao tipo="claro" aoTocar={() => (n ? setN(n - 1) : setPasso(pub ? 'resumo' : 'cnpj'))}>Voltar</Botao><View style={{ flex: 1 }}><Botao desligado={!pronto} ocupado={ocupado} aoTocar={n < 3 ? () => setN(n + 1) : salvar}>{n < 3 ? 'Continuar' : 'Concluir'}</Botao></View></Linha>}>
      <Etapas atual={n + 1} total={4} />
      {n === 0 ? <Identificacao f={f} set={set} /> : n === 1 ? <Contato f={f} set={set} /> : n === 2 ? <Atividade f={f} set={set} /> : <PerguntaEmpregado valor={emp} aoMudar={setEmp} />}
    </Tela>
  );
}
