/* =========================================================================
   MenuReal: o explorador da foto
   A régua é o controle: arrastou a régua, a câmera anda pelo produto. Tocar num
   ponto faz a câmera voar até ele. Uma linha de cota liga o ponto à régua.
   Esta classe cuida só do palco (fotos, marcas, linha e régua); a página decide
   qual é a área livre da tela e o que mostrar em cada parada.
   ========================================================================= */
import { caminho, colocar, conter, cortes, deCasa, enquadrar, entradaSaida, limites, naFoto, naTela, nitidez, noPonto, prende, saida, suave } from './camera.mjs';

const $ = (s, r) => r.querySelector(s), $$ = (s, r) => [...r.querySelectorAll(s)];
const mistura = (a, b, t) => a + (b - a) * t;
const misturaCam = (a, b, t) => ({ x: mistura(a.x, b.x, t), y: mistura(a.y, b.y, t), s: Math.exp(mistura(Math.log(a.s), Math.log(b.s), t)) });

export class Explorador {
  /**
   * @param raiz     elemento .palco
   * @param d        dados da página
   * @param lista    paradas (ver modelo.mjs)
   * @param area     () => ({ x, y, w, h, ax, ay })  área livre do palco e lugar da agulha
   * @param aoAndar  ({ de, para, f })  a cada quadro: entre quais paradas estamos
   * @param aoParar  (i, porPessoa)     quando a régua assenta numa parada
   */
  constructor(raiz, d, lista, { area, aoAndar, aoParar, reduz = false }) {
    Object.assign(this, { raiz, d, lista, area, aoAndar, aoParar, reduz });
    this.f = d.fotos.map((f) => ({ ...f, casa: enquadrar(f, d.pontos.filter((p) => p.foto === f.id)) }));      // cada foto com o enquadramento da vista inteira
    this.cortes = this.f.map(cortes);
    this.quadro = $('.palco__quadro', raiz); this.cena = $('.cena', raiz); this.trilho = $('[data-trilho]', raiz);
    this.fotos = $$('.foto', raiz); this.marcas = $$('.marca', raiz).map((el) => ({ el, i: Number(el.dataset.i) }));
    this.linhas = $$('.linha-cota path', raiz); this.fundo = $('.palco__fundo', raiz);
    this.itens = this.trilho ? $$('li', this.trilho) : []; this.fita = this.trilho && this.trilho.firstElementChild; this.longe = 0;
    this.pos = 0; this.atual = 0; this.modo = 'regua'; this.livre = null; this.voo = null; this.ajuste = null; this.vistas = new Set([0]);
    this.ligado = new AbortController();
    this.nivel = d.fotos.map(() => 0);           // 0 nada, 1 média, 2 grande
    this.pedido = 0;
    this.eventos();
  }
  desligar() { this.ligado.abort(); this.tamanho && this.tamanho.disconnect(); cancelAnimationFrame(this.pedido); }

  // -------------------------------------------------------------------------
  // Medidas
  // -------------------------------------------------------------------------
  medir() {
    this.L = this.quadro.clientWidth; this.A = this.quadro.clientHeight;
    this.passo = this.itens[0] ? this.itens[0].offsetWidth : 1;
    const u = this.area();
    this.base = this.f.map((f) => Math.max(200, Math.round(limites(f, u).contem)));
    this.fotos.forEach((el, i) => { const f = this.f[i]; el.style.width = this.base[i] + 'px'; el.style.height = this.base[i] * f.a / f.l + 'px'; });
  }
  /** Assume a foto que o servidor já desenhou, do ponto em que ela está, e faz a aproximação de abertura. */
  comecar(i = 0) {
    const el = this.fotos[0], q = el && el.getBoundingClientRect(), p = this.quadro.getBoundingClientRect();
    this.medir();
    const u = this.area(), f = this.f[0];
    let de = null;
    if (q && q.width) {
      const img = $('img', el), e = img ? getComputedStyle(img) : {}, k = e.objectFit === 'cover' ? Math.max : Math.min, s = k(q.width, q.height * f.l / f.a), h = s * f.a / f.l, [px, py] = String(e.objectPosition || '50% 50%').split(' ').map((v) => parseFloat(v) / 100);
      const x0 = q.left - p.left + (q.width - s) * px, y0 = q.top - p.top + (q.height - h) * py; de = { x: (u.x + u.w / 2 - x0) / s, y: (u.y + u.h / 2 - y0) / h, s };
    }
    this.cena.classList.add('viva'); this.nivel[0] = 1;
    this.tamanho = new ResizeObserver(() => { const l = this.L, a = this.A; if (this.quadro.clientWidth !== l || Math.abs(this.quadro.clientHeight - a) > 1) { this.medir(); this.alinhar(); this.pedir(); } });
    this.tamanho.observe(this.quadro);
    if (de && !this.reduz && !i) { this.voo = { de: { foto: 0, cam: de }, deI: 0, para: 0, posDe: 0, t0: performance.now(), dur: 1500, curva: saida, abertura: true }; this.modo = 'voo'; }
    else { this.pos = this.atual = i; this.alinhar(); }
    this.pedir();
    const depois = () => this.adiantar();
    if (document.readyState === 'complete') depois(); else addEventListener('load', depois, { once: true, signal: this.ligado.signal });
  }
  camDe(i) {
    const s = this.lista[i], f = this.f[s.foto], u = this.u;
    return { foto: s.foto, cam: s.ponto ? noPonto(f, s.ponto, u, devicePixelRatio) : deCasa(f, u) };
  }

  // -------------------------------------------------------------------------
  // Trajetos: na mesma foto a câmera voa; entre fotos, uma recua e some enquanto a outra chega
  // -------------------------------------------------------------------------
  trajeto(a, b) {
    const fa = this.f[a.foto], fb = this.f[b.foto], u = this.u;
    if (a.foto === b.foto) { const c = caminho(a.cam, b.cam, fa, u); return { longo: c.longo, em: (t) => [{ foto: a.foto, cam: conter(c.em(t), fa, u), alfa: 1 }] }; }
    const casaA = deCasa(fa, u), casaB = deCasa(fb, u), longe = { ...casaA, s: casaA.s * 0.93 }, chega = caminho({ ...casaB, s: casaB.s * 1.12 }, b.cam, fb, u);
    const ida = caminho(a.cam, longe, fa, u), sentido = b.foto > a.foto ? 1 : -1;
    return { longo: 1.4, em: (t) => {
      const ta = prende(t / 0.62, 0, 1), tb = prende((t - 0.3) / 0.7, 0, 1), desvio = 0.05 * (1 - saida(tb)) * sentido;
      const ca = ida.em(suave(ta)), cb = chega.em(saida(tb));
      return [{ foto: a.foto, cam: ca, alfa: 1 - suave(prende((t - 0.42) / 0.26, 0, 1)) }, { foto: b.foto, cam: { ...cb, x: cb.x - desvio * u.w / cb.s }, alfa: suave(prende((t - 0.3) / 0.28, 0, 1)) }];
    } };
  }

  // -------------------------------------------------------------------------
  // Um quadro
  // -------------------------------------------------------------------------
  pedir() { if (!this.pedido) this.pedido = requestAnimationFrame((t) => { this.pedido = 0; this.desenhar(t); }); }
  desenhar(agora) {
    const u = this.u = this.area();
    if (this.trilho && this.larguraDaRegua !== u.ax) { this.larguraDaRegua = u.ax; this.fita.style.setProperty('--meio', u.ax + 'px'); }
    let camadas, onde, mais = false;
    if (this.modo === 'voo') {
      const v = this.voo, t = v.dur ? prende((agora - v.t0) / v.dur, 0, 1) : 1, e = t >= 1 ? 1 : v.curva(t);
      camadas = this.trajeto(v.de, this.camDe(v.para)).em(e);
      this.pos = mistura(v.posDe, v.para, e);
      if (this.trilho && !v.abertura) this.trilho.scrollLeft = this.pos * this.passo;
      onde = { de: v.deI, para: v.para, f: e };
      if (t >= 1) { this.modo = 'regua'; this.voo = null; this.pos = v.para; if (this.trilho) { this.trilho.classList.remove('solta'); this.trilho.scrollLeft = this.pos * this.passo; } if (!v.abertura) this.assentar(v.para, v.pessoa); else { this.raiz.classList.add('pronta'); this.aoAbrir && this.aoAbrir(); } }
      else mais = true;
    } else if (this.modo === 'livre') {
      camadas = [{ foto: this.livre.foto, cam: this.livre.cam, alfa: 1 }];
      onde = { de: this.atual, para: this.atual, f: 0 };
    } else {
      const i = Math.floor(this.pos + 1e-4), f = this.pos - i;
      if (f < 0.002 || i + 1 >= this.lista.length) { camadas = [{ ...this.camDe(Math.min(i, this.lista.length - 1)), alfa: 1 }]; onde = { de: i, para: i, f: 0 }; }
      else { camadas = this.trajeto(this.camDe(i), this.camDe(i + 1)).em(suave(f)); onde = { de: i, para: i + 1, f }; }
    }
    if (this.ajuste) {      // continua de onde a câmera estava, sem tranco
      const a = this.ajuste, t = prende((agora - a.t0) / a.dur, 0, 1), alvo = camadas.find((c) => c.foto === a.foto);
      if (t < 1 && alvo) { alvo.cam = misturaCam(a.cam, alvo.cam, saida(t)); mais = true; } else this.ajuste = null;
    }
    this.camadas = camadas;
    if (this.fita && this.pos > this.longe && !this.convite) { this.longe = this.pos; this.fita.style.setProperty('--ate', this.pos.toFixed(3)); }     // a fita fica dourada até onde a pessoa já foi
    this.pintar(camadas, onde, u);
    this.aoAndar(onde);
    if (mais) this.pedir();
  }
  pintar(camadas, onde, u) {
    const viva = new Map(camadas.map((c) => [c.foto, c])), dom = camadas.reduce((a, b) => (b.alfa > a.alfa ? b : a));
    this.fotos.forEach((el, i) => {
      const c = viva.get(i);
      if (!c || c.alfa < 0.004) { if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden'; return; }
      if (!this.nivel[i]) this.carregar(i, 1);
      const o = colocar(c.cam, this.f[i], u);
      el.style.visibility = 'visible'; el.style.opacity = c.alfa; el.style.zIndex = c === dom ? 2 : 1;
      el.style.transform = `translate3d(${o.x.toFixed(2)}px,${o.y.toFixed(2)}px,0) scale(${(o.k / this.base[i]).toFixed(5)})`;
      if (o.k * Math.min(2, devicePixelRatio) > 1080 && this.nivel[i] === 1) this.carregar(i, 2);
      if (this.cortes[i].some(Boolean)) this.bordas(el, o, i, u.v || u);
    });
    if (this.fotoNoFundo !== dom.foto) { this.fotoNoFundo = dom.foto; const f = this.f[dom.foto]; this.fundo.style.backgroundImage = !f.lisa && f.borrado ? `url("${f.borrado}")` : 'none'; this.quadro.style.setProperty('--foto', f.cor); }
    // marcas: ficam do mesmo tamanho, só mudam de lugar
    const f = this.f[dom.foto], foco = Math.max(this.focoDe(onde, onde.de), this.focoDe(onde, onde.para)), ativa = onde.f < 0.5 ? onde.de : onde.para, noPontoAgora = this.lista[ativa] && this.lista[ativa].ponto && this.modo !== 'livre';
    let ponta = null;
    for (const m of this.marcas) {
      const p = this.lista[m.i].ponto, aqui = this.lista[m.i].foto === dom.foto;
      if (!aqui || dom.alfa < 0.6) { if (!m.fora) { m.el.classList.add('fora'); m.fora = true; } continue; }
      const [x, y] = naTela(dom.cam, f, u, p.x, p.y), fora = x < 6 || x > (u.lado || this.L) - 6 || y < u.y - 30 || y > this.A - 6;
      if (fora !== m.fora) { m.el.classList.toggle('fora', fora); m.fora = fora; }
      m.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      const e = m.i === ativa && noPontoAgora;
      if (m.ativa !== e) { m.ativa = e; m.el.classList.toggle('ativa', e); m.el.setAttribute('aria-current', e ? 'true' : 'false'); }
      if (e && !fora) ponta = [x, y];
    }
    this.marcasLonge = Boolean(noPontoAgora); this.quadro.classList.toggle('de-perto', this.marcasLonge);
    this.linha(ponta, u, ponta ? prende((foco - 0.55) / 0.45, 0, 1) : 0);
  }
  /** Um corte que não coube fora do palco se desfaz no fundo, em vez de terminar numa linha reta. */
  bordas(el, o, i, v) {
    const f = this.f[i], h = (o.k * f.a) / f.l, c = this.cortes[i], d = [o.x > v.x + 1.5, o.x + o.k < v.x + v.w - 1.5, o.y > v.y + 1.5, o.y + h < v.y + v.h - 1.5], k = d.join();
    if (el.bordas === k) return;
    el.bordas = k; if (!f.lisa) el.classList.toggle('foto--borda', d.some(Boolean));
    ['--fe', '--fd', '--fc', '--fb'].forEach((n, j) => { if (c[j]) el.style.setProperty(n, d[j] ? '9%' : '0%'); });
  }
  focoDe(o, i) { return o.de === o.para ? 1 : i === o.de ? 1 - o.f : o.f; }
  /** Linha de cota: do ponto até a agulha da régua. */
  linha(p, u, cresce) {
    const el = this.linhas;
    if (!p || !this.trilho || cresce <= 0) { if (this.temLinha) { el.forEach((x) => { x.style.opacity = 0; }); this.temLinha = false; } return; }
    const [x, y0] = p, y = y0 + 17, fim = u.ay, joelho = Math.max(y + 6, Math.min(fim - 22, y + Math.max(14, (fim - y) * 0.72))), raio = Math.min(9, Math.abs(x - u.ax) / 2, Math.max(0, fim - joelho)), v = Math.sign(u.ax - x);
    const d = Math.abs(x - u.ax) < 1.5 ? `M${x.toFixed(1)} ${y.toFixed(1)}V${fim}` : `M${x.toFixed(1)} ${y.toFixed(1)}V${(joelho - raio).toFixed(1)}q0 ${raio} ${v * raio} ${raio}H${(u.ax - v * raio).toFixed(1)}q${v * raio} 0 ${v * raio} ${raio}V${fim}`;
    el.forEach((e) => { e.setAttribute('d', d); e.setAttribute('pathLength', 1); e.style.strokeDashoffset = 1 - cresce; e.style.opacity = 1; });
    this.temLinha = true;
  }

  // -------------------------------------------------------------------------
  // Andar
  // -------------------------------------------------------------------------
  /** Voa direto até uma parada. */
  irPara(i, { pessoa = true, curva = entradaSaida, dur } = {}) {
    i = prende(i, 0, this.lista.length - 1);
    this.u = this.area();
    const dom = this.exibida(), para = this.camDe(i), saiuDoLivre = this.modo === 'livre';
    if (saiuDoLivre) this.sairDoLivre(false);
    if (i === this.atual && this.modo === 'regua' && Math.abs(this.pos - i) < 0.002 && !saiuDoLivre) { this.assentar(i, pessoa); return; }
    const t = this.trajeto(dom, para), d = this.reduz ? 0 : dur || prende(620 + t.longo * 430, 720, 1650);
    this.ajuste = null;
    this.voo = { de: dom, deI: this.atual, para: i, posDe: this.pos, t0: performance.now(), dur: d, curva, pessoa };
    this.modo = 'voo'; this.raiz.classList.add('pronta');               // quem sai antes do fim da abertura também vê as marcas
    if (this.trilho) this.trilho.classList.add('solta');
    if (this.lista[i].foto !== dom.foto && !this.nivel[this.lista[i].foto]) this.carregar(this.lista[i].foto, 1);
    this.pedir();
  }
  /** Convite: a régua anda um pouco e volta, uma vez, para mostrar que ela se mexe. */
  convidar() {
    if (this.reduz || !this.trilho || this.modo !== 'regua' || this.pos || this.lista.length < 2) return;
    const t0 = performance.now(), eu = this.convite = {}; this.trilho.classList.add('solta');
    const passo = (t) => {
      if (this.convite !== eu || this.ligado.signal.aborted) return;
      const k = prende((t - t0) / 1500, 0, 1); this.pos = k < 1 ? 0.13 * Math.sin(Math.PI * suave(k)) : 0;
      this.trilho.scrollLeft = this.pos * this.passo; this.pedir();
      if (k < 1) requestAnimationFrame(passo); else { this.convite = null; this.trilho.classList.remove('solta'); }
    };
    requestAnimationFrame(passo);
  }
  passar(n) { this.irPara((this.modo === 'voo' ? this.voo.para : this.atual) + n); }
  /** O que está na tela agora (a foto mais visível e a câmera dela). */
  exibida() { const c = (this.camadas || []).reduce((a, b) => (!a || b.alfa > a.alfa ? b : a), null); return c ? { foto: c.foto, cam: c.cam } : this.camDe(this.atual); }
  alinhar() { if (this.trilho) { this.trilho.classList.add('solta'); this.trilho.scrollLeft = this.pos * this.passo; requestAnimationFrame(() => { if (this.modo === 'regua') this.trilho.classList.remove('solta'); }); } }
  assentar(i, pessoa) {
    const mudou = i !== this.atual; this.atual = i;
    this.vistas.add(i);
    this.itens.forEach((li, k) => { li.classList.toggle('vista', this.vistas.has(k)); li.classList.toggle('atual', k === i); const b = li.firstElementChild; b.tabIndex = k === i ? 0 : -1; if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    this.aoParar(i, pessoa, mudou);
  }
  /** A pessoa pegou a régua (ou a foto): larga o voo e segue a mão. */
  pegar() {
    if (this.modo === 'livre') { const e = this.exibida(); this.sairDoLivre(false); this.ajuste = { ...e, t0: performance.now(), dur: 320 }; }
    if (this.modo === 'voo') { const e = this.exibida(); this.modo = 'regua'; this.voo = null; this.ajuste = { ...e, t0: performance.now(), dur: 320 }; if (this.trilho) this.trilho.classList.remove('solta'); this.raiz.classList.add('pronta'); }
  }
  rolou() {
    if (this.modo === 'voo' || !this.trilho || this.convite) return;
    const p = prende(this.trilho.scrollLeft / this.passo, 0, this.lista.length - 1);
    clearTimeout(this.quieto);
    this.quieto = setTimeout(() => { if (this.modo === 'regua' && !this.arrasto) { const i = Math.round(this.pos); if (Math.abs(this.pos - i) < 0.03) { this.pos = i; this.assentar(i, true); this.pedir(); } } }, 130);
    if (Math.abs(p - this.pos) < 0.0015) return;
    if (this.modo === 'livre') this.pegar();
    this.pos = p; this.pedir();
  }

  // -------------------------------------------------------------------------
  // Zoom livre
  // -------------------------------------------------------------------------
  escala() { const { foto, cam } = this.exibida(); return { min: deCasa(this.f[foto], this.u).s, max: Math.max(deCasa(this.f[foto], this.u).s * 1.6, nitidez(this.f[foto], devicePixelRatio) * 1.7), s: cam.s }; }
  /** Aproxima mantendo o lugar (px, py) da tela parado. */
  zoomEm(px, py, fator, anima = false) {
    if (this.modo === 'voo') return;
    const { foto, cam } = this.exibida(), f = this.f[foto], u = this.u, lim = this.escala();
    const s = prende(cam.s * fator, lim.min * 0.85, lim.max), [fx, fy] = naFoto(cam, f, u, px, py), k = f.a / f.l;
    const nova = conter({ x: fx + (u.x + u.w / 2 - px) / s, y: fy + (u.y + u.h / 2 - py) / (s * k), s }, f, u);
    if (this.modo !== 'livre') { this.modo = 'livre'; this.raiz.classList.add('livre'); this.avisarZoom(true); }
    if (anima && !this.reduz) this.ajuste = { foto, cam, t0: performance.now(), dur: 420 };
    this.livre = { foto, cam: nova };
    if (this.nivel[foto] < 2) this.carregar(foto, 2);
    this.pedir();
  }
  mover(dx, dy) {
    const { foto, cam } = this.livre, f = this.f[foto], k = f.a / f.l;
    this.livre.cam = conter({ x: cam.x - dx / cam.s, y: cam.y - dy / (cam.s * k), s: cam.s }, f, this.u); this.pedir();
  }
  sairDoLivre(volta = true) {
    if (this.modo !== 'livre') return;
    const e = this.exibida(); this.modo = 'regua'; this.livre = null; this.raiz.classList.remove('livre'); this.avisarZoom(false);
    if (volta) { this.ajuste = { ...e, t0: performance.now(), dur: this.reduz ? 1 : 480 }; this.pedir(); }
  }
  avisarZoom(sim) { this.aoZoom && this.aoZoom(sim); }
  alternarZoom() { if (this.modo === 'livre') this.sairDoLivre(); else { const u = this.u, { s, max } = this.escala(); this.zoomEm(u.x + u.w / 2, u.y + u.h / 2, Math.min(2, max / s), true); } }

  // -------------------------------------------------------------------------
  // Fotos: a média primeiro, a grande quando a câmera chega perto
  // -------------------------------------------------------------------------
  async carregar(i, nivel) {
    if (this.nivel[i] >= nivel) return;
    const antes = this.nivel[i], f = this.f[i], el = this.fotos[i];
    this.nivel[i] = nivel;
    const img = new Image(); img.alt = f.legenda || ''; img.draggable = false; img.decoding = 'async'; img.src = '/' + (nivel === 2 ? f.g : f.m);
    el.classList.add('chegando');
    try { await img.decode(); } catch { if (!img.naturalWidth) { this.nivel[i] = antes; el.classList.remove('chegando'); if (!antes) { el.classList.add('falhou'); } return; } }
    if (this.nivel[i] !== nivel) return;                    // chegou outra maior no meio do caminho
    el.classList.remove('chegando', 'falhou');
    const velha = el.querySelector('img');
    if (velha) { img.alt = velha.alt; el.append(img); requestAnimationFrame(() => requestAnimationFrame(() => velha.remove())); } else el.append(img);
    this.pedir();
  }
  async adiantar() {
    const pouca = navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || ''));
    if (pouca) return;
    for (let i = 1; i < this.f.length; i++) { if (this.ligado.signal.aborted) return; await this.carregar(i, 1); }
    if (!this.ligado.signal.aborted && this.nivel[0] === 1) await this.carregar(0, 2);
  }

  // -------------------------------------------------------------------------
  // Mãos, mouse e teclado
  // -------------------------------------------------------------------------
  eventos() {
    const signal = this.ligado.signal, ouvir = (el, t, f, o) => el && el.addEventListener(t, f, { signal, ...o }), q = this.quadro, t = this.trilho;
    if (t) {
      ouvir(t, 'scroll', () => this.rolou(), { passive: true });
      ouvir(t, 'touchstart', () => { this.interrompeu(); this.pegar(); }, { passive: true });
      ouvir(t, 'wheel', (e) => { if (e.ctrlKey) return; const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (!d) return; e.preventDefault(); this.interrompeu(); this.pegar(); this.roda(d); }, { passive: false });
      ouvir(t, 'pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 0) this.comecarArrasto(e, 1, t); });
      ouvir(t, 'click', (e) => { const b = e.target.closest('button[data-i]'); if (!b || this.arrastou) return; this.interrompeu(); this.aoEscolher(Number(b.dataset.i)); });
      ouvir(t, 'keydown', (e) => { const n = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; const alvo = n ? this.atual + n : e.key === 'Home' ? 0 : e.key === 'End' ? this.lista.length - 1 : null; if (alvo == null) return; e.preventDefault(); e.stopPropagation(); const i = prende(alvo, 0, this.lista.length - 1); this.interrompeu(); this.aoEscolher(i); this.itens[i].firstElementChild.focus({ preventScroll: true }); });
    }
    ouvir($('.marcas', this.raiz), 'click', (e) => { const b = e.target.closest('.marca'); if (b) { this.interrompeu(); this.aoEscolher(Number(b.dataset.i)); } });
    // na foto: um dedo de lado percorre a régua; dois dedos aproximam; com zoom, um dedo passeia
    const dedos = new Map(); let pinca = null;
    const local = (e) => { const r = q.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    ouvir(q, 'touchstart', (e) => { if (e.touches.length > 1 && !e.target.closest('.tresd')) e.preventDefault(); }, { passive: false });
    ouvir(q, 'gesturestart', (e) => e.preventDefault());
    ouvir(q, 'pointerdown', (e) => {
      if (e.target.closest('button, a, .tresd') || (e.pointerType === 'mouse' && e.button)) return;
      dedos.set(e.pointerId, local(e));
      if (dedos.size === 2) { const [a, b] = [...dedos.values()]; this.largarArrasto(false); if (this.modo === 'voo') this.pegar(); pinca = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; this.interrompeu(); return; }
      if (this.modo === 'livre') { this.pan = { p: local(e), id: e.pointerId }; q.setPointerCapture(e.pointerId); } else if (this.trilho) this.comecarArrasto(e, this.passo / Math.min(420, this.L * 0.5), q);
    });
    ouvir(q, 'pointermove', (e) => {
      if (!dedos.has(e.pointerId)) return;
      const p = local(e); dedos.set(e.pointerId, p);
      if (pinca && dedos.size === 2) {
        const [a, b] = [...dedos.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        this.zoomEm(c[0], c[1], d / pinca.d); if (this.modo === 'livre') this.mover(c[0] - pinca.c[0], c[1] - pinca.c[1]); pinca = { d, c };
      } else if (this.pan && this.pan.id === e.pointerId && this.modo === 'livre') { this.mover(p[0] - this.pan.p[0], p[1] - this.pan.p[1]); this.pan.p = p; }
    });
    const soltou = (e) => {
      if (!dedos.delete(e.pointerId)) return;
      if (pinca && dedos.size < 2) { pinca = null; if (this.modo === 'livre') { const { min, s } = this.escala(); if (s < min * 1.08) this.sairDoLivre(); else if (dedos.size) this.pan = { p: [...dedos.values()][0], id: [...dedos.keys()][0] }; } }
      else if (this.pan && this.pan.id === e.pointerId) this.pan = null;
    };
    ouvir(q, 'pointerup', soltou); ouvir(q, 'pointercancel', soltou);
    ouvir(q, 'dblclick', (e) => { if (e.target.closest('button, a, .tresd')) return; this.interrompeu(); const [x, y] = local(e); if (this.modo === 'livre') this.sairDoLivre(); else { const { s, max } = this.escala(); this.zoomEm(x, y, Math.min(2.2, max / s), true); } });
    ouvir(q, 'wheel', (e) => { if (!e.ctrlKey || e.target.closest('.tresd')) return; e.preventDefault(); this.interrompeu(); const [x, y] = local(e); this.zoomEm(x, y, Math.exp(-prende(e.deltaY, -60, 60) * 0.01)); clearTimeout(this.fimRoda); this.fimRoda = setTimeout(() => { if (this.modo === 'livre') { const { min, s } = this.escala(); if (s < min * 1.08) this.sairDoLivre(); } }, 220); }, { passive: false });
  }
  interrompeu() { if (this.convite) { this.convite = null; this.trilho.classList.remove('solta'); } this.aoMexer && this.aoMexer(); }
  /** Roda do mouse na régua: anda junto e assenta na parada mais próxima. */
  roda(d) {
    const t = this.trilho; t.classList.add('solta'); t.scrollLeft += prende(d, -120, 120) * 0.9;
    clearTimeout(this.fimRodaT); this.fimRodaT = setTimeout(() => this.irPara(Math.round(t.scrollLeft / this.passo), { curva: saida, dur: 380 }), 110);
  }
  comecarArrasto(e, k, alvo) {
    if (this.arrasto) return;
    const t = this.trilho, a = this.arrasto = { x: e.clientX, y: e.clientY, id: e.pointerId, k, ini: t.scrollLeft, andou: false, ult: [[e.timeStamp, e.clientX]], fim: new AbortController() };
    this.arrastou = false;
    const o = { signal: a.fim.signal };
    addEventListener('pointermove', (m) => {
      if (m.pointerId !== a.id) return;
      const dx = m.clientX - a.x;
      if (!a.andou) {
        if (Math.abs(dx) < 7 || Math.abs(m.clientY - a.y) > Math.abs(dx) * 1.3) return;
        a.andou = this.arrastou = true; a.x = m.clientX; this.interrompeu(); this.pegar(); a.ini = t.scrollLeft; t.classList.add('solta'); this.raiz.classList.add('arrastando');
        try { alvo.setPointerCapture(a.id); } catch { /* o dedo já saiu */ }
        return;
      }
      a.ult.push([m.timeStamp, m.clientX]); if (a.ult.length > 6) a.ult.shift();
      t.scrollLeft = a.ini - dx * k; this.rolou();
    }, o);
    const fim = (m) => { if (m.pointerId === a.id) this.largarArrasto(m.type === 'pointerup'); };
    addEventListener('pointerup', fim, o); addEventListener('pointercancel', fim, o);
  }
  largarArrasto(assenta) {
    const a = this.arrasto; if (!a) return;
    a.fim.abort(); this.arrasto = null; this.raiz.classList.remove('arrastando');
    if (a.andou) {
      const [t0, x0] = a.ult[0], [t1, x1] = a.ult[a.ult.length - 1], v = t1 > t0 ? (x1 - x0) / (t1 - t0) : 0, salto = prende((-v * a.k * 170) / this.passo, -1, 1);
      this.irPara(assenta ? Math.round(this.pos + salto) : Math.round(this.pos), { curva: saida, dur: 460 });
      setTimeout(() => { this.arrastou = false; }, 0);
    }
  }
  /** Tocar numa parada ou marca. A página pode trocar por algo mais (rolar até o texto, por exemplo). */
  aoEscolher(i) { this.irPara(i); }
}
