import { type Tabelas, TabelaAusente, vigente } from './tabelas.ts';
import { cpfValido } from './validadores.ts';
import { competenciaDe, somarDias, somarMesesData } from './datas.ts';

export const MOTIVOS_AFASTAMENTO = {
  doenca: { nome: 'Doença ou acidente não relacionado ao trabalho', diasEmpresa: true, fgts: false, orientacao: 'Os primeiros 15 dias são pagos pela empresa. A partir do 16º, o empregado pede o benefício ao INSS.' },
  acidente_trabalho: { nome: 'Acidente ou doença do trabalho', diasEmpresa: true, fgts: true, orientacao: 'Além do afastamento, é obrigatório emitir a CAT até o primeiro dia útil seguinte, pelo módulo Web Geral do eSocial.' },
  maternidade: { nome: 'Licença-maternidade', diasEmpresa: false, fgts: true, orientacao: 'O salário-maternidade da empregada de MEI é pago diretamente pelo INSS (Lei 8.213/1991, art. 72, § 3º). O FGTS continua devido.' },
  licenca_nao_remunerada: { nome: 'Licença sem remuneração', diasEmpresa: false, fgts: false, orientacao: 'Depende de acordo por escrito com o empregado.' },
} as const;
export type MotivoAfastamento = keyof typeof MOTIVOS_AFASTAMENTO;

/** Dias da competência que não são pagos pela empresa. */
export function diasSemSalario(t: Tabelas, a: { motivo: MotivoAfastamento; inicio: string; fim: string | null }, comp: string, ultimo: string): number {
  const info = MOTIVOS_AFASTAMENTO[a.motivo];
  const de0 = info.diasEmpresa ? somarDias(a.inicio, vigente(t, 'trabalhista', comp).dados.diasEmpresaAfastamento) : a.inicio;
  const de = de0 > `${comp}-01` ? de0 : `${comp}-01`, ate = a.fim && a.fim < ultimo ? a.fim : ultimo;
  if (de > ate) return 0;
  // Mês comercial: se o afastamento vai até o fim do mês, desconta-se de 30 os dias pagos antes dele.
  return ate === ultimo ? Math.max(0, 31 - +de.slice(8)) : +ate.slice(8) - +de.slice(8) + 1;
}

export interface DadosContrato {
  cpf: string; nascimento: string; admissao: string; salario: number; pisoCategoria?: number | null; jornadaSemanal: number;
  tipoContrato: 'indeterminado' | 'determinado' | 'experiencia'; fimContrato?: string | null; cbo: string;
}
export function validarContrato(t: Tabelas, e: DadosContrato, hoje: string): { erros: string[]; avisos: string[] } {
  const erros: string[] = [], avisos: string[] = [];
  if (!cpfValido(e.cpf)) erros.push('CPF do empregado inválido.');
  if (somarMesesData(e.nascimento, 16 * 12) > e.admissao) erros.push('O empregado precisa ter pelo menos 16 anos na admissão (CF, art. 7º, XXXIII).');
  else if (somarMesesData(e.nascimento, 18 * 12) > e.admissao) avisos.push('Menor de 18 anos não pode fazer trabalho noturno, perigoso ou insalubre.');
  if (!/^\d{6}$/.test(e.cbo)) erros.push('O CBO tem 6 dígitos. Consulte a ocupação no site do Ministério do Trabalho.');
  if (e.jornadaSemanal < 1 || e.jornadaSemanal > 44) erros.push('A jornada semanal vai até 44 horas.');
  if (e.tipoContrato !== 'indeterminado' && !e.fimContrato) erros.push('Informe a data final do contrato.');
  if (e.fimContrato && e.fimContrato <= e.admissao) erros.push('O fim do contrato deve ser depois da admissão.');
  if (e.tipoContrato === 'experiencia' && e.fimContrato && e.fimContrato > somarDias(e.admissao, 89)) erros.push('O contrato de experiência dura no máximo 90 dias (CLT, art. 445).');
  try {
    const sm = vigente(t, 'salarioMinimo', competenciaDe(e.admissao > hoje ? e.admissao : hoje)).dados.valor;
    const alvo = e.pisoCategoria || sm, proporcional = Math.round((alvo * Math.min(44, e.jornadaSemanal)) / 44 * 100) / 100;
    if (e.pisoCategoria && e.pisoCategoria < sm) erros.push('O piso da categoria não pode ser menor que o salário mínimo.');
    if (e.salario < proporcional - 0.01) erros.push(`O salário está abaixo do mínimo para esta jornada (R$ ${proporcional.toFixed(2).replace('.', ',')}).`);
    if (e.salario > alvo + 0.01) erros.push('O empregado do MEI só pode receber um salário mínimo ou o piso da categoria (LC 123/2006, art. 18-C). Se existe piso, informe o valor.');
  } catch (x) {
    if (!(x instanceof TabelaAusente)) throw x;
    avisos.push('O salário mínimo oficial desse ano ainda não está no app. Confira o valor antes de assinar o contrato.');
  }
  if (e.admissao <= hoje) avisos.push('A admissão deve ser registrada no eSocial até o dia anterior ao início do trabalho. Se já começou, regularize logo.');
  return { erros, avisos };
}

export interface VinculoAtivo { id: string; admissao: string; desligamento: string | null; afastado: boolean }
/** Limite de empregados: 1 até 2026 e 2 a partir de 2027 (LC 238/2026). Substituto de afastado é admitido. */
export function podeContratar(t: Tabelas, admissao: string, vinculos: VinculoAtivo[]) {
  const l = vigente(t, 'limites', competenciaDe(admissao));
  const ativos = vinculos.filter((v) => !v.desligamento || v.desligamento >= admissao);
  const max = l.dados.maxEmpregados, substituicao = ativos.filter((v) => v.afastado).length;
  const permitido = ativos.length < max + substituicao;
  return {
    permitido, limite: max, ativos: ativos.length, porSubstituicao: permitido && ativos.length >= max, fonte: l.fonte,
    mensagem: permitido
      ? ativos.length >= max ? 'Contratação permitida apenas para substituir empregado afastado, até o retorno dele.' : 'Contratação dentro do limite do MEI.'
      : `Nessa data o MEI pode ter no máximo ${max} empregado${max > 1 ? 's' : ''}. ${max === 1 ? 'A partir de janeiro de 2027 o limite passa a ser 2.' : ''}`.trim(),
  };
}
