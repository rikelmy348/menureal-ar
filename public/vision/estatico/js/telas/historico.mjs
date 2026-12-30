/* Menu Real Vision: histórico de análises */
import { html, useEffect, useRef, useState } from '../../vendor/preact.mjs';
import { api } from '../api.mjs';
import { ir, useTitulo } from '../nucleo.mjs';
import { Botao, ErroDeTela, Esqueleto, Icone, Vazio } from '../pecas.mjs';
import { MODULOS, ORDEM_MODULOS } from '../catalogo.mjs';
import { diaDe, hora, quando } from '../texto.mjs';

/** Situação em palavras; âmbar só quando alguém precisa agir. */
export function Situacao({ a }) {
  if (a.status === 'concluida') return a.pendencias > 0 ? html`<span class="certeza certeza--voce">${a.pendencias} para conferir</span>` : html`<span class="certeza certeza--ok">Conferida</span>`;
  if (a.status === 'processando') return html`<span class="situacao"><span class="girando"></span>Analisando</span>`;
  if (a.status === 'recebida') return html`<span class="situacao">Falta analisar</span>`;
  if (a.status === 'sem_resultado') return html`<span class="situacao">Foto sem leitura</span>`;
  return html`<span class="situacao situacao--alerta">Não concluída</span>`;
}
export function LinhaDeAnalise({ a, soHora = false }) {
  const m = MODULOS[a.modulo];
  return html`<li><a class="linha-analise" href=${'/vision/app/analise/' + a.id}>
    <img src=${'/api/vision/analises/' + a.id + '/foto?mini'} alt="" width="64" height="64" loading="lazy" decoding="async"/>
    <span class="linha-analise__texto"><strong>${a.titulo || a.contexto || (m ? 'Foto para ' + m.nome : 'Foto enviada')}</strong>
      <span>${m && html`<span>${m.curto}</span>`}<time datetime=${a.criadaEm}>${soHora ? hora(a.criadaEm) : quando(a.criadaEm)}</time><span class="so-largo">${a.autor}</span></span></span>
    <${Situacao} a=${a}/></a></li>`;
}

const FILTROS = [['', 'Todas'], ['pendentes', 'Para conferir'], ['falhas', 'Não concluídas']];

export function Historico({ app, busca }) {
  useTitulo('Histórico');
  const [f, setF] = useState({ modulo: busca.get('tipo') || '', status: busca.get('situacao') || '', busca: busca.get('busca') || '' });
  const [lista, setLista] = useState(null), [proxima, setProxima] = useState(''), [erro, setErro] = useState(null), [mais, setMais] = useState(false);
  const vez = useRef(0);
  const montar = (extra = {}) => { const q = new URLSearchParams(); for (const [k, v] of Object.entries({ modulo: f.modulo, status: f.status, busca: f.busca.trim(), ...extra })) if (v) q.set(k, v); return 'analises?' + q; };
  const carregar = async () => {
    const n = ++vez.current; setErro(null);
    try { const d = await api(montar()); if (n === vez.current) { setLista(d.analises); setProxima(d.proxima); } } catch (e) { if (n === vez.current) setErro(e); }
  };
  useEffect(() => {
    const t = setTimeout(carregar, f.busca && lista ? 280 : 0);
    const q = new URLSearchParams(); if (f.modulo) q.set('tipo', f.modulo); if (f.status) q.set('situacao', f.status); if (f.busca.trim()) q.set('busca', f.busca.trim());
    history.replaceState(history.state, '', location.pathname + (q.size ? '?' + q : ''));
    return () => clearTimeout(t);
  }, [f.modulo, f.status, f.busca]);
  // enquanto houver análise em andamento na lista, atualiza sozinho
  const andando = (lista || []).some((a) => a.status === 'processando');
  useEffect(() => { if (!andando) return undefined; const t = setInterval(carregar, 5000); return () => clearInterval(t); }, [andando, f.modulo, f.status, f.busca]);
  const verMais = async () => {
    setMais(true);
    try { const d = await api(montar({ antes: proxima })); setLista((l) => [...l, ...d.analises.filter((a) => !l.some((x) => x.id === a.id))]); setProxima(d.proxima); } catch (e) { app.avisar(e.message, 'alerta'); }
    setMais(false);
  };
  const filtrando = f.modulo || f.status || f.busca.trim();
  const dias = [];
  for (const a of lista || []) { const d = diaDe(a.criadaEm); if (!dias.length || dias[dias.length - 1].dia !== d) dias.push({ dia: d, itens: [] }); dias[dias.length - 1].itens.push(a); }
  return html`<div class="tela">
    <h1 class="t-1">Histórico</h1>
    <div class="filtros">
      <label class="procurar"><${Icone} nome="busca"/><span class="so-leitor">Procurar no histórico</span><input type="search" placeholder="Procurar por nome ou anotação" value=${f.busca} onInput=${(e) => setF({ ...f, busca: e.target.value })} maxlength="60"/></label>
      <div class="filtros__linha" role="group" aria-label="Situação">${FILTROS.map(([id, nome]) => html`<button key=${id} type="button" class="ficha" aria-pressed=${f.status === id} onClick=${() => setF({ ...f, status: id })}>${nome}</button>`)}</div>
      <div class="filtros__linha" role="group" aria-label="Tipo de análise">${ORDEM_MODULOS.map((id) => html`<button key=${id} type="button" class="ficha" aria-pressed=${f.modulo === id} onClick=${() => setF({ ...f, modulo: f.modulo === id ? '' : id })}>${MODULOS[id].curto}</button>`)}</div>
    </div>
    ${erro ? html`<${ErroDeTela} erro=${erro} tentar=${carregar}/>` : !lista ? html`<${Esqueleto} linhas=${7} foto/>`
      : !lista.length ? (filtrando ? html`<${Vazio} icone="busca" titulo="Nada encontrado" acao=${html`<${Botao} onClick=${() => setF({ modulo: '', status: '', busca: '' })}>Limpar filtros<//>`}>Nenhuma análise combina com esses filtros.<//>`
        : html`<${Vazio} icone="camera" titulo="O histórico começa com a primeira foto" acao=${app.eu.papel !== 'leitura' && html`<${Botao} tipo="forte" icone="camera" onClick=${() => ir('/vision/app/nova')}>Nova análise<//>`}>Cada análise fica guardada aqui, com a foto, as correções e os relatórios.<//>`)
      : html`${dias.map((d) => html`<section key=${d.dia} aria-label=${d.dia}><h2 class="dia">${d.dia}</h2><ul class="lista">${d.itens.map((a) => html`<${LinhaDeAnalise} key=${a.id} a=${a} soHora/>`)}</ul></section>`)}
        ${proxima && html`<${Botao} largo ocupado=${mais} onClick=${verMais}>Mostrar mais antigas<//>`}`}
  </div>`;
}
