import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { api } from '../../../api';
import { useAcao, useDados } from '../../../dados';
import { reais } from '../../../formato';
import { useEmpresa } from '../../../sessao';
import { avisar, Aviso, Bloco, Botao, Campo, CampoData, CampoNumero, CampoValor, confirmar, Conteudo, Dado, Escolha, Etapas, Marcar, Pilha, Tela, Txt } from '../../../ui';

const NOVO = { nome: '', cpf: '', nascimento: '', endereco: '', telefone: '', email: '', admissao: '', cargo: '', cbo: '', salario: 0, pisoCategoria: null as number | null, jornadaSemanal: 44, horario: '', tipoContrato: 'indeterminado', fimContrato: null as string | null, dependentesIr: 0, filhosSalarioFamilia: 0, valeTransporte: false, documentosConferidos: false };
type F = typeof NOVO;
export default function CadastroEmpregado() {
  const { id } = useLocalSearchParams<{ id?: string }>(), { base } = useEmpresa(), d = useDados<any[]>(id ? `${base}/trabalhista/empregados` : null);
  if (!id) return <Formulario />;
  const e = d.dados?.find((x) => x.id === id);
  return e ? <Formulario e={e} /> : <Tela titulo="Cadastro do empregado"><Conteudo d={d}>{() => <Txt>Empregado não encontrado.</Txt>}</Conteudo></Tela>;
}
function Formulario({ e }: { e?: any }) {
  const r = useRouter(), { base } = useEmpresa(), { ocupado, agir } = useAcao(), [n, setN] = useState(0), [piso, setPiso] = useState(Boolean(e?.pisoCategoria)), [v, setV] = useState<{ erros: string[]; avisos: string[] } | null>(null);
  const [f, setF] = useState<F>(() => (e ? (Object.fromEntries(Object.keys(NOVO).map((k) => [k, e[k] ?? NOVO[k as keyof F]])) as F) : NOVO)), set = (p: Partial<F>) => { setF((x) => ({ ...x, ...p })); if (n < 2) setV(null); };
  const url = `${base}/trabalhista/empregados`, corpo = { ...f, pisoCategoria: piso ? f.pisoCategoria : null, fimContrato: f.tipoContrato === 'indeterminado' ? null : f.fimContrato || null };
  const pronto = [f.nome.includes(' ') && f.cpf.replace(/\D/g, '').length === 11 && f.nascimento && f.endereco && f.telefone, f.admissao && f.cargo && f.cbo && f.salario && f.horario && (f.tipoContrato === 'indeterminado' || f.fimContrato), !v?.erros.length][n];
  const seguir = async () => {
    if (n === 0) return setN(1);
    if (n === 1) { const x = await agir(() => api(`${url}/validar`, 'POST', corpo)); if (x) { if (e) x.erros = x.erros.filter((m: string) => !m.startsWith('Nessa data o MEI')); setV(x); setN(2); } return; }
    if (e) { const x = await agir(() => api(`${url}/${e.id}`, 'PUT', corpo)); if (x) { avisar(x.avisos.find((m: string) => m.startsWith('Mudança')) ?? 'Cadastro atualizado.', 'verde'); r.back(); } return; }
    const x = await agir(() => api(url, 'POST', corpo)); if (x) r.replace(`/empregado/admissao?id=${x.id}`);
  };
  return (
    <Tela passo={n} titulo={e ? 'Cadastro do empregado' : 'Novo empregado'} rodape={<><Botao ocupado={ocupado} desligado={!pronto || (n === 2 && !f.documentosConferidos)} aoTocar={seguir}>{n < 2 ? 'Continuar' : e ? 'Salvar' : 'Cadastrar e ir para a admissão'}</Botao>{n > 0 && <Botao tipo="texto" aoTocar={() => setN(n - 1)}>Voltar uma etapa</Botao>}</>}>
      <Etapas atual={n + 1} total={3} />
      {n === 0 && <><Campo rotulo="Nome completo" valor={f.nome} aoMudar={(nome) => set({ nome })} /><Campo rotulo="CPF" mascara="cpf" valor={f.cpf} editable={!e} aoMudar={(cpf) => set({ cpf })} /><CampoData rotulo="Data de nascimento" valor={f.nascimento} aoMudar={(nascimento) => set({ nascimento })} /><Campo rotulo="Endereço completo" valor={f.endereco} aoMudar={(endereco) => set({ endereco })} multiline /><Campo rotulo="Telefone" mascara="telefone" valor={f.telefone} aoMudar={(telefone) => set({ telefone })} /><Campo rotulo="E-mail" opcional valor={f.email} aoMudar={(email) => set({ email })} keyboardType="email-address" autoCapitalize="none" /></>}
      {n === 1 && <><CampoData rotulo="Data de admissão" valor={f.admissao} aoMudar={(admissao) => set({ admissao })} dica="Registre no eSocial até o dia anterior." /><Campo rotulo="Cargo" valor={f.cargo} aoMudar={(cargo) => set({ cargo })} /><Campo rotulo="CBO" mascara="cbo" valor={f.cbo} aoMudar={(cbo) => set({ cbo })} dica="Código da ocupação, com 6 números." />
        <Marcar valor={piso} aoMudar={setPiso}>A categoria tem piso salarial em convenção coletiva</Marcar>{piso && <CampoValor rotulo="Piso da categoria" valor={f.pisoCategoria ?? 0} aoMudar={(pisoCategoria) => set({ pisoCategoria })} />}
        <CampoValor rotulo="Salário mensal" valor={f.salario} aoMudar={(salario) => set({ salario })} dica="No MEI, só pode ser o salário mínimo ou o piso da categoria." /><CampoNumero rotulo="Horas por semana" valor={f.jornadaSemanal} aoMudar={(jornadaSemanal) => set({ jornadaSemanal })} /><Campo rotulo="Horário de trabalho" valor={f.horario} aoMudar={(horario) => set({ horario })} placeholder="Ex.: seg. a sex. 8h às 17h, sáb. 8h às 12h" />
        <Escolha rotulo="Tipo de contrato" valor={f.tipoContrato} aoMudar={(tipoContrato) => set({ tipoContrato })} opcoes={[{ v: 'indeterminado', nome: 'Sem prazo para terminar' }, { v: 'experiencia', nome: 'Experiência', sub: 'Até 90 dias' }, { v: 'determinado', nome: 'Prazo determinado' }]} />{f.tipoContrato !== 'indeterminado' && <CampoData rotulo="Fim do contrato" valor={f.fimContrato ?? ''} aoMudar={(fimContrato) => set({ fimContrato })} />}
        <CampoNumero rotulo="Dependentes no imposto de renda" valor={f.dependentesIr} aoMudar={(dependentesIr) => set({ dependentesIr })} /><CampoNumero rotulo="Filhos até 14 anos ou com deficiência" valor={f.filhosSalarioFamilia} aoMudar={(filhosSalarioFamilia) => set({ filhosSalarioFamilia })} dica="Dão direito ao salário-família." /><Marcar valor={f.valeTransporte} aoMudar={(valeTransporte) => set({ valeTransporte })}>Recebe vale-transporte com desconto no salário</Marcar></>}
      {n === 2 && v && <>{v.erros.map((x) => <Aviso key={x} c="vermelho">{x}</Aviso>)}{v.avisos.map((x) => <Aviso key={x} c="amarelo">{x}</Aviso>)}<Bloco><Dado nome="Empregado" valor={f.nome} /><Dado nome="Cargo" valor={f.cargo} /><Dado nome="Salário" valor={reais(f.salario)} forte /></Bloco>
        <Pilha><Txt t="secao">Documentos para conferir</Txt><Txt>CPF, documento com foto, comprovante de endereço, certidão dos filhos, exame admissional e Carteira de Trabalho Digital.</Txt><Marcar valor={f.documentosConferidos} aoMudar={(documentosConferidos) => set({ documentosConferidos })}>Conferi os documentos do trabalhador</Marcar></Pilha></>}
      {e && n === 0 && <Botao tipo="texto" aoTocar={async () => { if (await confirmar('Excluir cadastro?', 'Só é possível se nada foi registrado no eSocial. Esta ação não pode ser desfeita.', 'Excluir', true) && await agir(() => api(`${url}/${e.id}`, 'DELETE'), 'Cadastro excluído.')) r.back(); }}>Excluir cadastro feito por engano</Botao>}
    </Tela>
  );
}
