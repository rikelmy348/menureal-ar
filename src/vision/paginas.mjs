/* =========================================================================
   Menu Real Vision: páginas (/, /vision, /vision/app/...)
   Entrega o HTML com os cabeçalhos de segurança. O resto (scripts, estilos,
   fontes, imagens) fica em /vision/estatico e sai direto da Cloudflare.
   ========================================================================= */
import { garantirEsquema, lerConfig } from '../lib/banco.mjs';

const CSP = ["default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' blob: data:", "font-src 'self'", "connect-src 'self'", "manifest-src 'self'",
  "frame-ancestors 'none'", "base-uri 'none'", "form-action 'self'"].join('; ');

let inicial = { valor: '', ate: 0 };
/** Qual produto abre em menureal.com.br: 'vision' (padrão) ou '3d'. O dono troca no painel. */
export async function paginaInicial(env) {
  if (inicial.ate > Date.now()) return inicial.valor;
  let v = 'vision';
  try { if (env.DB) { await garantirEsquema(env); if ((await lerConfig(env, 'pagina_inicial')) === '3d') v = '3d'; } } catch (e) { console.error('pagina inicial', e); return inicial.valor || v; }
  inicial = { valor: v, ate: Date.now() + 30e3 };
  return v;
}

const arquivo = (env, url, caminho) => env.ASSETS.fetch(new Request(new URL(caminho, url)));

async function html(env, url, caminho, { privada = false, status = 200 } = {}) {
  const r = await arquivo(env, url, caminho);
  if (!r.ok) return r;
  const h = new Headers(r.headers);
  h.set('content-security-policy', CSP);
  h.set('x-content-type-options', 'nosniff');
  h.set('referrer-policy', privada ? 'no-referrer' : 'strict-origin-when-cross-origin');
  h.set('permissions-policy', 'geolocation=(), microphone=(), payment=()');
  h.set('strict-transport-security', 'max-age=31536000');
  h.set('cache-control', privada ? 'no-store' : 'public, max-age=60');
  if (privada) h.set('x-robots-tag', 'noindex, nofollow');
  return new Response(r.body, { status, headers: h });
}

/** Página pública do Vision, com o endereço certo nas prévias de link. */
export function apresentacao(env, url) {
  const origem = url.origin;
  return html(env, url, '/vision/').then((r) => (r.ok ? new HTMLRewriter()
    .on('meta[data-url]', { element(el) { el.setAttribute('content', origem + el.getAttribute('data-url')); el.removeAttribute('data-url'); } })
    .on('link[data-url]', { element(el) { el.setAttribute('href', origem + el.getAttribute('data-url')); el.removeAttribute('data-url'); } })
    .transform(r) : r));
}

/** /vision e tudo que vem depois. Devolve null se não for uma página do Vision. */
export async function paginaVision(req, env, url, caminho) {
  if (caminho === 'vision') return apresentacao(env, url);
  if (caminho === 'vision/termos') return html(env, url, '/vision/termos');
  if (caminho.startsWith('vision/estatico/')) return env.ASSETS.fetch(req);
  // o aplicativo cuida das próprias telas
  const publica = ['vision/entrar', 'vision/criar-conta', 'vision/demonstracao'].includes(caminho);
  return html(env, url, '/vision/app', { privada: !publica });
}
