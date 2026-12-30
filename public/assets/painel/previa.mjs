/* MenuReal, painel: a prévia é a própria página do cliente, com os dados do rascunho */
import { html, linkDaPagina, useEffect, useLayoutEffect, useRef, useState } from './nucleo.mjs';
import { useRascunho } from './rascunho.mjs';
import { montarParaCliente, versaoPublica, limparConteudo } from '../exp/conteudo.mjs';

const TELAS = { celular: [390, 780], computador: [1366, 800] };
export function dadosDaPrevia(r) { return montarParaCliente(versaoPublica(limparConteudo(r.conteudo, (u) => u || '')), r.base, r.loja, { codigo: r.codigo, id: r.produto, tamanhos: r.tamanhos }); }

export function Previa({ r, aparelho }) {
  useRascunho(r);
  const quadro = useRef(null), caixa = useRef(null), [pronta, setPronta] = useState(false), [k, setK] = useState(1), tam = TELAS[aparelho];
  useEffect(() => { const f = (e) => { if (e.origin === location.origin && quadro.current && e.source === quadro.current.contentWindow && e.data && e.data.tipo === 'exp:pronta') setPronta((x) => (x || 0) + 1); }; addEventListener('message', f); return () => removeEventListener('message', f); }, []);
  useEffect(() => { if (!pronta) return undefined; const t = setTimeout(() => quadro.current && quadro.current.contentWindow.postMessage({ tipo: 'exp:dados', d: dadosDaPrevia(r), link: linkDaPagina(r.codigo) }, location.origin), 220); return () => clearTimeout(t); }, [pronta, r.conteudo, r.base]);
  useLayoutEffect(() => { if (!tam) return undefined; const medir = () => { const c = caixa.current; if (c) setK(Math.min(1, (c.clientWidth - 24) / (tam[0] + 24), (c.clientHeight - 24) / (tam[1] + 24))); }; medir(); const o = new ResizeObserver(medir); o.observe(caixa.current); return () => o.disconnect(); }, [aparelho]);
  if (!r.conteudo.fotos.length) return html`<div class="previa previa--vazia"><p>Envie uma foto para ver a página.</p></div>`;
  const janela = html`<iframe ref=${quadro} src="/p/previa" title="Prévia da página do produto" style=${tam ? { width: tam[0] + 'px', height: tam[1] + 'px' } : null}></iframe>`;
  return html`<div ref=${caixa} class=${'previa previa--' + aparelho}>${tam ? html`<div class="previa__molde" style=${{ width: (tam[0] + 20) * k + 'px', height: (tam[1] + 20) * k + 'px' }}><div class="previa__aparelho" style=${{ transform: `scale(${k})` }}>${janela}</div></div>` : janela}</div>`;
}
