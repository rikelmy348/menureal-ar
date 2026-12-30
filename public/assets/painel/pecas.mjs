/* =========================================================================
   MenuReal, painel: peças da interface
   ========================================================================= */
import { html, useEffect, useId, useLayoutEffect, useRef, useState } from './nucleo.mjs';
import { desenhoDe } from './icones.mjs';

export const Icone = ({ nome, tam = 20 }) => html`<svg class="ic" viewBox="0 0 24 24" width=${tam} height=${tam} fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: desenhoDe(nome) }}></svg>`;

export const Marca = () => html`<span class="marca"><svg viewBox="0 0 64 64" width="26" height="26" aria-hidden="true"><path d="M32 7 54 19.5v25L32 57 10 44.5v-25z" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/><path d="M10 19.5 32 32l22-12.5M32 32v25" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linejoin="round"/></svg>MenuReal</span>`;

export function Botao({ tipo = '', icone, ocupado = false, href, children, classe = '', p = false, ...r }) {
  const c = `bt ${tipo && 'bt--' + tipo} ${p ? 'bt--p' : ''} ${classe}`, dentro = html`${ocupado ? html`<i class="gira" aria-hidden="true"></i>` : icone && html`<${Icone} nome=${icone} tam=${p ? 18 : 20}/>`}${children && html`<span>${children}</span>`}`;
  return href ? html`<a class=${c} href=${href} ...${r}>${dentro}</a>` : html`<button type="button" class=${c} ...${r} disabled=${r.disabled || ocupado} aria-busy=${ocupado ? 'true' : undefined}>${dentro}</button>`;
}
export const BotaoIcone = ({ nome, rotulo, classe = '', ...r }) => html`<button type="button" class=${'bi ' + classe} aria-label=${rotulo} title=${rotulo} ...${r}><${Icone} nome=${nome}/></button>`;

/** Campo com rótulo, ajuda e erro ligados para leitores de tela. */
export function Campo({ rotulo, erro, ajuda, tipo = 'text', opcoes, linhas, sufixo, prefixo, contar, classe = '', extra, ...r }) {
  const id = useId(), nota = Boolean(erro || ajuda || contar);
  const comum = { id, 'aria-invalid': erro ? 'true' : undefined, 'aria-describedby': nota ? id + 'n' : undefined, ...r };
  const e = opcoes ? html`<select ...${comum}>${Object.entries(opcoes).map(([k, v]) => html`<option key=${k} value=${k}>${v}</option>`)}</select>` : linhas ? html`<${AreaDeTexto} linhas=${linhas} ...${comum}/>` : html`<input type=${tipo} ...${comum}/>`;
  return html`<div class=${'campo ' + classe}><div class="campo__rot"><label for=${id}>${rotulo}</label>${extra}</div>${prefixo || sufixo ? html`<div class="campo__caixa">${prefixo && html`<span>${prefixo}</span>`}${e}${sufixo && html`<span>${sufixo}</span>`}</div>` : e}
    ${nota && html`<p class=${erro ? 'campo__erro' : 'campo__nota'} id=${id + 'n'}>${erro || ajuda}${contar && !erro ? html`<span>${String(r.value || '').length} de ${contar}</span>` : ''}</p>`}</div>`;
}
/** Cresce junto com o texto. */
function AreaDeTexto({ linhas, ...r }) {
  const ref = useRef(null);
  useLayoutEffect(() => { const t = ref.current; if (!t || (window.CSS && CSS.supports('field-sizing', 'content'))) return; t.style.height = 'auto'; t.style.height = t.scrollHeight + 3 + 'px'; }, [r.value]);
  return html`<textarea ref=${ref} rows=${linhas} ...${r}></textarea>`;
}
export function Interruptor({ rotulo, nota, ligado, aoMudar, ...r }) {
  const id = useId();
  return html`<div class="interruptor"><div><label for=${id}>${rotulo}</label>${nota && html`<p>${nota}</p>`}</div><button type="button" id=${id} role="switch" aria-checked=${String(Boolean(ligado))} onClick=${() => aoMudar(!ligado)} ...${r}><i></i></button></div>`;
}
export function Aviso({ tipo = '', icone, titulo, children, acoes }) {
  return html`<div class=${'aviso ' + (tipo && 'aviso--' + tipo)} role=${tipo === 'erro' ? 'alert' : undefined}>${icone !== '' && html`<${Icone} nome=${icone || (tipo === 'ok' ? 'certo' : tipo === 'ia' ? 'ia' : 'alerta')}/>`}<div>${titulo && html`<strong>${titulo}</strong>`}${children && html`<div class="aviso__texto">${children}</div>`}${acoes && html`<div class="aviso__acoes">${acoes}</div>`}</div></div>`;
}
export const Erro = ({ erro }) => (erro ? html`<${Aviso} tipo="erro">${erro.message}<//>` : null);

/** Janela: sobe no celular, fica no centro no computador. Devolve o foco para quem abriu. */
export function Janela({ aberta, aoFechar, titulo, children, pe, classe = '' }) {
  const ref = useRef(null), id = useId();
  useLayoutEffect(() => {
    const d = ref.current; if (!aberta || !d) return undefined;
    const antes = document.activeElement; if (!d.open) d.showModal();
    document.documentElement.classList.add('travada');
    return () => { if (d.open) d.close(); if (!document.querySelector('dialog[open]')) document.documentElement.classList.remove('travada'); requestAnimationFrame(() => { if (antes && antes.isConnected && antes !== document.body) antes.focus({ preventScroll: true }); }); };
  }, [aberta]);
  if (!aberta) return null;
  return html`<dialog ref=${ref} class=${'janela ' + classe} aria-labelledby=${id} onCancel=${(e) => { e.preventDefault(); aoFechar(); }} onPointerDown=${(e) => { if (e.target === ref.current) aoFechar(); }}>
    <div class="janela__in"><header><h2 id=${id}>${titulo}</h2><${BotaoIcone} nome="fechar" rotulo="Fechar" onClick=${aoFechar}/></header><div class="janela__corpo">${children}</div>${pe && html`<footer>${pe}</footer>`}</div></dialog>`;
}
/** Pergunta antes de algo que não volta. pedido = { titulo, texto, botao, fazer, perigo } */
export function Confirmar({ pedido, aoFechar }) {
  const [oc, setOc] = useState(false), [erro, setErro] = useState(null);
  useEffect(() => { setOc(false); setErro(null); }, [pedido]);
  if (!pedido) return null;
  const fazer = async () => { setOc(true); setErro(null); try { await pedido.fazer(); aoFechar(); } catch (e) { setErro(e); setOc(false); } };
  return html`<${Janela} aberta=${true} aoFechar=${aoFechar} titulo=${pedido.titulo} classe="janela--p" pe=${html`<${Botao} onClick=${aoFechar}>Cancelar<//><${Botao} tipo=${pedido.perigo === false ? 'forte' : 'perigo'} ocupado=${oc} onClick=${fazer}>${pedido.botao}<//>`}><p>${pedido.texto}</p><${Erro} erro=${erro}/><//>`;
}
/** Menu de três pontos. itens = [{ nome, icone, fazer, href, perigo }] */
export function Menu({ rotulo, itens, classe = '', icone = 'reticencias' }) {
  const [aberto, set] = useState(false), ref = useRef(null);
  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e) => { if (!ref.current.contains(e.target)) set(false); }, tecla = (e) => { if (e.key === 'Escape') { set(false); ref.current.firstElementChild.focus(); } };
    addEventListener('pointerdown', fora); addEventListener('keydown', tecla); const p = ref.current.querySelector('.menu__lista button, .menu__lista a'); if (p) p.focus({ preventScroll: true });
    return () => { removeEventListener('pointerdown', fora); removeEventListener('keydown', tecla); };
  }, [aberto]);
  const setas = (e) => { const n = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!n) return; e.preventDefault(); const l = [...ref.current.querySelectorAll('.menu__lista button, .menu__lista a')]; l[(l.indexOf(document.activeElement) + n + l.length) % l.length].focus(); };
  return html`<div class=${'menu ' + classe} ref=${ref} onKeyDown=${aberto ? setas : undefined}><${BotaoIcone} nome=${icone} rotulo=${rotulo} aria-expanded=${String(aberto)} aria-haspopup="menu" onClick=${() => set(!aberto)}/>
    ${aberto && html`<div class="menu__lista" role="menu">${itens.filter(Boolean).map((i) => { const c = html`<${Icone} nome=${i.icone} tam=${18}/>${i.nome}`; return i.href ? html`<a key=${i.nome} role="menuitem" href=${i.href} target=${i.fora ? '_blank' : undefined} rel="noopener" onClick=${() => set(false)}>${c}</a>` : html`<button key=${i.nome} role="menuitem" type="button" class=${i.perigo ? 'perigo' : ''} onClick=${() => { set(false); i.fazer(); }}>${c}</button>`; })}</div>`}</div>`;
}
export function Abas({ abas, atual, aoMudar, rotulo }) {
  const teclas = (e) => { const n = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!n) return; e.preventDefault(); const k = abas.findIndex((a) => a.id === atual), p = abas[(k + n + abas.length) % abas.length]; aoMudar(p.id); requestAnimationFrame(() => { const b = document.getElementById('aba-' + p.id); if (b) b.focus(); }); };
  return html`<div class="abas" role="tablist" aria-label=${rotulo} onKeyDown=${teclas}>${abas.map((a) => html`<button key=${a.id} id=${'aba-' + a.id} type="button" role="tab" aria-selected=${String(a.id === atual)} tabindex=${a.id === atual ? 0 : -1} onClick=${() => aoMudar(a.id)}>${a.nome}${a.n ? html`<b>${a.n}</b>` : ''}</button>`)}</div>`;
}
/** Escolher arquivos: botão de verdade, com o campo de arquivo escondido. */
export function Escolher({ aoEscolher, aceita, varios = false, camera = false, children, ...r }) {
  const ref = useRef(null);
  return html`<${Botao} ...${r} onClick=${() => ref.current.click()}>${children}<//><input ref=${ref} class="so-leitor" type="file" tabindex="-1" aria-hidden="true" accept=${aceita} multiple=${varios} capture=${camera ? 'environment' : undefined} onChange=${(e) => { const l = [...e.target.files]; e.target.value = ''; if (l.length) aoEscolher(l); }}/>`;
}
export const Carregando = ({ texto = 'Carregando' }) => html`<p class="espera" role="status"><i class="gira" aria-hidden="true"></i>${texto}</p>`;

/** Lista de pares (nome e valor), usada em especificações, materiais e nos dados de um ponto. */
export function Pares({ lista, aoMudar, max, nomes = ['Nome', 'Valor'], exemplos = ['', ''], botao = 'Adicionar linha', limites = [50, 120] }) {
  const ref = useRef(null), novo = useRef(false);
  useEffect(() => { if (novo.current) { novo.current = false; const l = ref.current.querySelectorAll('.pares-ed__l'); const u = l[l.length - 1]; if (u) u.querySelector('input').focus(); } }, [lista.length]);
  const mudar = (i, k, v) => aoMudar(lista.map((x, j) => (j === i ? { ...x, [k]: v } : x)), 'par' + i + k), mover = (i, n) => { const l = lista.slice(); const [x] = l.splice(i, 1); l.splice(i + n, 0, x); aoMudar(l); };
  return html`<div class="pares-ed" ref=${ref}>${lista.map((x, i) => html`<div class="pares-ed__l" key=${i}><input aria-label=${nomes[0] + ' ' + (i + 1)} placeholder=${i ? '' : exemplos[0]} maxlength=${limites[0]} value=${x.nome} onInput=${(e) => mudar(i, 'nome', e.target.value)}/><input aria-label=${nomes[1] + ' ' + (x.nome || i + 1)} placeholder=${x.nome && !x.valor ? 'Preencha para aparecer' : i ? '' : exemplos[1]} maxlength=${limites[1]} value=${x.valor} onInput=${(e) => mudar(i, 'valor', e.target.value)}/>
      <${Menu} rotulo=${'Mais opções da linha ' + (x.nome || i + 1)} itens=${[i > 0 && { nome: 'Subir', icone: 'subir', fazer: () => mover(i, -1) }, i < lista.length - 1 && { nome: 'Descer', icone: 'descer', fazer: () => mover(i, 1) }, { nome: 'Apagar', icone: 'lixeira', perigo: true, fazer: () => aoMudar(lista.filter((_, j) => j !== i)) }]}/></div>`)}
    ${lista.length < max && html`<${Botao} p tipo="leve" icone="mais" onClick=${() => { novo.current = true; aoMudar([...lista, { nome: '', valor: '' }]); }}>${botao}<//>`}</div>`;
}
/** Lista de blocos com título e texto. */
export function Blocos({ lista, aoMudar, max, botao, exemplo = ['', ''], limites = [60, 400] }) {
  const mudar = (i, k, v) => aoMudar(lista.map((x, j) => (j === i ? { ...x, [k]: v } : x)), 'bloco' + i + k);
  return html`<div class="blocos-ed">${lista.map((x, i) => html`<div class="blocos-ed__b" key=${i}><div class="blocos-ed__t"><input aria-label=${'Título ' + (i + 1)} placeholder=${exemplo[0]} maxlength=${limites[0]} value=${x.titulo} onInput=${(e) => mudar(i, 'titulo', e.target.value)}/><${BotaoIcone} nome="lixeira" rotulo=${'Apagar ' + (x.titulo || 'bloco ' + (i + 1))} onClick=${() => aoMudar(lista.filter((_, j) => j !== i))}/></div>
      <${AreaDeTexto} linhas=${2} aria-label=${'Texto ' + (x.titulo || i + 1)} placeholder=${exemplo[1]} maxlength=${limites[1]} value=${x.texto} onInput=${(e) => mudar(i, 'texto', e.target.value)}/></div>`)}
    ${lista.length < max && html`<${Botao} p tipo="leve" icone="mais" onClick=${() => aoMudar([...lista, { titulo: '', texto: '' }])}>${botao}<//>`}</div>`;
}
