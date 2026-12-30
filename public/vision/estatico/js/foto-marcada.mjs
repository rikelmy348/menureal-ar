/* =========================================================================
   Menu Real Vision: a foto com as marcas da análise
   Usada no resultado, na conferência, na demonstração, no relatório
   compartilhado e na página inicial.
   ========================================================================= */
import { html, useLayoutEffect, useRef, useState } from '../vendor/preact.mjs';
import { ICONES } from './icones.mjs';
import { CONFIANCA } from './catalogo.mjs';

export function Icone({ nome, classe = '' }) {
  return html`<svg class=${'icone ' + classe} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: ICONES[nome] || '' }}></svg>`;
}

const DE_PESSOA = ['confirmado', 'corrigido', 'adicionado'];
/** visto (traço cheio) | voce (tracejado) | ok (cheio verde) */
export function modoDe(item) {
  if (DE_PESSOA.includes(item.estado)) return 'ok';
  return item.confirmar ? 'voce' : 'visto';
}
export function textoDaCerteza(item) {
  if (item.estado === 'confirmado') return 'Conferido' + (item.por ? ' por ' + item.por : '');
  if (item.estado === 'corrigido') return 'Corrigido' + (item.por ? ' por ' + item.por : '');
  if (item.estado === 'adicionado') return 'Acrescentado' + (item.por ? ' por ' + item.por : '');
  return item.confirmar ? (item.confianca === 'alta' ? 'Precisa de você' : CONFIANCA[item.confianca].nome) : CONFIANCA[item.confianca || 'alta'].nome;
}
export function Certeza({ item }) {
  const m = modoDe(item);
  return html`<span class=${'certeza certeza--' + m}>${textoDaCerteza(item)}</span>`;
}

/** Itens de uma lista prontos para virar marca: o número segue a ordem da lista. */
export function marcasDe(lista, rotulo) {
  return (lista || []).filter((i) => i.estado !== 'removido').map((i, k) => ({ id: i.id, n: k + 1, caixa: i.caixa, modo: modoDe(i), rotulo: i[rotulo] })).filter((m) => m.caixa);
}

/** Número do item na lista, igual ao selo da foto (com um sinal quando uma pessoa já conferiu). */
export function Numero({ item, n }) {
  const m = modoDe(item);
  return html`<span class=${'numero numero--' + m}>${n}${m === 'ok' && html`<${Icone} nome="certo"/>`}</span>`;
}

const SELO = 28;
/** Evita que dois números caiam no mesmo lugar: empurra o segundo para o lado. */
function posicionar(marcas, largura, altura) {
  const postos = [];
  return marcas.map((m) => {
    const [x, y, l] = m.caixa, larg = m.modo === 'ok' ? SELO + 14 : SELO;
    let px = x * largura, py = y * altura - SELO;
    if (py < 2) py = y * altura + 2;
    px = Math.min(Math.max(2, px), largura - larg - 2);
    for (let i = 0; i < 12; i++) {
      const choque = postos.find((p) => px - p[0] < p[2] + 2 && p[0] - px < larg + 2 && Math.abs(p[1] - py) < SELO + 2);
      if (!choque) break;
      px = choque[0] + choque[2] + 4;
      if (px > Math.min(largura - SELO, (x + l) * largura + SELO)) { px = Math.max(2, x * largura); py = choque[1] + SELO + 4; }
    }
    postos.push([px, py, larg]);
    return { ...m, px, py };
  });
}

export function FotoMarcada({ src, alt, largura, altura, marcas = [], ativa = '', aoTocar, entrar = false, classe = '', prioridade = false, children }) {
  const caixa = useRef(null);
  const [tam, setTam] = useState([0, 0]);
  useLayoutEffect(() => {
    const medir = () => { const r = caixa.current && caixa.current.getBoundingClientRect(); if (r && (Math.abs(r.width - tam[0]) > .5 || Math.abs(r.height - tam[1]) > .5)) setTam([r.width, r.height]); };
    medir();
    const o = new ResizeObserver(medir);
    o.observe(caixa.current);
    return () => o.disconnect();
  }, []);
  const comPosto = tam[0] ? posicionar(marcas, tam[0], tam[1]) : [];
  const temAtiva = marcas.some((m) => m.id === ativa);
  return html`<div class=${'foto-marcada ' + (temAtiva ? 'tem-ativa ' : '') + (entrar ? 'entrando ' : '') + classe} ref=${caixa} style=${{ aspectRatio: largura + ' / ' + altura }}>
    <img src=${src} alt=${alt || ''} width=${largura} height=${altura} decoding="async" fetchpriority=${prioridade ? 'high' : 'auto'} draggable="false"/>
    <svg class="tracos" viewBox=${`0 0 ${largura} ${altura}`} preserveAspectRatio="none" aria-hidden="true">
      ${marcas.map((m, i) => {
        const [x, y, l, a] = m.caixa;
        const r = { x: x * largura, y: y * altura, width: l * largura, height: a * altura, rx: largura * .004 };
        return html`<g key=${m.id} class=${'grupo-traco' + (m.id === ativa ? ' ativa' : '')} style=${{ animationDelay: 180 + i * 130 + 'ms' }}>
          <rect class="traco traco--sombra" ...${r}/><rect class=${'traco traco--' + m.modo} ...${r}/></g>`;
      })}
    </svg>
    ${comPosto.map((m, i) => html`<button key=${m.id} type="button" class=${'selo selo--' + m.modo + (m.id === ativa ? ' ativa' : '')} style=${{ left: m.px + 'px', top: m.py + 'px', animationDelay: 240 + i * 130 + 'ms' }}
      onClick=${() => aoTocar && aoTocar(m.id)} aria-label=${'Marca ' + m.n + ': ' + m.rotulo} aria-pressed=${m.id === ativa}>${m.n}${m.modo === 'ok' && html`<${Icone} nome="certo"/>`}</button>`)}
    ${children}
  </div>`;
}
