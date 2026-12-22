import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPRESA, EMPREGADO, montar, pdf } from './apoio.ts';

let a: Awaited<ReturnType<typeof montar>>;
before(async () => { a = await montar(); });
after(() => a.fechar());

test('cadastro exige aceite, senha forte e e-mail único', async () => {
  const c = { nome: 'Ana', email: 'ana@exemplo.com', senha: 'senha-forte-123' };
  assert.equal((await a.chamar('POST', '/auth/cadastro', c)).status, 400);
  assert.equal((await a.chamar('POST', '/auth/cadastro', { ...c, senha: '123', aceitaTermos: true })).status, 400);
  assert.equal((await a.chamar('POST', '/auth/cadastro', { ...c, aceitaTermos: true })).status, 201);
  assert.equal((await a.chamar('POST', '/auth/cadastro', { ...c, email: 'ANA@exemplo.com', aceitaTermos: true })).status, 409);
});
test('bloqueia após cinco senhas erradas', async () => {
  await a.conta('bloq@exemplo.com');
  for (let i = 0; i < 5; i++) assert.equal((await a.chamar('POST', '/auth/entrar', { email: 'bloq@exemplo.com', senha: 'x' })).status, 401);
  assert.equal((await a.chamar('POST', '/auth/entrar', { email: 'bloq@exemplo.com', senha: 'senha-forte-123' })).status, 429);
});
test('recuperação troca a senha, derruba sessões e o código vale uma vez', async () => {
  const t = await a.conta('rec@exemplo.com');
  await a.chamar('POST', '/auth/recuperar', { email: 'rec@exemplo.com' });
  const codigo = a.emails.at(-1)!.match(/\d{6}/)![0], d = { email: 'rec@exemplo.com', codigo, senha: 'outra-senha-456' };
  assert.equal((await a.chamar('POST', '/auth/redefinir', { ...d, codigo: codigo === '000000' ? '111111' : '000000' })).status, 400);
  assert.equal((await a.chamar('POST', '/auth/redefinir', d)).status, 200);
  assert.equal((await a.chamar('POST', '/auth/redefinir', d)).status, 400);
  assert.equal((await a.chamar('GET', '/eu', undefined, t)).status, 401);
  assert.equal((await a.chamar('POST', '/auth/entrar', { email: 'rec@exemplo.com', senha: 'outra-senha-456' })).status, 200);
  const n = a.emails.length;
  assert.equal((await a.chamar('POST', '/auth/recuperar', { email: 'ninguem@exemplo.com' })).status, 200);
  assert.equal(a.emails.length, n);
});
test('empresa de outra pessoa é inacessível em todas as áreas', async () => {
  const [t1, t2] = [await a.conta('um@exemplo.com'), await a.conta('dois@exemplo.com')], id = await a.empresa(t1, { possuiEmpregado: true });
  const doc = (await a.chamar('POST', `/empresas/${id}/documentos`, { tipo: 'outro', nome: 'a.pdf', base64: pdf() }, t1)).corpo.id;
  for (const u of ['', '/painel', '/simei/das', '/simei/pendencias', '/trabalhista/empregados', '/documentos', `/documentos/${doc}`]) {
    assert.equal((await a.chamar('GET', `/empresas/${id}${u}`, undefined, t2)).status, 404, u);
    assert.equal((await a.chamar('GET', `/empresas/${id}${u}`)).status, 401, u);
    assert.equal((await a.chamar('GET', `/empresas/${id}${u}`, undefined, t1)).status, 200, u);
  }
  const outra = await a.empresa(t2);
  assert.equal((await a.chamar('GET', `/empresas/${outra}/documentos/${doc}`, undefined, t2)).status, 404);
  assert.equal((await a.chamar('POST', `/empresas/${outra}/simei/das/2026-11/confirmacao`, { documentoId: doc }, t2)).status, 404);
});
test('dados pessoais ficam cifrados no banco', async () => {
  const t = await a.conta('cif@exemplo.com'), id = await a.empresa(t, { possuiEmpregado: true });
  await a.chamar('POST', `/empresas/${id}/trabalhista/empregados`, EMPREGADO, t);
  const tudo = JSON.stringify([await a.db.q('SELECT * FROM empresas'), await a.db.q('SELECT * FROM empregados')]);
  for (const s of ['52998224725', '11222333000181', '11144477735', 'João', 'Rua B', 'Doces']) assert.ok(!tudo.includes(s), s);
});
test('exportar e excluir a conta exigem senha e apagam tudo', async () => {
  const t = await a.conta('lgpd@exemplo.com'), id = await a.empresa(t);
  assert.equal((await a.chamar('POST', '/eu/exportar', { senha: 'errada' }, t)).status, 403);
  const e = await a.chamar('POST', '/eu/exportar', { senha: 'senha-forte-123' }, t);
  assert.equal(e.corpo.empresas[0].cpf, '52998224725');
  assert.equal((await a.chamar('POST', '/eu/excluir', { senha: 'senha-forte-123', confirmacao: 'sim' }, t)).status, 400);
  assert.equal((await a.chamar('POST', '/eu/excluir', { senha: 'senha-forte-123', confirmacao: 'EXCLUIR' }, t)).status, 200);
  assert.equal((await a.db.q('SELECT id FROM empresas WHERE id=$1', [id])).length, 0);
});
test('documentos: só PDF e imagem de verdade', async () => {
  const t = await a.conta('doc@exemplo.com'), id = await a.empresa(t);
  assert.equal((await a.chamar('POST', `/empresas/${id}/documentos`, { tipo: 'outro', nome: 'x.pdf', base64: Buffer.from('<html>').toString('base64') }, t)).status, 415);
  const d = await a.chamar('POST', `/empresas/${id}/documentos`, { tipo: 'outro', nome: '../x.pdf', base64: pdf('ok') }, t);
  const r = await a.chamar('GET', `/empresas/${id}/documentos/${d.corpo.id}`, undefined, t);
  assert.equal(Buffer.from(r.corpo.base64, 'base64').toString(), '%PDF-1.4 ok');
  assert.ok(!r.corpo.nome.includes('/'));
});
test('assistente cita fonte, admite incerteza e guarda histórico cifrado', async () => {
  const t = await a.conta('ia@exemplo.com');
  const p = async (pergunta: string) => (await a.chamar('POST', '/assistente', { pergunta }, t)).corpo;
  assert.match((await p('Quando vence o DAS?')).texto, /dia 20/);
  assert.match((await p('Quantos funcionários posso contratar em 2027?')).texto, /até 2/);
  assert.match((await p('quando vence a guia DAE')).texto, /ANTECIPADO/);
  assert.ok((await p('como faço a folha de pagamento')).fontes.length > 0);
  const x = await p('Qual a melhor receita de bolo?');
  assert.equal(x.incerto, true);
  assert.equal((await p('Quem ganhou o jogo ontem?')).incerto, true);
  assert.match((await p('Como declarar imposto no lucro presumido?')).texto, /fora do que eu cubro/);
  assert.equal((await a.chamar('GET', '/assistente', undefined, t)).corpo.length, 14);
  assert.ok(!JSON.stringify(await a.db.q('SELECT conteudo FROM mensagens')).includes('jogo'));
});
test('CNPJ inválido e repetido são recusados', async () => {
  const t = await a.conta('cnpj@exemplo.com');
  assert.equal((await a.chamar('POST', '/empresas', { ...EMPRESA, cnpj: '11222333000182' }, t)).status, 400);
  await a.empresa(t);
  assert.equal((await a.chamar('POST', '/empresas', EMPRESA, t)).status, 409);
});

test('entrada sem cadastro: conta do aparelho, e-mail confirmado e recuperação em outro aparelho', async () => {
  assert.equal((await a.chamar('POST', '/auth/sem-cadastro', {})).status, 400);
  const t = (await a.chamar('POST', '/auth/sem-cadastro', { aceitaTermos: true })).corpo.token as string;
  const id = await a.empresa(t, { telefone: '', email: '' });
  assert.ok(id);
  const eu = (await a.chamar('GET', '/eu', undefined, t)).corpo;
  assert.deepEqual([eu.email, eu.temSenha], [null, false]);
  assert.equal((await a.chamar('DELETE', '/eu/sessoes/atual', undefined, t)).status, 409);
  assert.equal((await a.chamar('POST', '/eu/senha', { atual: '', nova: 'senha-forte-123' }, t)).status, 409);

  const email = 'dona@exemplo.com', codigo = () => a.emails.at(-1)!.match(/\d{6}/)![0];
  await a.chamar('POST', '/eu/email', { email }, t);
  // O código prova um e-mail específico: não serve para outro.
  assert.equal((await a.chamar('POST', '/eu/email/confirmar', { email: 'outro@exemplo.com', codigo: codigo() }, t)).status, 400);
  assert.equal((await a.chamar('POST', '/eu/email/confirmar', { email, codigo: codigo() }, t)).status, 200);
  assert.equal((await a.chamar('POST', '/auth/acesso', { email, codigo: codigo() })).status, 400);
  assert.equal((await a.chamar('POST', '/auth/entrar', { email, senha: '' })).status, 401);

  await a.chamar('POST', '/auth/recuperar', { email });
  const n = (await a.chamar('POST', '/auth/acesso', { email, codigo: codigo() })).corpo.token;
  assert.equal((await a.chamar('GET', '/empresas', undefined, n)).corpo[0].id, id);
  assert.equal((await a.chamar('POST', '/auth/acesso', { email, codigo: codigo() })).status, 400);

  const t2 = (await a.chamar('POST', '/auth/sem-cadastro', { aceitaTermos: true })).corpo.token as string;
  await a.chamar('POST', '/eu/email', { email }, t2);
  assert.equal((await a.chamar('POST', '/eu/email/confirmar', { email, codigo: codigo() }, t2)).status, 409);
  assert.equal((await a.chamar('POST', '/eu/exportar', {}, t)).status, 200);
  assert.equal((await a.chamar('POST', '/eu/excluir', { confirmacao: 'EXCLUIR' }, t)).status, 200);
});
test('uso renova a sessão, e contas sem dono são apagadas', async () => {
  const b = await montar();
  try {
    const nova = async () => (await b.chamar('POST', '/auth/sem-cadastro', { aceitaTermos: true })).corpo.token as string, dias = (n: number) => { b.relogio.agora = new Date(b.relogio.agora.getTime() + n * 86_400_000); };
    const t = await nova(), vazia = await nova();
    await b.empresa(t);
    dias(300);
    assert.equal((await b.chamar('GET', '/eu', undefined, t)).status, 200);
    dias(300);
    assert.equal((await b.chamar('GET', '/eu', undefined, t)).status, 200);
    await nova();
    assert.equal((await b.chamar('GET', '/eu', undefined, vazia)).status, 401);
    assert.equal((await b.chamar('GET', '/eu', undefined, t)).status, 200);
    dias(400);
    await nova();
    assert.equal((await b.db.q('SELECT id FROM empresas')).length, 0);
  } finally { await b.fechar(); }
});
