import { useRouter } from 'expo-router';
import { Aviso, Botao, Item, Pilha, Tela, type NomeIcone } from '../../../ui';

const MENU: [NomeIcone, string, string, string][] = [
  ['receipt-outline', 'DAS mensal', 'Gerar guias, pagar e acompanhar', '/simei/das'], ['alert-circle-outline', 'Pendências', 'DAS em aberto, parcelamentos e omissões', '/simei/pendencias'],
  ['document-text-outline', 'Declaração anual', 'DASN-SIMEI: preparar, enviar e guardar recibo', '/simei/dasn'], ['trending-up-outline', 'Receitas do mês', 'Lançar vendas e acompanhar o limite', '/simei/receitas'],
  ['business-outline', 'Cadastro e CCMEI', 'Dados do CNPJ e situação do MEI', '/simei/cadastro'], ['return-down-back-outline', 'Restituição', 'Pagou em duplicidade? Organize o pedido', '/simei/restituicao'], ['time-outline', 'Histórico', 'Pagamentos, declarações e operações', '/simei/historico'],
];
export default function Impostos() {
  const r = useRouter();
  return (
    <Tela titulo="SIMEI" sub="Impostos e cadastro do MEI" voltar={false}>
      <Botao icone="apps-outline" aoTocar={() => r.push('/servicos')}>Todos os serviços da Receita</Botao>
      <Pilha v={0}>{MENU.map(([i, t, s, u], k) => <Item key={u} icone={i} titulo={t} sub={s} aoTocar={() => r.push(u as never)} ultimo={k === MENU.length - 1} />)}</Pilha>
      <Aviso>O app prepara e organiza. Guias e declarações são emitidas no portal da Receita, que você abre daqui.</Aviso>
    </Tela>
  );
}
