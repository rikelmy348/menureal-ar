/* Menu Real Vision: página de apresentação (palco interativo, números reais dos planos, login já feito) */
import { html, render, useState } from '../vendor/preact.mjs';
import { Certeza, FotoMarcada, Icone, marcasDe, modoDe } from './foto-marcada.mjs';
import { MODULOS, ORDEM_MODULOS } from './catalogo.mjs';
import { EXEMPLOS } from './exemplos.mjs';

const $ = (s) => document.querySelectorAll(s);

// ---------------------------------------------------------------------------
// Palco: os quatro exemplos, com a regra do traço funcionando
// ---------------------------------------------------------------------------
function Palco() {
  const [modulo, setModulo] = useState('stock');
  const [ativa, setAtiva] = useState('');
  const [conferidos, setConferidos] = useState({});
  const ex = EXEMPLOS[modulo];
  const itens = ex.resultado.observacoes.filter((o) => ex.destaque.includes(o.id)).map((o) => (conferidos[modulo + o.id] ? { ...o, estado: 'confirmado' } : o));
  const trocar = (m) => { setModulo(m); setAtiva(''); };
  const setas = (e) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    const m = ORDEM_NO_PALCO[(ORDEM_NO_PALCO.indexOf(modulo) + d + 4) % 4];
    trocar(m); document.getElementById('aba-' + m).focus();
  };
  return html`
    <div class="palco__abas" role="tablist" aria-label="Exemplos por tipo de análise" onKeyDown=${setas}>
      ${ORDEM_NO_PALCO.map((m) => html`<button key=${m} id=${'aba-' + m} type="button" role="tab" aria-selected=${m === modulo} aria-controls="palco-painel" tabindex=${m === modulo ? 0 : -1} onClick=${() => trocar(m)}><${Icone} nome=${m}/>${MODULOS[m].curto}</button>`)}
    </div>
    <div class="palco__foto" id="palco-painel" role="tabpanel" aria-labelledby=${'aba-' + modulo}>
      <${FotoMarcada} key=${modulo} src=${ex.foto} alt=${ex.alt} largura=${ex.largura} altura=${ex.altura} marcas=${marcasDe(itens, 'titulo')} ativa=${ativa} entrar prioridade aoTocar=${(id) => setAtiva(id === ativa ? '' : id)}/>
    </div>
    <div class="palco__ficha">
      <h2 class="t-2">${ex.resultado.titulo}</h2>
      <p class="t-2a">${ex.resumoCurto}</p>
      <div class="palco__itens">
        ${itens.map((o, i) => html`<div key=${modulo + o.id} class="palco__item" onClick=${() => setAtiva(o.id === ativa ? '' : o.id)}>
          <span class=${'numero numero--' + modoDe(o)}>${modoDe(o) === 'ok' ? html`<${Icone} nome="certo"/>` : i + 1}</span>
          <strong>${o.titulo}</strong>
          <p>${o.visto}</p>
          <div class="palco__linha"><${Certeza} item=${o}/>
            ${o.confirmar && o.estado === 'ia' && html`<button type="button" class="botao botao--contorno botao--p" onClick=${(e) => { e.stopPropagation(); setConferidos({ ...conferidos, [modulo + o.id]: true }); setAtiva(o.id); }}>Está certo</button>`}
          </div>
        </div>`)}
      </div>
    </div>
    <p class="palco__nota">Exemplo preparado antes, com imagem ilustrativa. Na sua conta, a análise é feita na hora, com a sua foto.</p>`;
}
const ORDEM_NO_PALCO = ['stock', ...ORDEM_MODULOS.filter((m) => m !== 'stock')];

const palco = document.getElementById('palco');
palco.textContent = '';
render(html`<${Palco}/>`, palco);

// ---------------------------------------------------------------------------
// Barra do topo, limites reais dos planos e situação da IA
// ---------------------------------------------------------------------------
const topo = document.querySelector('.topo');
const aoRolar = () => topo.classList.toggle('rolou', scrollY > 8);
addEventListener('scroll', aoRolar, { passive: true }); aoRolar();

fetch('/api/vision/estado').then((r) => (r.ok ? r.json() : null)).then((d) => {
  if (!d) return;
  for (const el of $('[data-valor]')) {
    const [plano, campo] = el.dataset.valor.split('.');
    const p = d.planos.find((x) => x.id === plano);
    if (p) el.textContent = p[campo].toLocaleString('pt-BR');
  }
  document.body.dataset.ia = d.ia ? 'ligada' : 'desligada';
  for (const el of $('[data-ia-desligada]')) el.hidden = d.ia;
  for (const el of $('[data-suporte]')) el.href = 'https://wa.me/' + d.suporte;
}).catch(() => { /* sem rede: ficam os valores escritos na página */ });

// quem já entrou vai direto para a própria conta
let logado = false;
try { logado = localStorage.getItem('vision:logado') === '1'; } catch { /* sem armazenamento */ }
if (logado) {
  for (const el of $('[data-esconder-logado]')) el.hidden = true;
  for (const el of $('[data-mostrar-logado]')) el.hidden = false;
  for (const el of $('[data-se-logado]')) { el.textContent = el.dataset.seLogado; el.href = el.dataset.hrefLogado; }
}
