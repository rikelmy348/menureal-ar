/* =========================================================================
   MenuReal: experiências interativas no banco (tabela experiencias)
   A loja vem sempre do login. Toda consulta que altera algo leva a loja junto
   com o código, então uma loja nunca alcança a página de outra.
   ========================================================================= */
import { limparVisual, limparPedido, situacaoLoja, limiteProdutos, mesBrasil, diaBrasil } from '../lib/banco.mjs';
import { LADOS, arquivoDaLoja, limparConteudo, medidasCompletas, medidasInformadas, montarParaCliente, versaoPublica } from '../../public/assets/exp/conteudo.mjs';
import { erro, agora } from './http.mjs';

const ler = (t, padrao) => { try { return JSON.parse(t) || padrao; } catch { return padrao; } };
const texto = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
export const CODIGO_OK = /^[a-z0-9](?:[a-z0-9-]{2,58}[a-z0-9])$/;

// ---------------------------------------------------------------------------
// Dados do produto que também existem na vitrine: nome, preço, estoque e 3D
// ---------------------------------------------------------------------------
const reais = (v, max) => Math.min(max, Math.max(0, Math.round((Number(v) || 0) * 100) / 100));
function modeloDaLoja(u, loja) {
  u = String(u || '').slice(0, 300);
  if (!u) return '';
  return new RegExp('^api/arquivo/modelos/' + loja.replace(/[^a-z0-9_-]/g, '') + '/[\\w.-]+\\.glb$').test(u) || /^assets\/(?:moveis|demo)\/[\w.-]+\.glb$/.test(u) ? u : '';
}
export function limparBase(b, loja) {
  b = b && typeof b === 'object' ? b : {};
  const preco = reais(b.preco, 99999999), de = reais(b.precoDe, 99999999);
  return { nome: texto(b.nome, 60).replace(/\s+/g, ' '), categoria: texto(b.categoria, 40), preco, precoDe: de > preco ? de : 0, esgotado: b.esgotado === true, modelo: modeloDaLoja(b.modelo, loja) };
}
function baseDaLinha(p) {
  const o = ler(p.opcoes, {});
  return { nome: p.nome, categoria: p.categoria, preco: p.preco, precoDe: Number(o.precoDe) || 0, esgotado: o.esgotado === true, modelo: p.modelo || '' };
}
/** Tamanhos ou versões cadastrados na vitrine, com o preço de cada um. */
const opcoesDeTamanho = (p) => ler(p.tamanhos, []).filter((t) => t && t.nome).slice(0, 8).map((t) => ({ nome: texto(t.nome, 30), preco: reais(t.preco, 99999999) }));
const medidasDaLinha = (p) => { const d = { largura: p.largura_cm, profundidade: p.profundidade_cm, altura: p.altura_cm }; return medidasInformadas(d) ? d : null; };
const iguais = (a, b) => LADOS.every((k) => a[k] === b[k]);
/** Guarda só o que mudou em relação à vitrine: se o preço mudar no painel antigo, a página acompanha. */
function diferenca(novo, atual) {
  const r = {};
  for (const k of Object.keys(novo)) if (JSON.stringify(novo[k]) !== JSON.stringify(atual[k])) r[k] = novo[k];
  return r;
}

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------
export async function lojaPorSlug(env, slug) {
  const l = await env.DB.prepare('SELECT slug, nome, tipo, whatsapp, categorias, visual, pedido, plano, plano_tipo, teste_ate FROM lojas WHERE slug = ?').bind(slug).first();
  if (!l) return null;
  return { slug: l.slug, nome: l.nome, tipo: l.tipo, whatsapp: l.whatsapp, categorias: ler(l.categorias, []), visual: limparVisual(ler(l.visual, {}), l.slug), pedido: limparPedido(ler(l.pedido, {})),
    situacao: situacaoLoja(l), planoTipo: l.plano_tipo || '' };
}
/** Tudo que a loja vende, com a situação da página de cada produto. */
export async function listar(env, slug) {
  const desde = diaBrasil(Date.now() - 29 * 864e5);
  const [{ results: produtos }, { results: exps }, { results: visitas }] = await env.DB.batch([
    env.DB.prepare('SELECT * FROM produtos WHERE loja = ? ORDER BY posicao').bind(slug),
    env.DB.prepare('SELECT codigo, produto, situacao, rascunho, base, versao, versao_no_ar, atualizada_em, publicada_em FROM experiencias WHERE loja = ?').bind(slug),
    env.DB.prepare("SELECT chave, sum(n) AS n FROM eventos WHERE loja = ? AND tipo = 'exp' AND dia >= ? GROUP BY chave").bind(slug, desde)
  ]);
  const de = new Map(exps.map((e) => [e.produto, e])), vis = new Map(visitas.map((v) => [v.chave, v.n]));
  return produtos.map((p) => {
    const o = ler(p.opcoes, {}), e = de.get(p.id), base = { ...baseDaLinha(p), ...(e ? ler(e.base, {}) : {}) }, r = e ? ler(e.rascunho, {}) : null;
    const f = r && r.fotos && r.fotos[0];
    return {
      id: p.id, nome: base.nome, categoria: base.categoria, preco: base.preco, precoDe: base.precoDe, esgotado: base.esgotado, oculto: o.oculto === true, modelo: Boolean(base.modelo),
      foto: f ? f.p || f.m : arquivoDaLoja(o.foto, slug) || (Array.isArray(o.galeria) && o.galeria[0] ? arquivoDaLoja(o.galeria[0].url, slug) : ''), cor: f ? f.cor : '',
      pagina: e ? { codigo: e.codigo, situacao: e.situacao, pendente: e.situacao === 'publicada' && e.versao !== e.versao_no_ar, fotos: (r.fotos || []).length,
        pontos: (r.pontos || []).filter((x) => x.situacao === 'publicado').length, sugestoes: (r.pontos || []).filter((x) => x.situacao === 'sugestao').length,
        atualizadaEm: e.atualizada_em, publicadaEm: e.publicada_em, visitas: vis.get(e.codigo) || 0 } : null
    };
  });
}
/** Uma experiência com o produto dela. Sem `loja`, é leitura pública (quem chama decide o que mostrar). */
export async function buscar(env, codigo, loja = null) {
  if (!CODIGO_OK.test(codigo || '')) return null;
  const e = await (loja ? env.DB.prepare('SELECT * FROM experiencias WHERE codigo = ? AND loja = ?').bind(codigo, loja) : env.DB.prepare('SELECT * FROM experiencias WHERE codigo = ?').bind(codigo)).first();
  if (!e) return null;
  const p = await env.DB.prepare('SELECT * FROM produtos WHERE loja = ? AND id = ?').bind(e.loja, e.produto).first();
  return p ? { linha: e, produto: p } : null;
}
/** Para o editor do painel. */
export function paraEditar({ linha: e, produto: p }) {
  const o = ler(p.opcoes, {}), noAr = baseDaLinha(p), conteudo = limparConteudo(ler(e.rascunho, {}), (u) => arquivoDaLoja(u, e.loja));
  const pub = ler(e.publicado, null), daVitrine = medidasDaLinha(p);
  // as medidas mudaram no cadastro da vitrine depois da última publicação: valem as mais novas
  if (daVitrine && pub && pub.medidas && medidasCompletas(pub.medidas) && iguais(pub.medidas, conteudo.medidas) && !iguais(daVitrine, pub.medidas)) conteudo.medidas = daVitrine;
  return {
    codigo: e.codigo, produto: p.id, situacao: e.situacao, versao: e.versao, pendente: e.versao !== e.versao_no_ar, publicadaEm: e.publicada_em, atualizadaEm: e.atualizada_em,
    base: { ...noAr, ...ler(e.base, {}) }, conteudo, leitura: ler(e.leitura, null), oculto: o.oculto === true, tamanhos: opcoesDeTamanho(p),
    fotosDaVitrine: [o.foto, ...(Array.isArray(o.galeria) ? o.galeria.map((g) => g && g.url) : [])].map((u) => arquivoDaLoja(u, e.loja)).filter(Boolean).slice(0, 12)
  };
}
/** Para a página do cliente: a versão publicada, com nome, preço e estoque sempre atuais. */
export function paraCliente({ linha: e, produto: p }, loja, { previa = false } = {}) {
  const base = previa ? { ...baseDaLinha(p), ...ler(e.base, {}) } : baseDaLinha(p);
  const c = previa ? versaoPublica(limparConteudo(ler(e.rascunho, {}), (u) => arquivoDaLoja(u, e.loja))) : ler(e.publicado, null);
  if (!c) return null;
  const daVitrine = medidasDaLinha(p);
  if (!previa && daVitrine && c.medidas && medidasCompletas(c.medidas)) c.medidas = daVitrine;
  return montarParaCliente(c, base, loja, { codigo: e.codigo, id: p.id, tamanhos: opcoesDeTamanho(p) });
}
export function estaNoAr({ linha: e, produto: p }, loja) {
  return e.situacao === 'publicada' && Boolean(e.publicado) && ler(p.opcoes, {}).oculto !== true && !['vencido', 'bloqueado'].includes(loja.situacao);
}

// ---------------------------------------------------------------------------
// Gravação
// ---------------------------------------------------------------------------
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const apelido = (s, max = 40) => semAcento(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/, '') || 'produto';
const sorteio = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');

export async function criar(env, loja, { produto, novo }) {
  let p;
  if (produto) {
    p = await env.DB.prepare('SELECT * FROM produtos WHERE loja = ? AND id = ?').bind(loja.slug, String(produto).slice(0, 80)).first();
    if (!p) throw erro(404, 'produto_nao_encontrado', 'Este produto não existe mais.');
    const ja = await env.DB.prepare('SELECT codigo FROM experiencias WHERE loja = ? AND produto = ?').bind(loja.slug, p.id).first();
    if (ja) return ja.codigo;
  } else {
    const b = limparBase(novo, loja.slug);
    if (!b.nome) throw erro(400, 'sem_nome', 'Escreva o nome do produto.', { campo: 'nome' });
    const n = await env.DB.prepare('SELECT count(*) AS n, max(posicao) AS ultima FROM produtos WHERE loja = ?').bind(loja.slug).first();
    const max = limiteProdutos(loja.situacao, loja.planoTipo);
    if (n.n >= max) throw erro(403, 'limite_produtos', 'Seu plano permite até ' + max + ' produtos. Remova algum para criar outro.');
    const id = apelido(b.nome, 50) + '-' + sorteio(4), categoria = b.categoria;
    // nasce escondido da vitrine: aparece quando a página for publicada
    await env.DB.prepare(`INSERT INTO produtos (loja, id, posicao, nome, categoria, preco, descricao, largura_cm, profundidade_cm, altura_cm, modelo, ilustrativo, opcoes) VALUES (?,?,?,?,?,?,?,5,5,5,?,0,?)`)
      .bind(loja.slug, id, (n.ultima == null ? -1 : n.ultima) + 1, b.nome, categoria, b.preco, texto(novo.descricao, 240), b.modelo, JSON.stringify({ oculto: true, precoDe: b.precoDe })).run();
    await tocarLoja(env, loja.slug);
    p = await env.DB.prepare('SELECT * FROM produtos WHERE loja = ? AND id = ?').bind(loja.slug, id).first();
  }
  const conteudo = limparConteudo({
    descricao: (novo && novo.descricao) || p.descricao || '',
    medidas: medidasDaLinha(p) || (novo && novo.medidas), specs: novo && novo.specs,
    materiais: [p.ingredientes && loja.tipo === 'produtos' ? { nome: 'Composição', valor: p.ingredientes } : null, ler(p.opcoes, {}).acabamentos ? { nome: 'Acabamentos', valor: ler(p.opcoes, {}).acabamentos } : null].filter(Boolean),
    botoes: { comprar: { acao: loja.whatsapp ? 'pedido' : 'nenhum' } }
  }, () => '');
  for (let i = 0; i < 5; i++) {
    const codigo = apelido(p.nome) + '-' + sorteio(4 + i);
    const r = await env.DB.prepare('INSERT INTO experiencias (codigo, loja, produto, rascunho) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(codigo, loja.slug, p.id, JSON.stringify(conteudo)).run();
    if (r.meta.changes) return codigo;
    const ja = await env.DB.prepare('SELECT codigo FROM experiencias WHERE loja = ? AND produto = ?').bind(loja.slug, p.id).first();
    if (ja) return ja.codigo;                                   // dois toques seguidos: vale a primeira
  }
  throw erro(500, 'codigo', 'Não consegui criar o endereço da página. Tente de novo.');
}
async function tocarLoja(env, slug, categoria = '', categorias = null) {
  if (!categorias) { await env.DB.prepare('UPDATE lojas SET atualizada_em = ? WHERE slug = ?').bind(agora(), slug).run(); return; }
  const novas = categoria && !categorias.includes(categoria) && categorias.length < 30 ? [...categorias, categoria] : categorias;
  await env.DB.prepare('UPDATE lojas SET categorias = ?, atualizada_em = ? WHERE slug = ?').bind(JSON.stringify(novas), agora(), slug).run();
}

/** Grava o rascunho. O número da versão impede que um aparelho apague o que o outro acabou de fazer. */
export async function salvar(env, achado, { versao, base, conteudo }) {
  const { linha: e, produto: p } = achado;
  const c = limparConteudo(conteudo, (u) => arquivoDaLoja(u, e.loja)), b = limparBase({ ...baseDaLinha(p), ...base }, e.loja);
  const quando = agora();
  const r = await env.DB.prepare('UPDATE experiencias SET rascunho = ?, base = ?, versao = versao + 1, atualizada_em = ? WHERE codigo = ? AND loja = ? AND versao = ?')
    .bind(JSON.stringify(c), JSON.stringify(diferenca(b, baseDaLinha(p))), quando, e.codigo, e.loja, Number(versao) || 0).run();
  if (!r.meta.changes) throw erro(409, 'versao_antiga', 'Este produto foi alterado em outra aba ou aparelho. Recarregue para ver a versão mais nova.');
  return { versao: Number(versao) + 1, salvoEm: quando, conteudo: c, base: b };
}
/** Coloca o rascunho no ar e atualiza o produto na vitrine. */
export async function publicar(env, achado, loja, og = '') {
  const { linha: e, produto: p } = achado, quando = agora();
  const c = limparConteudo({ ...ler(e.rascunho, {}), ...(og ? { og } : {}) }, (u) => arquivoDaLoja(u, e.loja));
  const b = { ...baseDaLinha(p), ...ler(e.base, {}) }, o = ler(p.opcoes, {});
  b.categoria = b.categoria || 'Geral';
  const foto = arquivoDaLoja(o.foto, e.loja), daPagina = !foto || foto.includes('/produto-' + e.codigo + '-');
  // a capa da vitrine acompanha a página enquanto a loja não escolher outra
  const opcoes = { ...o, oculto: false, esgotado: b.esgotado, precoDe: b.precoDe, foto: daPagina && c.fotos[0] ? c.fotos[0].m : foto };
  const curta = c.descricao ? resumir(c.descricao, 240) : p.descricao;
  const m = medidasCompletas(c.medidas) ? c.medidas : { largura: p.largura_cm, profundidade: p.profundidade_cm, altura: p.altura_cm };
  await env.DB.batch([
    env.DB.prepare('UPDATE produtos SET nome = ?, categoria = ?, preco = ?, descricao = ?, largura_cm = ?, profundidade_cm = ?, altura_cm = ?, modelo = ?, ilustrativo = ?, opcoes = ? WHERE loja = ? AND id = ?')
      .bind(b.nome, b.categoria, b.preco, curta, m.largura, m.profundidade, m.altura, b.modelo, b.modelo === p.modelo ? p.ilustrativo : 0, JSON.stringify(opcoes), e.loja, p.id),
    env.DB.prepare("UPDATE experiencias SET situacao = 'publicada', rascunho = ?, publicado = ?, base = '{}', versao_no_ar = versao, publicada_em = ? WHERE codigo = ? AND loja = ?")
      .bind(JSON.stringify(c), JSON.stringify(versaoPublica(c)), quando, e.codigo, e.loja)
  ]);
  await tocarLoja(env, e.loja, b.categoria, loja.categorias);
  return quando;
}
/** Texto curto para a vitrine: corta no fim de uma frase ou palavra. */
export function resumir(t, max) {
  t = String(t).replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const c = t.slice(0, max - 1), f = Math.max(c.lastIndexOf('. '), c.lastIndexOf('! '), c.lastIndexOf('? '));
  return f > max * 0.4 ? c.slice(0, f + 1) : c.slice(0, Math.max(c.lastIndexOf(' '), max * 0.6)).replace(/[,;:\s]+$/, '') + '…';
}
/** Liga e desliga sem mexer no conteúdo. Vale também para produto que ainda não tem página. */
export async function mudarSituacao(env, slug, id, acao) {
  const p = await env.DB.prepare('SELECT opcoes FROM produtos WHERE loja = ? AND id = ?').bind(slug, id).first();
  if (!p) throw erro(404, 'produto_nao_encontrado', 'Este produto não existe mais.');
  const o = ler(p.opcoes, {}), comandos = [];
  if (acao === 'desativar') { o.oculto = true; comandos.push(env.DB.prepare("UPDATE experiencias SET situacao = 'inativa' WHERE loja = ? AND produto = ? AND situacao = 'publicada'").bind(slug, id)); }
  else if (acao === 'ativar') { o.oculto = false; comandos.push(env.DB.prepare("UPDATE experiencias SET situacao = 'publicada' WHERE loja = ? AND produto = ? AND situacao = 'inativa' AND publicado <> ''").bind(slug, id)); }
  else if (acao === 'esgotado' || acao === 'disponivel') o.esgotado = acao === 'esgotado';
  else throw erro(400, 'acao', 'Ação desconhecida.');
  await env.DB.batch([env.DB.prepare('UPDATE produtos SET opcoes = ? WHERE loja = ? AND id = ?').bind(JSON.stringify(o), slug, id), ...comandos,
    env.DB.prepare('UPDATE lojas SET atualizada_em = ? WHERE slug = ?').bind(agora(), slug)]);
}
/** Apaga o produto e a página dele. Devolve o código da página, para apagar as fotos. */
export async function apagarProduto(env, slug, id) {
  const e = await env.DB.prepare('SELECT codigo FROM experiencias WHERE loja = ? AND produto = ?').bind(slug, id).first();
  const r = await env.DB.batch([
    env.DB.prepare('DELETE FROM produtos WHERE loja = ? AND id = ?').bind(slug, id),
    env.DB.prepare('DELETE FROM experiencias WHERE loja = ? AND produto = ?').bind(slug, id),
    env.DB.prepare('UPDATE lojas SET atualizada_em = ? WHERE slug = ?').bind(agora(), slug)
  ]);
  if (!r[0].meta.changes) throw erro(404, 'produto_nao_encontrado', 'Este produto não existe mais.');
  return e ? e.codigo : '';
}

// ---------------------------------------------------------------------------
// Uso da IA (cada leitura de foto custa dinheiro) e números da página
// ---------------------------------------------------------------------------
export const LIMITE_IA = { teste: 15, mes: 60 };   // leituras de fotos. No teste grátis: total; nos planos: por mês
export async function usoDaIA(env, loja) {
  const porMes = loja.situacao !== 'teste';
  const r = porMes ? await env.DB.prepare('SELECT coalesce(sum(n), 0) AS n FROM uso_ia WHERE loja = ? AND mes = ?').bind(loja.slug, mesBrasil()).first()
    : await env.DB.prepare('SELECT coalesce(sum(n), 0) AS n FROM uso_ia WHERE loja = ?').bind(loja.slug).first();
  return { usados: Number(r.n) || 0, limite: ['vencido', 'bloqueado'].includes(loja.situacao) ? 0 : porMes ? LIMITE_IA.mes : LIMITE_IA.teste, porMes };
}
export async function contarIA(env, slug, uso) {
  await env.DB.prepare(`INSERT INTO uso_ia (loja, mes, n, entrada, saida) VALUES (?1, ?2, 1, ?3, ?4)
      ON CONFLICT (loja, mes) DO UPDATE SET n = n + 1, entrada = entrada + ?3, saida = saida + ?4`).bind(slug, mesBrasil(), uso.entrada || 0, uso.saida || 0).run();
}
export async function numeros(env, slug, codigo, dias = 30) {
  const { results } = await env.DB.prepare(`SELECT tipo, chave, sum(n) AS n FROM eventos WHERE loja = ?1 AND dia >= ?2 AND (chave = ?3 OR (tipo = 'ponto' AND substr(chave, 1, ?5) = ?4)) GROUP BY tipo, chave`)
    .bind(slug, diaBrasil(Date.now() - (dias - 1) * 864e5), codigo, codigo + '_', codigo.length + 1).all();
  const r = { visitas: 0, pontos: {}, modelo: 0, comprar: 0, consultar: 0, partilhar: 0 }, nome = { exp: 'visitas', exp3d: 'modelo', comprar: 'comprar', consultar: 'consultar', partilhar: 'partilhar' };
  for (const l of results) { if (l.tipo === 'ponto') r.pontos[l.chave.slice(codigo.length + 1)] = l.n; else if (nome[l.tipo]) r[nome[l.tipo]] = l.n; }
  return r;
}
/** Para o dono da plataforma: leituras de todas as lojas, por mês. */
export async function usoDeTodas(env) {
  const { results } = await env.DB.prepare('SELECT mes, sum(n) AS n, count(DISTINCT loja) AS lojas, sum(entrada) AS entrada, sum(saida) AS saida FROM uso_ia GROUP BY mes ORDER BY mes DESC LIMIT 6').all();
  return results;
}
