/* =========================================================================
   Menu Real Vision: peças da interface
   ========================================================================= */
import { html, useEffect, useId, useLayoutEffect, useRef, useState } from '../vendor/preact.mjs';
import { Icone } from './foto-marcada.mjs';
import { copiar } from './texto.mjs';
import { useApp } from './nucleo.mjs';
export { Icone };

export function Marca({ href = '/vision', nome = true }) {
  return html`<a class="marca" href=${href} aria-label="Menu Real Vision, início">
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M16 3.5L26.83 9.75L26.83 22.25L16 28.5L5.17 22.25L5.17 9.75z"/><path d="M16 3.5L22.39 16.41M26.83 9.75L18.84 21.74M26.83 22.25L12.45 21.33M16 28.5L9.61 15.59M5.17 22.25L13.16 10.26M5.17 9.75L19.55 10.67"/></svg>
    ${nome && 'Menu Real Vision'}</a>`;
}

export function Botao({ tipo = 'contorno', tam = '', largo = false, icone, ocupado = false, href, children, classe = '', ...resto }) {
  const c = `botao botao--${tipo}${tam ? ' botao--' + tam : ''}${largo ? ' botao--largo' : ''} ${classe}`;
  const dentro = html`${ocupado ? html`<span class="girando" aria-hidden="true"></span>` : icone && html`<${Icone} nome=${icone}/>`}${children}`;
  return href ? html`<a class=${c} href=${href} ...${resto}>${dentro}</a>`
    : html`<button type="button" class=${c} ...${resto} disabled=${resto.disabled || ocupado} aria-busy=${ocupado}>${dentro}</button>`;
}

/** Campo com rótulo, ajuda e erro ligados para leitores de tela. */
export function Campo({ rotulo, erro, ajuda, tipo = 'text', opcoes, linhas, contador, ...resto }) {
  const id = useId();
  const [ver, setVer] = useState(false);
  const comum = { id, 'aria-invalid': erro ? 'true' : undefined, 'aria-describedby': erro || ajuda ? id + 'a' : undefined, ...resto };
  let entrada;
  if (opcoes) entrada = html`<select class="entrada" ...${comum}>${opcoes.map((o) => html`<option key=${o.id} value=${o.id}>${o.nome}</option>`)}</select>`;
  else if (linhas) entrada = html`<textarea class="entrada" rows=${linhas} ...${comum}></textarea>`;
  else if (tipo === 'password') {
    entrada = html`<span class="entrada-senha"><input class="entrada" type=${ver ? 'text' : 'password'} ...${comum}/>
      <button type="button" class="botao-icone" onClick=${() => setVer(!ver)} aria-label=${ver ? 'Esconder a senha' : 'Mostrar a senha'} aria-pressed=${ver}><${Icone} nome=${ver ? 'olho_fechado' : 'olho'}/></button></span>`;
  } else entrada = html`<input class="entrada" type=${tipo} ...${comum}/>`;
  return html`<div class="campo"><label for=${id}>${rotulo}</label>${entrada}
    ${erro ? html`<p class="campo__erro" id=${id + 'a'}>${erro}</p>` : ajuda || contador ? html`<p class="campo__ajuda" id=${id + 'a'}>${ajuda}${contador && html`<span class="t-num">${String(resto.value || '').length} de ${contador}</span>`}</p>` : null}</div>`;
}
/** Erro geral do formulário (o que não é de um campo). */
export function ErroGeral({ erro }) {
  return erro && !erro.campo ? html`<p class="aviso aviso--alerta" role="alert"><${Icone} nome="alerta"/><span>${erro.message}</span></p>` : null;
}
export function Aviso({ tipo = 'voce', icone = tipo === 'ok' ? 'certo' : 'alerta', children, acao }) {
  return html`<div class=${'aviso aviso--' + tipo}><${Icone} nome=${icone}/><div>${children}</div>${acao}</div>`;
}

/** Janela: folha que sobe no celular, caixa no centro no computador. */
let janelas = 0;                                              // quantas estão abertas (uma pode abrir por cima da outra)
export function Dialogo({ aberto, aoFechar, titulo, children, pe, largo = false, classe = '' }) {
  const ref = useRef(null), id = useId();
  useLayoutEffect(() => {
    const d = ref.current;
    if (!aberto || !d) return undefined;
    const quemAbriu = document.activeElement;
    if (!d.open) d.showModal();
    janelas++;
    document.documentElement.classList.add('sem-rolagem');
    return () => {
      if (d.open) d.close();
      if (!--janelas) document.documentElement.classList.remove('sem-rolagem');
      // devolve o foco para quem abriu a janela; se ele sumiu ou travou, para o conteúdo (e não para o topo da página)
      requestAnimationFrame(() => {
        const f = document.activeElement;
        if (f && f !== document.body && !f.classList.contains('pular')) return;
        const volta = quemAbriu && quemAbriu !== document.body && quemAbriu.isConnected && !quemAbriu.disabled ? quemAbriu : document.getElementById('conteudo');
        if (volta) volta.focus({ preventScroll: true });
      });
    };
  }, [aberto]);
  if (!aberto) return html`<dialog ref=${ref} class="dialogo"></dialog>`;
  return html`<dialog ref=${ref} class=${'dialogo ' + (largo ? 'dialogo--largo ' : '') + classe} aria-labelledby=${id} onCancel=${(e) => { e.preventDefault(); aoFechar(); }}
      onMouseDown=${(e) => { if (e.target === ref.current) aoFechar(); }}>
    <div class="dialogo__in">
      <header class="dialogo__topo"><h2 class="t-2" id=${id}>${titulo}</h2><button type="button" class="botao-icone" onClick=${aoFechar} aria-label="Fechar"><${Icone} nome="fechar"/></button></header>
      <div class="dialogo__corpo">${children}</div>
      ${pe && html`<footer class="dialogo__pe">${pe}</footer>`}
    </div></dialog>`;
}

/** Pergunta antes de fazer algo que não volta. */
export function Confirmar({ pedido, aoFechar }) {
  const [ocupado, setOcupado] = useState(false), [erro, setErro] = useState(null);
  useEffect(() => { setErro(null); setOcupado(false); }, [pedido]);
  const fazer = async () => { setOcupado(true); setErro(null); try { await pedido.fazer(); aoFechar(); } catch (e) { setErro(e); setOcupado(false); } };
  return html`<${Dialogo} aberto=${Boolean(pedido)} aoFechar=${aoFechar} titulo=${pedido ? pedido.titulo : ''}
    pe=${pedido && html`<${Botao} onClick=${aoFechar}>Voltar<//><${Botao} tipo=${pedido.perigo === false ? 'forte' : 'perigo'} ocupado=${ocupado} onClick=${fazer}>${pedido.botao}<//>`}>
    <p class="t-2a">${pedido && pedido.texto}</p><${ErroGeral} erro=${erro}/><//>`;
}

export function Carregando({ texto = 'Carregando' }) { return html`<div class="carregando" role="status"><span class="girando" aria-hidden="true"></span><span class="so-leitor">${texto}</span></div>`; }
/** Formas no lugar do conteúdo enquanto ele chega. */
export function Esqueleto({ linhas = 4, foto = false }) {
  return html`<div class="esqueleto" role="status"><span class="so-leitor">Carregando</span>${Array.from({ length: linhas }, (_, i) => html`<div key=${i} class="esqueleto__linha">${foto && html`<i class="esqueleto__foto"></i>`}<span><i style=${{ width: 46 + ((i * 17) % 34) + '%' }}></i><i style=${{ width: 28 + ((i * 11) % 22) + '%' }}></i></span></div>`)}</div>`;
}
export function ErroDeTela({ erro, tentar }) {
  return html`<div class="vazio" role="alert"><${Icone} nome="alerta" classe="icone--g"/><h2 class="t-2">${erro.status === 404 ? 'Não encontrado' : 'Não deu para carregar'}</h2><p>${erro.message}</p>
    ${erro.status === 404 ? html`<${Botao} href="/vision/app">Ir para o início<//>` : tentar && html`<${Botao} icone="repetir" onClick=${() => tentar(false)}>Tentar de novo<//>`}</div>`;
}
export function Vazio({ icone, titulo, children, acao }) {
  return html`<div class="vazio">${icone && html`<${Icone} nome=${icone} classe="icone--g"/>`}<h2 class="t-2">${titulo}</h2><p>${children}</p>${acao}</div>`;
}

export function BotaoCopiar({ texto, rotulo = 'Copiar', tam = 'p', tipo = 'contorno' }) {
  const [feito, setFeito] = useState(false);
  const app = useApp();
  return html`<${Botao} tipo=${tipo} tam=${tam} icone=${feito ? 'certo' : 'copiar'} onClick=${async () => {
    if (await copiar(texto)) { setFeito(true); setTimeout(() => setFeito(false), 1800); } else if (app) app.avisar('Não consegui copiar. Selecione o texto e copie à mão.', 'alerta');
  }}>${feito ? 'Copiado' : rotulo}<//>`;
}

/** Barra de uso: preenche em texto neutro; fica âmbar quando está acabando (é quando a pessoa precisa agir). */
export function Medidor({ usadas, limite, rotulo }) {
  const p = limite ? Math.min(100, (usadas / limite) * 100) : 100;
  return html`<div class=${'medidor' + (p >= 80 ? ' medidor--acabando' : '')} role="meter" aria-valuemin="0" aria-valuemax=${limite} aria-valuenow=${usadas} aria-label=${rotulo}><i style=${{ width: p + '%' }}></i></div>`;
}
