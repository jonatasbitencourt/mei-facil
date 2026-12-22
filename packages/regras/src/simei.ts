import { type Tabelas, vigente } from './tabelas.ts';
import { diasEntre } from './datas.ts';

/** Arredonda para centavos (meio para cima), corrigindo o erro binário de valores como 121,575. */
export const r2 = (n: number) => Math.round(Number((n * 100).toPrecision(12))) / 100;

export type Atividade = 'comercio_industria' | 'servicos' | 'comercio_e_servicos';
export interface PerfilDas { atividade: Atividade; caminhoneiro?: boolean }
export interface ComposicaoDas {
  inss: number; icms: number; iss: number; cbs: number; ibs: number; total: number; salarioMinimo: number; fontes: string[];
}

export function calcularDas(t: Tabelas, comp: string, perfil: PerfilDas): ComposicaoDas {
  const sm = vigente(t, 'salarioMinimo', comp), d = vigente(t, 'das', comp);
  const inss = r2(sm.dados.valor * (perfil.caminhoneiro ? d.dados.inssCaminhoneiro : d.dados.inssGeral));
  const icms = perfil.atividade !== 'servicos' ? d.dados.icms : 0;
  const iss = perfil.atividade !== 'comercio_industria' ? d.dados.iss : 0;
  return {
    inss, icms, iss, cbs: d.dados.cbs, ibs: d.dados.ibs, total: r2(inss + icms + iss + d.dados.cbs + d.dados.ibs),
    salarioMinimo: sm.dados.valor, fontes: [sm.fonte, d.fonte],
  };
}

/** Só a multa: os juros Selic dependem do mês de pagamento e são apurados pelo PGMEI. */
export function multaAtraso(t: Tabelas, comp: string, principal: number, vencimento: string, hoje: string) {
  const dias = Math.max(0, diasEntre(vencimento, hoje));
  const m = vigente(t, 'mora', comp).dados;
  return { dias, multa: r2(principal * Math.min(m.multaMaxima, dias * m.multaDiaria)) };
}

export type SituacaoReceita = 'dentro' | 'atencao' | 'excesso_ate_20' | 'excesso_acima_20';
export interface AnaliseReceita {
  total: number; limite: number; percentual: number; situacao: SituacaoReceita; mesesConsiderados: number; orientacao: string; fonte: string;
}
export function analisarReceita(t: Tabelas, ano: number, receitas: { comercio: number; servicos: number },
  abertura: string, caminhoneiro = false): AnaliseReceita {
  const l = vigente(t, 'limites', `${ano}-01`);
  const total = r2(receitas.comercio + receitas.servicos);
  const anual = caminhoneiro ? l.dados.anualCaminhoneiro : l.dados.anual;
  const mensal = caminhoneiro ? l.dados.mensalCaminhoneiro : l.dados.mensal;
  // Início de atividade no ano: limite proporcional, contando fração de mês como mês inteiro.
  const meses = +abertura.slice(0, 4) === ano ? 13 - +abertura.slice(5, 7) : 12;
  const limite = meses === 12 ? anual : Math.min(anual, r2(mensal * meses));
  const percentual = limite > 0 ? total / limite : 0;
  let situacao: SituacaoReceita = 'dentro';
  let orientacao = 'Sua receita está dentro do limite do MEI.';
  if (percentual > 1 + l.dados.tolerancia) {
    situacao = 'excesso_acima_20';
    orientacao = 'A receita passou do limite em mais de 20%. O desenquadramento retroage ao início do ano (ou da atividade). Comunique o desenquadramento no Portal do Simples e procure um contador.';
  } else if (percentual > 1) {
    situacao = 'excesso_ate_20';
    orientacao = 'A receita passou do limite em até 20%. Há diferença de tributos a recolher sobre o excesso e o desenquadramento vale a partir de janeiro do ano seguinte. Comunique até o último dia útil do mês seguinte ao excesso.';
  } else if (percentual >= 0.8) {
    situacao = 'atencao';
    orientacao = 'Você já usou mais de 80% do limite anual. Acompanhe as próximas vendas com cuidado.';
  }
  return { total, limite, percentual, situacao, mesesConsiderados: meses, orientacao, fonte: l.fonte };
}
