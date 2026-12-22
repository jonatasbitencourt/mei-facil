const SN = 'https://www8.receita.fazenda.gov.br/SimplesNacional';
/** Endereços oficiais. `login`: o portal pede gov.br, certificado ou código próprio; o app nunca recebe essa senha. */
export const LINKS = {
  simei: { nome: 'Serviços do SIMEI', url: `${SN}/Servicos/Grupo.aspx?grp=8`, login: false },
  pgmei: { nome: 'PGMEI: gerar DAS e ver débitos', url: `${SN}/Aplicacoes/ATSPO/pgmei.app`, login: false },
  dasn: { nome: 'DASN-SIMEI: declaração anual', url: `${SN}/Aplicacoes/ATSPO/DASNSIMEI.app/Default.aspx`, login: false },
  receita_servicos: { nome: 'Portal de Serviços da Receita Federal (aba MEI)', url: 'https://servicos.receitafederal.gov.br/', login: true },
  parcelamento: { nome: 'Meus Parcelamentos do MEI', url: 'https://cav.receita.fazenda.gov.br/autenticacao/login/index/134', login: true },
  restituicao: { nome: 'Minhas Restituições do Simples Nacional', url: 'https://cav.receita.fazenda.gov.br/autenticacao/login/index/135', login: true },
  ccmei: { nome: 'Emitir Certificado de MEI', url: 'https://mei.receita.economia.gov.br/certificado', login: true },
  empreendedor: { nome: 'Portal do Empreendedor (CCMEI, alteração, baixa)', url: 'https://www.gov.br/empresas-e-negocios/pt-br/empreendedor', login: true },
  receita: { nome: 'Receita Federal', url: 'https://www.gov.br/receitafederal/', login: false },
  esocial: { nome: 'eSocial', url: 'https://login.esocial.gov.br/login.aspx', login: true },
  manual_mei: { nome: 'Manual do eSocial Simplificado MEI', url: 'https://www.gov.br/esocial/pt-br/microempreendedor-individual/manual-web-mei/', login: false },
} as const;
