import { Redirect, useRouter } from 'expo-router';
import { useDados } from '../../../dados';
import { dataBr, hoje, mascaras, reais } from '../../../formato';
import { useEmpresa } from '../../../sessao';
import { Aviso, Bloco, Botao, Conteudo, Etiqueta, Item, Pilha, Tela, Txt, type NomeIcone } from '../../../ui';

const MENU: [NomeIcone, string, string, string][] = [
  ['calculator-outline', 'Folha de pagamento', 'Conferir valores e fechar o mês', '/empregado/folha'], ['receipt-outline', 'Guia DAE', 'INSS e FGTS do empregado', '/empregado/dae'], ['cloud-upload-outline', 'Eventos do eSocial', 'O que falta registrar no portal', '/empregado/eventos'],
  ['sunny-outline', 'Férias', 'Períodos, simulação e recibo', '/empregado/ferias'], ['gift-outline', '13º salário', 'Parcelas e prazos', '/empregado/decimo'], ['medkit-outline', 'Afastamentos', 'Doença, acidente e maternidade', '/empregado/afastamentos'], ['exit-outline', 'Desligamento', 'Cálculo e orientação', '/empregado/desligamento'],
];
export default function Equipe() {
  const { empresa } = useEmpresa();
  return empresa?.possuiEmpregado ? <Lista /> : <Redirect href="/" />;
}
function Lista() {
  const r = useRouter(), { base } = useEmpresa(), d = useDados<any[]>(`${base}/trabalhista/empregados`), lim = useDados(`${base}/trabalhista/limite?data=${hoje()}`);
  return (
    <Tela titulo="Empregado" sub="eSocial Simplificado MEI" voltar={false} aoAtualizar={d.recarregar}>
      <Conteudo d={d}>{(l) => <>
        {!l.length && <Aviso titulo="Comece pelo cadastro">Com os dados do empregado, o app calcula a folha e avisa os prazos.</Aviso>}
        {l.map((e) => <Bloco key={e.id}><Txt t="secao">{e.nome}</Txt><Txt t="menor">{e.cargo}, CPF {mascaras.cpf(e.cpf)}</Txt><Txt>{reais(e.salario)} por mês, {e.jornadaSemanal} h por semana. Admissão em {dataBr(e.admissao)}.</Txt>
          {e.desligamento ? <Etiqueta c="neutro">{`Desligamento em ${dataBr(e.desligamento)}`}</Etiqueta> : <>{e.admissaoStatus !== 'registrado' && <Botao aoTocar={() => r.push(`/empregado/admissao?id=${e.id}`)}>Concluir admissão</Botao>}<Botao tipo="claro" aoTocar={() => r.push(`/empregado/cadastro?id=${e.id}`)}>Ver e editar cadastro</Botao></>}</Bloco>)}
        {lim.dados && (lim.dados.permitido ? <Botao tipo={l.some((e) => !e.desligamento) ? 'claro' : 'cheio'} icone="person-add-outline" aoTocar={() => r.push('/empregado/cadastro')}>Cadastrar empregado</Botao> : <Txt t="menor">{lim.dados.mensagem}</Txt>)}
      </>}</Conteudo>
      <Botao tipo="claro" icone="apps-outline" aoTocar={() => r.push('/servicos?portal=esocial')}>Todas as funções do eSocial</Botao>
      <Pilha v={0}>{MENU.map(([i, t, s, u], k) => <Item key={u} icone={i} titulo={t} sub={s} aoTocar={() => r.push(u as never)} ultimo={k === MENU.length - 1} />)}</Pilha>
    </Tela>
  );
}
