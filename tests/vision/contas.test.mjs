import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { Pessoa, iniciarSite } from './servidor.mjs';

let site;
before(async () => { site = await iniciarSite(); });
after(() => site && site.parar());
const nova = () => new Pessoa(site.base);
const dados = (extra = {}) => ({ nome: 'Ana Souza', email: 'ana@empresa.com', senha: 'segredo-forte', empresa: 'Mercado Bom', segmento: 'mercado', ...extra });

test('cadastro confere os dados e entra com cookie protegido', async () => {
  const p = nova();
  assert.equal((await p.post('contas', dados({ email: 'x' }))).dados.campo, 'email');
  assert.equal((await p.post('contas', dados({ senha: '123' }))).dados.campo, 'senha');
  assert.equal((await p.post('contas', dados({ senha: 'senha123' }))).dados.codigo, 'senha_fraca');
  assert.equal((await p.post('contas', dados({ empresa: '' }))).dados.campo, 'empresa');
  assert.equal((await p.post('contas', dados({ site: 'robo' }))).status, 400);
  const r = await p.post('contas', dados());
  assert.equal(r.status, 201);
  assert.match(r.dados.codigo, /^\w{4}-\w{4}-\w{4}$/);
  const c = r.cabecalhos.get('set-cookie');
  assert.match(c, /HttpOnly/); assert.match(c, /SameSite=Lax/);
  const eu = (await p.get('eu')).dados;
  assert.equal(eu.papel, 'dono'); assert.equal(eu.empresa.nome, 'Mercado Bom'); assert.equal(eu.uso.analises.limite, 10);
  assert.ok(!JSON.stringify(eu).includes('hash'));
  assert.equal((await nova().post('contas', dados())).status, 409);
});

test('login: erro igual para senha errada e e-mail desconhecido', async () => {
  const a = await nova().post('entrar', { email: 'ana@empresa.com', senha: 'errada-errada' });
  const b = await nova().post('entrar', { email: 'ninguem@empresa.com', senha: 'errada-errada' });
  assert.equal(a.status, 401); assert.deepEqual(a.dados, b.dados);
  const p = nova();
  assert.equal((await p.post('entrar', { email: 'ANA@empresa.com ', senha: 'segredo-forte' })).status, 200);
  assert.equal((await p.get('eu')).status, 200);
});

test('sem login nada abre; sair encerra a sessão no servidor', async () => {
  for (const c of ['eu', 'painel', 'analises', 'relatorios', 'regras', 'equipe', 'uso', 'empresa/exportar']) assert.equal((await nova().get(c)).status, 401, c);
  const p = nova();
  await p.post('entrar', { email: 'ana@empresa.com', senha: 'segredo-forte' });
  const roubado = p.cookie;
  await p.post('sair');
  assert.equal(p.cookie, '');
  const q = nova(); q.cookie = roubado;
  assert.equal((await q.get('eu')).status, 401);
});

test('pedidos de outro site são recusados', async () => {
  const p = nova();
  await p.post('entrar', { email: 'ana@empresa.com', senha: 'segredo-forte' });
  const fora = await fetch(site.base + '/api/vision/eu', { method: 'PATCH', headers: { cookie: p.cookie, origin: 'https://outro.com', 'content-type': 'application/json' }, body: '{"nome":"Invasor"}' });
  assert.equal(fora.status, 403);
  const sem = await fetch(site.base + '/api/vision/eu', { method: 'PATCH', headers: { cookie: p.cookie, 'content-type': 'application/json' }, body: '{"nome":"Invasor"}' });
  assert.equal(sem.status, 403);
  assert.equal((await p.get('eu')).dados.usuario.nome, 'Ana Souza');
});

test('aparelhos conectados: listar e encerrar', async () => {
  const p = nova(), q = nova();
  await p.post('entrar', { email: 'ana@empresa.com', senha: 'segredo-forte' });
  await q.post('entrar', { email: 'ana@empresa.com', senha: 'segredo-forte' });
  const { sessoes } = (await p.get('eu/sessoes')).dados;
  assert.ok(sessoes.length >= 2); assert.equal(sessoes.filter((s) => s.atual).length, 1);
  await p.apagar('eu/sessoes');
  assert.equal((await q.get('eu')).status, 401);
  assert.equal((await p.get('eu')).status, 200);
});

test('trocar e recuperar senha derrubam os outros aparelhos', async () => {
  const p = nova(), q = nova();
  const c = await p.post('contas', dados({ email: 'bia@empresa.com', empresa: 'Oficina Bia' }));
  await q.post('entrar', { email: 'bia@empresa.com', senha: 'segredo-forte' });
  assert.equal((await p.post('eu/senha', { atual: 'errada-errada', nova: 'outra-senha-boa' })).status, 403);
  assert.equal((await p.post('eu/senha', { atual: 'segredo-forte', nova: 'outra-senha-boa' })).status, 200);
  assert.equal((await q.get('eu')).status, 401);
  assert.equal((await p.get('eu')).status, 200);

  assert.deepEqual((await nova().post('recuperar', { email: 'bia@empresa.com' })).dados, { porEmail: false }, 'sem serviço de e-mail, usa o código');
  assert.equal((await nova().post('nova-senha', { email: 'bia@empresa.com', codigo: 'AAAA-BBBB-CCCC', senha: 'mais-uma-boa' })).status, 401);
  const r = nova();
  const n = await r.post('nova-senha', { email: 'bia@empresa.com', codigo: c.dados.codigo, senha: 'mais-uma-boa' });
  assert.equal(n.status, 200); assert.notEqual(n.dados.codigo, c.dados.codigo);
  assert.equal((await p.get('eu')).status, 401);
  assert.equal((await nova().post('nova-senha', { email: 'bia@empresa.com', codigo: c.dados.codigo, senha: 'mais-uma-boa' })).status, 401, 'código usado não vale de novo');
});

test('equipe: convite, papéis, limite de usuários e último dono', async () => {
  const dono = nova(); await dono.post('entrar', { email: 'ana@empresa.com', senha: 'segredo-forte' });
  const conv = await dono.post('equipe/convites', { email: 'caio@empresa.com', papel: 'leitura' });
  assert.equal(conv.status, 201);
  const token = conv.dados.link.split('#')[1];
  assert.equal((await dono.post('equipe/convites', { email: 'duda@empresa.com', papel: 'membro' })).dados.codigo, 'limite_usuarios', 'avaliação permite 2 usuários');
  const info = (await nova().post('convite', { token })).dados;
  assert.equal(info.empresa, 'Mercado Bom'); assert.equal(info.temConta, false);
  const caio = nova();
  assert.equal((await caio.post('contas', { nome: 'Caio', email: 'outro@empresa.com', senha: 'segredo-forte', convite: token })).dados.campo, 'email');
  assert.equal((await caio.post('contas', { nome: 'Caio', email: 'caio@empresa.com', senha: 'segredo-forte', convite: token })).status, 201);
  assert.equal((await nova().post('convite', { token })).status, 410, 'convite vale uma vez');
  const eu = (await caio.get('eu')).dados;
  assert.equal(eu.papel, 'leitura'); assert.equal(eu.empresa.nome, 'Mercado Bom');
  // só leitura: consulta, mas não muda nada
  assert.equal((await caio.get('analises')).status, 200);
  assert.equal((await caio.post('regras', { texto: 'Regra do Caio' })).status, 403);
  assert.equal((await caio.post('equipe/convites', { email: 'x@y.com' })).status, 403);
  assert.equal((await caio.patch('empresa', { nome: 'Tomei' })).status, 403);
  assert.equal((await caio.get('empresa/exportar')).status, 403);
  const { membros } = (await dono.get('equipe')).dados;
  const idCaio = membros.find((m) => m.nome === 'Caio').id, idAna = membros.find((m) => m.papel === 'dono').id;
  assert.equal((await dono.patch('equipe/' + idAna, { papel: 'membro' })).dados.codigo, 'unico_dono');
  assert.equal((await dono.patch('equipe/' + idCaio, { papel: 'admin' })).status, 200);
  assert.equal((await caio.patch('equipe/' + idAna, { papel: 'leitura' })).status, 403, 'administrador não mexe no dono');
  assert.equal((await caio.patch('equipe/' + idCaio, { papel: 'dono' })).status, 403, 'administrador não se promove');
  assert.equal((await dono.apagar('equipe/' + idCaio)).status, 200);
  const depois = (await caio.get('eu')).dados;
  assert.equal(depois.empresa, null, 'quem saiu não vê mais a empresa');
  assert.equal((await caio.get('analises')).status, 403);
});

test('endereços errados respondem com clareza', async () => {
  assert.equal((await nova().get('nada')).status, 404);
  assert.equal((await nova().post('eu')).status, 405);
  const r = await fetch(site.base + '/api/vision/%E0%A4%A', { headers: { origin: site.base } });
  assert.ok(r.status === 400 || r.status === 404);
});

test('sem chave de IA, a plataforma diz que está desligada e não finge', async () => {
  const p = nova(); await p.post('entrar', { email: 'ana@empresa.com', senha: 'segredo-forte' });
  assert.equal((await p.get('estado')).dados.ia, false);
  const r = await p.pedir('POST', 'analises', new FormData());
  assert.equal(r.status, 503); assert.equal(r.dados.codigo, 'nao_configurada');
});
