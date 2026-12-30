/* =========================================================================
   MenuReal: o produto em 3D na página
   Só carrega quando a pessoa escolhe "3D". Usa o arquivo 3D de verdade que a
   loja publicou (GLB); sem arquivo, este código nunca é chamado.
   No 3D a régua vira transferidor: arrastar a régua gira o produto.
   ========================================================================= */
import { esc } from './modelo.mjs';

const PX_POR_GRAU = 3.2, VOLTAS = 1;                       // uma volta para cada lado a partir de 0°
let biblioteca = null;
export function carregarBiblioteca() {
  biblioteca = biblioteca || (async () => {
    await import('/vendor/model-viewer.min.js');
    const MV = customElements.get('model-viewer');
    MV.dracoDecoderLocation = '/vendor/three/draco/'; MV.meshoptDecoderLocation = '/vendor/three/meshopt_decoder.js';
    return MV;
  })().catch((e) => { biblioteca = null; throw e; });
  return biblioteca;
}
export function temWebGL() {
  try { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
const graus = (rad) => rad * 180 / Math.PI;
const volta = (g) => ((g + 180) % 360 + 360) % 360 - 180;   // -180 a 180

export async function abrir3D({ caixa, d, trilho, reduz, aoPonto, aoVerNoEspaco, signal }) {
  if (!temWebGL()) throw new Error('Este aparelho não consegue mostrar 3D. As fotos e os detalhes continuam aqui.');
  caixa.innerHTML = `<div class="tresd__espera"><p>Abrindo o 3D</p><progress max="1" value="0"></progress></div>`;
  await carregarBiblioteca();
  const mv = document.createElement('model-viewer');
  for (const [k, v] of Object.entries({ alt: 'Modelo 3D de ' + d.produto.nome, 'camera-controls': '', 'touch-action': 'pan-y', 'interaction-prompt': 'none', loading: 'eager', reveal: 'auto', 'environment-image': '/assets/estudio.hdr', 'tone-mapping': 'neutral',
    'shadow-intensity': '1.1', 'shadow-softness': '.7', exposure: '1', 'camera-orbit': '-28deg 76deg 118%', 'min-camera-orbit': 'auto auto 45%', 'max-camera-orbit': 'auto 100deg 180%', 'interpolation-decay': '110', ar: '', 'ar-modes': 'webxr scene-viewer quick-look', 'ar-scale': 'fixed' })) mv.setAttribute(k, v);
  const comP3 = d.pontos.filter((p) => p.p3);
  mv.innerHTML = comP3.map((p, i) => `<button class="marca marca--3d" type="button" slot="hotspot-${esc(p.id)}" data-position="${p.p3.p.join(' ')}" data-normal="${p.p3.n.join(' ')}" data-visibility-attribute="visivel" data-id="${esc(p.id)}" aria-label="${esc(p.titulo)}"><i>${i + 1}</i></button>`).join('') + '<div slot="progress-bar"></div><button slot="ar-button" hidden></button>';
  const barra = caixa.querySelector('progress');
  mv.addEventListener('progress', (e) => { if (barra.isConnected) barra.value = e.detail.totalProgress; });
  const pronto = new Promise((ok, falha) => {
    mv.addEventListener('load', ok, { once: true });
    mv.addEventListener('error', () => falha(new Error('O arquivo 3D não abriu. As fotos e os detalhes continuam aqui.')), { once: true });
    if (signal) signal.addEventListener('abort', () => falha(new DOMException('', 'AbortError')), { once: true });
  });
  mv.src = '/' + d.produto.modelo;
  caixa.append(mv);
  await pronto;
  caixa.querySelector('.tresd__espera').remove();
  mv.classList.add('pronto');
  mv.addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) aoPonto(b.dataset.id); });

  // régua em graus
  let daRegua = false, soltar = 0, perto0 = 0;
  const doGrau = (g) => (volta(g) + 360 * VOLTAS) * PX_POR_GRAU;
  const alinhar = () => { if (trilho) { trilho.scrollLeft = doGrau(graus(mv.getCameraOrbit().theta)); } };
  if (trilho) {
    const n = (720 * VOLTAS) / 30;
    trilho.style.setProperty('--passo-graus', 30 * PX_POR_GRAU + 'px');
    trilho.querySelector('ol').innerHTML = Array.from({ length: n + 1 }, (_, i) => `<li><b>${((i * 30 - 360 * VOLTAS) % 360 + 360) % 360}°</b></li>`).join('');
    trilho.addEventListener('scroll', () => {
      if (!daRegua) return;
      const g = trilho.scrollLeft / PX_POR_GRAU - 360 * VOLTAS, o = mv.getCameraOrbit();
      mv.cameraOrbit = `${g}deg ${o.phi}rad ${o.radius}m`; mv.jumpCameraToGoal();
    }, { passive: true, signal });
    const pegou = () => { daRegua = true; clearTimeout(soltar); }, largou = () => { clearTimeout(soltar); soltar = setTimeout(() => { daRegua = false; alinhar(); }, 900); };
    trilho.addEventListener('touchstart', pegou, { passive: true, signal }); trilho.addEventListener('touchend', largou, { passive: true, signal });
    trilho.addEventListener('wheel', (e) => { const x = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; e.preventDefault(); pegou(); trilho.scrollLeft += x * 0.8; largou(); }, { passive: false, signal });
    trilho.addEventListener('keydown', (e) => { const s = { ArrowRight: 15, ArrowLeft: -15 }[e.key]; if (!s) return; e.preventDefault(); pegou(); trilho.scrollLeft += s * PX_POR_GRAU; largou(); }, { signal });
    trilho.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button) return;
      pegou(); const x = e.clientX, ini = trilho.scrollLeft; trilho.setPointerCapture(e.pointerId);
      const anda = (m) => { trilho.scrollLeft = ini - (m.clientX - x); }, fim = () => { trilho.removeEventListener('pointermove', anda); largou(); };
      trilho.addEventListener('pointermove', anda, { signal }); trilho.addEventListener('pointerup', fim, { once: true, signal }); trilho.addEventListener('pointercancel', fim, { once: true, signal });
    }, { signal });
  }
  mv.addEventListener('camera-change', () => { if (!daRegua) alinhar(); });
  // abertura: o produto chega girando de leve
  if (reduz) { mv.cameraOrbit = '28deg 74deg 105%'; mv.jumpCameraToGoal(); } else requestAnimationFrame(() => { mv.cameraOrbit = '28deg 74deg 105%'; });
  alinhar();

  const ar = document.createElement('button');
  ar.type = 'button'; ar.className = 'bt bt--explorar tresd__ar'; ar.textContent = d.loja.tipo === 'alimentos' ? 'Ver na minha mesa' : 'Ver no meu espaço'; ar.hidden = !mv.canActivateAR;
  ar.addEventListener('click', () => { aoVerNoEspaco(); mv.activateAR(); });
  caixa.append(ar);
  return {
    mv,
    /** Botão de zoom: chega mais perto; no limite, volta ao começo. */
    ampliar() { const o = mv.getCameraOrbit(), perto = perto0 && o.radius < perto0 * 0.62; perto0 = perto0 || o.radius; mv.cameraOrbit = `${o.theta}rad ${o.phi}rad ${perto ? '105%' : o.radius * 0.7 + 'm'}`; },
    girar(sim) { if (sim) { mv.setAttribute('auto-rotate-delay', '0'); mv.setAttribute('rotation-per-second', '26deg'); mv.autoRotate = true; } else { mv.autoRotate = false; const g = mv.turntableRotation; mv.resetTurntableRotation(g); } },
    /** Gira até o ponto escolhido ficar de frente. */
    olhar(id) { const p = comP3.find((x) => x.id === id); if (!p) return; const [x, y, z] = p.p3.n, t = Math.atan2(x, z), f = Math.acos(Math.max(-1, Math.min(1, y / (Math.hypot(x, y, z) || 1)))); mv.cameraOrbit = `${t}rad ${Math.min(1.7, Math.max(0.5, f))}rad 75%`; }
  };
}
