/**
 * Tabelas legais versionadas por vigência.
 *
 * Nenhum percentual fica embutido nas fórmulas: tudo o que muda por lei está aqui e é
 * semeado no banco (tabela `tabelas_legais`), onde pode ser atualizado sem publicar novo app.
 * Quando não há tabela vigente para a competência, o cálculo é RECUSADO (TabelaAusente),
 * nunca feito com valores antigos.
 */
export interface Vigente<T> {
  inicio: string; // AAAA-MM (competência inicial, inclusive)
  fim: string | null; // AAAA-MM (inclusive) ou null = até nova norma
  fonte: string;
  url: string;
  dados: T;
}
export interface Faixa { ate: number | null; aliquota: number; deduzir?: number }

export interface Tabelas {
  salarioMinimo: Vigente<{ valor: number }>[];
  inssEmpregado: Vigente<{ faixas: Faixa[]; teto: number }>[];
  salarioFamilia: Vigente<{ cota: number; limiteRemuneracao: number }>[];
  irrf: Vigente<{
    faixas: Faixa[]; dependente: number; descontoSimplificado: number;
    reducao: { ateIsencao: number; maximo: number; ateParcial: number; constante: number; fator: number } | null;
  }>[];
  das: Vigente<{ inssGeral: number; inssCaminhoneiro: number; icms: number; iss: number; cbs: number; ibs: number }>[];
  limites: Vigente<{
    anual: number; mensal: number; anualCaminhoneiro: number; mensalCaminhoneiro: number;
    tolerancia: number; maxEmpregados: number;
  }>[];
  encargos: Vigente<{ fgts: number; cppPatronal: number; multaFgtsSemJusta: number; multaFgtsAcordo: number }>[];
  trabalhista: Vigente<{
    horaExtra: number; horaExtraDomingo: number; adicionalNoturno: number; periculosidade: number;
    descontoValeTransporte: number; tercoFerias: number; diasEmpresaAfastamento: number;
  }>[];
  mora: Vigente<{ multaDiaria: number; multaMaxima: number }>[];
}
export type NomeTabela = keyof Tabelas;

const LC123 = 'https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm';
const LC238 = 'https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp238.htm';
const PORT13 = 'https://www.normaslegais.com.br/legislacao/portaria-interministerial-mps-mf-13-2026.htm';
const RFB = 'https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026';
const PREV = 'https://www.gov.br/previdencia/';

const sm = (inicio: string, fim: string, valor: number, fonte: string) =>
  ({ inicio, fim, fonte, url: PREV, dados: { valor } });

const FAIXAS_2828 = [
  { ate: 2428.8, aliquota: 0, deduzir: 0 }, { ate: 2826.65, aliquota: 0.075, deduzir: 182.16 },
  { ate: 3751.05, aliquota: 0.15, deduzir: 394.16 }, { ate: 4664.68, aliquota: 0.225, deduzir: 675.49 },
  { ate: null, aliquota: 0.275, deduzir: 908.73 },
];

export const TABELAS_PADRAO: Tabelas = {
  // O mínimo de 2027 NÃO está aqui: em 22/12/2026 o decreto ainda não havia sido publicado.
  salarioMinimo: [
    sm('2021-01', '2021-12', 1100, 'Lei 14.158/2021'),
    sm('2022-01', '2022-12', 1212, 'Lei 14.358/2022'),
    sm('2023-01', '2023-04', 1302, 'MP 1.143/2022'),
    sm('2023-05', '2023-12', 1320, 'Lei 14.663/2023'),
    sm('2024-01', '2024-12', 1412, 'Decreto 11.864/2023'),
    sm('2025-01', '2025-12', 1518, 'Decreto 12.342/2024'),
    { ...sm('2026-01', '2026-12', 1621, 'Portaria Interministerial MPS/MF 13/2026'), url: PORT13 },
  ],
  inssEmpregado: [
    { inicio: '2025-01', fim: '2025-12', fonte: 'Portaria Interministerial MPS/MF 6/2025', url: PREV,
      dados: { teto: 8157.41, faixas: [
        { ate: 1518, aliquota: 0.075 }, { ate: 2793.88, aliquota: 0.09 },
        { ate: 4190.83, aliquota: 0.12 }, { ate: 8157.41, aliquota: 0.14 }] } },
    { inicio: '2026-01', fim: '2026-12', fonte: 'Portaria Interministerial MPS/MF 13/2026, Anexo II', url: PORT13,
      dados: { teto: 8475.55, faixas: [
        { ate: 1621, aliquota: 0.075 }, { ate: 2902.84, aliquota: 0.09 },
        { ate: 4354.27, aliquota: 0.12 }, { ate: 8475.55, aliquota: 0.14 }] } },
  ],
  salarioFamilia: [
    { inicio: '2025-01', fim: '2025-12', fonte: 'Portaria Interministerial MPS/MF 6/2025', url: PREV,
      dados: { cota: 65, limiteRemuneracao: 1906.04 } },
    { inicio: '2026-01', fim: '2026-12', fonte: 'Portaria Interministerial MPS/MF 13/2026, art. 4º', url: PORT13,
      dados: { cota: 67.54, limiteRemuneracao: 1980.38 } },
  ],
  irrf: [
    { inicio: '2025-05', fim: '2025-12', fonte: 'MP 1.294/2025 e Lei 15.191/2025', url: RFB,
      dados: { faixas: FAIXAS_2828, dependente: 189.59, descontoSimplificado: 607.2, reducao: null } },
    { inicio: '2026-01', fim: '2026-12', fonte: 'Lei 15.191/2025 e Lei 15.270/2025', url: RFB,
      dados: { faixas: FAIXAS_2828, dependente: 189.59, descontoSimplificado: 607.2,
        reducao: { ateIsencao: 5000, maximo: 312.89, ateParcial: 7350, constante: 978.62, fator: 0.133145 } } },
  ],
  das: [
    { inicio: '2021-01', fim: '2026-12', fonte: 'LC 123/2006, arts. 18-A, § 3º, V, e 18-F', url: LC123,
      dados: { inssGeral: 0.05, inssCaminhoneiro: 0.12, icms: 1, iss: 5, cbs: 0, ibs: 0 } },
    { inicio: '2027-01', fim: '2028-12', fonte: 'LC 123/2006, Anexo VII (incluído pela LC 214/2025, Anexo XXIII)',
      url: 'https://www.normaslegais.com.br/legislacao/anexos-xxi-a-xxiii-lc-214.htm',
      dados: { inssGeral: 0.05, inssCaminhoneiro: 0.12, icms: 1, iss: 5, cbs: 0.994, ibs: 0.006 } },
  ],
  limites: [
    { inicio: '2021-01', fim: '2026-12', fonte: 'LC 123/2006, arts. 18-A, 18-C e 18-F', url: LC123,
      dados: { anual: 81000, mensal: 6750, anualCaminhoneiro: 251600, mensalCaminhoneiro: 20966.67, tolerancia: 0.2, maxEmpregados: 1 } },
    { inicio: '2027-01', fim: '2027-12', fonte: 'LC 238/2026, arts. 1º, 2º e 10', url: LC238,
      dados: { anual: 110000, mensal: 9166.67, anualCaminhoneiro: 251600, mensalCaminhoneiro: 20966.67, tolerancia: 0.2, maxEmpregados: 2 } },
    { inicio: '2028-01', fim: null, fonte: 'LC 238/2026, arts. 1º e 10', url: LC238,
      dados: { anual: 140000, mensal: 11666.67, anualCaminhoneiro: 251600, mensalCaminhoneiro: 20966.67, tolerancia: 0.2, maxEmpregados: 2 } },
  ],
  encargos: [
    { inicio: '2021-01', fim: null, fonte: 'LC 123/2006, art. 18-C, § 1º, III; Lei 8.036/1990, arts. 15 e 18; CLT, art. 484-A', url: LC123,
      dados: { fgts: 0.08, cppPatronal: 0.03, multaFgtsSemJusta: 0.4, multaFgtsAcordo: 0.2 } },
  ],
  trabalhista: [
    { inicio: '2021-01', fim: null, fonte: 'CF, art. 7º, XVI e XVII; CLT, arts. 73 e 193; Lei 605/1949; Lei 7.418/1985; Lei 8.213/1991, art. 60, § 3º',
      url: 'https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452.htm',
      dados: { horaExtra: 0.5, horaExtraDomingo: 1, adicionalNoturno: 0.2, periculosidade: 0.3,
        descontoValeTransporte: 0.06, tercoFerias: 1 / 3, diasEmpresaAfastamento: 15 } },
  ],
  mora: [
    { inicio: '2021-01', fim: null, fonte: 'Lei 9.430/1996, art. 61', url: 'https://www.planalto.gov.br/ccivil_03/leis/l9430.htm',
      dados: { multaDiaria: 0.0033, multaMaxima: 0.2 } },
  ],
};

export class TabelaAusente extends Error {
  tabela: string;
  competencia: string;
  constructor(tabela: string, competencia: string) {
    const nome: Record<string, string> = {
      salarioMinimo: 'salário mínimo', inssEmpregado: 'INSS', irrf: 'imposto de renda', salarioFamilia: 'salário-família',
    };
    super(`O valor oficial de ${nome[tabela] ?? tabela} para ${competencia.slice(5)}/${competencia.slice(0, 4)} ainda não está cadastrado no app. O cálculo fica bloqueado até a publicação oficial, para não usar tabela vencida.`);
    this.tabela = tabela;
    this.competencia = competencia;
  }
}

export function vigente<N extends NomeTabela>(t: Tabelas, nome: N, competencia: string): Tabelas[N][number] {
  const achada = (t[nome] as Vigente<unknown>[]).find(
    (v) => v.inicio <= competencia && (v.fim === null || competencia <= v.fim));
  if (!achada) throw new TabelaAusente(nome, competencia);
  return achada as Tabelas[N][number];
}
