import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { CODIGO_DONO, Pessoa, iniciarSite } from './servidor.mjs';
import { iniciarIAFalsa } from './ia-falsa.mjs';
import { envio, jpeg } from './fotos.mjs';

let ia, site, ana, dono, empresa;
const H = { 'x-menureal-codigo': CODIGO_DONO };
const D = (d) => dono.post('dono', d, { cabecalhos: H });
before(async () => {
  ia = await iniciarIAFalsa();
  site = await iniciarSite({ OPENAI_API_KEY: 'chave-openai', VISION_URL_OPENAI: ia.url });
  ana = new Pessoa(site.base); dono = new Pessoa(site.base);
  await ana.post('contas', { nome: 'Ana', email: 'ana@a.com', senha: 'segredo-forte', empresa: 'Mercado A' });
  empresa = (await ana.get('eu')).dados.empresa.id;
});
after(async () => { if (site) await site.parar(); if (ia) await ia.parar(); });
const enviar = () => ana.pedir('POST', 'analises', envio(jpeg(), { modulo: 'stock' }));
const analisar = async () => { const e = await enviar(); return e.status === 201 ? ana.post('analises/' + e.dados.id + '/processar') : e; };

test('painel do dono exige o código', async () => {
  assert.equal((await dono.get('dono')).status, 401);
  assert.equal((await dono.get('dono', { cabecalhos: { 'x-menureal-codigo': 'chute' } })).status, 401);
  assert.equal((await dono.get('dono', { cabecalhos: H })).status, 200);
});

test('depois de 10 códigos errados, nem o certo passa até a espera acabar', async () => {
  const outro = { 'cf-connecting-ip': '203.0.113.7' };
  for (let i = 0; i < 10; i++) assert.equal((await dono.get('dono', { cabecalhos: { ...outro, 'x-menureal-codigo': 'chute' + i } })).status, 401);
  assert.equal((await dono.get('dono', { cabecalhos: { ...outro, ...H } })).status, 429);
  assert.equal((await dono.get('dono', { cabecalhos: H })).status, 200, 'quem está em outra rede não é afetado');
});

test('avaliação para no limite; apagar análise não devolve; análise extra libera', async () => {
  await D({ acao: 'limites', planos: { avaliacao: { analises: 2, usuarios: 2, regras: 1 } } });
  const um = await analisar(); assert.equal(um.status, 200);
  assert.equal((await analisar()).status, 200);
  const cheio = await analisar(); assert.equal(cheio.status, 402); assert.equal(cheio.dados.codigo, 'limite_atingido');
  await ana.apagar('analises/' + um.dados.analise.id);
  assert.equal((await analisar()).status, 402);
  await D({ acao: 'extra', empresa, extra: 1 });
  assert.equal((await analisar()).status, 200);
  assert.equal((await analisar()).status, 402);
  await ana.post('regras', { texto: 'Primeira regra' });
  assert.equal((await ana.post('regras', { texto: 'Segunda regra' })).dados.codigo, 'limite_regras');
});

test('pedido de plano não cobra nada: vira um pedido para o dono, que libera', async () => {
  const p = await ana.post('pedidos', { plano: 'inicial' });
  assert.equal(p.status, 201); assert.ok(!p.dados.url);
  assert.equal((await ana.post('pedidos', { plano: 'avaliacao' })).status, 400);
  const uso = (await ana.get('uso')).dados;
  assert.equal(uso.pedido.plano, 'inicial'); assert.equal(uso.uso.plano.id, 'avaliacao', 'pedir não muda o plano'); assert.equal(uso.pagamentoOnline, false);
  const antes = (await dono.get('dono', { cabecalhos: H })).dados;
  assert.equal(antes.pedidos[0].empresa, 'Mercado A');
  assert.equal((await D({ acao: 'plano', empresa, plano: 'inicial', dias: 30 })).status, 200);
  const depois = (await ana.get('uso')).dados;
  assert.equal(depois.uso.plano.id, 'inicial'); assert.equal(depois.pedido, null); assert.equal(depois.uso.analises.limite, 41, '40 do plano + 1 extra');
  // renovar antes de vencer soma os dias
  const r = (await D({ acao: 'plano', empresa, plano: 'inicial', dias: 30 })).dados;
  assert.ok(Date.parse(r.ate) - Date.now() > 59 * 864e5);
  assert.equal((await analisar()).status, 200);
});

test('empresa suspensa ou com plano vencido consulta o histórico, mas não analisa', async () => {
  await D({ acao: 'suspender', empresa });
  assert.equal((await analisar()).dados.codigo, 'conta_suspensa');
  assert.equal((await ana.get('analises')).status, 200);
  await D({ acao: 'reativar', empresa });
  assert.equal((await analisar()).status, 200);
});

test('teto diário da plataforma protege a conta de IA', async () => {
  await D({ acao: 'teto', teto: 1 });
  const r = await analisar();
  assert.equal(r.status, 503); assert.equal(r.dados.codigo, 'teto_diario');
  await D({ acao: 'teto', teto: 500 });
});

test('testar a IA: diz se funciona e, se não, o que fazer', async () => {
  const bom = (await dono.post('dono/testar-ia', {}, { cabecalhos: H })).dados.teste;
  assert.equal(bom.ok, true); assert.equal(bom.viu, true); assert.match(bom.modelo, /^gpt/);
  ia.estado.modo = 'chave_invalida';
  const ruim = (await dono.post('dono/testar-ia', {}, { cabecalhos: H })).dados.teste;
  assert.equal(ruim.ok, false); assert.equal(ruim.codigo, 'chave_invalida'); assert.match(ruim.resolver, /Cloudflare/);
  ia.estado.modo = 'normal';
  assert.equal((await ana.post('dono/testar-ia', {})).status, 401);
});

test('custo estimado aparece por mês e modelo', async () => {
  const { gasto } = (await dono.get('dono', { cabecalhos: H })).dados;
  assert.ok(gasto[0].custo > 0); assert.ok(gasto[0].entrada > 0);
});

test('webhook de pagamento não existe enquanto não houver provedor', async () => {
  assert.equal((await ana.post('pagamentos/kiwify', { plano: 'empresa' })).status, 404);
});
