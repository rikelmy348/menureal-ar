/* MenuReal, painel: botões de comprar, consultar e WhatsApp */
import { html, linkDaPagina, useRef } from './nucleo.mjs';
import { Campo, Interruptor } from './pecas.mjs';
import { MENSAGEM_PADRAO, linkSeguro } from '../exp/conteudo.mjs';
import { mensagem } from '../exp/modelo.mjs';

const fone = (n) => { n = String(n || '').replace(/\D/g, ''); if (n.startsWith('55') && n.length > 11) n = n.slice(2); return n.length < 10 ? n : `(${n.slice(0, 2)}) ${n.slice(2, n.length - 4)}-${n.slice(-4)}`; };
const ACOES = [['pedido', 'Pela sua loja', 'O cliente vai para o produto na loja, escolhe as opções e manda o pedido.'], ['whatsapp', 'Direto no WhatsApp', 'Abre a conversa com o nome e o preço do produto escritos.'], ['link', 'Por um link', 'Para vender por outro site, marketplace ou link de pagamento.'], ['nenhum', 'Sem botão de comprar', 'Ficam só os botões de contato.']];

export function AbaBotoes({ r }) {
  const c = r.conteudo, b = c.botoes, area = useRef(null), mudar = (fn, ch) => r.mudar((d) => fn(d.conteudo.botoes), ch), numero = b.whatsapp.numero || r.loja.whatsapp, texto = b.whatsapp.mensagem || MENSAGEM_PADRAO;
  const por = (m) => { const t = area.current.querySelector('textarea'), i = t.selectionStart ?? texto.length, j = t.selectionEnd ?? i, v = texto.slice(0, i) + m + texto.slice(j); mudar((x) => { x.whatsapp.mensagem = v; }); requestAnimationFrame(() => { t.focus(); t.setSelectionRange(i + m.length, i + m.length); }); };
  const d = { produto: { nome: r.base.nome, preco: r.base.preco }, botoes: b }, ruim = b.comprar.link && !linkSeguro(b.comprar.link);
  return html`<div class="infos"><section><h2>Comprar</h2><div class="opcoes" role="radiogroup" aria-label="O que o botão Comprar faz">${ACOES.map(([k, n, t]) => html`<label key=${k} class="opcao"><input type="radio" name="comprar" checked=${b.comprar.acao === k} onChange=${() => mudar((x) => { x.comprar.acao = k; })}/><span><strong>${n}</strong><small>${t}</small></span></label>`)}</div>
      ${b.comprar.acao === 'link' && html`<${Campo} rotulo="Link de compra" tipo="url" inputmode="url" placeholder="https://" maxlength="500" value=${b.comprar.link} erro=${!b.comprar.link ? 'Cole o link para o botão aparecer.' : ruim ? 'Use um link que comece com https://' : ''} onInput=${(e) => mudar((x) => { x.comprar.link = e.target.value; }, 'link')}/>`}
      ${b.comprar.acao !== 'nenhum' && html`<${Campo} rotulo="Texto do botão (opcional)" maxlength="24" placeholder="Comprar" value=${b.comprar.texto} onInput=${(e) => mudar((x) => { x.comprar.texto = e.target.value; }, 'texto')}/>`}
      ${r.base.esgotado && html`<p class="nota">O produto está esgotado. O botão de comprar volta quando ele estiver disponível.</p>`}</section>
    <section><h2>WhatsApp</h2><${Campo} rotulo="Número com DDD" tipo="tel" inputmode="tel" placeholder=${r.loja.whatsapp ? fone(r.loja.whatsapp) : 'Ex.: (11) 99999-0000'} value=${b.whatsapp.numero ? fone(b.whatsapp.numero) : ''} ajuda=${b.whatsapp.numero ? '' : r.loja.whatsapp ? 'Vazio usa o número da loja.' : 'Sem número, os botões de contato não aparecem.'} erro=${b.whatsapp.numero && b.whatsapp.numero.length < 10 ? 'Falta algum número. Coloque o DDD.' : ''} onInput=${(e) => { const n = e.target.value.replace(/\D/g, '').slice(0, 13); mudar((x) => { x.whatsapp.numero = n; }, 'numero'); }}/>
      <div ref=${area}><${Campo} rotulo="Mensagem que já vai escrita" linhas=${3} maxlength="300" value=${texto} onInput=${(e) => { const v = e.target.value; mudar((x) => { x.whatsapp.mensagem = v === MENSAGEM_PADRAO ? '' : v; }, 'msg'); }}/></div>
      <div class="fichas"><span>Colocar:</span>${[['{produto}', 'nome'], ['{preco}', 'preço'], ['{link}', 'link da página']].map(([m, n]) => html`<button key=${m} type="button" class="ficha" onClick=${() => por(m)}>${n}</button>`)}</div>
      ${numero && html`<div class="balao"><span>Chega assim para você:</span><p>${mensagem(d, linkDaPagina(r.codigo), texto)}</p></div>`}</section>
    <section><h2>Consultar</h2><${Interruptor} rotulo="Botão Consultar" nota="O cliente escreve a pergunta na página e ela chega no seu WhatsApp já dizendo de qual detalhe se trata." ligado=${b.consultar} aoMudar=${(v) => mudar((x) => { x.consultar = v; })}/></section></div>`;
}
