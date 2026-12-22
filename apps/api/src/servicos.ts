/**
 * Catálogo de serviços dos dois portais.
 * Receita: copiado da aba MEI de https://servicos.receitafederal.gov.br em 22/12/2026, na mesma ordem e com os mesmos nomes.
 * eSocial: funções do módulo simplificado descritas no manual Web MEI. O portal não oferece link direto para cada função.
 * `rota`: tela do app que prepara, calcula ou acompanha o mesmo assunto.
 */
export interface Servico { id: string; portal: 'receita' | 'esocial'; grupo: string; nome: string; desc: string; url: string; login: boolean; rota?: string; caminho?: string; guardar?: string; destaque?: boolean }
const CAV = 'https://cav.receita.fazenda.gov.br/autenticacao/login/index/', SRF = 'https://servicos.receitafederal.gov.br/servico/', MEI = 'https://mei.receita.economia.gov.br/', ESOCIAL = 'https://login.esocial.gov.br';
type L = [id: string, nome: string, desc: string, url: string, extra?: Partial<Servico>];
const grupo = (nome: string, l: L[]): Servico[] => l.map(([id, n, desc, url, x]) => ({ id, portal: 'receita', grupo: nome, nome: n, desc, url, login: true, ...x }));
const livre = { login: false };

const RECEITA = [
  ...grupo('CNPJ', [
    ['abrir', 'Abrir um MEI', 'Formalizar um novo MEI.', `${MEI}inscricao`], ['atualizar', 'Atualizar Meu Cadastro de MEI', 'Mudar endereço, atividade, nome fantasia ou contato no CNPJ.', `${MEI}alteracao`, { destaque: true }],
    ['baixar', 'Baixar Meu MEI', 'Encerrar o CNPJ. Depois é preciso entregar a declaração de encerramento.', `${MEI}baixa`], ['ccmei', 'Emitir Certificado de MEI', 'O CCMEI, que comprova sua inscrição.', `${MEI}certificado`, { rota: '/simei/cadastro', guardar: 'ccmei', destaque: true }],
    ['cartao_cnpj', 'Emitir Comprovante do CNPJ', 'O cartão CNPJ.', 'https://consultacnpj.redesim.gov.br/comprovante-inscricao', { guardar: 'outro' }]]),
  ...grupo('Opção pelo Simei', [
    ['enquadrar', 'Enquadrar Empresa como MEI', 'Pedir a opção pelo SIMEI.', `${CAV}5101`], ['acompanhar_enquadramento', 'Acompanhar enquadramento como MEI', 'Ver o andamento do pedido.', `${CAV}5104`], ['deixar', 'Deixar de Ser MEI', 'Comunicar o desenquadramento do SIMEI.', `${CAV}5117`]]),
  ...grupo('Declarações', [
    ['esocial', 'eSocial', 'Folha e registros do empregado.', ESOCIAL, { destaque: true }], ['dasn', 'Fazer Declaração do MEI', 'DASN-SIMEI: declaração anual, retificadora ou de encerramento.', 'https://www8.receita.fazenda.gov.br/simplesnacional/aplicacoes/atspo/dasnsimei.app', { ...livre, rota: '/simei/dasn', guardar: 'recibo_dasn' }],
    ['beneficios', 'Minhas Declarações de Benefícios Fiscais', 'Consultar declarações de benefícios.', `${CAV}10044`], ['minhas_dasn', 'Minhas Declarações de MEI', 'Ver as declarações anuais já entregues.', `${CAV}5118`, { rota: '/simei/dasn', guardar: 'recibo_dasn', destaque: true }],
    ['nfse', 'Minhas Notas Fiscais de Serviço', 'Emitir e consultar NFS-e no emissor nacional.', 'https://www.nfse.gov.br/emissornacional', { guardar: 'outro' }], ['especie', 'Minhas Operações com Moeda em Espécie', 'Declarar recebimentos em dinheiro vivo, quando obrigatório.', `${CAV}10008`]]),
  ...grupo('Dívidas e regularidade', [
    ['pendencias', 'Minhas Dívidas e Pendências', 'Situação fiscal na Receita e na Procuradoria.', `${SRF}pendencias`, { rota: '/simei/pendencias', guardar: 'outro', destaque: true }], ['gfip', 'Consultar Dívidas de GFIP', 'Débitos antigos de previdência declarados em GFIP.', 'http://kitldcg.receita.fazenda.gov.br/', livre],
    ['cadin', 'Consultar Inclusão no Cadin', 'Ver se há registro no cadastro de devedores federais.', `${CAV}10013`], ['pgfn', 'Dívida Ativa da União (PGFN)', 'Débitos enviados para a Procuradoria.', 'https://cav.receita.fazenda.gov.br/Servicos/ATBHE/PGFN/consultaDebitos/app.aspx'],
    ['cnd', 'Certidões Federais (CND)', 'Emitir a certidão negativa de débitos.', `${SRF}certidoes`, { ...livre, guardar: 'outro', destaque: true }]]),
  ...grupo('Intimações e mensagens', [
    ['caixa_postal', 'Minhas Mensagens (Caixa Postal)', 'Avisos oficiais da Receita.', `${CAV}6`], ['intimacoes', 'Minhas Intimações de Cobrança', 'Cobranças emitidas.', `${CAV}9`], ['intimacoes_atraso', 'Minhas Intimações por Atraso', 'Avisos de declaração não entregue.', `${CAV}5116`],
    ['multas', 'Minhas Multas por Atraso', 'Multas de declaração fora do prazo.', `${CAV}88`], ['perdcomp_intimacao', 'Consultar Intimação de Per/Dcomp', 'Intimações de pedidos de restituição.', `${CAV}86`], ['processos', 'Meus Processos', 'Processos digitais na Receita.', `${CAV}51`, { destaque: true }],
    ['dte', 'Optar pelo Domicílio Eletrônico', 'Receber intimações pela internet.', `${CAV}50`], ['conformidade', 'Minhas Comunicações de Conformidade', 'Avisos de inconsistência.', `${SRF}painelconformidade`], ['editais', 'Editais Eletrônicos', 'Editais publicados pela Receita.', 'https://servicos.receita.fazenda.gov.br/servicos/editais', livre]]),
  ...grupo('Pagamentos', [
    ['das', 'Gerar DAS do MEI', 'Gerar a guia mensal, consultar extrato e débitos.', `${CAV}10004`, { rota: '/simei/das', guardar: 'guia_das', destaque: true }],
    ['pagamentos', 'Meus Pagamentos', 'Pagamentos que a Receita recebeu, com comprovante.', `${SRF}pagamentos`, { rota: '/simei/historico', guardar: 'extrato_pgmei' }], ['debito_automatico', 'Meus Débitos Automáticos', 'Incluir, alterar ou cancelar o débito automático.', `${CAV}122`]]),
  ...grupo('Parcelamentos', [
    ['parcelamento', 'Meus Parcelamentos do MEI', 'Pedir, emitir parcela, acompanhar ou desistir.', `${CAV}134`, { rota: '/simei/pendencias', guardar: 'outro' }], ['parc_especial', 'Parcelamento Especial do MEI', 'Só acompanhamento: a adesão terminou.', `${CAV}133`],
    ['pert', 'Parcelamento do PERT para MEI', 'Só acompanhamento: a adesão terminou.', `${CAV}10012`], ['relp', 'Parcelamento do RELP para MEI', 'Só acompanhamento: a adesão terminou.', `${CAV}10035`]]),
  ...grupo('Restituição e compensação', [
    ['perdcomp', 'Pedir Restituição ou Compensar Per/Dcomp', 'Pedidos de créditos federais.', `${CAV}10006`], ['restituicao', 'Minhas Restituições do Simples Nacional', 'Pedir de volta DAS pago a mais ou em dobro.', `${CAV}135`, { rota: '/simei/restituicao' }],
    ['compensacao_oficio', 'Minhas Compensações de Ofício', 'Compensações propostas pela Receita.', `${CAV}83`], ['compensacao', 'Minhas Compensações do Simples Nacional', 'Usar um crédito para quitar outro DAS.', `${CAV}95`]]),
  ...grupo('Documentos e acesso', [
    ['documentos', 'Documentos Digitais', 'Entregar e consultar documentos.', `${CAV}90`], ['autorizacoes', 'Minhas Autorizações de Acesso', 'Dar procuração a um contador ou retirar.', `${SRF}autorizacoes`], ['procuracao', 'Solicitar Procuração Digital sem Gov.br', 'Pedido de procuração para quem não tem conta gov.br.', 'https://servicos.receita.fazenda.gov.br/servicos/procuracoesrfb', livre],
    ['api', 'Gerar Credencial de Acesso para API', 'Chave para sistemas consultarem a apuração da CBS. Não inclui DAS nem declaração do MEI.', `${SRF}credencial-api-beta`]]),
];
type E = [id: string, grupo: string, nome: string, desc: string, caminho: string, extra?: Partial<Servico>];
const G = 'Empregados > Gestão dos Empregados';
const ESOC = ([
  ['es_empregador', 'Empregador', 'Dados do empregador', 'Conferir ou corrigir os dados da empresa no eSocial.', 'Empregador > Dados do Empregador'],
  ['es_admissao', 'Empregado', 'Admitir ou cadastrar empregado', 'Registrar até o dia anterior ao início do trabalho.', `${G} > Admitir/Cadastrar`, { rota: '/empregado/cadastro' }],
  ['es_cadastrais', 'Empregado', 'Alterar dados cadastrais', 'Endereço, documentos e dependentes.', `${G} > empregado > Dados Cadastrais > Alterar`, { rota: '/equipe' }],
  ['es_contratuais', 'Empregado', 'Alterar dados contratuais', 'Cargo, jornada, horário e tipo de contrato.', `${G} > empregado > Dados Contratuais > Alterar`, { rota: '/equipe' }],
  ['es_reajuste', 'Empregado', 'Reajustar salário', 'Todo janeiro, quando o salário mínimo muda, e quando o piso da categoria mudar.', 'Tela inicial > Reajustar Salário', { rota: '/equipe' }],
  ['es_historico', 'Empregado', 'Histórico de movimentações', 'Consultar, corrigir, excluir ou imprimir o que foi enviado.', `${G} > empregado > Movimentações Trabalhistas`, { rota: '/empregado/eventos' }],
  ['es_ferias', 'Férias e afastamentos', 'Programar férias', 'Registrar o período e imprimir aviso e recibo.', 'Tela inicial > Programar Férias', { rota: '/empregado/ferias' }],
  ['es_afastamento', 'Férias e afastamentos', 'Afastamento temporário', 'Registrar saída e retorno por doença, acidente ou maternidade.', `${G} > empregado > Afastamento Temporário`, { rota: '/empregado/afastamentos' }],
  ['es_cat', 'Férias e afastamentos', 'Comunicar acidente de trabalho (CAT)', 'Fica no módulo geral. Prazo: primeiro dia útil seguinte; em caso de morte, na hora.', 'Trocar Perfil/Módulo > Geral Pessoa Jurídica > Saúde e Segurança > CAT'],
  ['es_folha', 'Folha e guias', 'Folha do mês', 'Conferir a remuneração e encerrar o mês.', 'Folha de Pagamentos > mês > Encerrar Folha', { rota: '/empregado/folha' }],
  ['es_reabrir', 'Folha e guias', 'Reabrir folha', 'Corrigir um mês já encerrado.', 'Folha de Pagamentos > mês > Reabrir Folha', { rota: '/empregado/folha' }],
  ['es_decimo', 'Folha e guias', '13º salário', 'Adiantamento e folha do 13º.', 'Folha de Pagamentos > mês do adiantamento ou 13º', { rota: '/empregado/decimo' }],
  ['es_recibos', 'Folha e guias', 'Recibos e demonstrativos', 'Imprimir recibo de salário e relatórios do mês.', 'Folha de Pagamentos > Recibos e Demonstrativo', { rota: '/empregado/folha' }],
  ['es_dae', 'Folha e guias', 'Emitir ou editar a guia DAE', 'Gerar a guia, mudar a data de pagamento ou abater valores já pagos.', 'Folha de Pagamentos > mês > Emitir Guia', { rota: '/empregado/dae', guardar: 'guia_dae' }],
  ['es_pagas', 'Folha e guias', 'Consultar guias pagas', 'Ver as DAE mensais que o governo recebeu.', 'Folha de Pagamentos > Consultar Guias Pagas', { rota: '/empregado/dae' }],
  ['es_desligamento', 'Desligamento', 'Desligar empregado', 'Aviso prévio, verbas, resumo e termo de rescisão.', `${G} > empregado > Desligamento`, { rota: '/empregado/desligamento' }],
  ['es_ws', 'Outros', 'Ver eventos enviados por contador', 'Eventos de outro sistema só aparecem no módulo geral.', 'Trocar Perfil/Módulo > Geral Pessoa Jurídica'],
] as E[]).map(([id, g, nome, desc, caminho, x]): Servico => ({ id, portal: 'esocial', grupo: g, nome, desc, caminho, url: ESOCIAL, login: true, guardar: 'recibo_esocial', ...x }));

export const SERVICOS: Servico[] = [...RECEITA, ...ESOC];
export const servicosPara = (possuiEmpregado: boolean) => SERVICOS.filter((s) => possuiEmpregado || (s.portal === 'receita' && s.id !== 'esocial'));
