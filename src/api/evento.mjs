/* POST /api/evento  { loja, tipo, chave }   público (contagem anônima; o navegador evita repetir)
   GET  /api/evento?loja=slug&dias=30        conta da loja → contagens por dia
   Tipos: visita, produto (chave = id do produto), ar (viu na mesa), pedido (enviou pelo WhatsApp), qr (abriu pela etiqueta do produto; chave = id).
   Da página interativa do produto (chave = código da página): exp (abriu), ponto (chave = codigo_ponto), exp3d, comprar, consultar, partilhar. */
import { json, autorizar, lerSlug, slugValido } from '../lib/comum.mjs';
import { lojaExiste, registrarEvento, lerEventos } from '../lib/banco.mjs';

const TIPOS = ['visita', 'produto', 'ar', 'pedido', 'qr'];
const DA_PAGINA = ['exp', 'ponto', 'exp3d', 'comprar', 'consultar', 'partilhar'];

export default async function evento(req, env) {
  if (req.method === 'GET') {
    const slug = lerSlug(req);
    if (!slug) return json({ erro: 'Informe a loja.' }, 400);
    await autorizar(req, env, slug);
    const dias = Math.min(90, Math.max(1, Number(new URL(req.url).searchParams.get('dias')) || 30));
    return json(await lerEventos(env, slug, dias));
  }
  if (req.method !== 'POST') return json({ erro: 'Use GET ou POST.' }, 405);
  let d;
  try { d = JSON.parse((await req.text()).slice(0, 500)); } catch { return new Response(null, { status: 204 }); }
  if (DA_PAGINA.includes(d.tipo)) return daPagina(env, d.tipo, String(d.chave || ''));
  const slug = String(d.loja || '').toLowerCase();
  const tipo = TIPOS.includes(d.tipo) ? d.tipo : null;
  const comChave = tipo === 'produto' || tipo === 'qr';
  const chave = comChave ? String(d.chave || '').replace(/[^\w-]/g, '').slice(0, 80) : '';
  if (!tipo || !slugValido(slug) || (comChave && !chave)) return new Response(null, { status: 204 });
  if (await lojaExiste(env, slug)) await registrarEvento(env, slug, tipo, chave);
  return new Response(null, { status: 204 });
}

/** A loja e o produto vêm do banco, não do navegador: ninguém infla os números de outra loja nem cria chaves inventadas. */
async function daPagina(env, tipo, chave) {
  const m = /^([a-z0-9][a-z0-9-]{3,60})(?:_([a-z0-9]{4,16}))?$/.exec(chave);
  if (m && (tipo === 'ponto') === Boolean(m[2])) {
    const e = await env.DB.prepare("SELECT loja, produto, instr(publicado, ?) AS tem FROM experiencias WHERE codigo = ? AND situacao = 'publicada'").bind('"id":"' + (m[2] || '') + '"', m[1]).first();
    if (e && (tipo !== 'ponto' || e.tem)) {
      await registrarEvento(env, e.loja, tipo, chave);
      if (tipo === 'exp') await registrarEvento(env, e.loja, 'produto', e.produto);   // conta também em "produtos mais vistos"
    }
  }
  return new Response(null, { status: 204 });
}
