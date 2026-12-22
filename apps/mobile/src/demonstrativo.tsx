import { mascaras, mesNome, reais } from './formato';
import { Dado, Pilha, Txt } from './ui';

export function Linhas({ linhas }: { linhas: any[] }) {
  const grupo = (tipo: string, nome: string) => { const l = linhas.filter((x) => x.tipo === tipo); return l.length ? <Pilha v={8}><Txt t="forte">{nome}</Txt>{l.map((x, i) => <Dado key={i} nome={x.referencia ? `${x.descricao} (${x.referencia})` : x.descricao} valor={reais(x.valor)} />)}</Pilha> : null; };
  return <Pilha v={18}>{grupo('provento', 'Recebe')}{grupo('desconto', 'Desconta')}{grupo('informativo', 'Pago pela empresa, sem desconto')}</Pilha>;
}
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function htmlDemonstrativo(empresa: any, comp: string, i: any, status: string) {
  const r = i.resultado, tr = (x: any) => `<tr><td>${esc(x.descricao)}</td><td>${esc(x.referencia ?? '')}</td><td class="v">${x.tipo === 'provento' ? reais(x.valor) : ''}</td><td class="v">${x.tipo === 'desconto' ? reais(x.valor) : ''}</td></tr>`;
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Demonstrativo de ${esc(mesNome(comp))}</title><style>body{font-family:Arial,sans-serif;color:#15153a;padding:32px;font-size:13px}h1{font-size:20px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin:18px 0}td,th{border-bottom:1px solid #dcdaee;padding:7px 4px;text-align:left}.v{text-align:right;font-variant-numeric:tabular-nums}.t{font-weight:700;font-size:15px}.a{margin-top:60px;display:flex;gap:40px}.a div{flex:1;border-top:1px solid #15153a;padding-top:6px}</style>
<body>${empresa.demo ? '<p><b>DADOS DE TESTE. Documento sem valor.</b></p>' : ''}${status === 'rascunho' ? '<p><b>PRÉVIA. Folha ainda não confirmada.</b></p>' : ''}<h1>Demonstrativo de pagamento</h1><div>${esc(mesNome(comp))}</div><p><b>${esc(empresa.nome)}</b><br>CNPJ ${esc(mascaras.cnpj(empresa.cnpj))}</p><p><b>${esc(i.nome)}</b><br>${esc(i.cargo)}</p>
<table><tr><th>Descrição</th><th>Referência</th><th class="v">Proventos</th><th class="v">Descontos</th></tr>${r.linhas.filter((x: any) => x.tipo !== 'informativo').map(tr).join('')}<tr class="t"><td colspan="2">Totais</td><td class="v">${reais(r.bruto)}</td><td class="v">${reais(r.descontos)}</td></tr><tr class="t"><td colspan="3">Valor líquido</td><td class="v">${reais(r.liquido)}</td></tr></table>
<p>Base INSS: ${reais(r.baseInss)} &nbsp; Base FGTS: ${reais(r.baseFgts)} &nbsp; FGTS do mês: ${reais(r.fgts)}</p><div class="a"><div>Data</div><div>Assinatura do empregado</div></div></body></html>`;
}
