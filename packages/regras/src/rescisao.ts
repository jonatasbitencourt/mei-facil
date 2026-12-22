import { type Tabelas, vigente } from './tabelas.ts';
import { r2 } from './simei.ts';
import { avosDecimo, calcularInss, calcularIrrf, montarDae, type Encargos, type Linha } from './folha.ts';
import { competenciaDe, diasEntre, somarDias, somarMesesData, ultimoDia } from './datas.ts';

export const MOTIVOS_DESLIGAMENTO = {
  sem_justa_causa: { codigo: '02', nome: 'Dispensa sem justa causa (empregador)', saque: true },
  pedido_demissao: { codigo: '07', nome: 'Pedido de demissão (empregado)', saque: false },
  acordo: { codigo: '33', nome: 'Acordo entre as partes (CLT, art. 484-A)', saque: true },
  justa_causa: { codigo: '01', nome: 'Dispensa por justa causa', saque: false },
  termino_contrato: { codigo: '06', nome: 'Término do contrato por prazo determinado', saque: true },
  falecimento: { codigo: '10', nome: 'Falecimento do empregado', saque: false },
} as const;
export type MotivoDesligamento = keyof typeof MOTIVOS_DESLIGAMENTO;
export type AvisoPrevio = 'trabalhado' | 'indenizado' | 'dispensado' | 'nao_cumprido';

export interface EntradaRescisao {
  admissao: string; desligamento: string; motivo: MotivoDesligamento; aviso: AvisoPrevio; salario: number; mediaVariaveis?: number;
  dependentesIr?: number; feriasVencidas?: { dias: number; dobro: boolean }[]; inicioAquisitivo: string; diasFeriasAntecipadas?: number;
  decimoAdiantado?: number; saldoFgts: number; outrosDescontos?: number;
}
export interface ResultadoRescisao {
  linhas: Linha[]; bruto: number; descontos: number; liquido: number; inss: number; irrf: number; multaFgts: number; fgtsRescisao: number;
  diasAviso: number; projecao: string; pagarAte: string; guiaFgts: 'rescisoria' | 'dae_mensal'; dae: Encargos; alertas: string[]; fontes: string[];
}
/** Lei 12.506/2011: 30 dias + 3 por ano completo, até 90. */
export function diasAvisoPrevio(admissao: string, desligamento: string): number {
  let anos = 0;
  while (somarMesesData(admissao, 12 * (anos + 1)) <= desligamento) anos++;
  return Math.min(90, 30 + 3 * anos);
}
/** Meses do período aquisitivo; fração superior a 14 dias conta como mês. */
export function avosFerias(inicio: string, ate: string): number {
  const fim = somarDias(ate, 1);
  let n = 0;
  while (n < 12 && somarMesesData(inicio, n + 1) <= fim) n++;
  return n < 12 && diasEntre(somarMesesData(inicio, n), fim) > 14 ? n + 1 : n;
}

export function calcularRescisao(t: Tabelas, e: EntradaRescisao): ResultadoRescisao {
  const c = competenciaDe(e.desligamento), ano = +c.slice(0, 4);
  const enc = vigente(t, 'encargos', c).dados, terco = vigente(t, 'trabalhista', c).dados.tercoFerias;
  const linhas: Linha[] = [], alertas: string[] = [];
  const add = (tipo: Linha['tipo'], codigo: string, descricao: string, valor: number, referencia?: string) => {
    const v = r2(valor);
    if (v > 0) linhas.push({ tipo, codigo, descricao, valor: v, referencia });
    return Math.max(0, v);
  };
  const remun = e.salario + (e.mediaVariaveis ?? 0), dia = remun / 30;
  const m = e.motivo, integralAviso = diasAvisoPrevio(e.admissao, e.desligamento);
  const indeniza = e.aviso === 'indenizado' && (m === 'sem_justa_causa' || m === 'acordo');
  // No acordo o aviso indenizado é devido pela metade.
  const diasAviso = indeniza ? (m === 'acordo' ? integralAviso / 2 : integralAviso) : 0;
  const projecao = somarDias(e.desligamento, Math.floor(diasAviso));

  const inicioMes = competenciaDe(e.admissao) === c ? +e.admissao.slice(8) : 1, diaFim = +e.desligamento.slice(8);
  const dias = inicioMes === 1 && diaFim === ultimoDia(c) ? 30 : Math.min(30, diaFim - inicioMes + 1);
  const saldo = add('provento', 'saldo_salario', 'Saldo de salário', (e.salario / 30) * dias, `${dias} dias`);
  const aviso = add('provento', 'aviso', 'Aviso prévio indenizado', dia * diasAviso, `${diasAviso} dias`);

  let decimo = 0, ferias = 0;
  if (m !== 'justa_causa') {
    const avos = avosDecimo(ano, e.admissao, projecao);
    // Aviso que projeta para o ano seguinte gera avos também nele.
    const seguinte = +projecao.slice(0, 4) > ano ? avosDecimo(ano + 1, e.admissao, projecao) : 0;
    decimo = add('provento', 'decimo', '13º proporcional', (remun * (avos + seguinte)) / 12, seguinte ? `${avos}/12 de ${ano} e ${seguinte}/12 de ${ano + 1}` : `${avos}/12`);
  }
  for (const v of e.feriasVencidas ?? []) {
    ferias += add('provento', 'ferias_vencidas', v.dobro ? 'Férias vencidas em dobro + 1/3' : 'Férias vencidas + 1/3',
      dia * v.dias * (1 + terco) * (v.dobro ? 2 : 1), `${v.dias} dias`);
  }
  if (m !== 'justa_causa') {
    const av = avosFerias(e.inicioAquisitivo, projecao);
    ferias += add('provento', 'ferias_prop', 'Férias proporcionais + 1/3', dia * Math.max(0, 2.5 * av - (e.diasFeriasAntecipadas ?? 0)) * (1 + terco), `${av}/12`);
  }
  const inssSaldo = calcularInss(t, c, saldo), inssDecimo = calcularInss(t, c, decimo);
  const irrf = r2(calcularIrrf(t, c, saldo, inssSaldo, e.dependentesIr ?? 0) + calcularIrrf(t, c, decimo, inssDecimo, e.dependentesIr ?? 0));
  let descontos = add('desconto', 'inss', 'INSS sobre saldo de salário', inssSaldo) + add('desconto', 'inss13', 'INSS sobre 13º', inssDecimo) + add('desconto', 'irrf', 'IRRF', irrf);
  descontos += add('desconto', 'decimo_adiantado', '13º já adiantado', e.decimoAdiantado ?? 0);
  if (m === 'pedido_demissao' && e.aviso === 'nao_cumprido') descontos += add('desconto', 'aviso_nao_cumprido', 'Aviso prévio não cumprido', e.salario, '30 dias');
  descontos += add('desconto', 'outros', 'Outros descontos autorizados', e.outrosDescontos ?? 0);

  const fgtsRescisao = r2((saldo + aviso + decimo) * enc.fgts);
  const pct = m === 'sem_justa_causa' ? enc.multaFgtsSemJusta : m === 'acordo' ? enc.multaFgtsAcordo : 0;
  const multaFgts = r2((e.saldoFgts + fgtsRescisao) * pct);
  add('informativo', 'fgts', 'FGTS sobre a rescisão', fgtsRescisao);
  add('informativo', 'multa_fgts', `Multa do FGTS (${pct * 100}%)`, multaFgts);
  const bruto = r2(saldo + aviso + decimo + ferias);
  descontos = r2(descontos);
  if (descontos > bruto) alertas.push('Os descontos superam as verbas. O valor líquido foi limitado a zero; procure orientação especializada.');
  if (e.motivo === 'justa_causa') alertas.push('Justa causa exige prova da falta grave. Procure orientação jurídica antes de registrar.');
  if (e.motivo === 'falecimento') alertas.push('As verbas são pagas aos dependentes habilitados no INSS ou aos sucessores.');
  if (e.motivo === 'acordo') alertas.push('No acordo o empregado saca até 80% do FGTS e não recebe seguro-desemprego.');
  if (pct > 0) alertas.push('Confira o saldo do FGTS no extrato oficial: a multa depende dele.');
  const cpp = r2((saldo + decimo) * enc.cppPatronal), rescisoria = MOTIVOS_DESLIGAMENTO[m].saque;
  return {
    linhas, bruto, descontos, liquido: Math.max(0, r2(bruto - descontos)), inss: r2(inssSaldo + inssDecimo), irrf, multaFgts, fgtsRescisao,
    diasAviso, projecao, pagarAte: somarDias(e.desligamento, 10), guiaFgts: rescisoria ? 'rescisoria' : 'dae_mensal',
    dae: montarDae(r2(inssSaldo + inssDecimo), cpp, rescisoria ? 0 : fgtsRescisao, 0), alertas,
    fontes: ['CLT, arts. 477 a 487', 'Lei 12.506/2011', 'Lei 8.036/1990, art. 18', vigente(t, 'inssEmpregado', c).fonte],
  };
}
