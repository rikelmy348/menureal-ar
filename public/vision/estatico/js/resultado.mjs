/* =========================================================================
   Menu Real Vision: resultado de uma análise
   Usado na análise de verdade e na demonstração. Quem chama passa a função
   `corrigir`, que grava no servidor (ou só na memória, na demonstração).
   ========================================================================= */
import { html, useEffect, useMemo, useRef, useState } from '../vendor/preact.mjs';
import { post } from './api.mjs';
import { useApp } from './nucleo.mjs';
import { Botao, BotaoCopiar, Campo, Dialogo, ErroGeral, Icone } from './pecas.mjs';
import { Certeza, FotoMarcada, Numero, marcasDe } from './foto-marcada.mjs';
import { MODULOS, MUDANCA, PRIORIDADE, FONTE, contarPendencias, pendente } from './catalogo.mjs';
import { plural } from './texto.mjs';

const visiveis = (l) => (l || []).filter((x) => x.estado !== 'removido');
const LISTA_DE = { e: 'elementos', c: 'caracteristicas', o: 'observacoes', m: 'comparacao', a: 'acoes', p: 'perguntas' };

export function Resultado({ a, foto, corrigir, acoes, rodape, conferirAgora = false, demonstracao = false }) {
  const r = a.resultado, m = MODULOS[r.modulo], pode = a.podeEditar;
  const app = useApp();
  const temMudanca = visiveis(r.comparacao).length > 0;
  const [camada, setCamada] = useState(temMudanca ? 'comparacao' : 'observacoes');
  const [ativa, setAtiva] = useState('');
  const [conferindo, setConferindo] = useState(false);
  const [editando, setEditando] = useState(null);
  const [ampliada, setAmpliada] = useState(false);
  const [ocupado, setOcupado] = useState('');
  const pendencias = contarPendencias(r);
  useEffect(() => { if (conferirAgora && pode && pendencias) { setConferindo(true); history.replaceState(history.state, '', location.pathname); } }, []);

  const listas = { observacoes: [r.observacoes, 'titulo'], elementos: [r.elementos, 'nome'], comparacao: [r.comparacao, 'titulo'], nenhuma: [[], ''] };
  const marcas = useMemo(() => marcasDe(...listas[camada]), [r, camada]);
  const camadas = [temMudanca && ['comparacao', 'Mudanças'], ['observacoes', 'Observações'], ['elementos', 'Elementos'], ['nenhuma', 'Só a foto']].filter(Boolean);

  /** Toque num item da lista: mostra onde ele está na foto. */
  const mostrar = (id) => { const c = LISTA_DE[id[0]]; if (listas[c] && camada !== c) setCamada(c); setAtiva(ativa === id ? '' : id); };
  const doSelo = (id) => {
    setAtiva(ativa === id ? '' : id);
    const el = document.getElementById('item-' + id);
    if (el && ativa !== id) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const fazer = async (d) => {
    setOcupado(d.item);
    try { return await corrigir(d); } catch (e) { app.avisar(e.message, 'alerta'); throw e; } finally { setOcupado(''); }
  };
  const rapido = (d) => fazer(d).catch(() => { /* o aviso já apareceu */ });

  const acoesDo = (x) => (!pode ? null : pendente(x)
    ? html`<div class="item__acoes"><${Botao} tam="p" icone="certo" ocupado=${ocupado === x.id} onClick=${() => rapido({ acao: 'confirmar', item: x.id })}>Está certo<//>
        <${Botao} tam="p" tipo="limpo" onClick=${() => setEditando({ item: x })}>Corrigir<//><${Botao} tam="p" tipo="limpo" onClick=${() => rapido({ acao: 'remover', item: x.id })}>Descartar<//></div>`
    : null);
  const lapis = (x, rotulo) => (pode && !pendente(x) ? html`<button type="button" class="botao-icone item__lapis" aria-label=${'Mudar ' + rotulo} onClick=${() => setEditando({ item: x })}><${Icone} nome="lapis"/></button>` : null);
  const maisUm = (letra, rotulo) => (pode ? html`<${Botao} tam="p" tipo="limpo" icone="mais" onClick=${() => setEditando({ novo: letra })}>${rotulo}<//>` : null);

  const observacoes = visiveis(r.observacoes), elementos = visiveis(r.elementos), caracteristicas = visiveis(r.caracteristicas), sugeridas = visiveis(r.acoes), perguntas = visiveis(r.perguntas), mudancas = visiveis(r.comparacao);
  return html`<article class="resultado">
    <div class="resultado__foto">
      <${FotoMarcada} src=${foto} alt=${'Foto de ' + r.titulo} largura=${a.foto.largura} altura=${a.foto.altura} marcas=${marcas} ativa=${ativa} entrar prioridade aoTocar=${doSelo}>
        <button type="button" class="ampliar" onClick=${() => setAmpliada(true)} aria-label="Ampliar a foto"><${Icone} nome="ampliar"/></button><//>
      <div class="camadas" role="group" aria-label="Marcas na foto">${camadas.map(([id, nome]) => html`<button key=${id} type="button" class="ficha" aria-pressed=${camada === id} onClick=${() => { setCamada(id); setAtiva(''); }}>${nome}</button>`)}</div>
    </div>

    <div class="resultado__texto">
      <header class="resultado__topo">
        <p class="modulo-tag"><${Icone} nome=${r.modulo} classe="icone--p"/>${m.nome}</p>
        <h1 class="t-1">${r.titulo}${pode && html`<button type="button" class="botao-icone item__lapis" aria-label="Mudar o título" onClick=${() => setEditando({ texto: 'titulo' })}><${Icone} nome="lapis"/></button>`}</h1>
        <p class="resultado__resumo">${r.resumo}${pode && html` <button type="button" class="link" onClick=${() => setEditando({ texto: 'resumo' })}>Editar resumo</button>`}</p>
        <div class="resultado__acoes">${acoes}</div>
      </header>

      ${pendencias > 0 ? html`<div class="voce"><div><strong>${plural(pendencias, 'ponto precisa', 'pontos precisam')} de você</strong><p>O que a foto não deixa claro e todo possível problema passam por uma pessoa.</p></div>${pode && html`<${Botao} tipo="forte" onClick=${() => setConferindo(true)}>Conferir<//>`}</div>`
        : html`<p class="tudo-certo"><${Icone} nome="certo"/>Todos os pontos foram conferidos por uma pessoa.</p>`}
      ${r.foto.qualidade !== 'boa' && (r.foto.problemas.length > 0 || r.foto.dica) && html`<p class="nota-foto"><${Icone} nome="info"/><span>${r.foto.problemas.length > 0 && html`A foto atrapalhou a leitura: ${r.foto.problemas.join(', ').toLowerCase()}. `}${r.foto.dica}</span></p>`}

      ${mudancas.length > 0 && html`<section class="parte" aria-labelledby="t-mud"><h2 class="t-2" id="t-mud">O que mudou</h2>
        <ul class="itens">${mudancas.map((x, i) => html`<li key=${x.id} id=${'item-' + x.id} class=${'item' + (ativa === x.id ? ' item--ativo' : '')}>
          <button type="button" class="item__abrir" onClick=${() => mostrar(x.id)} aria-pressed=${ativa === x.id}><${Numero} item=${x} n=${i + 1}/><span class="item__titulo">${x.titulo}</span></button>
          ${lapis(x, x.titulo)}<p class="item__texto">${x.detalhe}</p><p class="item__meta"><span>${MUDANCA[x.mudanca]}</span><${Certeza} item=${x}/></p>${acoesDo(x)}</li>`)}</ul></section>`}

      <section class="parte" aria-labelledby="t-obs"><div class="cabeca-lista"><h2 class="t-2" id="t-obs">Observações</h2>${maisUm('o', 'Acrescentar')}</div>
        ${observacoes.length ? html`<ul class="itens">${observacoes.map((x, i) => html`<li key=${x.id} id=${'item-' + x.id} class=${'item' + (ativa === x.id ? ' item--ativo' : '')}>
          <button type="button" class="item__abrir" onClick=${() => mostrar(x.id)} aria-pressed=${ativa === x.id}><${Numero} item=${x} n=${i + 1}/><span class="item__titulo">${x.titulo}</span></button>
          ${lapis(x, x.titulo)}
          ${x.visto && html`<p class="item__texto">${x.visto}</p>`}
          ${x.significado && html`<p class="item__texto item__hipotese"><span>Pode ser</span> ${x.significado}</p>`}
          <p class="item__meta"><span class=${m.tipos[x.tipo] && m.tipos[x.tipo].atencao ? 'atencao' : ''}>${m.tipos[x.tipo] ? m.tipos[x.tipo].nome : ''}</span>${x.prioridade === 'alta' && html`<span>${PRIORIDADE.alta}</span>`}<${Certeza} item=${x}/></p>
          ${acoesDo(x)}</li>`)}</ul>` : html`<p class="nada">Nada que mereça destaque nesta foto.</p>`}
      </section>

      ${perguntas.length > 0 && html`<section class="parte" aria-labelledby="t-per"><h2 class="t-2" id="t-per">Perguntas para vocês</h2>
        <ul class="perguntas-lista">${perguntas.map((p) => html`<${Pergunta} key=${p.id} p=${p} pode=${pode} fazer=${fazer}/>`)}</ul></section>`}

      <${Bloco} r=${r} m=${m} pode=${pode} editar=${(campo) => setEditando({ campo })}/>

      <section class="parte" aria-labelledby="t-car"><div class="cabeca-lista"><h2 class="t-2" id="t-car">Características</h2>${maisUm('c', 'Acrescentar')}</div>
        ${caracteristicas.length ? html`<dl class="tabela">${caracteristicas.map((x) => html`<div key=${x.id} id=${'item-' + x.id} class=${pendente(x) ? 'tabela__voce' : ''}><dt>${x.rotulo}</dt>
          <dd><span>${x.valor}</span>${(x.fonte !== 'visivel' || x.estado !== 'ia') && html`<span class="tabela__fonte">${x.estado === 'ia' ? FONTE[x.fonte] : html`<${Certeza} item=${x}/>`}</span>`}</dd>
          ${pode && html`<span class="tabela__acoes">${pendente(x) && html`<button type="button" class="botao-icone" aria-label=${'Confirmar ' + x.rotulo} onClick=${() => rapido({ acao: 'confirmar', item: x.id })}><${Icone} nome="certo"/></button>`}<button type="button" class="botao-icone" aria-label=${'Mudar ' + x.rotulo} onClick=${() => setEditando({ item: x })}><${Icone} nome="lapis"/></button></span>`}</div>`)}</dl>` : html`<p class="nada">Nenhuma característica anotada.</p>`}
      </section>

      <section class="parte" aria-labelledby="t-ele"><div class="cabeca-lista"><h2 class="t-2" id="t-ele">Elementos na foto</h2>${maisUm('e', 'Acrescentar')}</div>
        ${elementos.length ? html`<ul class="itens itens--densos">${elementos.map((x, i) => html`<li key=${x.id} id=${'item-' + x.id} class=${'item' + (ativa === x.id ? ' item--ativo' : '')}>
          <button type="button" class="item__abrir" onClick=${() => mostrar(x.id)} aria-pressed=${ativa === x.id}><${Numero} item=${x} n=${i + 1}/><span class="item__titulo">${x.nome}${x.quantidade > 1 && html`<span class="item__quantos"><span class="so-leitor">, quantidade aproximada: </span>${x.quantidade}</span>`}</span></button>
          ${lapis({ ...x, confirmar: false }, x.nome)}${x.detalhe && html`<p class="item__texto">${x.detalhe}</p>`}</li>`)}</ul>
          <p class="t-menor t-3a">As quantidades contam só o que aparece na foto e são aproximadas.</p>` : html`<p class="nada">Nenhum elemento anotado.</p>`}
      </section>

      ${(sugeridas.length > 0 || pode) && html`<section class="parte" aria-labelledby="t-aco"><div class="cabeca-lista"><h2 class="t-2" id="t-aco">Próximos passos sugeridos</h2>${maisUm('a', 'Acrescentar')}</div>
        ${sugeridas.length ? html`<ul class="passos-lista">${sugeridas.map((x) => html`<li key=${x.id}><div><strong>${x.acao}</strong>${x.motivo && html`<p>${x.motivo}</p>`}${x.prioridade === 'alta' && html`<span class="t-menor t-3a">${PRIORIDADE.alta}</span>`}</div>${lapis(x, x.acao)}</li>`)}</ul>` : html`<p class="nada">Nenhum passo sugerido.</p>`}
      </section>`}

      ${r.limites.length > 0 && html`<section class="parte" aria-labelledby="t-lim"><h2 class="t-2" id="t-lim">O que não dá para saber por esta foto</h2><ul class="lista-seca">${r.limites.map((l) => html`<li key=${l}>${l}</li>`)}</ul></section>`}
      <p class="ressalva">${m.naoFaz}</p>
      ${rodape}
    </div>

    <${Conferencia} aberta=${conferindo} aoFechar=${() => setConferindo(false)} a=${a} foto=${foto} fazer=${fazer} editar=${(item) => setEditando({ item })}/>
    <${Editor} alvo=${editando} r=${r} aoFechar=${() => setEditando(null)} fazer=${corrigir} demonstracao=${demonstracao}/>
    <${Ampliada} aberta=${ampliada} aoFechar=${() => setAmpliada(false)} src=${foto} a=${a} marcas=${marcas}/>
  </article>`;
}

// ---------------------------------------------------------------------------
// Bloco próprio do módulo (comercial, inspeção, ambiente, prateleira)
// ---------------------------------------------------------------------------
function Bloco({ r, m, pode, editar }) {
  const cheio = (c) => (c.itens ? c.itens.length > 0 : Boolean(c.valor));
  const campos = r.bloco.campos.map((c) => ({ ...c, def: m.bloco.campos.find((d) => d.chave === c.chave) })).filter((c) => c.def && (cheio(c) || pode));
  if (!campos.some(cheio) && !pode) return null;
  return html`<section class="parte" aria-labelledby="t-blo"><h2 class="t-2" id="t-blo">${m.bloco.titulo}</h2>
    <div class="bloco">${campos.map((c) => html`<div key=${c.id} class="bloco__campo"><h3>${c.def.rotulo}${c.estado === 'corrigido' && html`<span class="certeza certeza--ok">Corrigido por ${c.por}</span>`}</h3>
      ${!cheio(c) ? html`<p class="nada">Sem informação na foto.</p>` : c.def.forma === 'opcao' ? html`<p><strong>${c.def.opcoes[c.valor]}</strong></p>`
        : c.def.forma === 'lista' ? html`<ul class="etiquetas">${c.itens.map((t) => html`<li key=${t}>${t}</li>`)}</ul>`
        : c.def.forma === 'pontos' ? html`<ul class="pontos">${c.itens.map((p, i) => { const [k1, ...ks] = Object.keys(c.def.partes); return html`<li key=${i}><strong>${p[k1]}</strong>${ks.filter((k) => p[k]).map((k) => html`<p key=${k}>${ks.length > 1 && html`<span>${c.def.partes[k]}: </span>`}${p[k]}</p>`)}</li>`; })}</ul>`
        : html`<p class=${c.def.forma === 'linha' ? 'bloco__linha' : ''}>${c.valor}</p>`}
      <div class="bloco__acoes">${c.def.copiar && cheio(c) && html`<${BotaoCopiar} texto=${c.itens ? c.itens.join(', ') : c.valor}/>`}${pode && html`<${Botao} tam="p" tipo="limpo" onClick=${() => editar(c)}>${cheio(c) ? 'Editar' : 'Preencher'}<//>`}</div></div>`)}</div></section>`;
}

function Pergunta({ p, pode, fazer }) {
  const [t, setT] = useState(''), [ocupado, setOcupado] = useState(false);
  const enviar = async (e) => { e.preventDefault(); if (!t.trim()) return; setOcupado(true); try { await fazer({ acao: 'responder', item: p.id, dados: { resposta: t } }); } catch { /* aviso já apareceu */ } setOcupado(false); };
  return html`<li><strong>${p.pergunta}</strong>${p.resposta ? html`<p class="resposta"><${Icone} nome="certo" classe="icone--p"/><span>${p.resposta}<small>${p.por}</small></span>${pode && html`<button type="button" class="link" onClick=${() => fazer({ acao: 'desfazer', item: p.id }).catch(() => { /* idem */ })}>Mudar</button>`}</p>`
    : html`${p.motivo && html`<p class="t-menor t-2a">${p.motivo}</p>`}${pode && html`<form class="pergunta-form" onSubmit=${enviar}><input class="entrada" value=${t} onInput=${(e) => setT(e.target.value)} maxlength="300" placeholder="Sua resposta" aria-label=${p.pergunta}/><${Botao} ocupado=${ocupado} disabled=${!t.trim()} onClick=${enviar}>Responder<//></form>
      <button type="button" class="link" onClick=${() => fazer({ acao: 'remover', item: p.id }).catch(() => { /* idem */ })}>Não se aplica</button>`}`}</li>`;
}

// ---------------------------------------------------------------------------
// Conferência guiada: um ponto por vez, com a foto aproximada no lugar certo
// ---------------------------------------------------------------------------
function Recorte({ src, a, item }) {
  const { largura: L, altura: A } = a.foto;
  const [x, y, l, h] = item.caixa || [0, 0, 1, 1];
  const s = item.caixa ? Math.min(3.4, Math.max(1, .6 / Math.max(l, h))) : 1;
  const centro = (c) => Math.min(0, Math.max(-(s - 1), .5 - c * s)) * 100 + '%';
  return html`<div class="recorte" style=${{ aspectRatio: L + ' / ' + A, width: `min(100%, calc(40dvh * ${(L / A).toFixed(4)}))` }}><div class="recorte__in" style=${{ width: s * 100 + '%', left: centro(x + l / 2), top: centro(y + h / 2) }}>
    <${FotoMarcada} src=${src} alt="" largura=${L} altura=${A} marcas=${item.caixa ? [{ id: item.id, n: '?', caixa: item.caixa, modo: 'voce', rotulo: item.titulo || '' }] : []}/></div></div>`;
}
function Conferencia({ aberta, aoFechar, a, foto, fazer, editar }) {
  const r = a.resultado, m = MODULOS[r.modulo];
  const [fila, setFila] = useState([]), [i, setI] = useState(0), [resposta, setResposta] = useState(''), [ocupado, setOcupado] = useState('');
  useEffect(() => {
    if (!aberta) return;
    setFila([...(r.comparacao || []).filter(pendente), ...r.observacoes.filter(pendente), ...r.perguntas.filter((p) => !p.resposta && p.estado !== 'removido'), ...r.caracteristicas.filter(pendente)].map((x) => x.id));
    setI(0); setResposta('');
  }, [aberta]);
  const achar = (id) => (r[LISTA_DE[id[0]]] || []).find((x) => x.id === id);
  // item corrigido pelo editor (ou por outra pessoa) no meio do caminho: segue para o próximo
  useEffect(() => { if (!aberta || i >= fila.length) return; const x = achar(fila[i]); if (!x || x.estado !== 'ia' || x.resposta) { setI(i + 1); setResposta(''); } }, [r, i, fila, aberta]);
  if (!aberta) return null;
  const x = i < fila.length ? achar(fila[i]) : null;
  const agir = async (d, nome) => { setOcupado(nome); try { await fazer({ item: x.id, ...d }); } catch { /* aviso já apareceu */ } setOcupado(''); };
  const eh = x ? x.id[0] : '';
  const fim = fila.length > 0 && i >= fila.length;
  return html`<${Dialogo} aberto aoFechar=${aoFechar} titulo=${fim ? 'Conferência terminada' : `Conferir ${Math.min(i + 1, fila.length)} de ${fila.length}`} classe="dialogo--conferir"
      pe=${fim ? html`<${Botao} tipo="forte" largo onClick=${aoFechar}>Ver o resultado<//>` : x && (eh === 'p' ? html`<${Botao} tipo="limpo" onClick=${() => agir({ acao: 'remover' }, 'r')}>Não se aplica<//><${Botao} tipo="forte" ocupado=${ocupado === 'c'} disabled=${!resposta.trim()} onClick=${() => agir({ acao: 'responder', dados: { resposta } }, 'c')}>Responder<//>`
        : html`<${Botao} ocupado=${ocupado === 'r'} onClick=${() => agir({ acao: 'remover' }, 'r')}>Descartar<//><${Botao} onClick=${() => editar(x)}>Corrigir<//><${Botao} tipo="forte" ocupado=${ocupado === 'c'} onClick=${() => agir({ acao: 'confirmar' }, 'c')}>Está certo<//>`)}>
    <div class="progresso" aria-hidden="true">${fila.map((id, k) => html`<i key=${id} class=${k < i ? 'feito' : k === i ? 'agora' : ''}></i>`)}</div>
    ${fim ? html`<p class="t-2a">${contarPendencias(r) ? 'Alguns pontos ficaram para depois. Eles continuam tracejados no resultado.' : 'Todos os pontos desta análise passaram por uma pessoa. O relatório já pode sair com tudo conferido.'}</p>`
      : x && html`<div class="conferir" key=${x.id}>
        <${Recorte} src=${foto} a=${a} item=${x}/>
        ${eh === 'p' ? html`<h3 class="t-2">${x.pergunta}</h3>${x.motivo && html`<p class="t-2a">${x.motivo}</p>`}<input class="entrada" value=${resposta} onInput=${(e) => setResposta(e.target.value)} maxlength="300" placeholder="Sua resposta" aria-label="Sua resposta"/>`
          : eh === 'c' ? html`<p class="t-menor t-3a">${x.fonte === 'estimativa' ? 'Estimativa pela aparência' : 'Característica vista em parte'}</p><h3 class="t-2">${x.rotulo}: ${x.valor}</h3>`
          : html`<p class="t-menor t-3a">${eh === 'm' ? MUDANCA[x.mudanca] : m.tipos[x.tipo].nome}</p><h3 class="t-2">${x.titulo}</h3><p>${x.visto || x.detalhe}</p>${x.significado && html`<p class="item__hipotese"><span>Pode ser</span> ${x.significado}</p>`}`}
        <button type="button" class="link" onClick=${() => { setI(i + 1); setResposta(''); }}>Deixar para depois</button></div>`}
  <//>`;
}

// ---------------------------------------------------------------------------
// Editor: um formulário para cada tipo de item
// ---------------------------------------------------------------------------
const CAMPOS = {
  e: [['nome', 'O que é', 80], ['detalhe', 'Detalhe', 220, 2]],
  c: [['rotulo', 'Característica', 50], ['valor', 'Valor', 200]],
  o: [['titulo', 'Título', 90], ['visto', 'O que se vê', 400, 3], ['significado', 'O que pode ser', 400, 2]],
  m: [['titulo', 'Título', 90], ['detalhe', 'O que mudou', 400, 3]],
  a: [['acao', 'O que fazer', 160], ['motivo', 'Por quê', 240, 2]]
};
const EXEMPLO_DE_REGRA = {
  stock: 'Ex.: o espaço ao lado do café fica livre de propósito', product: 'Ex.: chamamos este acabamento de fosco, não de natural',
  inspect: 'Ex.: mancha de graxa na base deste equipamento é normal', space: 'Ex.: nossas portas são sempre entregues sem maçaneta'
};
const TITULO_NOVO = { e: 'Acrescentar elemento', c: 'Acrescentar característica', o: 'Acrescentar observação', a: 'Acrescentar passo' };

function Editor({ alvo, r, aoFechar, fazer, demonstracao }) {
  const [v, setV] = useState({}), [erro, setErro] = useState(null), [ocupado, setOcupado] = useState(false), [regra, setRegra] = useState(false), [textoRegra, setTextoRegra] = useState('');
  const app = useApp(), m = MODULOS[r.modulo], corrigiu = useRef(false);     // corrigiu: a correção já foi gravada e falta só a regra
  const letra = alvo ? alvo.novo || (alvo.item && alvo.item.id[0]) : '';
  const def = alvo && alvo.campo ? m.bloco.campos.find((c) => c.chave === alvo.campo.chave) : null;
  useEffect(() => {
    if (!alvo) return;
    setErro(null); setRegra(false); corrigiu.current = false;
    if (alvo.texto) setV({ valor: r[alvo.texto] });
    else if (def) setV(def.forma === 'lista' ? { valor: (alvo.campo.itens || []).join('\n') } : def.forma === 'pontos' ? { itens: alvo.campo.itens.length ? alvo.campo.itens.map((x) => ({ ...x })) : [{}] } : { valor: alvo.campo.valor || '' });
    else setV({ ...(alvo.item || {}), tipo: alvo.item ? alvo.item.tipo : Object.keys(m.tipos)[0] });
  }, [alvo]);
  if (!alvo) return html`<${Dialogo} aberto=${false}/>`;
  const mudar = (c) => (e) => { setV({ ...v, [c]: e.target.value }); setErro(null); };
  /** Começo de uma regra a partir do que a pessoa trocou. Sem troca, o campo fica vazio, com um exemplo. */
  const sugerir = () => {
    const novo = (letra === 'c' ? v.valor : v.titulo || v.nome || '').trim(), antes = alvo.item ? (letra === 'c' ? alvo.item.valor : alvo.item.titulo || alvo.item.nome) : '';
    return novo && antes && novo !== antes ? `${letra === 'c' ? v.rotulo + ': quando' : 'Quando'} parecer “${antes}”, o certo é “${novo}”.` : '';
  };
  const irParaRegra = () => setTimeout(() => { const c = document.querySelector('[name="regra"]'); if (c) { c.focus(); c.scrollIntoView({ block: 'center' }); } });
  const salvar = async (e) => {
    if (e) e.preventDefault();
    if (regra && !textoRegra.trim()) { setErro({ campo: 'regra', message: 'Escreva a regra ou desmarque a opção acima.' }); irParaRegra(); return; }
    setOcupado(true); setErro(null);
    try {
      if (corrigiu.current) { /* segunda tentativa: não repete a correção */ }
      else if (alvo.texto) await fazer({ acao: 'editar', item: alvo.texto, dados: { valor: v.valor } });
      else if (def) await fazer({ acao: 'editar', item: alvo.campo.id, dados: def.forma === 'lista' ? { itens: v.valor.split('\n') } : def.forma === 'pontos' ? { itens: v.itens } : { valor: v.valor } });
      else {
        const dados = Object.fromEntries(CAMPOS[letra].map(([c]) => [c, v[c] || '']));
        if (letra === 'o') dados.tipo = v.tipo;
        await fazer(alvo.novo ? { acao: 'adicionar', item: letra, dados } : { acao: 'editar', item: alvo.item.id, dados });
      }
      corrigiu.current = true;
      if (regra) { await post('regras', { texto: textoRegra, modulo: r.modulo, origem: 'correcao' }); app.avisar('Correção salva e regra criada'); }
      aoFechar();
    } catch (x) { setErro(x); }
    setOcupado(false);
  };
  const desfazer = async () => { setOcupado(true); try { await fazer({ acao: 'desfazer', item: alvo.item.id }); aoFechar(); } catch (x) { setErro(x); } setOcupado(false); };
  const descartar = async () => { setOcupado(true); try { await fazer({ acao: 'remover', item: alvo.item.id }); aoFechar(); } catch (x) { setErro(x); } setOcupado(false); };
  const titulo = alvo.texto ? (alvo.texto === 'titulo' ? 'Mudar o título' : 'Editar o resumo') : def ? def.rotulo : alvo.novo ? TITULO_NOVO[letra] : 'Corrigir';
  const mexido = alvo.item && alvo.item.estado !== 'ia';
  return html`<${Dialogo} aberto aoFechar=${aoFechar} titulo=${titulo} pe=${html`${alvo.item && (mexido ? html`<${Botao} tipo="limpo" icone="desfazer" disabled=${ocupado} onClick=${desfazer}>Voltar ao original<//>` : html`<${Botao} tipo="limpo" icone="lixeira" disabled=${ocupado} onClick=${descartar}>Descartar<//>`)}<${Botao} tipo="forte" ocupado=${ocupado} onClick=${salvar}>Salvar<//>`}>
    <form class="formulario" onSubmit=${salvar}>
      ${alvo.texto ? html`<${Campo} rotulo=${alvo.texto === 'titulo' ? 'Título' : 'Resumo'} linhas=${alvo.texto === 'resumo' ? 5 : undefined} value=${v.valor || ''} onInput=${mudar('valor')} maxlength=${alvo.texto === 'titulo' ? 70 : 700}/>`
        : def ? (def.forma === 'opcao' ? html`<${Campo} rotulo=${def.rotulo} value=${v.valor} onChange=${mudar('valor')} opcoes=${Object.entries(def.opcoes).map(([id, nome]) => ({ id, nome }))}/>`
          : def.forma === 'pontos' ? html`${(v.itens || []).map((it, k) => html`<fieldset key=${k} class="ponto-edicao"><legend class="t-menor t-3a">Item ${k + 1}</legend>${Object.entries(def.partes).map(([c, rot]) => html`<${Campo} key=${c} rotulo=${rot} value=${it[c] || ''} maxlength="300" onInput=${(e) => setV({ itens: v.itens.map((y, j) => (j === k ? { ...y, [c]: e.target.value } : y)) })}/>`)}
              <button type="button" class="link" onClick=${() => setV({ itens: v.itens.filter((_, j) => j !== k) })}>Tirar item</button></fieldset>`)}<${Botao} tam="p" icone="mais" onClick=${() => setV({ itens: [...(v.itens || []), {}] })}>Mais um item<//>`
          : html`<${Campo} rotulo=${def.rotulo} linhas=${def.forma === 'linha' ? undefined : def.forma === 'lista' ? 6 : 5} value=${v.valor || ''} onInput=${mudar('valor')} maxlength=${def.forma === 'linha' ? 120 : 900} ajuda=${def.forma === 'lista' ? 'Um item por linha.' : ''}/>`)
        : html`${letra === 'o' && html`<${Campo} rotulo="Tipo" value=${v.tipo} onChange=${mudar('tipo')} opcoes=${Object.entries(m.tipos).map(([id, t]) => ({ id, nome: t.nome }))}/>`}
          ${CAMPOS[letra].map(([c, rot, max, linhas]) => html`<${Campo} key=${c} rotulo=${rot} name=${c} linhas=${linhas} value=${v[c] || ''} onInput=${mudar(c)} maxlength=${max} erro=${erro && erro.campo === c ? erro.message : ''}/>`)}
          ${!demonstracao && ['e', 'c', 'o'].includes(letra) && html`<label class="marcar"><input type="checkbox" checked=${regra} onChange=${(e) => { setRegra(e.target.checked); if (e.target.checked) { setTextoRegra(sugerir()); irParaRegra(); } }}/><span>Criar uma regra com isto<small>A IA leva a regra em conta nas próximas análises de ${m.nome}. Você pode apagar quando quiser.</small></span></label>
            ${regra && html`<${Campo} rotulo="Regra" linhas=${3} name="regra" value=${textoRegra} onInput=${(e) => { setTextoRegra(e.target.value); setErro(null); }} maxlength="300" placeholder=${EXEMPLO_DE_REGRA[r.modulo]} erro=${erro && erro.campo === 'regra' ? erro.message : ''}/>`}`}`}
      <${ErroGeral} erro=${erro}/>
      <button type="submit" hidden></button>
    </form><//>`;
}

/** Foto em tela cheia, com aproximação. */
function Ampliada({ aberta, aoFechar, src, a, marcas }) {
  const [z, setZ] = useState(1), rolo = useRef(null);
  useEffect(() => { if (aberta) setZ(1); }, [aberta]);
  const zoom = (n) => { const e = rolo.current; const cx = (e.scrollLeft + e.clientWidth / 2) / e.scrollWidth, cy = (e.scrollTop + e.clientHeight / 2) / e.scrollHeight; setZ(n); requestAnimationFrame(() => { e.scrollLeft = cx * e.scrollWidth - e.clientWidth / 2; e.scrollTop = cy * e.scrollHeight - e.clientHeight / 2; }); };
  if (!aberta) return null;
  return html`<${Dialogo} aberto aoFechar=${aoFechar} titulo="Foto" classe="dialogo--foto" pe=${html`<${Botao} disabled=${z <= 1} onClick=${() => zoom(Math.max(1, z - 1))}>Afastar<//><${Botao} disabled=${z >= 4} onClick=${() => zoom(Math.min(4, z + 1))}>Aproximar<//>`}>
    <div class="rolo" ref=${rolo}><div style=${{ width: z * 100 + '%' }}><${FotoMarcada} src=${src} alt="Foto ampliada" largura=${a.foto.largura} altura=${a.foto.altura} marcas=${marcas}/></div></div><//>`;
}
