/* =========================================================================
   MenuReal: dá vida à página do produto
   O texto e a primeira foto já vieram prontos do servidor. Aqui entram a régua,
   a câmera, o 3D (só se pedirem) e os botões. O painel usa este mesmo código na
   prévia: a loja vê exatamente o que o cliente vê.
   ========================================================================= */
import { ICONES, corpo, estiloDoTema, linkWhatsApp, mensagem, paradas, tema } from './modelo.mjs';
import { Explorador } from './explorador.mjs';
import { entradaSaida, prende, suave } from './camera.mjs';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const mistura = (a, b, t) => a + (b - a) * t;
const LADO_A_LADO = '(min-width: 900px), (min-width: 640px) and (max-height: 560px)';     // igual ao exp.css

export function montar(d, link, { previa = false, inicio = 0 } = {}) {
  const lista = paradas(d), raiz = $('.palco'), quadro = $('.palco__quadro'), topo = $('.topo'), coluna = $('.coluna'), regua = $('.regua'), caixa = $('.paradas'), capaEl = $('.capa');
  const fim = new AbortController(), signal = fim.signal, ouvir = (el, t, f, o) => el && el.addEventListener(t, f, { signal, ...o });
  const vitrine = document.documentElement.dataset.modo === 'vitrine';             // a página num quadro da página inicial: só a foto, a régua e o texto
  const largo = vitrine ? { matches: false, addEventListener() {} } : matchMedia(LADO_A_LADO), reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let capa = 1, p = 0, rolando = null, tres = null, em3d = false, passeio = 0, ultimoY = scrollY;
  const recado = $('.recado');
  const avisar = (t) => { recado.textContent = t; recado.classList.add('aparece'); clearTimeout(avisar.t); avisar.t = setTimeout(() => recado.classList.remove('aparece'), 3200); };

  // -------------------------------------------------------------------------
  // Quanto do palco está livre agora
  // -------------------------------------------------------------------------
  const virada = () => innerHeight * 0.42;                    // lado a lado: a rolagem que traz a coluna
  function area() {
    const W = quadro.clientWidth, H = quadro.clientHeight, t = topo ? topo.offsetHeight : 8;
    if (largo.matches) {
      const col = coluna.offsetWidth, r = regua ? regua.offsetHeight : 0, q = suave(p), alto = H - t - r - 40;
      return { x: mistura(W * 0.41, 24, q), y: t + 10, w: mistura(W * 0.56, W - col - 48, q), h: Math.max(120, alto), ax: (W - col * p) / 2, ay: H - r, lado: W - col * p, v: { x: 0, y: 0, w: W - col * p, h: H - r } };
    }
    const sobe = Math.max(0, -raiz.getBoundingClientRect().top), sobra = 16 + 62 * capa;
    return { x: 12, y: sobe + t + 4, w: W - 24, h: Math.max(110, H - sobe - t - 4 - sobra), ax: W / 2, ay: H, v: { x: 0, y: sobe, w: W, h: H - sobe } };
  }

  // -------------------------------------------------------------------------
  // Textos das paradas: um dá lugar ao outro no ritmo da régua
  // -------------------------------------------------------------------------
  const paineis = $$('.parada', caixa), alturas = paineis.map(() => 0);
  let acesos = new Set();
  function andar({ de, para, f }) {
    if (!paineis.length) return;
    const lado = para >= de ? 1 : -1, novos = new Set([de, para]);
    for (const i of acesos) if (!novos.has(i)) apagar(i);
    const por = (i, o, x) => { const s = paineis[i].style; s.visibility = o > 0.01 ? 'visible' : 'hidden'; s.opacity = o; s.transform = reduz ? '' : `translateX(${x.toFixed(1)}px)`; };
    if (de === para) por(de, 1, 0);
    else { const o1 = 1 - prende(f * 2.3, 0, 1), o2 = prende((f - 0.56) * 2.3, 0, 1); por(de, o1, -lado * (1 - o1) * 26); por(para, o2, lado * (1 - o2) * 26); }
    acesos = novos;
    caixa.style.height = Math.round(mistura(alturas[de], alturas[para], suave(f))) + 'px';
  }
  const apagar = (i) => { const s = paineis[i].style; s.visibility = 'hidden'; s.opacity = 0; };
  const vigia = new ResizeObserver(() => { paineis.forEach((el, i) => { alturas[i] = el.offsetHeight; }); if (exp) exp.pedir(); });
  let exp = null;
  function parar(i, pessoa, mudou) {
    paineis.forEach((el, k) => { el.inert = k !== i; });
    const s = lista[i];
    if (pessoa && mudou && !em3d) {
      chegarAoTexto(i);
      falar(s.ponto ? `Detalhe ${s.n}: ${s.ponto.titulo}` : `Foto ${s.foto + 1}`);
      if (s.ponto) registrar('ponto', d.codigo + '_' + s.id);
      if (!previa && !vitrine) { const u = new URL(location.href); if (s.ponto) u.searchParams.set('ponto', s.id); else u.searchParams.delete('ponto'); try { history.replaceState(history.state, '', u); } catch { /* muitas trocas seguidas */ } }
    }
    if (previa && pessoa) parent.postMessage({ tipo: 'exp:parada', i, id: s.id }, location.origin);
  }
  const voz = document.createElement('p'); voz.className = 'sr-only'; voz.setAttribute('aria-live', 'polite'); document.body.append(voz);
  const falar = (t) => { voz.textContent = t; };

  // -------------------------------------------------------------------------
  // Rolagem
  // -------------------------------------------------------------------------
  function rolarAte(y, dur = 850) {
    const y0 = scrollY, t0 = performance.now(); if (Math.abs(y - y0) < 2) return;
    if (reduz) { scrollTo(0, y); return; }
    const eu = rolando = {};
    const passo = (t) => { if (rolando !== eu) return; const k = prende((t - t0) / dur, 0, 1); scrollTo(0, mistura(y0, y, entradaSaida(k))); if (k < 1) requestAnimationFrame(passo); else rolando = null; };
    requestAnimationFrame(passo);
  }
  function aoRolar() {
    const y = scrollY, desce = y > ultimoY; ultimoY = y;
    if (largo.matches) {
      const antes = p; p = prende(y / virada(), 0, 1);
      if (p !== antes) document.documentElement.style.setProperty('--p', p.toFixed(4));
      if (!desce && p < 0.4 && antes >= 0.4 && !rolando && exp && exp.atual) { if (em3d) verFoto(); exp.irPara(0, { pessoa: false }); }     // voltou à capa: a foto volta inteira
    } else if (p) { p = 0; document.documentElement.style.setProperty('--p', 0); }
    document.documentElement.classList.toggle('rolou', y > 24);
    if (exp) exp.pedir();
  }
  /** Garante que o texto do ponto esteja à vista. */
  function chegarAoTexto(i = exp ? exp.atual : 0) {
    if (vitrine) return;
    if (largo.matches) { const y = virada(); if (scrollY < y - 1 || scrollY > y + 60) rolarAte(y, scrollY < y ? 950 : 700); return; }
    // no celular a foto cede um pouco de lugar para o texto caber inteiro, sem deixar de ser a maior parte da tela
    const teto = -parseFloat(getComputedStyle(raiz).top) || 0, barra = $('.acoes'), falta = raiz.offsetHeight + alturas[i] - 8 - (innerHeight - (barra ? barra.offsetHeight : 0));
    const y = i ? prende(falta, 0, Math.min(teto, raiz.offsetHeight - innerHeight * 0.56)) : 0;
    if (scrollY < y - 2 || scrollY > teto) rolarAte(y, scrollY > teto ? 600 : 900);
  }
  function sairDaCapa() {
    if (!capa || sairDaCapa.indo) return; sairDaCapa.indo = true;
    document.documentElement.classList.add('explorando');
    const t0 = performance.now(), passo = (t) => { capa = 1 - suave(prende((t - t0) / 600, 0, 1)); exp && exp.pedir(); if (capa > 0) requestAnimationFrame(passo); };
    if (reduz) capa = 0; else requestAnimationFrame(passo);
  }

  // -------------------------------------------------------------------------
  // Explorador
  // -------------------------------------------------------------------------
  if (d.fotos.length) {
    exp = new Explorador(raiz, d, lista, { area, aoAndar: andar, aoParar: parar, reduz });
    let mexeu = false;
    exp.aoMexer = () => { mexeu = true; pararPasseio(); sairDaCapa(); rolando = null; };
    exp.aoAbrir = () => { if (previa || sessionStorage.getItem('menureal:convite')) return; setTimeout(() => { if (mexeu || signal.aborted || scrollY > 40 || em3d || passeio || document.hidden) return; try { sessionStorage.setItem('menureal:convite', '1'); } catch { /* sem armazenamento */ } exp.convidar(); }, 1500); };
    exp.aoEscolher = (i) => { if (em3d) verFoto(); chegarAoTexto(i); exp.irPara(i); };
    const bz = $('[data-zoom]');
    exp.aoZoom = (sim) => { bz.setAttribute('aria-pressed', sim); bz.setAttribute('aria-label', sim ? 'Voltar ao enquadramento' : 'Ampliar a foto'); bz.innerHTML = sim ? ICONES.reduzir : ICONES.ampliar; };
    ouvir(bz, 'click', () => { pararPasseio(); sairDaCapa(); if (em3d) return tres && tres.ampliar(); exp.alternarZoom(); });
  }
  paineis.forEach((el, i) => { vigia.observe(el); alturas[i] = el.offsetHeight; if (i) apagar(i); el.inert = i > 0; });
  caixa.classList.add('viva'); caixa.style.height = alturas[0] + 'px';

  ouvir(window, 'scroll', aoRolar, { passive: true });
  ouvir(window, 'resize', aoRolar);
  ouvir(largo, 'change', () => { aoRolar(); exp && (exp.medir(), exp.alinhar(), exp.pedir()); });
  ['wheel', 'touchstart'].forEach((t) => ouvir(window, t, () => { rolando = null; }, { passive: true }));
  ouvir(coluna, 'focusin', () => { if (largo.matches && p < 1) rolarAte(virada(), 500); });

  const pedido = previa ? inicio : lista.findIndex((s) => s.ponto && s.id === new URLSearchParams(location.search).get('ponto'));
  if (exp) {
    if (pedido > 0) {                                          // link direto para um detalhe
      capa = 0; sairDaCapa.indo = true; document.documentElement.classList.add('explorando');
      if (largo.matches && scrollY < virada()) scrollTo(0, virada());
      aoRolar(); exp.u = area(); exp.comecar(previa ? pedido : 0);
      if (previa) { exp.raiz.classList.add('pronta'); exp.assentar(pedido, false); } else { exp.irPara(pedido, { pessoa: false, dur: 1500 }); setTimeout(() => { if (!signal.aborted && scrollY < 4) chegarAoTexto(pedido); }, 120); }
    } else { aoRolar(); exp.u = area(); exp.comecar(); exp.assentar(0, false); }
    if (previa && !pedido) exp.raiz.classList.add('pronta');
  }

  // -------------------------------------------------------------------------
  // Passeio automático (só começa se alguém tocar)
  // -------------------------------------------------------------------------
  const btPasseio = $('[data-passeio]');
  const botaoPasseio = (sim) => { btPasseio.setAttribute('aria-pressed', String(sim)); btPasseio.setAttribute('aria-label', sim ? 'Pausar' : em3d ? 'Girar sozinho' : 'Passeio automático pelos detalhes'); btPasseio.innerHTML = sim ? ICONES.pausar : ICONES.tocar; };
  let girando = false;
  const girar = (sim) => { girando = sim; if (tres) tres.girar(sim); if (btPasseio) botaoPasseio(sim); };
  function pararPasseio() { if (!passeio) return; clearTimeout(passeio); passeio = 0; botaoPasseio(false); }
  function passear() {
    const seguinte = () => {
      if (signal.aborted) return;
      const i = exp.atual + 1;
      if (i >= lista.length) { exp.irPara(0, { pessoa: false, dur: 1400 }); pararPasseio(); return; }
      exp.irPara(i, { pessoa: false });
      const s = lista[i], letras = s.ponto ? s.ponto.titulo.length + s.ponto.texto.length : 0;
      passeio = setTimeout(seguinte, 2600 + Math.min(6500, letras * 42));
    };
    botaoPasseio(true);
    passeio = setTimeout(seguinte, 60);
  }
  ouvir(btPasseio, 'click', () => { if (em3d) { if (tres) girar(!girando); return; } if (passeio) return pararPasseio(); sairDaCapa(); chegarAoTexto(); if (exp.atual === lista.length - 1) exp.irPara(0, { pessoa: false }); passear(); });

  ouvir($('[data-explorar]'), 'click', () => { sairDaCapa(); chegarAoTexto(1); exp.irPara(1, { dur: largo.matches ? 1500 : 1300 }); });
  ouvir(document, 'keydown', (e) => {
    if (e.target.closest('input, textarea, dialog, model-viewer') || e.metaKey || e.ctrlKey || e.altKey || !exp || em3d) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); exp.interrompeu(); if (largo.matches) chegarAoTexto(); exp.passar(e.key === 'ArrowRight' ? 1 : -1); }
    else if (e.key === 'Escape') { if (exp.modo === 'livre') exp.sairDoLivre(); else if (exp.atual) exp.irPara(0); }
  });
  $$('[data-ir]').forEach((b) => ouvir(b, 'click', () => { const i = lista.findIndex((s) => s.id === b.dataset.ir); if (i > 0) { exp.interrompeu(); exp.aoEscolher(i); } }));

  // -------------------------------------------------------------------------
  // Foto ou 3D
  // -------------------------------------------------------------------------
  const graus = $('[data-graus]'), caixa3d = $('.tresd');
  const marcar = (v) => $$('[data-ver]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ver === v)));
  async function ver3D() {
    if (em3d) return;
    pararPasseio(); em3d = true; marcar('3d'); sairDaCapa(); chegarAoTexto(0); if (btPasseio) botaoPasseio(false);
    if (exp) { exp.sairDoLivre(false); if (exp.atual) exp.irPara(0, { pessoa: false }); }
    document.documentElement.classList.add('em-3d'); caixa3d.hidden = false; if (graus) { graus.hidden = false; exp.trilho.hidden = true; }
    registrar('exp3d', d.codigo);
    try {
      const { abrir3D } = await import('./tresd.mjs');
      tres = tres || await abrir3D({ caixa: caixa3d, d, trilho: graus, reduz, signal, aoVerNoEspaco: () => registrarLoja('ar'),
        aoPonto: (id) => { const i = lista.findIndex((s) => s.id === id); if (i < 0) return; andar({ de: i, para: i, f: 0 }); parar(i, false); falar(lista[i].ponto.titulo); tres.olhar(id); chegarAoTexto(); $$('.marca--3d').forEach((b) => b.classList.toggle('ativa', b.dataset.id === id)); registrar('ponto', d.codigo + '_' + id); } });
      if (em3d) falar('Produto em 3D. Arraste para girar.');
    } catch (e) { if (signal.aborted) return; console.warn('3D', e); caixa3d.innerHTML = ''; tres = null; verFoto(); avisar(e && e.message && !/import|fetch/i.test(e.message) ? e.message : 'O 3D não abriu. Confira a internet e tente de novo.'); }
  }
  function verFoto() {
    if (!em3d) return;
    if (girando) girar(false);
    em3d = false; marcar('foto'); if (btPasseio) botaoPasseio(false); document.documentElement.classList.remove('em-3d'); caixa3d.hidden = true;
    if (graus) { graus.hidden = true; exp.trilho.hidden = false; exp.alinhar(); }
    if (exp) { andar({ de: exp.atual, para: exp.atual, f: 0 }); parar(exp.atual, false); exp.pedir(); }
  }
  $$('[data-ver]').forEach((b) => ouvir(b, 'click', () => (b.dataset.ver === '3d' ? ver3D() : verFoto())));

  // -------------------------------------------------------------------------
  // Compartilhar, consultar e contagem
  // -------------------------------------------------------------------------
  const linkAgora = () => { const s = exp && lista[exp.atual]; return s && s.ponto ? link + '?ponto=' + s.id : link; };
  ouvir($('[data-partilhar]'), 'click', async () => {
    const dados = { title: d.produto.nome, text: d.demo ? d.produto.nome : d.produto.nome + ', ' + d.loja.nome, url: linkAgora() };
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share(dados); registrar('partilhar', d.codigo); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(dados.url); avisar('Link copiado'); registrar('partilhar', d.codigo); } catch { avisar(dados.url); }
  });
  const dlg = $('.consulta');
  if (dlg) {
    const campo = $('textarea', dlg), sobre = $('.consulta__sobre', dlg);
    let ponto = null;
    const abrir = (id) => { ponto = d.pontos.find((x) => x.id === id) || null; sobre.hidden = !ponto; sobre.textContent = ponto ? 'Sobre: ' + ponto.titulo : ''; dlg.showModal(); campo.focus(); };
    $$('[data-consultar]').forEach((b) => ouvir(b, 'click', () => { const s = exp && lista[exp.atual]; abrir(s && s.ponto ? s.id : null); }));
    $$('[data-perguntar]').forEach((b) => ouvir(b, 'click', () => abrir(b.dataset.perguntar)));
    ouvir(dlg, 'click', (e) => { if (e.target === dlg) dlg.close(); });
    ouvir($('form', dlg), 'submit', (e) => {
      if (e.submitter && e.submitter.value === 'fechar') return;
      e.preventDefault();
      const q = campo.value.trim(); if (!q) { campo.focus(); campo.setAttribute('aria-invalid', 'true'); $('.consulta__falta', dlg).textContent = 'Escreva a pergunta antes de enviar.'; return; }
      const t = mensagem(d, link + (ponto ? '?ponto=' + ponto.id : ''), `Olá! Tenho uma pergunta sobre {produto}${ponto ? ' (' + ponto.titulo + ')' : ''}: ${q}\n{link}`);
      registrar('consultar', d.codigo); open(linkWhatsApp(d.loja.whatsapp, t), '_blank', 'noopener'); dlg.close();
    });
    ouvir(campo, 'input', () => { campo.removeAttribute('aria-invalid'); $('.consulta__falta', dlg).textContent = ''; });
  }
  const contados = new Set();
  function mandar(corpo_) { if (previa || d.demo) return; try { navigator.sendBeacon('/api/evento', JSON.stringify(corpo_)); } catch { /* contagem é opcional */ } }
  function registrar(tipo, chave) { const k = tipo + chave; if (contados.has(k)) return; contados.add(k); mandar({ tipo, chave }); }
  function registrarLoja(tipo) { mandar({ tipo, loja: d.loja.slug }); }
  $$('[data-ev]').forEach((b) => ouvir(b, 'click', () => registrar(b.dataset.ev, d.codigo)));
  registrar('exp', d.codigo);

  // o botão Explorar do computador: a capa sai conforme a rolagem
  if (capaEl) capaEl.classList.add('viva');
  return { d, get atual() { return exp ? exp.atual : 0; }, ir: (i) => exp && exp.irPara(i, { pessoa: false }), desligar() { fim.abort(); vigia.disconnect(); clearTimeout(passeio); exp && exp.desligar(); voz.remove(); } };
}

// ---------------------------------------------------------------------------
// Página normal ou prévia do painel
// ---------------------------------------------------------------------------
const bruto = document.getElementById('dados');
if (bruto) { const { d, link } = JSON.parse(bruto.textContent); montar(d, link); }
else if (document.body.dataset.previa !== undefined && parent !== window) {
  let viva = null;
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.source !== parent) return;
    if (e.data.tipo === 'exp:ir' && viva) { viva.ir(e.data.i); return; }
    if (e.data.tipo !== 'exp:dados') return;
    const { d, link } = e.data, t = tema(d), y = scrollY, i = viva ? Math.min(viva.atual, Math.max(0, paradas(d).length - 1)) : 0, el = document.documentElement;
    if (viva) viva.desligar();
    el.dataset.tom = t.escuro ? 'escuro' : 'claro'; el.dataset.fonte = d.loja.fonte || 'moderno'; el.style.cssText = estiloDoTema(t); el.className = '';
    document.body.innerHTML = corpo(d, { link, previa: true });
    if (viva) scrollTo(0, y);
    viva = montar(d, link, { previa: true, inicio: i });
    if (viva && y) scrollTo(0, y);
  });
  parent.postMessage({ tipo: 'exp:pronta' }, location.origin);
}
