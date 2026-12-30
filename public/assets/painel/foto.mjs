/* =========================================================================
   MenuReal, painel: preparo das fotos no aparelho
   Cada foto vira três tamanhos novos (sem a localização que o celular grava).
   Aqui também se descobre a cor do fundo e onde o produto está: é o que faz a
   página do cliente continuar a cor da foto e enquadrar o produto sozinha.
   ========================================================================= */
import { cortes } from '../exp/camera.mjs';

const TAM = { g: [2048, 0.84, 3_300_000], m: [1080, 0.82, 850_000], p: [360, 0.78, 150_000] };

async function abrir(arquivo) {
  if ('createImageBitmap' in window) { try { return await createImageBitmap(arquivo, { imageOrientation: 'from-image' }); } catch { /* tenta do outro jeito */ } }
  const url = URL.createObjectURL(arquivo);
  try { const i = new Image(); i.src = url; await i.decode(); return i; } finally { setTimeout(() => URL.revokeObjectURL(url), 10_000); }
}
function desenhar(fonte, l, a, lado, fundo) {
  const k = Math.min(1, lado / Math.max(l, a)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(l * k)); c.height = Math.max(1, Math.round(a * k));
  const x = c.getContext('2d', lado <= 400 ? { willReadFrequently: true } : undefined); x.imageSmoothingQuality = 'high';
  if (fundo) { x.fillStyle = fundo; x.fillRect(0, 0, c.width, c.height); }
  x.drawImage(fonte, 0, 0, c.width, c.height); return c;
}
const blob = (c, tipo, q) => new Promise((ok) => c.toBlob(ok, tipo, q));
let temWebp = null;
const prende = (v, a, b) => Math.min(b, Math.max(a, v));
/** WebP quando o navegador sabe gravar; senão, JPEG. Baixa a qualidade até caber. */
export async function gravar(c, q, limite) {
  for (let i = 0; i < 5; i++, q -= 0.12) {
    let b = temWebp === false ? null : await blob(c, 'image/webp', q);
    if (temWebp === null) temWebp = Boolean(b && b.type === 'image/webp');
    if (!temWebp) b = await blob(c, 'image/jpeg', q);
    if (!b) break;
    if (b.size <= limite) return b;
  }
  throw new Error('Não consegui preparar esta foto neste aparelho. Tente uma versão menor.');
}
const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();

/** Foto recortada (PNG transparente): escolhe um fundo que combina com o produto e dá contraste. */
function fundoPara(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0, vazio = 0, r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) { vazio++; continue; } n++; r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  if (vazio < (d.length / 4) * 0.01) return '';
  if (!n) return '#EDEEF0';
  r /= n; g /= n; b /= n;
  const claro = (0.3 * r + 0.59 * g + 0.11 * b) / 255 > 0.76, m = (v) => (claro ? v * 0.35 + 118 : v * 0.13 + 255 * 0.8);
  return hex(m(r), m(g), m(b));
}
/**
 * Cor do fundo, se a página pode continuar essa cor (`lisa`) e onde está o produto.
 * Um lado liso encosta na página sem emenda. Se o produto está cortado por um ou dois lados da foto, ela ainda é lisa,
 * e `sujeito` vai até a borda desses lados: é assim que a câmera sabe que ali o corte não pode aparecer.
 */
export function analisar(c) {
  const l = c.width, a = c.height, d = c.getContext('2d').getImageData(0, 0, l, a).data, t = Math.max(2, Math.round(Math.min(l, a) * 0.025));
  const meio = (is) => [0, 1, 2].map((k) => { const v = is.map((i) => d[i + k]).sort((p, q) => p - q); return v[v.length >> 1] || 0; }), longe = (i, m) => Math.hypot(d[i] - m[0], d[i + 1] - m[1], d[i + 2] - m[2]);
  const area = (x0, x1, y0, y1) => { const v = []; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) v.push((y * l + x) * 4); return v; }, parte = (is, m) => is.filter((i) => longe(i, m) <= 20).length / is.length;
  const lados = [area(0, t, 0, a), area(l - t, l, 0, a), area(0, l, 0, t), area(0, l, a - t, a)], borda = [...area(0, l, 0, t), ...area(0, l, a - t, a), ...area(0, t, t, a - t), ...area(l - t, l, t, a - t)];
  let cor = meio(borda), lisa = parte(borda, cor) >= 0.93, cortes = [false, false, false, false];
  if (!lisa) {
    // o fundo é a cor que mais se repete nos cantos; com dois lados lisos ou mais, o resto é o produto cortado pela borda
    const m = t * 2, cantos = [area(0, m, 0, m), area(l - m, l, 0, m), area(0, m, a - m, a), area(l - m, l, a - m, a)].map((is) => ({ is, m: meio(is) })).filter((q) => parte(q.is, q.m) >= 0.9);
    for (const q of cantos) {
      const fundo = meio(cantos.filter((o) => Math.hypot(...o.m.map((v, k) => v - q.m[k])) <= 20).flatMap((o) => o.is)), liso = lados.map((is) => parte(is, fundo) >= 0.95), n = liso.filter(Boolean).length;
      if (n >= 2 && (!lisa || n > 4 - cortes.filter(Boolean).length)) { lisa = true; cor = fundo; cortes = liso.map((v) => !v); }
    }
  }
  let sujeito = null;
  if (lisa) {
    const col = new Uint16Array(l), lin = new Uint16Array(a);
    for (let y = 0; y < a; y++) for (let x = 0; x < l; x++) if (longe((y * l + x) * 4, cor) > 30) { col[x]++; lin[y]++; }
    const faixa = (v, min) => { let i = 0, f = v.length - 1; while (i < f && v[i] < min) i++; while (f > i && v[f] < min) f--; return [i, f]; };
    const [x0, x1] = faixa(col, Math.max(2, a * 0.015)), [y0, y1] = faixa(lin, Math.max(2, l * 0.015)), g = 0.012;
    if (x1 - x0 > l * 0.06 && y1 - y0 > a * 0.06) {
      const e = cortes[0] ? 0 : Math.max(0, x0 / l - g), dir = cortes[1] ? 1 : Math.min(1, (x1 + 1) / l + g), c0 = cortes[2] ? 0 : Math.max(0, y0 / a - g), b = cortes[3] ? 1 : Math.min(1, (y1 + 1) / a + g);
      sujeito = [e, c0, dir - e, b - c0].map((v) => Math.round(v * 1e4) / 1e4);
    } else if (cortes.some(Boolean)) lisa = false;
  }
  return { cor: hex(...cor), lisa, sujeito };
}
/** Luz e nitidez: só avisa, nunca impede. */
function avaliar(c) {
  const l = c.width, a = c.height, d = c.getContext('2d').getImageData(0, 0, l, a).data, g = new Float32Array(l * a), B = 8, lb = Math.floor(l / B), ab = Math.floor(a / B), blocos = [];
  let soma = 0; for (let i = 0; i < g.length; i++) { g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; soma += g[i]; }
  for (let by = 0; by < B; by++) for (let bx = 0; bx < B; bx++) {
    let s = 0, s2 = 0, n = 0;
    for (let y = Math.max(1, by * ab); y < Math.min(a - 1, (by + 1) * ab); y++) for (let x = Math.max(1, bx * lb); x < Math.min(l - 1, (bx + 1) * lb); x++) { const i = y * l + x, v = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - l] - g[i + l]; s += v; s2 += v * v; n++; }
    blocos.push(n ? s2 / n - (s / n) ** 2 : 0);
  }
  blocos.sort((p, q) => q - p);
  const media = soma / g.length, nitidez = blocos.slice(0, 10).reduce((p, q) => p + q, 0) / 10;
  return media < 44 ? 'Esta foto está escura.' : nitidez < 60 * Math.max(0.35, Math.min(1, media / 110)) ? 'Esta foto parece tremida ou fora de foco.' : '';
}

/** → { partes: { g, m, p }, dados: { cor, lisa, sujeito, borrado }, url, aviso }. Lança erro com texto para a pessoa. */
export async function prepararFoto(arquivo) {
  if (arquivo.type && !arquivo.type.startsWith('image/')) throw new Error('“' + arquivo.name + '” não é uma foto. Use JPG, PNG ou WebP.');
  if (arquivo.size > 60_000_000) throw new Error('A foto “' + arquivo.name + '” passa de 60 MB. Use uma menor.');
  let img; try { img = await abrir(arquivo); } catch { throw new Error(/hei[cf]/i.test(arquivo.type + arquivo.name) ? 'Este navegador não abre fotos HEIC. Envie em JPG.' : 'Não consegui abrir “' + arquivo.name + '”. Use JPG, PNG ou WebP.'); }
  const l = img.width || img.naturalWidth, a = img.height || img.naturalHeight;
  if (Math.min(l, a) < 240) throw new Error('A foto “' + arquivo.name + '” é pequena demais (' + l + ' × ' + a + '). Use uma com pelo menos 240 pixels de cada lado.');
  const fundo = fundoPara(desenhar(img, l, a, 160)) || '#FFFFFF', g = desenhar(img, l, a, TAM.g[0], fundo), mini = desenhar(g, g.width, g.height, 200), partes = {};
  if (img.close) img.close();
  for (const k of ['g', 'm', 'p']) partes[k] = await gravar(k === 'g' ? g : desenhar(g, g.width, g.height, TAM[k][0]), TAM[k][1], TAM[k][2]);
  const lq = desenhar(g, g.width, g.height, 24), borrado = temWebp ? lq.toDataURL('image/webp', 0.4) : lq.toDataURL('image/jpeg', 0.45);
  const aviso = Math.max(l, a) < 900 ? 'Esta foto é pequena. De perto ela pode ficar borrada.' : avaliar(desenhar(g, g.width, g.height, 320));
  const dados = { ...analisar(mini), borrado };
  g.width = 0;                                                       // devolve a memória (celulares simples)
  return { partes, dados, url: URL.createObjectURL(partes.p), aviso };
}

const carregar = (src) => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error('Não consegui abrir a foto. Confira a internet.')); i.src = src; });
/** Pedaço da foto em volta de um ponto, para a IA olhar de perto. */
export async function recortar(f, x, y, area) {
  const img = await carregar('/' + f.g), w = img.naturalWidth, h = img.naturalHeight, lado = Math.min(w, h, Math.max(260, (area ? Math.max(area[0] * w, area[1] * h) : 0.2 * w) * 1.7));
  const c = document.createElement('canvas'), s = Math.min(1000, Math.round(lado)); c.width = c.height = s;
  c.getContext('2d').drawImage(img, Math.min(w - lado, Math.max(0, x * w - lado / 2)), Math.min(h - lado, Math.max(0, y * h - lado / 2)), lado, lado, 0, 0, s, s);
  return blob(c, 'image/jpeg', 0.86);
}
/** Foto em JPEG base64 (sem o prefixo), para o provedor de 3D. */
export async function paraJpeg(f, lado = 1600) {
  const img = await carregar('/' + f.g), c = desenhar(img, img.naturalWidth, img.naturalHeight, lado, '#FFFFFF');
  return c.toDataURL('image/jpeg', 0.9).split(',')[1];
}

/** Imagem que aparece quando alguém manda o link no WhatsApp (1200 × 630). */
export async function imagemDoLink({ foto: f, nome, preco, tema }) {
  const C = document.createElement('canvas'), W = 1200, H = 630, R = 56; C.width = W; C.height = H;
  const x = C.getContext('2d'), v = tema.vars, img = await carregar('/' + f.g), r = f.l / f.a;
  await Promise.all([document.fonts.load('640 80px "Titulo MR"'), document.fonts.load('600 40px "Inter MR"')]).catch(() => {});
  x.fillStyle = tema.amb; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = 'high';
  let X = 526;                                                       // onde acaba o texto
  if (f.lisa) {      // o produto grande, à direita, sobre a mesma cor da página
    const q = f.sujeito || [0, 0, 1, 1], h = H - R, [esq, dir, cima, baixo] = cortes(f), s = Math.max(Math.min(720 / q[2], (h * 0.86 * r) / q[3]), esq && dir ? W - 470 : 0, cima && baixo ? h * r : 0);
    let px = 800 - (q[0] + q[2] / 2) * s, py = h / 2 - ((q[1] + q[3] / 2) * s) / r;
    if (esq) px = Math.min(px, 470); if (dir) px = Math.max(px, W - s); if (cima) py = Math.min(py, 0); if (baixo) py = Math.max(py, h - s / r);      // o lado cortado encosta na borda
    x.drawImage(img, px, py, s, s / r);
    const g = x.createLinearGradient(esq ? 480 : 330, 0, esq ? 640 : 520, 0); g.addColorStop(0, tema.amb); g.addColorStop(1, tema.amb + '00'); x.fillStyle = g; x.fillRect(0, 0, 640, H);
  } else {           // foto comum: texto de um lado, foto do outro (nada escrito por cima do produto)
    const q = f.sujeito || [0.12, 0.07, 0.76, 0.86], h = H - R, maior = 730; let s = Math.min(h * r / (f.sujeito && r < 0.7 ? q[3] : 1), maior / (r > maior / h ? q[2] : 1));
    if (s / r > h * 0.93) s = Math.max(s, h * r);
    const w = Math.min(maior, s), a = s / r; X = Math.round(W - w);
    const c = document.createElement('canvas'), y = c.getContext('2d'); c.width = Math.ceil(w); c.height = h; y.imageSmoothingQuality = 'high';
    y.drawImage(img, prende(w / 2 - (q[0] + q[2] / 2) * s, w - s, 0), a >= h ? prende(h / 2 - (q[1] + q[3] / 2) * a, h - a, 0) : (h - a) / 2, s, a);
    x.fillStyle = v['--folha']; x.fillRect(0, 0, W, H);
    if (a < h - 1) {   // foto muito larga: a sobra em cima e embaixo se desfaz nas cores dela
      const g = y.createLinearGradient(0, (h - a) / 2, 0, (h + a) / 2); g.addColorStop(0, '#0000'); g.addColorStop(0.1, '#000'); g.addColorStop(0.9, '#000'); g.addColorStop(1, '#0000');
      y.globalCompositeOperation = 'destination-in'; y.fillStyle = g; y.fillRect(0, 0, w, h);
      x.save(); x.beginPath(); x.rect(X, 0, w, h); x.clip(); x.drawImage(desenhar(img, img.naturalWidth, img.naturalHeight, 20), X - w * 0.1, (h - (w * 1.2) / r) / 2 - h * 0.1, w * 1.2, Math.max(h * 1.2, (w * 1.2) / r)); x.restore();
    }
    x.drawImage(c, X, 0);
  }
  x.fillStyle = v['--tinta']; const largo = X - 90 + (f.lisa ? 34 : 0); let t = largo > 560 ? 96 : largo > 440 ? 84 : 74, linhas;
  do { x.font = `640 ${t}px "Titulo MR", sans-serif`; linhas = quebrar(x, nome, largo); t -= 6; } while ((linhas.length > 3 || linhas.some((k) => x.measureText(k).width > largo)) && t > 38);
  t += 6; for (let m = largo - 14; m > 160; m -= 14) { const k = quebrar(x, nome, m); if (k.length > linhas.length || k.some((y) => x.measureText(y).width > m)) break; linhas = k; }      // linhas de tamanho parecido
  const alto = linhas.length * t * 0.98, y0 = (H - R) / 2 - alto / 2 + t * 0.8 - (preco ? 26 : 0);
  linhas.forEach((k, i) => x.fillText(k, 56, y0 + i * t * 0.98));
  if (preco) { x.font = '600 40px "Inter MR", sans-serif'; x.fillText(preco, 58, y0 + (linhas.length - 1) * t * 0.98 + 66); }
  x.fillStyle = v['--fita']; x.fillRect(0, H - R, W, R); x.fillStyle = v['--sobre-fita'];
  for (let i = 0; i * 15 < W; i++) x.fillRect(i * 15, H - R, i % 10 === 5 ? 3 : 1.5, i % 10 === 5 ? 28 : 13);
  let b; for (let k = 0.86; k > 0.4; k -= 0.12) { b = await blob(C, 'image/jpeg', k); if (b.size < 420_000) break; }
  return b;
}
function quebrar(x, t, max) { const l = []; let k = ''; for (const p of String(t).split(/\s+/)) { if (k && x.measureText(k + ' ' + p).width > max) { l.push(k); k = p; } else k = k ? k + ' ' + p : p; } if (k) l.push(k); return l; }
