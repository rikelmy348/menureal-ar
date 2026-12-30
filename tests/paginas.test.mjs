/* Páginas de produto com o site de verdade no ar (banco e arquivos locais) e uma IA simulada. */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { CODIGO_DONO, Loja, iniciarSite, jpeg } from './apoio/servidor.mjs';
import { iniciarIAFalsa, leituraDeExemplo } from './apoio/ia-falsa.mjs';

let site, ia, a, b;
before(async () => {
  ia = await iniciarIAFalsa();
  site = await iniciarSite({ ANTHROPIC_API_KEY: 'chave-secreta-de-teste', OPENAI_API_KEY: 'outra-chave-secreta', IA_URL_ANTHROPIC: ia.url, IA_URL_OPENAI: ia.url });
  a = await Loja.criar(site.base, 'loja-aa'); b = await Loja.criar(site.base, 'loja-bb');
}, { timeout: 90_000 });
after(async () => { await site?.parar(); await ia?.parar(); });

/** Cria um produto com foto, ponto e página no ar. */
async function noAr(loja, nome = 'Mesa Redonda', extra = {}) {
  const c = (await loja.post('experiencias', { novo: { nome, preco: 990, categoria: 'Mesas' } })).dados;
  const f = (await loja.foto(c.codigo)).dados, conteudo = { ...c.conteudo, fotos: [{ ...f, cor: '#E9E5DD', lisa: true }], pontos: [{ foto: f.id, x: 0.4, y: 0.5, titulo: 'Tampo', texto: 'Liso.', categoria: 'material' }], ...extra };
  const s = await loja.put('experiencias/' + c.codigo, { versao: c.versao, base: c.base, conteudo }); assert.equal(s.status, 200, s.texto);
  const p = await loja.post(`experiencias/${c.codigo}/publicar`, { versao: s.dados.versao }); assert.equal(p.status, 200, p.texto);
  return { codigo: c.codigo, produto: c.produto, versao: s.dados.versao, conteudo: s.dados.conteudo, base: s.dados.base, foto: f };
}
const ver = (codigo, q = '') => fetch(`${site.base}/p/${codigo}${q}`);
const catalogo = async (loja) => (await (await fetch(`${site.base}/api/cardapio?loja=${loja.slug}`)).json());

test('do cadastro até a página no ar', async () => {
  const c = (await a.post('experiencias', { novo: { nome: 'Cadeira Ripa', preco: 450, categoria: 'Cadeiras', descricao: 'Cadeira com encosto ripado.', medidas: { largura: 45, profundidade: 50, altura: 82 } } }));
  assert.equal(c.status, 201, c.texto); assert.match(c.dados.codigo, /^cadeira-ripa-[a-z0-9]{4}$/);
  const { codigo } = c.dados;
  assert.equal((await ver(codigo)).status, 410);                                                     // rascunho não aparece
  assert.ok(!(await catalogo(a)).produtos.some((p) => p.id === c.dados.produto));                     // nem na vitrine
  const semFoto = await a.post(`experiencias/${codigo}/publicar`, { versao: 1 }); assert.equal(semFoto.status, 422); assert.match(semFoto.dados.erro, /foto/);
  const f = await a.foto(codigo, { exif: true }); assert.equal(f.status, 201, f.texto); assert.equal(f.dados.l, 1600);
  const arq = await fetch(site.base + '/' + f.dados.g); assert.equal(arq.status, 200); assert.ok(!Buffer.from(await arq.arrayBuffer()).includes('GPS-LATITUDE'));
  const s = await a.put('experiencias/' + codigo, { versao: 1, base: { ...c.dados.base, preco: 480 }, conteudo: { ...c.dados.conteudo, fotos: [{ ...f.dados, cor: '#DDE3E7', lisa: true }], pontos: [{ foto: f.dados.id, x: 0.5, y: 0.3, titulo: 'Encosto ripado', texto: 'Ripas verticais.' }, { foto: f.dados.id, x: 0.2, y: 0.8, titulo: 'Segredo', situacao: 'oculto' }] } });
  assert.equal(s.status, 200, s.texto); assert.equal(s.dados.versao, 2);
  assert.equal((await a.post(`experiencias/${codigo}/publicar`, { versao: 2 })).status, 200);
  const r = await ver(codigo), h = await r.text();
  assert.equal(r.status, 200); assert.match(h, /Cadeira Ripa/); assert.match(h, /R\$ 480,00/); assert.match(h, /Encosto ripado/); assert.ok(!h.includes('Segredo')); assert.match(h, /45 cm/);
  assert.match(h, /og:title" content="Cadeira Ripa/); assert.match(r.headers.get('content-security-policy'), /script-src 'self'/);
  const p = (await catalogo(a)).produtos.find((x) => x.id === c.dados.produto); assert.equal(p.pagina, codigo); assert.equal(p.preco, 480); assert.equal(p.foto, f.dados.m); assert.equal(p.dim.altura, 82);
});
test('uma loja não lê, altera, publica nem apaga a página de outra', async () => {
  const { codigo, produto, versao } = await noAr(a, 'Mesa da A');
  for (const r of [await b.get('experiencias/' + codigo), await b.put('experiencias/' + codigo, { versao, base: {}, conteudo: {} }), await b.post(`experiencias/${codigo}/publicar`, { versao }), await b.post(`experiencias/${codigo}/analisar`), await b.foto(codigo), await b.get(`experiencias/${codigo}/numeros`), await b.apagar('experiencias?produto=' + produto), await b.post('experiencias', { produto }), await b.post('experiencias', { produto, acao: 'desativar' })]) assert.equal(r.status, 404, r.texto);
  assert.equal((await b.get('experiencias/' + codigo, { loja: a.slug })).status, 401);                // token da B na loja A
  assert.equal((await a.get('experiencias', { token: '' })).status, 401); assert.equal((await a.get('experiencias', { token: 'falso.token' })).status, 401);
  assert.equal((await ver(codigo)).status, 200);
  assert.ok(!(await b.get('experiencias')).dados.produtos.some((p) => p.id === produto));
});
test('foto de outra loja ou de outro site não entra', async () => {
  const { foto } = await noAr(a, 'Banco A'), m = await noAr(b, 'Banco B');
  const s = await b.put('experiencias/' + m.codigo, { versao: m.versao, base: m.base, conteudo: { ...m.conteudo, fotos: [foto, { ...m.foto, g: 'https://mau.com/x.webp', m: '', p: '' }] } });
  assert.equal(s.dados.conteudo.fotos.length, 0);
});
test('dois aparelhos: o segundo não apaga o que o primeiro salvou', async () => {
  const m = await noAr(a, 'Mesa Dois');
  assert.equal((await a.put('experiencias/' + m.codigo, { versao: m.versao, base: m.base, conteudo: m.conteudo })).status, 200);
  const r = await a.put('experiencias/' + m.codigo, { versao: m.versao, base: m.base, conteudo: m.conteudo }); assert.equal(r.status, 409); assert.equal(r.dados.codigo, 'versao_antiga');
  assert.equal((await a.post(`experiencias/${m.codigo}/publicar`, { versao: m.versao })).status, 409);
});
test('o rascunho só chega ao cliente depois de publicar; preço e estoque são sempre os da vitrine', async () => {
  const m = await noAr(a, 'Estante Alta');
  const s = await a.put('experiencias/' + m.codigo, { versao: m.versao, base: { ...m.base, nome: 'Estante Nova', preco: 1200 }, conteudo: { ...m.conteudo, descricao: 'Texto ainda em rascunho.' } });
  let h = await (await ver(m.codigo)).text(); assert.ok(!/Estante Nova|em rascunho|1\.200/.test(h));
  assert.equal((await a.get('experiencias')).dados.produtos.find((p) => p.id === m.produto).pagina.pendente, true);
  await a.post(`experiencias/${m.codigo}/publicar`, { versao: s.dados.versao });
  h = await (await ver(m.codigo)).text(); assert.match(h, /Estante Nova/); assert.match(h, /1\.200,00/);
  // mudança pelo painel antigo (catálogo inteiro)
  const c = (await a.get('cardapio')).dados; c.produtos.find((p) => p.id === m.produto).preco = 1100;
  assert.equal((await a.put('cardapio', c)).status, 200);
  assert.match(await (await ver(m.codigo)).text(), /1\.100,00/);
  await a.post('experiencias', { produto: m.produto, acao: 'esgotado' });
  h = await (await ver(m.codigo)).text(); assert.match(h, /Esgotado/); assert.ok(!/data-ev="comprar"/.test(h));
});
test('desativar tira da vitrine e do ar; ativar volta', async () => {
  const m = await noAr(a, 'Luminária');
  assert.equal((await a.post('experiencias', { produto: m.produto, acao: 'desativar' })).status, 200);
  const r = await ver(m.codigo); assert.equal(r.status, 410); assert.match(await r.text(), /não está disponível/);
  assert.ok(!(await catalogo(a)).produtos.some((p) => p.id === m.produto));
  await a.post('experiencias', { produto: m.produto, acao: 'ativar' }); assert.equal((await ver(m.codigo)).status, 200);
});
test('apagar o produto apaga a página e as fotos', async () => {
  const m = await noAr(a, 'Vaso');
  assert.equal((await a.apagar('experiencias?produto=' + m.produto)).status, 200);
  assert.equal((await ver(m.codigo)).status, 404); await new Promise((r) => setTimeout(r, 400));
  assert.equal((await fetch(site.base + '/' + m.foto.g)).status, 404);
  assert.equal((await a.apagar('experiencias?produto=' + m.produto)).status, 404);
});
test('painel antigo aberto há tempo não apaga produto criado no painel novo', async () => {
  const velho = (await a.get('cardapio')).dados;                                 // a aba antiga carregou aqui
  const m = await noAr(a, 'Criado Depois');
  assert.equal((await a.put('cardapio', velho)).status, 200);
  assert.equal((await ver(m.codigo)).status, 200);
  const novo = (await a.get('cardapio')).dados; assert.ok(novo.produtos.some((p) => p.id === m.produto));
  novo.produtos = novo.produtos.filter((p) => p.id !== m.produto);               // agora sim, a loja excluiu
  assert.equal((await a.put('cardapio', novo)).status, 200); assert.equal((await ver(m.codigo)).status, 404);
});
test('produto que já existia ganha página com os dados dele', async () => {
  const c = (await a.get('cardapio')).dados;
  c.produtos.push({ id: 'poltrona-x', nome: 'Poltrona X', categoria: 'Poltronas', preco: 800, descricao: 'Poltrona giratória.', dim: { largura: 80, profundidade: 78, altura: 95 }, modelo: 'assets/moveis/poltrona.glb', ingredientes: 'Linho', acabamentos: 'Cinza e bege', tamanhos: [], adicionais: [] });
  await a.put('cardapio', c);
  const r = (await a.post('experiencias', { produto: 'poltrona-x' })).dados;
  assert.deepEqual(r.conteudo.medidas, { largura: 80, profundidade: 78, altura: 95 }); assert.equal(r.conteudo.descricao, 'Poltrona giratória.'); assert.equal(r.conteudo.materiais[0].valor, 'Linho'); assert.match(r.base.modelo, /poltrona\.glb/);
  assert.equal((await a.post('experiencias', { produto: 'poltrona-x' })).dados.codigo, r.codigo);     // tocar de novo não duplica
});
test('fotos: tipo, tamanho e formato conferidos pelos bytes', async () => {
  const c = (await a.post('experiencias', { novo: { nome: 'Teste Foto' } })).dados, enviar = (g) => { const f = new FormData(); f.append('g', new Blob([g])); f.append('m', new Blob([jpeg(900, 700)])); f.append('p', new Blob([jpeg(300, 200)])); return a.post(`experiencias/${c.codigo}/fotos`, f); };
  assert.equal((await enviar(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'))).status, 415);
  assert.equal((await enviar(jpeg(5000, 4000))).status, 400); assert.equal((await enviar(jpeg(120, 90))).status, 400);
  assert.equal((await a.post(`experiencias/${c.codigo}/fotos`, new FormData())).status, 400);
});
test('endereços errados e código malformado não quebram o site', async () => {
  assert.equal((await ver('nao-existe-ab12')).status, 404); assert.equal((await ver('..%2f..%2fapi')).status, 404); assert.equal((await ver('%E0%A4%A')).status, 404); assert.equal((await ver("x'--")).status, 404);
  assert.equal((await ver('demo-tenis')).status, 200); assert.equal((await fetch(site.base + '/painel')).status, 200);
  assert.equal((await fetch(site.base + '/%E0%A4%A')).status, 200);
});

// --- IA ---------------------------------------------------------------------
test('a IA lê as fotos e devolve sugestões; nada vai ao ar sozinho', async () => {
  const c = (await a.post('experiencias', { novo: { nome: 'Cadeira IA', specs: [{ nome: 'Peso', valor: '7 kg' }] } })).dados, f = (await a.foto(c.codigo)).dados;
  const s = (await a.put('experiencias/' + c.codigo, { versao: 1, base: c.base, conteudo: { ...c.conteudo, fotos: [f] } })).dados;
  ia.estado.pedidos.length = 0;
  const r = await a.post(`experiencias/${c.codigo}/analisar`, { pistas: 'Madeira tauari' }); assert.equal(r.status, 200, r.texto);
  assert.equal(r.dados.leitura.pontos.length, 3); assert.equal(r.dados.leitura.pontos[0].foto, f.id); assert.equal(r.dados.ia.usados, 1);
  const q = ia.estado.pedidos[0], txt = JSON.stringify(q.corpo); assert.match(txt, /Madeira tauari/); assert.match(txt, /7 kg/);
  assert.ok(!r.texto.includes('chave-secreta')); assert.ok(!r.texto.includes('150 kg'));
  const e = (await a.get('experiencias/' + c.codigo)).dados; assert.equal(e.leitura.id, r.dados.leitura.id); assert.equal(e.conteudo.pontos.length, 0);   // fica guardada até a loja trazer
  const comSug = { ...s.conteudo, pontos: r.dados.leitura.pontos.map((p, i) => ({ ...p, situacao: i ? 'sugestao' : 'publicado' })) };
  const s2 = (await a.put('experiencias/' + c.codigo, { versao: s.versao, base: s.base, conteudo: comSug })).dados; await a.post(`experiencias/${c.codigo}/publicar`, { versao: s2.versao });
  const h = await (await ver(c.codigo)).text(); assert.match(h, /Encosto ripado/); assert.ok(!/Pés inclinados/.test(h));
});
test('a IA troca de provedor quando um falha e avisa quando os dois caem', async () => {
  const m = await noAr(b, 'Sofá B'), pedir = () => b.post(`experiencias/${m.codigo}/analisar`);
  ia.estado.pedidos.length = 0; ia.estado.modo = 'so_openai_fora';
  const r = await pedir(); assert.equal(r.status, 200, r.texto); assert.ok(ia.estado.pedidos.some((p) => p.provedor === 'openai') && ia.estado.pedidos.at(-1).provedor === 'anthropic');
  ia.estado.modo = 'recusa'; assert.equal((await pedir()).dados.codigo, 'ia_recusada');
  ia.estado.modo = 'chave_invalida'; const f = await pedir(); assert.equal(f.dados.codigo, 'ia_chave_invalida'); assert.equal(f.status, 503); assert.ok(!f.texto.includes('x-api-key'));
  assert.equal((await b.get('experiencias')).dados.ia.situacao, 'fora');
  assert.equal((await b.get('experiencias')).dados.ia.usados, 1);                                    // falha não gasta a cota
  ia.estado.modo = 'normal'; assert.equal((await pedir()).status, 200); assert.equal((await b.get('experiencias')).dados.ia.situacao, 'ligada');
}, { timeout: 60_000 });
test('texto de um ponto e descrição do produto', async () => {
  const m = await noAr(b, 'Aparador'), f = new FormData(); f.append('foto', m.foto.id); f.append('anotacao', 'costura reforçada'); f.append('recorte', new Blob([jpeg(600, 600)]));
  const r = await b.post(`experiencias/${m.codigo}/descrever`, f); assert.equal(r.status, 200, r.texto); assert.equal(r.dados.titulo, 'Costura dupla'); assert.equal(r.dados.categoria, 'acabamento');
  assert.match(JSON.stringify(ia.estado.pedidos.at(-1).corpo), /costura reforçada/);
  const g = new FormData(); g.append('alvo', 'produto'); const d = await b.post(`experiencias/${m.codigo}/descrever`, g); assert.equal(d.dados.descricao, 'Cadeira com encosto ripado.');
  assert.equal((await b.post(`experiencias/${m.codigo}/descrever`, new FormData())).status, 400);
});
test('limite de leituras do teste grátis', async () => {
  const c = await Loja.criar(site.base, 'loja-cc'), m = await noAr(c, 'Item');
  const dono = (caminho, corpo) => fetch(site.base + '/api/' + caminho, { method: corpo ? 'POST' : 'GET', headers: { 'x-menureal-codigo': CODIGO_DONO, 'content-type': 'application/json' }, body: corpo && JSON.stringify(corpo) });
  let ultimo; for (let i = 0; i < 13; i++) ultimo = await c.post(`experiencias/${m.codigo}/analisar`);
  assert.equal(ultimo.status, 429);                                                                  // 12 por hora
  assert.equal((await c.get('experiencias')).dados.ia.usados, 12); assert.equal((await c.get('experiencias')).dados.ia.limite, 15);
  assert.equal((await dono('experiencias/ia')).status, 200); assert.equal((await (await dono('experiencias/ia', {})).json()).teste.ok, true);
  assert.equal((await fetch(site.base + '/api/experiencias/ia')).status, 401);
}, { timeout: 60_000 });

// --- números ----------------------------------------------------------------
test('contagem: só de página no ar, na loja certa', async () => {
  const m = await noAr(a, 'Contado'), ponto = m.conteudo.pontos[0].id, ev = (d) => fetch(site.base + '/api/evento', { method: 'POST', body: JSON.stringify(d) });
  for (const d of [{ tipo: 'exp', chave: m.codigo }, { tipo: 'exp', chave: m.codigo, loja: b.slug }, { tipo: 'ponto', chave: m.codigo + '_' + ponto }, { tipo: 'ponto', chave: m.codigo + '_inventado' }, { tipo: 'comprar', chave: m.codigo }, { tipo: 'exp', chave: 'nao-existe-ab12' }]) assert.equal((await ev(d)).status, 204);
  const n = (await a.get(`experiencias/${m.codigo}/numeros`)).dados; assert.equal(n.visitas, 2); assert.deepEqual(n.pontos, { [ponto]: 1 }); assert.equal(n.comprar, 1);
  assert.ok(!(await b.get('evento')).dados.linhas.some((l) => l.chave.startsWith('contado')));
  assert.equal((await a.get('experiencias')).dados.produtos.find((p) => p.id === m.produto).pagina.visitas, 2);
});
test('loja excluída leva as páginas junto', async () => {
  const c = await Loja.criar(site.base, 'loja-dd'), m = await noAr(c, 'Some Junto');
  const r = await fetch(site.base + '/api/contas', { method: 'POST', headers: { 'x-menureal-codigo': CODIGO_DONO, 'content-type': 'application/json' }, body: JSON.stringify({ acao: 'excluir', slug: 'loja-dd', confirmacao: 'loja-dd' }) });
  assert.equal(r.status, 200, await r.clone().text()); assert.equal((await ver(m.codigo)).status, 404); assert.equal((await fetch(site.base + '/' + m.foto.g)).status, 404);
});
