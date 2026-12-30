/* O MenuReal 3D e o Vision moram no mesmo site: aqui conferimos que um não atrapalha o outro. */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CODIGO_DONO, Pessoa, iniciarSite } from './vision/servidor.mjs';
import { iniciarIAFalsa } from './vision/ia-falsa.mjs';
import { envio, jpeg } from './vision/fotos.mjs';

let ia, site, token;
const LOJA = { nome: 'Móveis Teste', slug: 'moveis-teste', email: 'loja@teste.com', senha: 'segredo-forte', whatsapp: '27999990000', ramo: 'moveis' };
const pagina = async (caminho) => { const r = await fetch(site.base + caminho, { redirect: 'manual' }); return { status: r.status, html: await r.text(), csp: r.headers.get('content-security-policy') || '' }; };
const api = async (metodo, caminho, corpo, cabecalhos = {}) => {
  const r = await fetch(site.base + caminho, { method: metodo, headers: { ...(corpo ? { 'content-type': 'application/json' } : {}), ...cabecalhos }, body: corpo && JSON.stringify(corpo) });
  return { status: r.status, dados: await r.json().catch(() => null) };
};
before(async () => {
  ia = await iniciarIAFalsa();
  site = await iniciarSite({ ANTHROPIC_API_KEY: 'chave-anthropic', VISION_URL_ANTHROPIC: ia.url });
});
after(async () => { if (site) await site.parar(); if (ia) await ia.parar(); });

test('na primeira visita o site descobre sozinho se a chave da IA funciona', async () => {
  const situacao = async () => (await api('GET', '/api/vision/estado')).dados.iaSituacao;
  ia.estado.modo = 'chave_invalida';
  assert.equal(await situacao(), 'ligada', 'ainda não sabe, e não faz a visita esperar');
  for (let i = 0; i < 40 && (await situacao()) !== 'fora'; i++) await new Promise((r) => setTimeout(r, 100));
  assert.equal(await situacao(), 'fora');
  const pedidos = ia.estado.pedidos.length;
  await situacao(); await new Promise((r) => setTimeout(r, 300));
  assert.equal(ia.estado.pedidos.length, pedidos, 'não repete o teste a cada visita');
  ia.estado.modo = 'normal';
  const { dados } = await api('POST', '/api/vision/dono/testar-ia', {}, { origin: site.base, 'x-menureal-codigo': CODIGO_DONO });
  assert.equal(dados.teste.ok, true); assert.equal(await situacao(), 'ligada');
});

test('cadastro, login e catálogo da loja continuam funcionando', async () => {
  const c = await api('POST', '/api/cadastro', LOJA);
  assert.equal(c.status, 200); assert.equal(c.dados.slug, LOJA.slug); assert.ok(c.dados.codigo);
  const e = await api('POST', '/api/entrar', { email: LOJA.email, senha: LOJA.senha });
  assert.equal(e.status, 200); token = e.dados.token; assert.ok(token);
  const cat = await api('GET', '/api/cardapio?loja=' + LOJA.slug);
  assert.equal(cat.dados.padaria.nome, LOJA.nome);
  cat.dados.padaria.slogan = 'Novo texto';
  assert.equal((await api('PUT', '/api/cardapio?loja=' + LOJA.slug, cat.dados)).status, 401, 'sem login não grava');
  assert.equal((await api('PUT', '/api/cardapio?loja=' + LOJA.slug, cat.dados, { authorization: 'Bearer ' + token })).status, 200);
  assert.equal((await api('GET', '/api/cardapio?loja=' + LOJA.slug)).dados.padaria.slogan, 'Novo texto');
});

test('cada endereço abre o produto certo', async () => {
  const raiz = await pagina('/');
  assert.match(raiz.html, /Tire uma foto/); assert.match(raiz.csp, /script-src 'self'/);
  for (const c of ['/3d', '/criar', '/' + LOJA.slug]) {
    const p = await pagina(c);
    assert.equal(p.status, 200, c); assert.match(p.html, /src="app\.js/, c); assert.equal(p.csp, '', c + ': a política do Vision não vale para as lojas, que usam o visualizador 3D');
  }
  assert.match((await pagina('/' + LOJA.slug)).html, /<title>Móveis Teste/);
  assert.match((await pagina('/vision')).html, /Menu Real Vision/);
});

test('o dono volta a página inicial para o 3D, e o Vision continua no endereço dele', async () => {
  const dono = (d) => api('POST', '/api/vision/dono', d, { origin: site.base, 'x-menureal-codigo': CODIGO_DONO });
  assert.equal((await dono({ acao: 'pagina_inicial', pagina: '3d' })).status, 200);
  assert.match((await pagina('/')).html, /src="app\.js/);
  const vision = (await pagina('/vision')).html;
  assert.match(vision, /Tire uma foto/); assert.ok(vision.includes(`href="${site.base}/vision"`), 'o endereço principal acompanha a escolha');
  assert.equal((await dono({ acao: 'pagina_inicial', pagina: 'vision' })).status, 200);
  assert.match((await pagina('/')).html, /Tire uma foto/);
});

test('ninguém cria loja com endereço que o Vision usa', async () => {
  for (const slug of ['vision', '3d']) assert.equal((await api('POST', '/api/cadastro', { ...LOJA, slug, email: slug + '@teste.com' })).status, 400, slug);
});

test('a conta de um produto não abre o outro, e a rota pública das lojas não alcança as fotos do Vision', async () => {
  const ana = new Pessoa(site.base);
  await ana.post('contas', { nome: 'Ana', email: LOJA.email, senha: 'outra-senha-boa', empresa: 'Mercado A' });
  assert.equal((await api('POST', '/api/entrar', { email: LOJA.email, senha: 'outra-senha-boa' })).status, 401);
  assert.equal((await fetch(site.base + '/api/vision/eu', { headers: { authorization: 'Bearer ' + token } })).status, 401);
  const { id } = (await ana.pedir('POST', 'analises', envio(jpeg(800, 600), { modulo: 'stock' }))).dados;
  assert.equal((await ana.get('analises/' + id + '/foto')).status, 200);
  const empresa = (await ana.get('eu')).dados.empresa.id;
  for (const c of [`vision/${empresa}/x`, `imagens/../vision/${empresa}/x.jpg`, `modelos/..%2Fvision%2F${empresa}.glb`]) assert.ok([400, 404].includes((await fetch(site.base + '/api/arquivo/' + c)).status), c);
});

test('os elementos que o app.js das lojas procura no começo existem no HTML', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  for (const id of ['landing', 'landing-fim', 'rodape', 'rodape-vision', 'logo']) assert.ok(html.includes(`id="${id}"`), id);
});
