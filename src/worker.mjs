/* =========================================================================
   MenuReal AR — Cloudflare Worker
   /api/*  → funções abaixo;  o resto → arquivos de ./public (index.html para
   qualquer endereço de loja, ex.: /sabor-da-vila).
   ========================================================================= */
import { json, slugValido } from './lib/comum.mjs';
import { garantirEsquema, resumoLoja, resumoProduto } from './lib/banco.mjs';
import { enviarResumos } from './lib/resumo.mjs';
import cardapio from './api/cardapio.mjs';
import contas from './api/contas.mjs';
import entrar from './api/entrar.mjs';
import lerCardapio from './api/ler-cardapio.mjs';
import modelo3d from './api/modelo-3d.mjs';
import arquivo from './api/arquivo.mjs';
import combo from './api/combo.mjs';
import imagem from './api/imagem.mjs';
import cadastro from './api/cadastro.mjs';
import contato from './api/contato.mjs';
import kiwify from './api/kiwify.mjs';
import recuperar from './api/recuperar.mjs';
import conta from './api/conta.mjs';
import evento from './api/evento.mjs';
import modeloArquivo from './api/modelo-arquivo.mjs';
import planejado from './api/planejado.mjs';
import movelIa from './api/movel-ia.mjs';
import contornoIa from './api/contorno-ia.mjs';
import { apiVision, manutencaoVision } from './vision/rotas.mjs';
import { apresentacao, paginaInicial, paginaVision } from './vision/paginas.mjs';

const CRON_VISION = '23 7 * * *';   // igual ao wrangler.jsonc (triggers)

const ROTAS = {
  '/api/cardapio': cardapio,
  '/api/contas': contas,
  '/api/entrar': entrar,
  '/api/ler-cardapio': lerCardapio,
  '/api/modelo-3d': modelo3d,
  '/api/combo': combo,
  '/api/imagem': imagem,
  '/api/cadastro': cadastro,
  '/api/contato': contato,
  '/api/kiwify': kiwify,
  '/api/recuperar': recuperar,
  '/api/conta': conta,
  '/api/evento': evento,
  '/api/modelo-arquivo': modeloArquivo,
  '/api/planejado': planejado,
  '/api/movel-ia': movelIa,
  '/api/contorno-ia': contornoIa
};

// ---------------------------------------------------------------------------
// Prévia do link (WhatsApp, Instagram, Facebook): título, descrição e imagem
// da loja já no HTML, porque esses apps não executam JavaScript.
// ---------------------------------------------------------------------------
const PAGINAS_FIXAS = {
  '3d': { titulo: 'MenuReal 3D: seus produtos, em uma nova dimensão', desc: 'Transforme fotografias em experiências 3D interativas. O cliente gira, aproxima e vê o produto no espaço real, sem aplicativo. 7 dias grátis.' },
  '': { titulo: 'MenuReal — seus produtos, em uma nova dimensão', desc: 'Transforme fotografias em experiências 3D interativas. O cliente gira, aproxima e vê o produto no espaço real, sem aplicativo. 7 dias grátis.' },
  criar: { titulo: 'Crie a vitrine 3D da sua loja — MenuReal', desc: 'Cadastro em 2 minutos, 7 dias grátis. Tire uma foto, transforme em 3D e publique na sua vitrine.' }
};
function escAttr(s) { return String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

async function paginaComPrevia(req, env, caminho) {
  const url = new URL(req.url);
  const base = await env.ASSETS.fetch(new Request(new URL('/', url), { headers: req.headers }));
  if (!base.ok || !/text\/html/.test(base.headers.get('content-type') || '')) return base;
  let info = PAGINAS_FIXAS[caminho];
  let imagem = url.origin + '/assets/og.jpg';
  if (!info) {
    let loja = null;
    try { if (env.DB) { await garantirEsquema(env); loja = await resumoLoja(env, caminho); } } catch (e) { console.error('previa', e); }
    if (!loja) return base;
    const v = loja.visual;
    info = { titulo: loja.nome + (loja.tipo === 'produtos' ? ' — catálogo' : ' — cardápio'),
      desc: loja.slogan || (loja.tipo === 'produtos' ? 'Veja os produtos em 3D: gire, aproxime e veja no seu espaço. Peça pelo WhatsApp.' : 'Veja o cardápio em 3D e peça pelo WhatsApp.') };
    if (v.og || v.capa || v.logo) imagem = url.origin + '/' + (v.og || v.capa || v.logo);
    // link de um móvel (?p=id): a prévia mostra o móvel, não só a loja
    const idp = url.searchParams.get('p');
    if (idp && /^[\w-]{1,60}$/.test(idp)) {
      let pr = null;
      try { pr = await resumoProduto(env, caminho, idp); } catch (e) { console.error('previa produto', e); }
      if (pr) {
        const brl = (n) => 'R$ ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const cm = (n) => Math.round(n);
        info = { titulo: pr.nome + ' — ' + loja.nome,
          desc: (pr.preco > 0 ? brl(pr.preco) + ' · ' : '') + cm(pr.dim[0]) + ' × ' + cm(pr.dim[1]) + ' × ' + cm(pr.dim[2]) + ' cm · ' +
            (pr.descricao ? pr.descricao.slice(0, 120) : 'Veja em 3D e no tamanho real, na sua casa.') };
        if (pr.foto) imagem = url.origin + '/' + pr.foto;
      }
    }
  }
  const metas = [
    ['property', 'og:type', 'website'], ['property', 'og:site_name', 'MenuReal'], ['property', 'og:title', info.titulo],
    ['property', 'og:description', info.desc], ['property', 'og:url', url.origin + url.pathname + (url.searchParams.get('p') ? '?p=' + encodeURIComponent(url.searchParams.get('p')) : '')], ['property', 'og:image', imagem],
    ['property', 'og:locale', 'pt_BR'], ['name', 'twitter:card', 'summary_large_image']
  ].map(([a, k, v]) => `<meta ${a}="${k}" content="${escAttr(v)}">`).join('');
  const html = new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(info.titulo); } })
    .on('meta[name="description"]', { element(el) { el.setAttribute('content', info.desc); } })
    .on('head', { element(el) { el.append(metas, { html: true }); } })
    .transform(base);
  const h = new Headers(html.headers);
  h.set('cache-control', 'public, max-age=60');
  return new Response(html.body, { status: 200, headers: h });
}

export default {
  // Todo dia: limpeza do Vision. Toda segunda de manhã: resumo da semana por e-mail (só se o e-mail estiver configurado)
  async scheduled(evento, env, ctx) {
    if (!env.DB) return;
    if (evento.cron === CRON_VISION) { ctx.waitUntil(manutencaoVision(env).catch((e) => console.error('manutencao vision', e))); return; }
    ctx.waitUntil(garantirEsquema(env).then(() => enviarResumos(env)).catch((e) => console.error('agendado', e)));
  },
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const { pathname } = url;
    if (pathname === '/api/vision' || pathname.startsWith('/api/vision/')) return apiVision(req, env, ctx);
    if (!pathname.startsWith('/api/')) {
      let caminho = '';
      try { caminho = decodeURIComponent(pathname).replace(/^\/+|\/+$/g, '').toLowerCase(); } catch { return new Response('Endereço inválido.', { status: 400 }); }
      if (req.method === 'GET' || req.method === 'HEAD') {
        // Menu Real Vision: /vision/... e a página inicial (o dono pode voltar a inicial para o 3D no painel)
        if (caminho === 'vision' || caminho.startsWith('vision/')) return paginaVision(req, env, url, caminho);
        if (caminho === '' && (await paginaInicial(env)) === 'vision') return apresentacao(env, url);
      }
      // MenuReal 3D: /3d, /criar e /<loja> são HTML com a prévia do link; o resto são arquivos
      if ((req.method === 'GET' || req.method === 'HEAD') && (caminho in PAGINAS_FIXAS || slugValido(caminho))) {
        try { return await paginaComPrevia(req, env, caminho); } catch (e) { console.error('previa', e); }
      }
      return env.ASSETS.fetch(req);
    }
    try {
      if (pathname.startsWith('/api/arquivo/')) return await arquivo(req, env);
      const rota = ROTAS[pathname.replace(/\/+$/, '')];
      if (!rota) return json({ erro: 'Endereço não encontrado.' }, 404);
      if (rota === lerCardapio && req.method === 'GET') return await rota(req, env); // diagnóstico funciona mesmo sem banco
      if (!env.DB) return json({ erro: 'Banco de dados não ligado ao Worker (binding DB).' }, 500);
      await garantirEsquema(env);
      return await rota(req, env);
    } catch (e) {
      if (e && e.status && e.status < 500) return json({ erro: e.message }, e.status);
      console.error(pathname, e);
      return json({ erro: (e && e.status && e.message) || 'Erro no servidor. Tente de novo em instantes.' }, (e && e.status) || 500);
    }
  }
};
