/* =========================================================================
   MenuReal: a câmera que anda pela foto
   Contas puras, sem tela. Uma câmera é { x, y, s }: o ponto da foto (0 a 1) que
   fica no centro da área livre e a largura, em pixels, com que a foto aparece.
   ========================================================================= */
export const prende = (v, a, b) => Math.min(b, Math.max(a, v));
export const suave = (t) => t * t * (3 - 2 * t);
export const saida = (t) => 1 - (1 - t) ** 3;
export const entradaSaida = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * A área `u` é onde o produto deve ficar (sem o que está por cima da foto). `u.v` é tudo que se vê do palco.
 * Menor e maior largura úteis: a foto inteira à vista, e a foto cobrindo tudo.
 */
export function limites(f, u) {
  const r = f.l / f.a, v = u.v || u;
  return { contem: Math.min(v.w, v.h * r), cobre: Math.max(v.w, v.h * r) };
}
/** Até onde dá para aproximar sem a foto ficar borrada nesta tela. */
export const nitidez = (f, dpr) => (f.l * 1.3) / prende(dpr || 1, 1, 2);

/** [esquerda, direita, em cima, embaixo]: lados em que o produto está cortado pela borda da foto. Esse corte não pode aparecer no meio do palco. */
const ENCOSTA = 0.002, COMPRIDA = 2.2;
export function cortes(f) {
  const q = f.sujeito, r = f.l / f.a;
  if (!f.lisa) return [true, true, true, true];
  if (!q) return [false, false, false, false];
  const h = r > 1 / COMPRIDA, v = r < COMPRIDA;                       // faixa muito comprida não fica presa no lado fino: iria parar num canto do palco
  return [h && q[0] < ENCOSTA, h && q[0] + q[2] > 1 - ENCOSTA, v && q[1] < ENCOSTA, v && q[1] + q[3] > 1 - ENCOSTA];
}

/** Um eixo: `c` é a fração da foto no centro da área livre (`meio`), `tam` o tamanho dela em pixels, de `a` a `b` o que se vê. */
function eixo(c, tam, meio, a, b, inicioPreso, fimPreso) {
  let p = meio - c * tam;
  if (inicioPreso && fimPreso) p = tam >= b - a ? prende(p, b - tam, a) : prende(meio - tam / 2, a, b - tam);
  else if (fimPreso) p = Math.max(p, b - tam);
  else if (inicioPreso) p = Math.min(p, a);
  return (meio - p) / tam;
}
/** Onde o corte da esquerda pode ficar: na capa do computador, no começo da área livre (o título está antes dela). */
const inicio = (f, u, v) => v.x + (f.lisa ? Math.max(0, u.x - v.x - 24) : 0);
/** Ajusta a câmera para não mostrar um corte: a borda da foto comum, ou o lado em que o produto encosta na borda. */
export function conter(c, f, u) {
  const [e, d, t, b] = cortes(f), v = u.v || u, h = (c.s * f.a) / f.l;
  return { x: eixo(f.lisa ? prende(c.x, 0, 1) : c.x, c.s, u.x + u.w / 2, inicio(f, u, v), v.x + v.w, e, d), y: eixo(f.lisa ? prende(c.y, 0, 1) : c.y, h, u.y + u.h / 2, v.y, v.y + v.h, t, b), s: c.s };
}

/** O que precisa aparecer na foto inteira: o produto e todos os pontos. Sem saber onde está o produto, vale o miolo da foto. */
export function enquadrar(f, pontos) {
  const q = f.sujeito || (f.lisa ? [0, 0, 1, 1] : [0.07, 0.07, 0.86, 0.86]), m = 0.035;
  let [x0, y0, x1, y1] = [q[0], q[1], q[0] + q[2], q[1] + q[3]];
  for (const p of pontos) { x0 = Math.min(x0, p.x - m); x1 = Math.max(x1, p.x + m); y0 = Math.min(y0, p.y - m); y1 = Math.max(y1, p.y + m); }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0);
  return [x0, y0, Math.min(1, x1) - x0, Math.min(1, y1) - y0];
}
/** A foto inteira, enquadrada pelo produto (e não pela borda da foto). */
export function deCasa(f, u) {
  const r = f.l / f.a, q = f.casa || f.sujeito || [0, 0, 1, 1], { contem, cobre } = limites(f, u), m = f.lisa ? 0.96 : 1;
  let s = Math.min((u.w * m) / q[2], (u.h * m * r) / q[3]);
  if (f.lisa) {
    const [e, d, t, b] = cortes(f), v = u.v || u; s = Math.min(s, contem * 2.2);
    if (e && d) s = Math.max(s, v.x + v.w - inicio(f, u, v));          // cortado dos dois lados: vai de ponta a ponta
    if (t && b) s = Math.max(s, v.h * r);
  } else s = prende(s, contem, cobre);
  return conter({ x: q[0] + q[2] / 2, y: q[1] + q[3] / 2, s }, f, u);
}
/** De perto, num ponto: quanto menor a região marcada, mais a câmera chega. */
export function noPonto(f, p, u, dpr) {
  const r = f.l / f.a, casa = deCasa(f, u).s, [aw, ah] = p.area || [0.17, 0.17 * r];
  const quer = Math.min((u.w * 0.56) / aw, (u.h * 0.56 * r) / ah), teto = Math.max(casa * 1.25, Math.min(casa * 3.6, nitidez(f, dpr)));
  const s = Math.max(prende(quer, casa * 1.25, teto), f.lisa ? 0 : limites(f, u).cobre), q = f.sujeito || [0, 0, 1, 1], folga = (u.h * 0.2) / (s / r);
  // sobe ou desce um pouco na direção do produto, para o ponto da borda não abrir um vazio
  return conter({ x: p.x, y: p.y + prende((q[1] + q[3] / 2 - p.y) * 0.45, -folga, folga), s }, f, u);
}
/** Posição da foto na tela para uma câmera. */
export const colocar = (c, f, u) => ({ x: u.x + u.w / 2 - c.x * c.s, y: u.y + u.h / 2 - c.y * (c.s * f.a / f.l), k: c.s });
/** Ponto da foto → ponto da tela, e o contrário. */
export const naTela = (c, f, u, x, y) => { const o = colocar(c, f, u); return [o.x + x * c.s, o.y + y * c.s * f.a / f.l]; };
export const naFoto = (c, f, u, px, py) => { const o = colocar(c, f, u); return [(px - o.x) / c.s, (py - o.y) / (c.s * f.a / f.l)]; };

/**
 * Caminho entre duas câmeras na mesma foto: recua, anda e aproxima, com velocidade constante para o olho.
 * van Wijk e Nuij, "Smooth and efficient zooming and panning" (2003).
 */
export function caminho(a, b, f, u, rho = 1.25) {
  const pr = f.a / f.l, w0 = u.w / a.s, w1 = u.w / b.s, dx = b.x - a.x, dy = (b.y - a.y) * pr, d2 = dx * dx + dy * dy, d = Math.sqrt(d2), r2 = rho * rho;
  if (d < 1e-5) {
    const S = Math.abs(Math.log(w1 / w0)) / rho;
    return { longo: S, em: (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, s: u.w / (w0 * (w1 / w0) ** t) }) };
  }
  const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d2) / (2 * w0 * r2 * d), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d2) / (2 * w1 * r2 * d);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), S = (r1 - r0) / rho;
  if (!Number.isFinite(S) || Math.abs(S) < 1e-6) return { longo: 0, em: (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, s: a.s + (b.s - a.s) * t }) };
  return { longo: Math.abs(S), em: (t) => {
    if (t >= 1) return { ...b };
    const s = t * S, cr0 = Math.cosh(r0), v = (w0 / (r2 * d)) * (cr0 * Math.tanh(rho * s + r0) - Math.sinh(r0));
    return { x: a.x + v * (b.x - a.x), y: a.y + v * (b.y - a.y), s: u.w / ((w0 * cr0) / Math.cosh(rho * s + r0)) };
  } };
}
