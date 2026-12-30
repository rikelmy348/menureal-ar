/* =========================================================================
   MenuReal: a página do produto em HTML
   O mesmo código monta a página no servidor (o cliente e o Google recebem tudo
   pronto) e na prévia do painel. Nada aqui depende do navegador.
   ========================================================================= */
import { cortes } from './camera.mjs';
import { CATEGORIAS, DISPONIBILIDADES, LADOS, MENSAGEM_PADRAO } from './conteudo.mjs';

export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const brl = (v) => moeda.format(v || 0).replace(/\u00a0/g, ' ');
export const medida = (v) => String(Math.round(v * 100) / 100).replace('.', ',') + ' cm';
const paragrafos = (t) => String(t).split(/\n{2,}/).map((p) => '<p>' + esc(p.trim()).replace(/\n/g, '<br>') + '</p>').join('');

// ---------------------------------------------------------------------------
// Cores: a página inteira parte da cor do fundo da foto
// ---------------------------------------------------------------------------
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
export const misturar = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
export function luz(h) { const c = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
export const contraste = (a, b) => { const x = luz(a), y = luz(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const COR = /^#[0-9a-f]{6}$/i, AMBAR = '#E2B15B', PRETO = '#0B0B0C', BRANCO = '#FFFFFF';

export function tema(d) {
  const f = d.fotos[0], amb = f && COR.test(f.cor) ? f.cor : '#EDEDEF', escuro = luz(amb) < 0.187;
  // a folha das informações continua a cor da foto, clareada ou escurecida até o texto ler bem
  let folha = f && f.lisa ? amb : misturar(amb, escuro ? '#0E0E10' : '#FAFAFA', 0.82), i = 0;
  while ((escuro ? luz(folha) > 0.035 : luz(folha) < 0.56) && i++ < 30) folha = misturar(folha, escuro ? '#000000' : BRANCO, 0.12);
  const tinta = escuro ? '#F6F6F7' : PRETO, l = d.loja || {};
  const acao = COR.test(l.cor) && contraste(l.cor, folha) >= 3 ? l.cor : tinta;
  const fita = COR.test(l.destaque) && contraste(l.destaque, folha) >= 1.25 ? l.destaque : AMBAR;
  const sobre = (c) => (contraste(c, BRANCO) >= contraste(c, PRETO) ? BRANCO : PRETO), sf = sobre(fita);
  let k = 0.36, fita2 = misturar(folha, fita, k); while (k < 1 && contraste(fita2, sf) < 4.6) fita2 = misturar(folha, fita, k = Math.min(1, k + 0.05));   // trecho da régua ainda não percorrido
  return { escuro, amb, folha, vars: { '--amb': amb, '--folha': folha, '--tinta': tinta, '--tinta-2': misturar(tinta, folha, 0.32), '--linha': misturar(folha, tinta, 0.14), '--campo': misturar(folha, escuro ? BRANCO : BRANCO, escuro ? 0.07 : 0.6),
    '--acao': acao, '--sobre-acao': sobre(acao), '--fita': fita, '--fita-2': fita2, '--sobre-fita': sf } };
}
export const estiloDoTema = (t) => Object.entries(t.vars).map(([k, v]) => k + ':' + v).join(';');

// ---------------------------------------------------------------------------
// Paradas da régua: cada foto inteira e, em seguida, os pontos dela
// ---------------------------------------------------------------------------
export function paradas(d) {
  const r = [];
  let n = 0;
  d.fotos.forEach((f, i) => {
    r.push({ tipo: 'foto', foto: i, id: f.id, legenda: f.legenda });
    d.pontos.filter((p) => p.foto === f.id).forEach((p) => r.push({ tipo: 'ponto', foto: i, id: p.id, ponto: p, n: ++n }));
  });
  return r;
}

/** Primeira frase para o começo da página; o resto vai em "Sobre". */
export function dividirDescricao(t) {
  t = String(t || '').trim();
  const [primeiro, ...outros] = t.split(/\n{2,}/);
  if (primeiro.length <= 200) return [primeiro, outros.join('\n\n')];
  const frases = primeiro.split(/(?<=[.!?])\s+/);
  let ini = '';
  while (frases.length && (ini + ' ' + frases[0]).trim().length <= 200) ini = (ini + ' ' + frases.shift()).trim();
  return ini ? [ini, [frases.join(' '), ...outros].filter(Boolean).join('\n\n')] : ['', t];
}
export function parcelas(p) {
  const c = p.parcelas;
  if (!c || c.vezes < 2 || !(p.preco > 0)) return '';
  const n = c.minimo > 0 ? Math.min(c.vezes, Math.floor(p.preco / c.minimo)) : c.vezes;
  return n < 2 ? '' : 'ou ' + n + 'x de ' + brl(Math.ceil(p.preco / n * 100) / 100) + (c.semJuros ? ' sem juros' : '');
}

// ---------------------------------------------------------------------------
// Botões: só existe o que funciona
// ---------------------------------------------------------------------------
export function linkWhatsApp(numero, texto) {
  const n = String(numero || '').replace(/\D/g, '');
  return n.length < 10 ? '' : 'https://wa.me/' + (n.length <= 11 ? '55' + n : n) + '?text=' + encodeURIComponent(texto);
}
export function mensagem(d, link, modelo) {
  return (modelo || d.botoes.whatsapp.mensagem || MENSAGEM_PADRAO).replace(/\{produto\}/g, d.produto.nome).replace(/\{preco\}/g, d.produto.preco > 0 ? brl(d.produto.preco) : 'preço a consultar').replace(/\{link\}/g, link).replace(/[ \t]+/g, ' ').trim();
}
export function acoes(d, link) {
  const { comprar, consultar } = d.botoes, zap = d.loja.whatsapp, p = d.produto, r = {};
  if (d.demo) return { demo: true };
  if (p.esgotado || d.disponibilidade === 'esgotado' || comprar.acao === 'nenhum') r.comprar = '';
  else if (comprar.acao === 'link') r.comprar = comprar.link;
  else if (comprar.acao === 'pedido') r.comprar = zap ? '/' + d.loja.slug + '?p=' + encodeURIComponent(p.id) + '&comprar=1' : '';
  else r.comprar = linkWhatsApp(zap, mensagem(d, link, 'Olá! Quero comprar {produto} (' + (p.preco > 0 ? '{preco}' : 'preço a consultar') + '). {link}'));
  r.rotulo = comprar.texto || 'Comprar';
  r.fora = comprar.acao !== 'pedido';
  r.whatsapp = linkWhatsApp(zap, mensagem(d, link));
  r.consultar = Boolean(consultar && r.whatsapp);
  return r;
}

// ---------------------------------------------------------------------------
// Ícones (Lucide, licença ISC) e desenhos
// ---------------------------------------------------------------------------
const icone = (miolo, v = 24) => `<svg viewBox="0 0 ${v} ${v}" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${miolo}</svg>`;
export const ICONES = {
  partilhar: icone('<path d="M12 2v13"/><path d="m16 6-4-4-4 4"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>'),
  ampliar: icone('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6"/><path d="M8 11h6"/>'),
  reduzir: icone('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M8 11h6"/>'),
  tocar: icone('<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>'),
  pausar: icone('<path d="M8 5v14M16 5v14" stroke-width="3"/>'),
  fechar: icone('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  voltar: icone('<path d="m15 18-6-6 6-6"/>'),
  avancar: icone('<path d="m9 18 6-6-6-6"/>'),
  cubo: icone('<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>'),
  conversa: icone('<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>'),
  camera: icone('<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="m12 7 4.3 2.5v5L12 17l-4.3-2.5v-5z"/><path d="M7.7 9.5 12 12l4.3-2.5"/><path d="M12 12v5"/>')
};

/** As medidas em desenho, na proporção certa, ao lado de algo conhecido. Só desenha o que a loja informou. */
export function desenhoMedidas(m) {
  const L = m.largura || 0, P = m.profundidade || 0, A = m.altura || 0;
  if (!(L || P) || !A) return '';
  const frente = L || P, fundo = L ? P : 0, maior = Math.max(frente + fundo * 0.5, A);
  const ref = maior >= 70 ? { a: 170, l: 46, nome: 'Pessoa de 1,70 m' } : maior >= 9 ? { a: 15, l: 7.2, nome: 'Celular de 15 cm' } : { a: 2.7, l: 2.7, nome: 'Moeda de R$ 1' };
  const dx = fundo * 0.42, dy = fundo * 0.24, alto = Math.max(A + dy, ref.a);
  const X = 46, chao = 206, vao = fundo ? 68 : 30, k = Math.min((330 - X - vao - 8) / (frente + dx + ref.l), 176 / alto);
  const w = frente * k, h = A * k, ex = dx * k, ey = dy * k, x2 = X + w, y1 = chao - h, n = (v) => Math.round(v * 10) / 10;
  const rx = x2 + ex + vao, rw = ref.l * k, rh = ref.a * k;
  const figura = ref.a === 170
    ? `<circle cx="${n(rx + rw / 2)}" cy="${n(chao - rh * 0.93)}" r="${n(rh * 0.068)}"/><path d="M${n(rx + rw * 0.2)} ${n(chao - rh * 0.8)}q0-${n(rh * 0.035)} ${n(rw * 0.1)}-${n(rh * 0.035)}h${n(rw * 0.4)}q${n(rw * 0.1)} 0 ${n(rw * 0.1)} ${n(rh * 0.035)}v${n(rh * 0.32)}h-${n(rw * 0.1)}v${n(rh * 0.48)}h-${n(rw * 0.18)}v-${n(rh * 0.42)}h-${n(rw * 0.04)}v${n(rh * 0.42)}h-${n(rw * 0.18)}v-${n(rh * 0.48)}h-${n(rw * 0.1)}z"/>`
    : ref.a === 15 ? `<rect x="${n(rx)}" y="${n(chao - rh)}" width="${n(rw)}" height="${n(rh)}" rx="${n(Math.min(6, rw * 0.14))}"/>` : `<circle cx="${n(rx + rw / 2)}" cy="${n(chao - rh / 2)}" r="${n(rh / 2)}"/>`;
  const cota = (a, b, c, d) => `<path class="cota" d="M${n(a)} ${n(b)}L${n(c)} ${n(d)}"/>`;
  return `<svg class="medidas__desenho" viewBox="0 ${n(chao - alto * k - 8)} ${n(Math.max(250, rx + rw + 8))} ${n(alto * k + 8 + 42)}" role="img" aria-label="${esc(LADOS.filter((q) => m[q] > 0).map((q) => q + ' ' + medida(m[q])).join(', '))}, ao lado de: ${esc(ref.nome.toLowerCase())}">
<g class="corpo">${fundo ? `<path d="M${n(X)} ${n(y1)}l${n(ex)} ${n(-ey)}h${n(w)}l${n(-ex)} ${n(ey)}z"/><path d="M${n(x2)} ${n(y1)}l${n(ex)} ${n(-ey)}v${n(h)}l${n(-ex)} ${n(ey)}z"/>` : ''}<rect x="${n(X)}" y="${n(y1)}" width="${n(w)}" height="${n(h)}"/></g>
<g class="ref">${figura}</g>
${cota(X, chao + 13, x2, chao + 13)}${cota(X, chao + 8, X, chao + 18)}${cota(x2, chao + 8, x2, chao + 18)}
${cota(X - 13, y1, X - 13, chao)}${cota(X - 18, y1, X - 8, y1)}${cota(X - 18, chao, X - 8, chao)}
${fundo ? cota(x2 + 9, chao + 5, x2 + ex + 9, chao - ey + 5) + `<text x="${n(x2 + ex + 14)}" y="${n(chao - ey / 2 + 12)}">${esc(medida(P))}</text>` : ''}
<text x="${n(X + w / 2)}" y="${chao + 33}" text-anchor="middle">${esc(medida(frente))}</text>
<text transform="translate(${n(X - 20)} ${n(chao - h / 2)}) rotate(-90)" text-anchor="middle">${esc(medida(A))}</text>
</svg><p class="medidas__ref">Ao lado, para comparar: ${esc(ref.nome.charAt(0).toLowerCase() + ref.nome.slice(1))}.</p>`;
}

// ---------------------------------------------------------------------------
// Pedaços da página
// ---------------------------------------------------------------------------
const pares = (l, classe = 'pares') => (l.length ? `<dl class="${classe}">${l.map((x) => `<div><dt>${esc(x.nome)}</dt><dd>${esc(x.valor)}</dd></div>`).join('')}</dl>` : '');
export function preco(d) {
  const p = d.produto, parc = parcelas(p);
  if (!(p.preco > 0)) return '<p class="preco"><strong class="preco__consulte">Consulte o preço</strong></p>';
  return `<p class="preco">${p.tamanhos && p.tamanhos.length ? '<small>a partir de</small> ' : ''}${p.precoDe > p.preco ? `<s><span class="sr-only">De </span>${brl(p.precoDe)}</s> ` : ''}<strong>${brl(p.preco)}</strong>${parc ? ` <small class="preco__parc">${parc}</small>` : ''}</p>`;
}
export function disponibilidade(d) {
  const q = d.produto.esgotado ? 'esgotado' : d.disponibilidade, t = q ? DISPONIBILIDADES[q] : '';
  return t || d.prazo ? `<p class="disp disp--${esc(q || 'x')}">${t ? `<b>${esc(t)}</b>` : ''}${t && d.prazo ? ', ' : ''}${esc(d.prazo)}</p>` : '';
}
/** Pedaço da própria foto em volta do ponto: a amostra do material é o produto de verdade. */
export function recorte(f, p, folga = 1.25) {
  const r = f.l / f.a, lado = Math.min(1, Math.max(0.12, (p.area ? Math.max(p.area[0], p.area[1] / r) : 0.16) * folga)), alt = Math.min(1, lado * r);
  const l2 = Math.min(lado, alt / r), x = Math.min(1 - l2, Math.max(0, p.x - l2 / 2)), y = Math.min(1 - l2 * r, Math.max(0, p.y - l2 * r / 2));
  return `background-image:url('/${esc(l2 < 0.5 ? f.g : f.m)}');background-size:${Math.round(1e4 / l2) / 100}% auto;background-position:${l2 >= 1 ? 0 : Math.round(x / (1 - l2) * 1e4) / 100}% ${l2 * r >= 1 ? 0 : Math.round(y / (1 - l2 * r) * 1e4) / 100}%`;
}

function painelDaParada(d, s, i, total, a) {
  if (s.tipo === 'foto' && i === 0) {
    const [ini] = dividirDescricao(d.descricao);
    return `<article class="parada parada--inicio" data-i="0"><h1>${esc(d.produto.nome)}</h1>${preco(d)}${disponibilidade(d)}${ini ? `<p class="parada__texto">${esc(ini)}</p>` : ''}</article>`;
  }
  if (s.tipo === 'foto') return `<article class="parada parada--foto" data-i="${i}"><p class="parada__rot">Foto ${s.foto + 1} de ${d.fotos.length}</p><h2>${esc(s.legenda || d.produto.nome)}</h2></article>`;
  const p = s.ponto, f = p.imagem;
  return `<article class="parada parada--ponto" data-i="${i}" id="ponto-${esc(p.id)}"><p class="parada__rot"><b>${s.n}</b>${esc(CATEGORIAS[p.categoria])}<span>${s.n} de ${total}</span></p><h2>${esc(p.titulo)}</h2>${p.texto ? `<div class="parada__texto">${paragrafos(p.texto)}</div>` : ''}${pares(p.dados)}${f ? `<img class="parada__foto" src="/${esc(f.m)}" width="${f.l}" height="${f.a}" alt="${esc(f.legenda || p.titulo)}" loading="lazy" decoding="async">` : ''}${a.consultar ? `<button class="elo" type="button" data-perguntar="${esc(p.id)}">Perguntar sobre isto</button>` : ''}</article>`;
}

const bloco = (id, titulo, miolo, classe = '') => (miolo ? `<section class="bloco ${classe}" aria-labelledby="t-${id}"><h2 id="t-${id}">${titulo}</h2>${miolo}</section>` : '');
export function informacoes(d) {
  const [, resto] = dividirDescricao(d.descricao), de = (id) => d.fotos.find((f) => f.id === id);
  const amostras = d.pontos.filter((p) => ['material', 'acabamento'].includes(p.categoria)).slice(0, 4);
  const temMed = LADOS.some((k) => d.medidas[k] > 0), t = d.produto.tamanhos || [];
  return [
    resto ? bloco('sobre', 'Sobre o produto', `<div class="texto">${paragrafos(resto)}</div>`) : '',
    d.destaques.length ? `<section class="bloco destaques" aria-label="Destaques"><ul>${d.destaques.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : '',
    bloco('mat', d.loja.tipo === 'alimentos' ? 'Ingredientes' : 'Materiais e acabamentos', (amostras.length ? `<ul class="amostras">${amostras.map((p) => `<li><button type="button" data-ir="${esc(p.id)}"><i style="${recorte(de(p.foto), p)}"></i><span>${esc(p.titulo)}</span></button></li>`).join('')}</ul>` : '') + pares(d.materiais)),
    temMed ? bloco('med', 'Medidas', desenhoMedidas(d.medidas) + pares(LADOS.filter((k) => d.medidas[k] > 0).map((k) => ({ nome: k.charAt(0).toUpperCase() + k.slice(1), valor: medida(d.medidas[k]) }))), 'medidas') : '',
    t.length ? bloco('tam', 'Opções', pares(t.map((x) => ({ nome: x.nome, valor: x.preco > 0 ? brl(x.preco) : 'Consulte' })))) : '',
    bloco('esp', 'Especificações', pares(d.specs)),
    d.diferenciais.length ? bloco('dif', 'Por que este produto', `<div class="dif">${d.diferenciais.map((x) => `<div>${x.titulo ? `<h3>${esc(x.titulo)}</h3>` : ''}${paragrafos(x.texto)}</div>`).join('')}</div>`) : '',
    d.extras.length ? bloco('ext', 'Mais informações', d.extras.map((x) => `<details><summary>${esc(x.titulo || 'Detalhes')}</summary><div class="texto">${paragrafos(x.texto)}</div></details>`).join('')) : ''
  ].join('');
}

/** Largura do desbotado em cada borda: até perto do produto, nunca em cima dele. */
function esmaecer(f) {
  const q = f.sujeito || [0.03, 0.03, 0.94, 0.94], p = (v) => (v < 0.002 ? '0%' : Math.round(Math.min(0.16, Math.max(0.004, v * 0.9)) * 1000) / 10 + '%');
  return `--fe:${p(q[0])};--fd:${p(1 - q[0] - q[2])};--fc:${p(q[1])};--fb:${p(1 - q[1] - q[3])}`;
}
const ladosCortados = (f) => cortes(f).map((v, i) => (v ? 'edcb'[i] : '')).filter(Boolean).join(' ');       // esquerda, direita, cima, baixo
const srcset = (f) => [[f.p, Math.min(360, f.l)], [f.m, Math.min(1080, f.l)], [f.g, f.l]].filter((x, i, l) => x[0] && l.findIndex((y) => y[0] === x[0]) === i).map(([u, w]) => `/${esc(u)} ${w}w`).join(', ');
const TAMANHO = '(min-width: 900px) 64vw, 100vw';

/** Tudo que fica dentro do <body>. */
export function corpo(d, { link, previa = false, vitrine = false } = {}) {
  const s = paradas(d), pontos = s.filter((x) => x.ponto), a = acoes(d, link), f0 = d.fotos[0], tem3d = Boolean(d.produto.modelo), nome = esc(d.produto.nome);
  const comprar = a.comprar ? `<a class="bt bt--acao" data-ev="comprar" href="${esc(a.comprar)}"${a.fora || previa ? ' target="_blank" rel="noopener"' : ''}>${esc(a.rotulo)}</a>` : '';
  const loja = d.demo ? '<span class="topo__loja">MenuReal <em>Demonstração</em></span>'
    : `<a class="topo__loja" href="/${esc(d.loja.slug)}"${previa ? ' target="_blank" rel="noopener"' : ''} aria-label="Ver todos os produtos de ${esc(d.loja.nome)}">${d.loja.logo ? `<img src="/${esc(d.loja.logo)}" alt="${esc(d.loja.nome)}">` : esc(d.loja.nome)}</a>`;
  return `${vitrine ? '' : `
<header class="topo">${loja}
  <div class="topo__fim">${tem3d ? `<div class="troca" role="group" aria-label="Como ver o produto"><button type="button" data-ver="foto" aria-pressed="true">Foto</button><button type="button" data-ver="3d" aria-pressed="false">3D</button></div>` : ''}<button class="redondo" type="button" data-partilhar aria-label="Compartilhar">${ICONES.partilhar}</button></div>
</header>`}
<main>
  <section class="palco" aria-label="Fotos de ${nome}">
    <div class="palco__quadro">
      <div class="palco__fundo"${f0 && !f0.lisa && f0.borrado ? ` style="background-image:url('${esc(f0.borrado)}')"` : ''}></div>
      <div class="cena">${d.fotos.map((f, i) => `<div class="foto${f.lisa ? ' foto--lisa' : ''}" data-i="${i}"${f.lisa ? ` data-corte="${ladosCortados(f)}" style="${esmaecer(f)}"` : ''}>${i ? '' : `<img src="/${esc(f.m)}" srcset="${srcset(f)}" sizes="${TAMANHO}" width="${f.l}" height="${f.a}" alt="${nome}" fetchpriority="high" draggable="false">`}</div>`).join('')}</div>
      <svg class="linha-cota" aria-hidden="true"><path class="linha-cota__halo"/><path class="linha-cota__traco"/></svg>
      <div class="marcas">${s.map((x, i) => (x.ponto ? `<button class="marca" type="button" data-i="${i}" aria-label="Detalhe ${x.n}: ${esc(x.ponto.titulo)}"><i>${x.n}</i></button>` : '')).join('')}</div>
      ${tem3d ? '<div class="tresd" hidden></div>' : ''}
      <div class="capa"><p class="capa__nome${d.produto.nome.length > 30 ? ' capa__nome--longo' : ''}" aria-hidden="true">${nome}</p><div class="capa__preco" aria-hidden="true">${preco(d)}</div><div class="capa__bts">${s.length > 1 ? `<button class="bt bt--explorar" type="button" data-explorar>Explorar${pontos.length ? ` <small>${pontos.length} ${pontos.length === 1 ? 'detalhe' : 'detalhes'}</small>` : ''}</button>` : ''}${comprar ? comprar.replace('bt--acao', 'bt--linha') : ''}</div></div>
      <div class="ferramentas"><button class="redondo" type="button" data-zoom aria-pressed="false" aria-label="Ampliar a foto">${ICONES.ampliar}</button></div>
    </div>
    ${s.length > 1 ? `<nav class="regua" aria-label="Percorrer o produto"><button class="regua__passeio" type="button" data-passeio aria-pressed="false" aria-label="Passeio automático pelos detalhes">${ICONES.tocar}</button>
      <div class="regua__trilho" data-trilho><ol>${s.map((x, i) => `<li><button type="button" data-i="${i}" tabindex="${i ? -1 : 0}">${x.ponto ? `<b>${x.n}</b> <span>${esc(x.ponto.titulo)}</span>` : `<img src="/${esc(d.fotos[x.foto].p)}" alt="Foto ${x.foto + 1}:" loading="lazy" decoding="async"> <span>${esc(x.legenda || (i ? 'Foto ' + (x.foto + 1) : 'O produto'))}</span>`}</button></li>`).join('')}</ol></div>
      ${tem3d ? '<div class="regua__trilho regua__trilho--graus" data-graus hidden><ol></ol></div>' : ''}<i class="regua__agulha" aria-hidden="true"></i></nav>` : ''}
  </section>
  <div class="coluna"><div class="folha">
    <div class="paradas">${s.map((x, i) => painelDaParada(d, x, i, pontos.length, a)).join('') || painelDaParada(d, { tipo: 'foto' }, 0, 0, a)}</div>
    ${vitrine ? '' : informacoes(d) + rodape(d, previa) + barraDeAcoes(d, a, comprar)}
  </div></div>
</main>
${a.consultar ? `<dialog class="consulta" aria-labelledby="t-consulta"><form method="dialog"><div class="consulta__topo"><h2 id="t-consulta">Consultar a loja</h2><button class="redondo" value="fechar" aria-label="Fechar" formnovalidate>${ICONES.fechar}</button></div>
  <p class="consulta__sobre" hidden></p><label for="pergunta">Sua pergunta</label><textarea id="pergunta" rows="4" maxlength="500" placeholder="Escreva o que você quer saber sobre ${nome}" aria-describedby="falta-pergunta"></textarea><p class="consulta__falta" id="falta-pergunta" role="alert"></p>
  <button class="bt bt--acao" type="submit" value="enviar">Enviar pelo WhatsApp</button><p class="consulta__nota">Abre a conversa com ${esc(d.loja.nome)} no seu WhatsApp, com a pergunta e o link deste produto.</p></form></dialog>` : ''}
<p class="recado" role="status" aria-live="polite"></p>`;
}
function rodape(d, previa) {
  const miolo = d.demo ? `<p>Na página da sua loja, a barra de baixo tem os botões Comprar, Consultar e WhatsApp.</p><p>Produto, preço e textos desta página são de demonstração. ${esc(d.credito)}.</p>`
    : `<p><a href="/${esc(d.loja.slug)}"${previa ? ' target="_blank" rel="noopener"' : ''}>Ver tudo de ${esc(d.loja.nome)}</a></p>${d.loja.marca ? '<p>Feito com MenuReal</p>' : ''}`;
  return `<footer class="fim">${miolo}</footer>`;
}
function barraDeAcoes(d, a, comprar) {
  if (a.demo) return `<div class="acoes acoes--demo"><a class="bt bt--acao" href="/criar">Criar a página do meu produto</a></div>`;
  const zap = a.whatsapp ? `<a class="bt bt--linha" data-ev="consultar" href="${esc(a.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a>` : '';
  const cons = a.consultar ? `<button class="bt ${comprar ? 'bt--linha' : 'bt--acao'}" type="button" data-consultar>Consultar</button>` : '';
  return comprar || cons || zap ? `<div class="acoes">${comprar}${cons}${zap}</div>` : '';
}

/** Dados que o navegador precisa para dar vida à página (o texto já está no HTML). */
export const semFechar = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

export const ICONE_DO_SITE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%230B0B0C'/%3E%3Cpath d='M32 13 50 23v18L32 51 14 41V23z' fill='none' stroke='%23E2B15B' stroke-width='4' stroke-linejoin='round'/%3E%3Cpath d='M14 23l18 10 18-10M32 33v18' fill='none' stroke='%23E2B15B' stroke-width='4' stroke-linejoin='round'/%3E%3C/svg%3E";
export function pagina(d, { origem, caminho, previa = false, vitrine = false } = {}) {
  const link = origem + caminho, t = tema(d), f = d.fotos[0], p = d.produto, titulo = p.nome + (d.demo ? ' (demonstração)' : ' | ' + d.loja.nome);
  const desc = [p.preco > 0 ? brl(p.preco) : '', dividirDescricao(d.descricao)[0] || 'Toque nas partes da foto para conhecer cada detalhe.'].filter(Boolean).join('. ').replace(/\s+/g, ' ').slice(0, 200);
  const imagem = d.og || (f && f.m), abs = (u) => origem + '/' + u;
  const metas = [['property', 'og:type', 'product'], ['property', 'og:site_name', d.demo ? 'MenuReal' : d.loja.nome], ['property', 'og:title', p.nome], ['property', 'og:description', desc], ['property', 'og:url', link], ['property', 'og:locale', 'pt_BR'],
    ...(imagem ? [['property', 'og:image', abs(imagem)], ['name', 'twitter:card', 'summary_large_image']] : []), ...(p.preco > 0 && !d.demo ? [['property', 'product:price:amount', p.preco.toFixed(2)], ['property', 'product:price:currency', 'BRL']] : [])];
  const google = d.demo || previa ? null : { '@context': 'https://schema.org', '@type': 'Product', name: p.nome, description: d.descricao || undefined, category: p.categoria || undefined, image: d.fotos.slice(0, 4).map((x) => abs(x.g)),
    offers: p.preco > 0 ? { '@type': 'Offer', price: p.preco.toFixed(2), priceCurrency: 'BRL', url: link, availability: 'https://schema.org/' + (p.esgotado || d.disponibilidade === 'esgotado' ? 'OutOfStock' : d.disponibilidade === 'encomenda' ? 'PreOrder' : 'InStock'), seller: { '@type': 'Organization', name: d.loja.nome } } : undefined };
  return `<!doctype html>
<html lang="pt-BR" data-tom="${t.escuro ? 'escuro' : 'claro'}" data-fonte="${esc(d.loja.fonte || 'moderno')}"${d.fotos.some((x) => cortes(x)[2]) ? ' data-foto="cheia"' : ''}${vitrine ? ' data-modo="vitrine"' : ''} style="${estiloDoTema(t)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="${t.amb}">
<link rel="canonical" href="${esc(link)}">
${d.demo ? '' : metas.map(([k, n, v]) => `<meta ${k}="${n}" content="${esc(v)}">`).join('\n')}
<link rel="icon" href="${d.loja.logo && !d.demo ? '/' + esc(d.loja.logo) : ICONE_DO_SITE}">
<link rel="preload" href="/vendor/fontes/inter.woff2" as="font" type="font/woff2" crossorigin>
<style>@view-transition{navigation:auto}</style>
<link rel="stylesheet" href="/assets/exp/exp.css">
${['conteudo', 'modelo', 'camera', 'explorador'].map((m) => `<link rel="modulepreload" href="/assets/exp/${m}.mjs">`).join('')}
${google ? `<script type="application/ld+json">${semFechar(google)}</script>` : ''}
</head>
<body>${corpo(d, { link, previa, vitrine })}
<script type="application/json" id="dados">${semFechar({ d, link })}</script>
<script type="module" src="/assets/exp/pagina.mjs"></script>
</body>
</html>`;
}

/** Endereço sem página no ar. */
export function paginaIndisponivel({ titulo, texto, elo }) {
  return `<!doctype html><html lang="pt-BR" data-tom="claro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(titulo)}</title><link rel="icon" href="${ICONE_DO_SITE}"><link rel="stylesheet" href="/assets/exp/exp.css"></head>
<body class="indisponivel"><main><h1>${esc(titulo)}</h1><p>${esc(texto)}</p>${elo ? `<p><a class="bt bt--acao" href="${esc(elo.href)}">${esc(elo.texto)}</a></p>` : ''}</main></body></html>`;
}
