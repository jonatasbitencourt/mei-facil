import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, CNPJ_PUBLICO } from './apoio.ts';
import { consultarCnpj, situacoesDe, traduzir } from '../src/cnpj.ts';
import { competenciaPaga, IntegraContador } from '../src/integra.ts';
import { SERVICOS } from '../src/servicos.ts';

let a: Awaited<ReturnType<typeof montar>>;
before(async () => { a = await montar(); });
after(() => a.fechar());
const resposta = (status: number, corpo: unknown = {}) => new Response(JSON.stringify(corpo), { status });

test('CNPJ público preenche o cadastro e atualiza a situação com a origem certa', async () => {
  const t = await a.conta(), c = (await a.chamar('GET', '/cnpj/11222333000181', undefined, t)).corpo;
  assert.equal(c.endereco.cep, '01001000');
  assert.equal(c.endereco.logradouro, 'RUA TESTE');
  assert.deepEqual(c.cnaesSecundarios, []);
  // A base pública traz complementos longos: o que vem dela precisa caber no cadastro.
  assert.equal(traduzir({ ...CNPJ_PUBLICO, complemento: 'BLOCO A   '.repeat(60) }, 'x').endereco.complemento.length, 200);
  assert.equal((await a.chamar('GET', '/cnpj/11222333000181')).status, 401);
  assert.equal((await a.chamar('GET', '/cnpj/11222333000182', undefined, t)).status, 400);
  const id = await a.empresa(t), r = (await a.chamar('POST', `/empresas/${id}/consulta-publica`, {}, t)).corpo;
  assert.deepEqual(r.diferencas.map((x: any) => x.campo), ['CEP']);
  const p = (await a.chamar('GET', `/empresas/${id}/painel`, undefined, t)).corpo;
  assert.equal(p.simei.situacao, 'regular');
  assert.equal(p.simei.origem, 'dados_abertos');
});
test('consulta pública usa o segundo espelho e não inventa situação', async () => {
  const usados: string[] = [];
  const f = (async (u: string) => { usados.push(u); return usados.length === 1 ? resposta(500) : resposta(200, CNPJ_PUBLICO); }) as unknown as typeof fetch;
  assert.match((await consultarCnpj('11222333000181', f)).fonte, /Minha Receita/);
  await assert.rejects(consultarCnpj('11222333000181', (async () => resposta(404)) as unknown as typeof fetch), /não está na base pública/);
  assert.deepEqual(situacoesDe(traduzir({ ...CNPJ_PUBLICO, opcao_pelo_mei: null }, 'x')).map((s) => s.tipo), ['cnpj']);
  assert.equal(situacoesDe(traduzir({ ...CNPJ_PUBLICO, descricao_situacao_cadastral: 'INAPTA' }, 'x'))[0].situacao, 'pendente');
});
test('MEI com contato escondido na base é completado, sem trocar o que já veio', async () => {
  const mei = { ...CNPJ_PUBLICO, descricao_tipo_de_logradouro: '', logradouro: '', numero: '', ddd_telefone_1: '' }, urls: string[] = [];
  const rede = (cnpja: Response, ws: Response) => (async (u: string) => { urls.push(u); return u.includes('cnpja') ? cnpja : u.includes('cnpj.ws') ? ws : u.includes('/cep/') ? resposta(200, { street: 'Rua do CEP', neighborhood: 'Outro' }) : resposta(200, mei); }) as unknown as typeof fetch;
  const c = await consultarCnpj('11222333000181', rede(resposta(200, { address: { street: 'Rua Nova', number: '50', district: 'Errado', details: 'Sala 1' }, phones: [{ area: '51', number: '988887777' }], emails: [{ address: 'MEI@exemplo.com' }] }), resposta(500)));
  assert.deepEqual([c.telefone, c.email, c.endereco.logradouro, c.endereco.numero, c.endereco.bairro, c.endereco.complemento], ['51988887777', 'mei@exemplo.com', 'Rua Nova', '50', 'CENTRO', 'Sala 1']);
  assert.ok(!urls.some((u) => u.includes('cnpj.ws')));
  const w = await consultarCnpj('11222333000181', rede(resposta(429), resposta(200, { estabelecimento: { tipo_logradouro: 'RUA', logradouro: 'B', numero: '7', ddd1: '51', telefone1: '33334444', email: null } })));
  assert.deepEqual([w.telefone, w.email, w.endereco.logradouro], ['5133334444', '', 'RUA B']);
  const z = await consultarCnpj('11222333000181', rede(resposta(500), resposta(429)));
  assert.deepEqual([z.endereco.logradouro, z.endereco.numero, z.telefone], ['Rua do CEP', '', '']);
});
test('catálogo cobre os dois portais e esconde o eSocial de quem não tem empregado', async () => {
  assert.equal(new Set(SERVICOS.map((s) => s.id)).size, SERVICOS.length);
  assert.ok(SERVICOS.every((s) => /^https?:\/\/[a-z0-9.-]+\.(gov\.br)(\/|$)/.test(s.url)));
  const t = await a.conta('serv@exemplo.com'), id = await a.empresa(t, { cnpj: '11444777000161' });
  const sem = (await a.chamar('GET', `/empresas/${id}/servicos`, undefined, t)).corpo;
  assert.ok(sem.length > 40 && !sem.some((s: any) => s.portal === 'esocial' || s.id === 'esocial'));
  await a.chamar('PUT', `/empresas/${id}/perfil`, { possuiEmpregado: true }, t);
  assert.equal((await a.chamar('GET', `/empresas/${id}/servicos`, undefined, t)).corpo.length, SERVICOS.length);
  assert.equal((await a.chamar('POST', `/empresas/${id}/simei/sincronizar`, {}, t)).status, 409);
});
test('pagamento da Receita só confirma o DAS quando tipo e valor batem', () => {
  const p = { tipo: { descricaoAbreviada: 'DAS-MEI' }, periodoApuracao: '2026-11-01', dataArrecadacao: '2026-12-20', valorPrincipal: 82.05, valorTotal: 82.05 }, v = () => 82.05;
  assert.equal(competenciaPaga(p, v), '2026-11');
  assert.equal(competenciaPaga({ ...p, valorPrincipal: 50 }, v), null);
  assert.equal(competenciaPaga({ ...p, tipo: 'DARF' }, v), null);
  assert.equal(competenciaPaga({ ...p, tipo: 'DAS PARCELAMENTO' }, v), null);
  assert.equal(competenciaPaga(p, () => null), null);
});
test('consultas à Receita usam os serviços documentados e paginam os pagamentos', async () => {
  const usados: any[] = [];
  const c = new IntegraContador({ key: 'k', secret: 's', cnpj: '00000000000191' }, async (url, _h, corpo) => {
    if (url.endsWith('/authenticate')) return { status: 200, corpo: JSON.stringify({ access_token: 'a', jwt_token: 'j', expires_in: 3600 }) };
    const p = JSON.parse(corpo).pedidoDados, n = usados.push(p);
    const dados = p.idServico === 'PAGAMENTOS71' ? Array(n === 1 ? 100 : 3).fill({}) : p.idServico === 'PEDIDOSPARC203' ? { parcelamentos: [{ numero: 1 }] } : { enquadramento: { optanteMei: true } };
    return { status: 200, corpo: JSON.stringify({ dados: JSON.stringify(dados) }) };
  });
  assert.equal((await c.pagamentos('11222333000181', '2026-01-01', '2026-12-22')).length, 103);
  assert.equal(JSON.parse(usados[1].dados).primeiroDaPagina, 100);
  assert.equal((await c.parcelamentos('11222333000181')).length, 1);
  assert.equal((await c.dadosCcmei('11222333000181')).enquadramento?.optanteMei, true);
  assert.equal(usados.at(-1).dados, '');
});
