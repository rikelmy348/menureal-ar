/* =========================================================================
   Menu Real Vision: aplicativo (telas em /vision/...)
   Cada tela é um arquivo em telas/, carregado só quando é aberta.
   ========================================================================= */
import { html, render, useEffect, useRef, useState } from '../vendor/preact.mjs';
import { api, post, quandoPerderSessao } from './api.mjs';
import { Contexto, ir, lembrarLogin } from './nucleo.mjs';
import { Botao, Carregando, ErroDeTela, Icone, Marca, Medidor, Dialogo } from './pecas.mjs';
import { primeiroNome } from './texto.mjs';

// caminho → [arquivo, componente, opções]   area: precisa de login · moldura: com menu
const ROTAS = [
  ['/vision/entrar', 'acesso', 'Entrar'],
  ['/vision/criar-conta', 'acesso', 'CriarConta'],
  ['/vision/recuperar', 'acesso', 'Recuperar'],
  ['/vision/convite', 'acesso', 'Convite', { sessao: true }],
  ['/vision/boas-vindas', 'boas-vindas', 'BoasVindas', { area: true }],
  ['/vision/demonstracao', 'demonstracao', 'Demonstracao'],
  ['/vision/dono', 'dono', 'Dono'],
  ['/vision/r/:token', 'relatorio', 'RelatorioPublico'],
  ['/vision/app', 'inicio', 'Inicio', { area: true, moldura: 'inicio' }],
  ['/vision/app/nova', 'nova', 'Nova', { area: true, moldura: 'nova' }],
  ['/vision/app/historico', 'historico', 'Historico', { area: true, moldura: 'historico' }],
  ['/vision/app/analise/:id', 'analise', 'Analise', { area: true, moldura: 'historico', detalhe: true }],
  ['/vision/app/relatorios', 'relatorios', 'Relatorios', { area: true, moldura: 'relatorios' }],
  ['/vision/app/relatorio/:id', 'relatorio', 'Relatorio', { area: true, moldura: 'relatorios', detalhe: true }],
  ['/vision/app/regras', 'regras', 'Regras', { area: true, moldura: 'regras' }],
  ['/vision/app/plano', 'plano', 'Plano', { area: true, moldura: 'conta' }],
  ['/vision/app/conta', 'conta', 'Conta', { area: true, moldura: 'conta' }],
  ['/vision/app/conta/:aba', 'conta', 'Conta', { area: true, moldura: 'conta' }]
].map(([caminho, arquivo, componente, op = {}]) => ({ partes: caminho.split('/').filter(Boolean), arquivo, componente, ...op }));

function acharRota(pathname) {
  const partes = pathname.split('/').filter(Boolean);
  for (const r of ROTAS) {
    if (r.partes.length !== partes.length) continue;
    const params = {};
    if (r.partes.every((p, i) => (p[0] === ':' ? (params[p.slice(1)] = decodeURIComponent(partes[i])) !== '' : p === partes[i]))) return { ...r, params };
  }
  return null;
}

const MENU = [
  ['inicio', '/vision/app', 'inicio', 'Início'],
  ['historico', '/vision/app/historico', 'relogio', 'Histórico'],
  ['relatorios', '/vision/app/relatorios', 'relatorio', 'Relatórios'],
  ['regras', '/vision/app/regras', 'regras', 'Regras']
];

function Moldura({ atual, app, children }) {
  const { eu } = app;
  const [empresas, abrirEmpresas] = useState(false);
  const uso = eu.uso;
  const trocar = async (id) => { await post('empresa/trocar', { id }); abrirEmpresas(false); await app.recarregarEu(); ir('/vision/app'); };
  return html`<div class="moldura">
    <aside class="lateral">
      <div class="lateral__topo"><${Marca} href="/vision/app"/></div>
      <${Botao} tipo="forte" largo icone="camera" href="/vision/app/nova">Nova análise<//>
      <nav class="lateral__nav" aria-label="Principal">
        ${MENU.map(([id, href, icone, nome]) => html`<a key=${id} href=${href} aria-current=${atual === id ? 'page' : undefined}><${Icone} nome=${icone}/>${nome}</a>`)}
      </nav>
      <div class="lateral__pe">
        ${uso && html`<a class="lateral__uso" href="/vision/app/plano">
          <span><strong>Plano ${uso.plano.nome}</strong><span class="t-num">${uso.analises.usadas} de ${uso.analises.limite}</span></span>
          <${Medidor} usadas=${uso.analises.usadas} limite=${uso.analises.limite} rotulo="Análises usadas"/>
        </a>`}
        <a class="lateral__conta" href="/vision/app/conta" aria-current=${atual === 'conta' ? 'page' : undefined}>
          <span class="letra" aria-hidden="true">${primeiroNome(eu.usuario.nome)[0]}</span>
          <span><strong>${eu.usuario.nome}</strong><span>${eu.empresa.nome}</span></span>
        </a>
        ${eu.empresas.length > 1 && html`<button type="button" class="lateral__trocar" onClick=${() => abrirEmpresas(true)}><${Icone} nome="empresa" classe="icone--p"/>Trocar de empresa</button>`}
      </div>
    </aside>
    <header class="barra">
      <${Marca} href="/vision/app" nome=${false}/>
      <button type="button" class="barra__empresa" onClick=${() => (eu.empresas.length > 1 ? abrirEmpresas(true) : ir('/vision/app/conta/empresa'))}>${eu.empresa.nome}</button>
      <a class="letra" href="/vision/app/conta" aria-label="Minha conta">${primeiroNome(eu.usuario.nome)[0]}</a>
    </header>
    <main class="miolo" id="conteudo" tabindex="-1">${children}</main>
    <nav class="abas" aria-label="Principal">
      ${MENU.slice(0, 2).map(([id, href, icone, nome]) => html`<a key=${id} href=${href} aria-current=${atual === id ? 'page' : undefined}><${Icone} nome=${icone}/><span>${nome}</span></a>`)}
      <a class="abas__camera" href="/vision/app/nova" aria-label="Nova análise" aria-current=${atual === 'nova' ? 'page' : undefined}><${Icone} nome="camera" classe="icone--g"/></a>
      ${MENU.slice(2).map(([id, href, icone, nome]) => html`<a key=${id} href=${href} aria-current=${atual === id ? 'page' : undefined}><${Icone} nome=${icone}/><span>${nome}</span></a>`)}
    </nav>
    <${Dialogo} aberto=${empresas} aoFechar=${() => abrirEmpresas(false)} titulo="Trocar de empresa">
      <ul class="escolhas">${eu.empresas.map((e) => html`<li key=${e.id}><button type="button" onClick=${() => trocar(e.id)} aria-current=${e.id === eu.empresa.id}><${Icone} nome="empresa"/><span>${e.nome}</span>${e.id === eu.empresa.id && html`<${Icone} nome="certo"/>`}</button></li>`)}</ul>
    <//>
  </div>`;
}

/** Conta sem empresa: saiu de uma ou apagou a sua. */
function SemEmpresa({ app }) {
  const [nome, setNome] = useState(''), [erro, setErro] = useState(''), [ocupado, setOcupado] = useState(false);
  const criar = async (e) => { e.preventDefault(); setOcupado(true); setErro(''); try { await post('empresas', { nome }); await app.recarregarEu(); ir('/vision/app'); } catch (x) { setErro(x.message); } setOcupado(false); };
  return html`<main class="acesso"><${Marca}/><form class="acesso__caixa" onSubmit=${criar}>
    <h1 class="t-1">Sua conta não está em nenhuma empresa</h1><p class="t-2a">Crie uma empresa nova ou peça um convite para entrar numa que já existe.</p>
    <div class="campo"><label for="nova-empresa">Nome da empresa</label><input class="entrada" id="nova-empresa" name="empresa" value=${nome} onInput=${(e) => setNome(e.target.value)} autocomplete="organization" required/>${erro && html`<p class="campo__erro">${erro}</p>`}</div>
    <button class="botao botao--forte botao--largo" type="submit" disabled=${ocupado}>Criar empresa</button>
    <${Botao} tipo="limpo" onClick=${app.sair}>Sair da conta<//></form></main>`;
}

const modulos = {};
function App() {
  const [local, setLocal] = useState({ caminho: location.pathname.replace(/\/+$/, ''), n: 0 });
  const [eu, setEu] = useState(undefined);                 // undefined: não sei ainda · null: sem login
  const [cena, setCena] = useState(null);                  // o que está desenhado: só troca quando a tela nova está pronta
  const [falha, setFalha] = useState(null);
  const [avisos, setAvisos] = useState([]);
  const primeira = useRef(true), caixaDeAvisos = useRef(null);
  const rota = acharRota(local.caminho);

  const app = {
    eu,
    recarregarEu: async () => { try { const d = await api('eu'); setEu(d); lembrarLogin(true); return d; } catch (e) { if (e.status === 401) { setEu(null); lembrarLogin(false); return null; } throw e; } },
    sair: async () => { try { await post('sair'); } catch { /* a sessão pode já ter acabado */ } setEu(null); lembrarLogin(false); location.href = '/vision/entrar'; },
    avisar: (texto, tipo = 'ok') => { const id = Date.now() + Math.random(); setAvisos((l) => [...l.slice(-2), { id, texto, tipo }]); setTimeout(() => setAvisos((l) => l.filter((a) => a.id !== id)), tipo === 'alerta' ? 7000 : 3800); }
  };

  useEffect(() => {
    const mudou = () => setLocal((x) => ({ caminho: location.pathname.replace(/\/+$/, ''), n: x.n + 1 }));
    const clicar = (e) => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || a.target || a.hasAttribute('download') || a.origin !== location.origin || !acharRota(a.pathname.replace(/\/+$/, ''))) return;
      e.preventDefault();
      if (a.pathname + a.search !== location.pathname + location.search) ir(a.href); else scrollTo(0, 0);
    };
    addEventListener('popstate', mudou); addEventListener('vision:rota', mudou); document.addEventListener('click', clicar);
    quandoPerderSessao(() => { lembrarLogin(false); setEu(null); });
    return () => { removeEventListener('popstate', mudou); removeEventListener('vision:rota', mudou); document.removeEventListener('click', clicar); };
  }, []);

  // sessão: só pergunta ao servidor quando a tela precisa
  const precisa = rota && (rota.area || rota.sessao);
  useEffect(() => { if (precisa && eu === undefined) app.recarregarEu().catch(setFalha); }, [precisa, eu]);
  useEffect(() => {
    if (!rota) { location.replace('/vision/app'); return; }
    if (rota.area && eu === null) { const volta = local.caminho + location.search; ir('/vision/entrar' + (volta !== '/vision/app' ? '?volta=' + encodeURIComponent(volta) : ''), { trocar: true }); }
    else if (rota.area && eu && eu.empresa && !eu.empresa.boasVindas && rota.arquivo !== 'boas-vindas' && eu.papel === 'dono') ir('/vision/boas-vindas', { trocar: true });
  }, [local, eu]);

  // carrega o arquivo da tela
  useEffect(() => {
    if (!rota) return undefined;
    let vale = true;
    const pronto = modulos[rota.arquivo] || (modulos[rota.arquivo] = import('./telas/' + rota.arquivo + '.mjs'));
    pronto.then((m) => { if (vale) { setCena({ Tela: m[rota.componente], rota, caminho: local.caminho, busca: new URLSearchParams(location.search) }); setFalha(null); } })
      .catch(() => { delete modulos[rota.arquivo]; if (vale) setFalha(new Error('A tela não carregou. Confira a internet e tente de novo.')); });
    return () => { vale = false; };
  }, [local.caminho, local.n]);

  // a cada troca de tela: volta para o topo e leva o foco (leitores de tela)
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    scrollTo(0, 0);
    const m = document.getElementById('conteudo'); if (m) m.focus({ preventScroll: true });
  }, [cena && cena.caminho]);

  // os avisos ficam por cima de tudo, inclusive das janelas abertas (onde o navegador sabe fazer isso)
  useEffect(() => {
    const c = caixaDeAvisos.current;
    if (!c || !c.showPopover) return;
    try { if (c.matches(':popover-open')) c.hidePopover(); if (avisos.length) c.showPopover(); } catch { /* fica onde está */ }
  }, [avisos]);

  let corpo;
  const { Tela, rota: r } = cena || {};
  if (falha) corpo = html`<main class="acesso"><${Marca}/><${ErroDeTela} erro=${falha} tentar=${() => location.reload()}/></main>`;
  else if (!rota || !Tela || ((r.area || r.sessao || precisa) && eu === undefined) || (r.area && !eu)) corpo = html`<main class="acesso acesso--espera"><${Carregando}/></main>`;
  else if (r.area && !eu.empresa) corpo = html`<${SemEmpresa} app=${app}/>`;
  else {
    const tela = html`<${Tela} key=${cena.caminho} app=${app} params=${r.params} busca=${cena.busca}/>`;
    corpo = r.moldura ? html`<${Moldura} atual=${r.moldura} app=${app}>${tela}<//>` : tela;
  }
  return html`<${Contexto.Provider} value=${app}>${corpo}
    <div class="so-leitor" role="status" aria-live="polite">${avisos.map((a) => html`<p key=${a.id}>${a.texto}</p>`)}</div>
    <div class="avisos" ref=${caixaDeAvisos} popover="manual" aria-hidden="true">${avisos.map((a) => html`<p key=${a.id} class=${'avisos__um avisos__um--' + a.tipo}><${Icone} nome=${a.tipo === 'alerta' ? 'alerta' : 'certo'}/>${a.texto}</p>`)}</div>
  <//>`;
}

const raiz = document.getElementById('app');
raiz.textContent = '';
render(html`<${App}/>`, raiz);
