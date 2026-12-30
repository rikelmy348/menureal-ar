import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { CODIGO_DONO, Pessoa, iniciarSite } from './servidor.mjs';
import { analiseDeExemplo, iniciarIAFalsa } from './ia-falsa.mjs';
import { envio, jpeg } from './fotos.mjs';

let ia, site, ana, rui, dono;
const H = { 'x-menureal-codigo': CODIGO_DONO };
before(async () => {
  ia = await iniciarIAFalsa();
  site = await iniciarSite({ OPENAI_API_KEY: 'chave-openai', ANTHROPIC_API_KEY: 'chave-anthropic', VISION_PROVEDOR: 'anthropic', VISION_URL_OPENAI: ia.url, VISION_URL_ANTHROPIC: ia.url });
  ana = new Pessoa(site.base); rui = new Pessoa(site.base); dono = new Pessoa(site.base);
  await ana.post('contas', { nome: 'Ana', email: 'ana@a.com', senha: 'segredo-forte', empresa: 'Mercado A', segmento: 'mercado' });
  await rui.post('contas', { nome: 'Rui', email: 'rui@b.com', senha: 'segredo-forte', empresa: 'Oficina B', segmento: 'veiculos' });
  for (const p of [ana, rui]) await dono.post('dono', { acao: 'plano', empresa: (await p.get('eu')).dados.empresa.id, plano: 'empresa', dias: 30 }, { cabecalhos: H });
});
after(async () => { if (site) await site.parar(); if (ia) await ia.parar(); });
beforeEach(() => { Object.assign(ia.estado, { modo: 'normal', pedidos: [], analise: analiseDeExemplo(), escolha: 'stock', atraso: 0, falhas: 0 }); });

const enviar = async (p, campos = {}) => (await p.pedir('POST', 'analises', envio(jpeg(1600, 1200), campos))).dados.id;
const analisar = async (p, campos) => { const id = await enviar(p, campos); return (await p.post('analises/' + id + '/processar')).dados.analise; };

test('automático: escolhe o módulo com a miniatura e analisa com a foto', async () => {
  const a = await analisar(ana, { modulo: 'auto', contexto: 'Corredor 3' });
  assert.equal(a.status, 'concluida'); assert.equal(a.modulo, 'stock'); assert.equal(a.moduloPedido, 'auto');
  const [escolha, analise] = ia.estado.pedidos;
  assert.equal(escolha.corpo.model, 'claude-haiku-5-5');
  assert.equal(analise.corpo.model, 'claude-sonnet-5-6');
  assert.equal(analise.cabecalhos['x-api-key'], 'chave-anthropic');
  assert.ok(!('temperature' in analise.corpo));
  assert.match(analise.corpo.messages[0].content.at(-1).text, /1600 × 1200/);
  assert.match(analise.corpo.messages[0].content.at(-1).text, /Corredor 3/);
  assert.match(analise.corpo.messages[0].content.at(-1).text, /Mercado ou mercearia/);
  assert.ok(!JSON.stringify(a).includes('chave-'));
});

test('módulo escolhido pela pessoa vai direto, sem a etapa de escolha', async () => {
  const a = await analisar(ana, { modulo: 'inspect' });
  assert.equal(ia.estado.pedidos.length, 1);
  assert.equal(a.modulo, 'inspect');
  assert.ok(a.resultado.bloco.campos.some((c) => c.chave === 'pontos_para_inspecao' && c.itens.length === 1));
});

test('uma empresa não enxerga nada da outra', async () => {
  const a = await analisar(ana, { modulo: 'stock' });
  const rel = (await ana.post('relatorios', { analise: a.id })).dados;
  assert.equal((await ana.get('analises/' + a.id + '/foto')).status, 200);
  for (const [m, c, d] of [['GET', 'analises/' + a.id], ['GET', 'analises/' + a.id + '/foto'], ['GET', 'analises/' + a.id + '/correcoes'], ['DELETE', 'analises/' + a.id], ['POST', 'analises/' + a.id + '/processar', {}],
    ['POST', 'analises/' + a.id + '/refazer', {}], ['POST', 'analises/' + a.id + '/correcoes', { acao: 'confirmar', item: 'o1' }], ['POST', 'relatorios', { analise: a.id }],
    ['GET', 'relatorios/' + rel.id], ['POST', 'relatorios/' + rel.id + '/link', { dias: 7 }], ['DELETE', 'relatorios/' + rel.id]]) {
    assert.equal((await rui.pedir(m, c, d)).status, 404, m + ' ' + c);
  }
  assert.ok(!(await rui.get('analises')).dados.analises.some((x) => x.id === a.id));
  assert.equal((await new Pessoa(site.base).get('analises/' + a.id + '/foto')).status, 401);
  assert.equal((await ana.get('analises/' + a.id)).status, 200, 'continua lá');
});

test('a rota pública de arquivos das lojas não abre fotos do Vision', async () => {
  const empresa = (await ana.get('eu')).dados.empresa.id;
  for (const c of [`vision/${empresa}/x`, `imagens/../vision/${empresa}/x.jpg`, `modelos/..%2Fvision%2F${empresa}%2Fx.glb`]) {
    const r = await fetch(site.base + '/api/arquivo/' + c); assert.ok([400, 404].includes(r.status), c + ' ' + r.status);
  }
});

test('OpenAI: pedido no formato certo e sem guardar a conversa', async () => {
  ia.estado.modo = 'so_anthropic_fora';           // cai para o segundo provedor
  const a = await analisar(ana, { modulo: 'stock' });
  assert.equal(a.status, 'concluida');
  const p = ia.estado.pedidos.find((x) => x.provedor === 'openai');
  assert.equal(p.cabecalhos.authorization, 'Bearer chave-openai');
  assert.equal(p.corpo.store, false);
  assert.equal(p.corpo.text.format.strict, true);
  assert.equal(p.corpo.input[0].content[0].detail, 'high');
  assert.match(p.corpo.input[0].content[0].image_url, /^data:image\/jpeg;base64,/);
  assert.match(a.modelo, /^gpt/);
});

test('falha passageira: tenta de novo e conclui; o dono vê no registro', async () => {
  ia.estado.modo = 'falha_uma_vez';
  const a = await analisar(ana, { modulo: 'stock' });
  assert.equal(a.status, 'concluida');
  const { erros } = (await dono.get('dono', { cabecalhos: H })).dados;
  assert.ok(erros.some((e) => /nova tentativa/.test(e.mensagem)));
});

test('falhas da IA: mensagem clara, sem detalhe interno, sem descontar do limite, e dá para repetir', async () => {
  const antes = (await ana.get('uso')).dados.uso.analises.usadas;
  const casos = { chave_invalida: 'chave_invalida', sem_permissao: 'sem_permissao', sem_saldo: 'sem_saldo', modelo_inexistente: 'modelo_inexistente', recusa: 'recusada', json_quebrado: 'resposta_invalida', cortada: 'resposta_invalida' };
  const ids = [];
  for (const _ of Object.keys(casos)) ids.push(await enviar(ana, { modulo: 'stock' }));
  let ultimo;
  for (const [modo, codigo] of Object.entries(casos)) {
    ia.estado.modo = modo;
    const a = (await ana.post('analises/' + ids.shift() + '/processar')).dados.analise;
    assert.equal(a.status, 'falhou', modo); assert.equal(a.erro.codigo, codigo, modo);
    assert.ok(!/x-api-key|credit|quota|model:|OpenAI|Anthropic/i.test(a.erro.mensagem), a.erro.mensagem);
    ultimo = a.id;
  }
  assert.equal((await ana.get('uso')).dados.uso.analises.usadas, antes);
  ia.estado.modo = 'normal';
  assert.equal((await ana.post('analises/' + ultimo + '/processar')).dados.analise.status, 'concluida');
  const { erros } = (await dono.get('dono', { cabecalhos: H })).dados;
  assert.ok(erros.some((e) => /credit balance/.test(e.mensagem)), 'o dono vê o motivo técnico');
});

test('chave recusada: o site avisa e para de receber fotos; volta quando a IA responde', async () => {
  const estado = async () => (await ana.get('estado')).dados;
  assert.equal((await estado()).ia, true);
  const id = await enviar(ana, { modulo: 'stock' });
  ia.estado.modo = 'chave_invalida';
  await ana.post('analises/' + id + '/processar');
  assert.deepEqual([(await estado()).ia, (await estado()).iaSituacao], [false, 'fora']);
  const recusa = await ana.pedir('POST', 'analises', envio(jpeg(1600, 1200), { modulo: 'stock' }));
  assert.equal(recusa.status, 503); assert.equal(recusa.dados.codigo, 'ia_fora');
  // o dono troca a chave e testa: na hora volta a aceitar
  ia.estado.modo = 'normal';
  assert.equal((await dono.post('dono/testar-ia', {}, { cabecalhos: H })).dados.teste.ok, true);
  assert.equal((await estado()).ia, true);
  assert.equal((await ana.post('analises/' + id + '/processar')).dados.analise.status, 'concluida');
  // falha passageira do provedor não desliga nada
  const outra = await enviar(ana, { modulo: 'stock' });
  ia.estado.modo = 'recusa';
  await ana.post('analises/' + outra + '/processar');
  assert.equal((await estado()).ia, true);
});

test('modelo que não conhece "effort" funciona mesmo assim', async () => {
  ia.estado.modo = 'sem_effort';
  assert.equal((await analisar(ana, { modulo: 'stock' })).status, 'concluida');
});

test('foto sem leitura: explica e não desconta', async () => {
  const antes = (await ana.get('uso')).dados.uso.analises.usadas;
  ia.estado.analise = { ...analiseDeExemplo(), foto: { analisavel: false, qualidade: 'ruim', problemas: ['muito escura'], dica: 'Acenda a luz e aproxime.' }, elementos: [], caracteristicas: [], observacoes: [], resumo: '' };
  const a = await analisar(ana, { modulo: 'stock' });
  assert.equal(a.status, 'sem_resultado'); assert.equal(a.resultado.foto.dica, 'Acenda a luz e aproxime.');
  assert.equal((await ana.get('uso')).dados.uso.analises.usadas, antes);
});

test('dois pedidos ao mesmo tempo processam uma vez só', async () => {
  ia.estado.atraso = 400;
  const id = await enviar(ana, { modulo: 'stock' });
  const r = await Promise.all([1, 2, 3].map(() => ana.post('analises/' + id + '/processar')));
  assert.equal(ia.estado.pedidos.length, 1);
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 202, 202]);
  assert.equal((await ana.get('analises/' + id)).dados.analise.status, 'concluida');
});

test('no máximo quatro análises ao mesmo tempo por empresa', async () => {
  const ids = await Promise.all([1, 2, 3, 4, 5, 6].map(() => enviar(ana, { modulo: 'stock' })));
  ia.estado.atraso = 1500;
  const r = await Promise.all(ids.map((id) => ana.post('analises/' + id + '/processar')));
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 200, 200, 200, 429, 429]);
  assert.equal(r.find((x) => x.status === 429).dados.codigo, 'muitas_juntas');
  assert.equal(ia.estado.pedidos.length, 4);
  // as que esperaram continuam guardadas e rodam depois
  ia.estado.atraso = 0;
  const sobra = ids[r.findIndex((x) => x.status === 429)];
  assert.equal((await ana.post('analises/' + sobra + '/processar')).dados.analise.status, 'concluida');
});

test('correções: confirmar, editar, remover, acrescentar, responder, desfazer e histórico', async () => {
  const a = await analisar(ana, { modulo: 'stock' });
  const c = (d) => ana.post('analises/' + a.id + '/correcoes', d);
  assert.equal(a.pendencias, 3);
  let r = (await c({ acao: 'confirmar', item: 'o1' })).dados;
  assert.equal(r.pendencias, 2); assert.equal(r.resultado.observacoes[0].estado, 'confirmado'); assert.equal(r.resultado.observacoes[0].por, 'Ana');
  r = (await c({ acao: 'editar', item: 'c2', dados: { valor: 'aço pintado' } })).dados;
  assert.equal(r.pendencias, 1); assert.equal(r.resultado.caracteristicas[1].valor, 'aço pintado'); assert.equal(r.resultado.caracteristicas[1].rotulo, 'Material');
  r = (await c({ acao: 'responder', item: 'p1', dados: { resposta: 'Não, faltou repor' } })).dados;
  assert.equal(r.pendencias, 0);
  r = (await c({ acao: 'adicionar', item: 'e', dados: { nome: 'Extintor' } })).dados;
  assert.equal(r.resultado.elementos.at(-1).id, 'e3'); assert.equal(r.resultado.elementos.at(-1).estado, 'adicionado');
  r = (await c({ acao: 'remover', item: 'e2' })).dados;
  assert.equal(r.resultado.elementos[1].estado, 'removido');
  r = (await c({ acao: 'desfazer', item: 'c2' })).dados;
  assert.equal(r.resultado.caracteristicas[1].valor, 'parece metal'); assert.equal(r.pendencias, 1);
  const bloco = r.resultado.bloco.campos;
  r = (await c({ acao: 'editar', item: bloco[0].id, dados: { valor: 'metade' } })).dados;
  assert.equal(r.resultado.bloco.campos[0].valor, 'metade');
  r = (await c({ acao: 'editar', item: bloco[2].id, dados: { itens: [{ item: 'Água', motivo: 'acabou' }, { item: '' }] } })).dados;
  assert.deepEqual(r.resultado.bloco.campos[2].itens, [{ item: 'Água', motivo: 'acabou' }]);
  assert.equal((await c({ acao: 'editar', item: 'c1', dados: { valor: '' } })).status, 400);
  assert.equal((await c({ acao: 'confirmar', item: 'o99' })).status, 404);
  assert.equal((await c({ acao: 'confirmar', item: '__proto__' })).status, 404);
  assert.equal((await c({ acao: 'editar', item: 'titulo', dados: { valor: 'Bebidas do corredor 3' } })).dados.resultado.titulo, 'Bebidas do corredor 3');
  const h = (await ana.get('analises/' + a.id + '/correcoes')).dados.correcoes;
  assert.equal(h.length, 9); assert.equal(h.at(-1).antes.estado, 'ia'); assert.equal(h[0].por, 'Ana');
});

test('regras da empresa entram só nas análises dela, no módulo certo, e só se ativas', async () => {
  await ana.post('regras', { texto: 'O vão da ponta é proposital.', modulo: 'stock' });
  await ana.post('regras', { texto: 'Regra só de ambientes.', modulo: 'space' });
  await ana.post('regras', { texto: 'Regra desligada depois.', modulo: 'todos' });
  const { regras } = (await ana.get('regras')).dados;
  await ana.patch('regras/' + regras.find((r) => /desligada/.test(r.texto)).id, { ativa: false });
  await analisar(ana, { modulo: 'stock' });
  const t = ia.estado.pedidos[0].corpo.messages[0].content.at(-1).text;
  assert.match(t, /vão da ponta/); assert.ok(!/só de ambientes/.test(t)); assert.ok(!/desligada/.test(t));
  ia.estado.pedidos = [];
  await analisar(rui, { modulo: 'stock' });
  assert.ok(!/vão da ponta/.test(ia.estado.pedidos[0].corpo.messages[0].content.at(-1).text));
  assert.equal((await rui.patch('regras/' + regras[0].id, { texto: 'Mexi na regra' })).status, 404);
  await ana.apagar('regras/' + regras[0].id);
});

test('refazer usa a mesma foto e o que a pessoa informou', async () => {
  const a = await analisar(ana, { modulo: 'stock', contexto: 'Loja do centro' });
  await ana.post('analises/' + a.id + '/correcoes', { acao: 'responder', item: 'p1', dados: { resposta: 'Sim, é proposital' } });
  const n = (await ana.post('analises/' + a.id + '/refazer', {})).dados;
  ia.estado.pedidos = [];
  const b = (await ana.post('analises/' + n.id + '/processar')).dados.analise;
  assert.equal(b.refeitaDe, a.id);
  assert.match(ia.estado.pedidos[0].corpo.messages[0].content.at(-1).text, /Sim, é proposital/);
  assert.equal((await ana.apagar('analises/' + a.id)).status, 200);
  assert.equal((await ana.get('analises/' + b.id + '/foto')).status, 200, 'a foto da nova análise é independente');
});

test('comparação manda as duas fotos e traz o que mudou', async () => {
  const antes = await analisar(ana, { modulo: 'stock' });
  ia.estado.pedidos = [];
  ia.estado.analise = { ...analiseDeExemplo(), comparacao: [{ mudanca: 'sumiu', titulo: 'Vão preenchido', detalhe: 'O espaço agora tem produto.', confianca: 'alta', caixa: { x1: 400, y1: 300, x2: 640, y2: 450 } }] };
  const a = await analisar(ana, { comparar: antes.id });
  assert.equal(a.comparadaCom.id, antes.id); assert.equal(a.modulo, 'stock');
  assert.equal(ia.estado.pedidos[0].corpo.messages[0].content.filter((c) => c.type === 'image').length, 2);
  assert.equal(a.resultado.comparacao[0].mudanca, 'sumiu');
  assert.equal((await rui.pedir('POST', 'analises', envio(jpeg(), { comparar: antes.id }))).status, 404);
});

test('relatório: retrato que não muda, link com prazo, encerrar o link', async () => {
  const a = await analisar(ana, { modulo: 'stock', contexto: 'anotação interna' });
  await ana.post('analises/' + a.id + '/correcoes', { acao: 'remover', item: 'e2' });
  const r = (await ana.post('relatorios', { analise: a.id, titulo: 'Visita de segunda', comentario: 'Tudo certo.' })).dados;
  await ana.post('analises/' + a.id + '/correcoes', { acao: 'editar', item: 'resumo', dados: { valor: 'Mudou depois' } });
  const v = (await ana.get('relatorios/' + r.id)).dados.relatorio;
  assert.notEqual(v.dados.resultado.resumo, 'Mudou depois');
  assert.ok(!v.dados.resultado.elementos.some((e) => e.id === 'e2'), 'item removido não entra');
  assert.equal(v.dados.resultado.perguntas.length, 0, 'pergunta sem resposta não entra');
  assert.equal(v.link, null);
  assert.equal((await ana.post('relatorios/' + r.id + '/link', { dias: 5 })).status, 400);
  const { link } = (await ana.post('relatorios/' + r.id + '/link', { dias: 7 })).dados;
  const token = link.url.split('/r/')[1];
  const publico = new Pessoa(site.base);
  const p = await publico.get('publico/' + token);
  assert.equal(p.status, 200); assert.equal(p.cabecalhos.get('x-robots-tag'), 'noindex, nofollow');
  assert.ok(!JSON.stringify(p.dados).includes('anotação interna'));
  assert.equal((await publico.get('publico/' + token + '/foto')).status, 200);
  assert.equal((await ana.get('relatorios/' + r.id)).dados.relatorio.link.aberturas, 1);
  await ana.apagar('relatorios/' + r.id + '/link');
  assert.equal((await publico.get('publico/' + token)).status, 404);
  assert.equal((await publico.get('publico/' + token + '/foto')).status, 404);
  const outro = (await ana.post('relatorios', { analise: a.id, pendentes: false })).dados;
  assert.equal(outro.numero, r.numero + 1);
  assert.ok((await ana.get('relatorios/' + outro.id)).dados.relatorio.dados.resultado.observacoes.every((o) => !o.confirmar || o.estado !== 'ia'));
});

test('histórico: filtros, busca e páginas', async () => {
  const p = new Pessoa(site.base);
  await p.post('contas', { nome: 'Lia', email: 'lia@c.com', senha: 'segredo-forte', empresa: 'Loja C' });
  for (let i = 0; i < 3; i++) { ia.estado.analise = { ...analiseDeExemplo(), titulo: ['Bebidas 100%', 'Limpeza', 'Padaria'][i] }; await analisar(p, { modulo: i ? 'stock' : 'space' }); }
  const l = async (q) => (await p.get('analises' + q)).dados;
  assert.equal((await l('')).analises.length, 3);
  assert.deepEqual((await l('?modulo=space')).analises.map((a) => a.titulo), ['Bebidas 100%']);
  assert.deepEqual((await l('?busca=' + encodeURIComponent('0%'))).analises.map((a) => a.titulo), ['Bebidas 100%']);
  const um = await l('?limite=2'); assert.equal(um.analises.length, 2); assert.ok(um.proxima);
  const dois = await l('?limite=2&antes=' + encodeURIComponent(um.proxima)); assert.deepEqual(dois.analises.map((a) => a.titulo), ['Bebidas 100%']); assert.equal(dois.proxima, '');
  assert.equal((await l('?status=pendentes')).analises.length, 3);
  const painel = (await p.get('painel')).dados;
  assert.equal(painel.total, 3); assert.equal(painel.recentes.length, 3);
});

test('exportar traz os dados da empresa; apagar leva tudo, inclusive as fotos', async () => {
  const p = new Pessoa(site.base);
  await p.post('contas', { nome: 'Teo', email: 'teo@d.com', senha: 'segredo-forte', empresa: 'Loja D' });
  const a = await analisar(p, { modulo: 'product' });
  const rel = (await p.post('relatorios', { analise: a.id })).dados;
  const token = (await p.post('relatorios/' + rel.id + '/link', { dias: 7 })).dados.link.url.split('/r/')[1];
  const x = await p.get('empresa/exportar');
  assert.equal(x.dados.analises.length, 1); assert.equal(x.dados.relatorios.length, 1); assert.match(x.cabecalhos.get('content-disposition'), /attachment/);
  assert.equal((await p.apagar('empresa', { nome: 'Loja D', senha: 'errada-errada' })).status, 403);
  assert.equal((await p.apagar('empresa', { nome: 'Outra', senha: 'segredo-forte' })).status, 400);
  assert.equal((await p.apagar('empresa', { nome: 'Loja D', senha: 'segredo-forte' })).status, 200);
  assert.equal((await new Pessoa(site.base).get('publico/' + token)).status, 404);
  assert.equal((await p.get('eu')).dados.empresa, null);
  assert.equal((await p.apagar('eu', { senha: 'segredo-forte' })).status, 200);
  assert.equal((await p.post('entrar', { email: 'teo@d.com', senha: 'segredo-forte' })).status, 401);
});
