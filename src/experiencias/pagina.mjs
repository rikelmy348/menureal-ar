/* =========================================================================
   MenuReal: páginas públicas do produto (/p/<código>) e casca do painel (/painel)
   O HTML sai pronto do servidor: abre rápido, aparece no Google e a prévia do
   link no WhatsApp mostra o produto. Não precisa de conta para ver.
   ========================================================================= */
import { garantirEsquema } from '../lib/banco.mjs';
import { limparConteudo, versaoPublica } from '../../public/assets/exp/conteudo.mjs';
import { ICONE_DO_SITE, pagina, paginaIndisponivel } from '../../public/assets/exp/modelo.mjs';
import { DEMOS, demonstracao } from '../../public/assets/exp/demos.mjs';
import { buscar, estaNoAr, lojaPorSlug, paraCliente } from './banco.mjs';

// Só arquivos do próprio site. Os estilos embutidos levam as cores de cada produto; nenhum script embutido roda.
const CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' blob: data:; media-src 'self' blob:; frame-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'";
const html = (corpo, status = 200, extra = {}) => new Response(corpo, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-cache', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'permissions-policy': 'geolocation=(), microphone=(), payment=()', ...extra } });

export async function paginaDoProduto(req, env, codigo) {
  const { origin, searchParams } = new URL(req.url), caminho = '/p/' + codigo;
  if (codigo === 'previa') return html('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex"><title>Prévia</title><link rel="stylesheet" href="/assets/exp/exp.css"></head><body data-previa><script type="module" src="/assets/exp/pagina.mjs"></script></body></html>');
  if (Object.hasOwn(DEMOS, codigo)) return html(pagina(demonstracao(codigo, limparConteudo, versaoPublica), { origem: origin, caminho, vitrine: searchParams.get('v') === 'vitrine' }));
  try {
    if (!env.DB) throw new Error('sem banco');
    await garantirEsquema(env);
    const achado = await buscar(env, codigo);
    const loja = achado && await lojaPorSlug(env, achado.linha.loja);
    if (!loja) return html(paginaIndisponivel({ titulo: 'Página não encontrada', texto: 'Este endereço não existe ou foi digitado com erro. Confira o link que você recebeu.' }), 404);
    const d = estaNoAr(achado, loja) ? paraCliente(achado, loja) : null;
    if (!d) return html(paginaIndisponivel({ titulo: 'Este produto não está disponível agora', texto: 'A loja tirou este produto do ar por enquanto.', elo: ['vencido', 'bloqueado'].includes(loja.situacao) ? null : { href: '/' + loja.slug, texto: 'Ver outros produtos de ' + loja.nome } }), 410);
    return html(pagina(d, { origem: origin, caminho }));
  } catch (e) {
    console.error('pagina do produto', e);
    return html(paginaIndisponivel({ titulo: 'Não consegui abrir esta página', texto: 'Algo falhou do nosso lado. Tente de novo em instantes.', elo: { href: caminho, texto: 'Tentar de novo' } }), 500, { 'cache-control': 'no-store' });
  }
}

export function paginaDoPainel() {
  return html(`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#FAFAFA" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#0B0B0C" media="(prefers-color-scheme: dark)">
<title>Painel | MenuReal</title>
<link rel="icon" href="${ICONE_DO_SITE}">
<link rel="preload" href="/vendor/fontes/inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/painel/painel.css">
</head>
<body><div id="app"><p class="abrindo" role="status">Abrindo o painel</p></div><noscript><p style="padding:24px">Ative o JavaScript do navegador para usar o painel.</p></noscript>
<script type="module" src="/assets/painel/app.mjs"></script></body>
</html>`);
}
