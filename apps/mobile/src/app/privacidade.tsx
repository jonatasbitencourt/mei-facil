import { Pilha, Tela, Txt } from '../ui';

const P: [string, string][] = [
  ['Quem trata os dados', 'O responsável pelo MEI Fácil. Antes da publicação, este campo deve trazer a razão social, o CNPJ e o contato do encarregado de dados.'],
  ['O que guardamos', 'Dados do CNPJ e o CPF do titular; o e-mail de recuperação, se você cadastrar; pagamentos, receitas e declarações que você informa; e, se houver empregado, os dados necessários ao registro e à folha, incluindo CPF, salário, endereço e motivo de afastamento.'],
  ['Para que usamos', 'Calcular valores, lembrar prazos e preparar as informações que você envia aos portais oficiais. As bases legais são a execução do serviço contratado e o cumprimento de obrigação legal (Lei 13.709/2018, arts. 7º e 11). O assistente com IA depende do seu consentimento.'],
  ['Dados do empregado', 'Você, como empregador, decide sobre esses dados e deve informar o empregado. Só a sua conta tem acesso a eles.'],
  ['Senha gov.br', 'Nunca pedimos, recebemos ou guardamos. O login acontece no navegador, direto no site do governo.'],
  ['Com quem compartilhamos', 'Para preencher o cadastro, o número do CNPJ é consultado em bases públicas (BrasilAPI, Minha Receita, CNPJá e CNPJ.ws), sem seu nome ou CPF. Se você autorizar, com um código enviado ao e-mail que consta na Receita, o app consulta pagamentos, débitos, parcelamentos e situação fiscal do CNPJ pelo Serpro e guarda o resultado cifrado. Provedores de hospedagem, e-mail e notificações. Se você autorizar o assistente com IA, a pergunta é enviada ao provedor, no exterior, depois de retirarmos CPF, CNPJ, telefone e e-mail. Não vendemos dados.'],
  ['Segurança', 'O acesso é protegido pelo bloqueio do seu celular. Os dados pessoais, a folha e os documentos ficam cifrados no banco. A conexão é protegida, os acessos são registrados e você pode encerrar sessões a qualquer momento.'],
  ['Por quanto tempo', 'Enquanto você usar o app. Sem e-mail de recuperação, os dados são apagados após cerca de um ano sem uso, porque ninguém mais consegue abri-los. Ao excluir seus dados, tudo é apagado, restando apenas registros técnicos sem identificação. Antes disso, baixe seus dados: a lei exige que você guarde documentos fiscais e trabalhistas por vários anos.'],
  ['Seus direitos', 'Ver, corrigir, baixar e excluir seus dados, e retirar o consentimento do assistente. Tudo em Mais, Segurança e privacidade.'],
  ['Termos de uso', 'O app orienta e organiza, mas não substitui os portais oficiais nem um contador. Valores calculados são estimativas até a emissão da guia oficial. O MEI Fácil é privado e não tem vínculo com o governo.'],
];
export default function Privacidade() {
  return <Tela titulo="Privacidade e termos" sub="Versão de 22/12/2026"><Pilha v={22}>{P.map(([t, x]) => <Pilha v={5} key={t}><Txt t="secao">{t}</Txt><Txt>{x}</Txt></Pilha>)}</Pilha></Tela>;
}
