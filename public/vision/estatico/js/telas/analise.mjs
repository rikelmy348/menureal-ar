/* =========================================================================
   Menu Real Vision: uma análise (processamento, resultado, falha)
   ========================================================================= */
import { html, useEffect, useRef, useState } from '../../vendor/preact.mjs';
import { api, apagar, post } from '../api.mjs';
import { ir, useTitulo } from '../nucleo.mjs';
import { Botao, Carregando, Confirmar, Dialogo, ErroDeTela, Icone } from '../pecas.mjs';
import { MODULOS, ORDEM_MODULOS, QUALIDADE } from '../catalogo.mjs';
import { dataHora } from '../texto.mjs';
import { Resultado } from '../resultado.mjs';
import { NovoRelatorio } from './relatorio.mjs';

const fotoDe = (a, mini) => '/api/vision/analises/' + a.id + '/foto' + (mini ? '?mini' : '');

// ---------------------------------------------------------------------------
// Tela de processamento: as etapas são as que o servidor grava, não um relógio
// ---------------------------------------------------------------------------
const ETAPAS = [['lendo', 'Foto recebida'], ['escolhendo', 'Reconhecendo o tipo'], ['analisando', 'Lendo a foto'], ['conferindo', 'Conferindo a resposta']];
function Processando({ a }) {
  const [seg, setSeg] = useState(0);
  useEffect(() => { const t = setInterval(() => setSeg((s) => s + 1), 1000); return () => clearInterval(t); }, []);
  const etapas = ETAPAS.filter(([id]) => id !== 'escolhendo' || a.moduloPedido === 'auto');
  const atual = Math.max(0, etapas.findIndex(([id]) => id === a.etapa));
  const nome = a.modulo && MODULOS[a.modulo] ? MODULOS[a.modulo].nome : '';
  return html`<div class="tela processando">
    <h1 class="t-1">Analisando</h1>
    <div class="processando__foto" style=${{ aspectRatio: a.foto ? a.foto.largura + ' / ' + a.foto.altura : '4 / 3' }}><img src=${fotoDe(a)} alt="Foto em análise"/><span class="leitura" aria-hidden="true"></span></div>
    <ol class="etapas" aria-live="polite">${etapas.map(([id, texto], i) => html`<li key=${id} class=${i < atual ? 'feita' : i === atual ? 'agora' : ''}>
      <span class="etapas__sinal">${i < atual ? html`<${Icone} nome="certo" classe="icone--p"/>` : i === atual ? html`<span class="girando"></span>` : null}</span>
      <span>${texto}${id === 'analisando' && nome && i <= atual ? ' com ' + nome : ''}</span></li>`)}</ol>
    <p class="t-menor t-3a" role="timer">${seg < 45 ? 'Deixe esta tela aberta até terminar.' : 'Está demorando mais que o normal, mas ainda está em andamento.'} <span class="t-num">${seg} s</span></p>
  </div>`;
}

function Parada({ a, comecar, apagarAnalise, ocupado }) {
  const sem = a.status === 'sem_resultado', falta = a.status === 'recebida';
  const foto = a.resultado && a.resultado.foto;
  return html`<div class="tela parada">
    <h1 class="t-1">${sem ? 'Não deu para ler esta foto' : falta ? 'Foto enviada, falta analisar' : 'A análise não terminou'}</h1>
    <div class="parada__foto"><img src=${fotoDe(a)} alt="Foto enviada" width=${a.foto && a.foto.largura} height=${a.foto && a.foto.altura}/></div>
    ${sem ? html`<p>${foto.dica || 'Tente de novo com mais luz e o assunto inteiro na foto.'}</p>${foto.problemas.length > 0 && html`<ul class="lista-seca">${foto.problemas.map((p) => html`<li key=${p}>${p}</li>`)}</ul>`}<p class="t-menor t-3a">Esta tentativa não descontou do seu limite.</p>`
      : a.erro ? html`<p>${a.erro.mensagem}</p><p class="t-menor t-3a">A foto está guardada e nada foi descontado do seu limite.</p>` : html`<p>Toque em analisar para continuar.</p>`}
    ${a.podeEditar && html`<div class="acoes-linha">
      ${!sem && html`<${Botao} tipo="forte" icone=${falta ? undefined : 'repetir'} ocupado=${ocupado} onClick=${comecar}>${falta ? 'Analisar' : 'Tentar de novo'}<//>`}
      <${Botao} tipo=${sem ? 'forte' : 'contorno'} icone="camera" href="/vision/app/nova">Enviar outra foto<//>
      ${a.podeApagar && html`<${Botao} tipo="limpo" onClick=${apagarAnalise}>Apagar<//>`}</div>`}
  </div>`;
}

export function Analise({ app, params, busca }) {
  const [a, setA] = useState(null), [erro, setErro] = useState(null), [ocupado, setOcupado] = useState(false);
  const [pedido, setPedido] = useState(null), [mais, setMais] = useState(false), [relatorio, setRelatorio] = useState(false), [outroTipo, setOutroTipo] = useState(false);
  const vivo = useRef(true), acompanhando = useRef(false);
  useTitulo(a ? a.titulo || 'Análise' : 'Análise');

  const buscar = async () => { const d = await api('analises/' + params.id); if (vivo.current) setA(d.analise); return d.analise; };
  /** Enquanto o servidor trabalha, a tela pergunta em que etapa está. */
  const acompanhar = async () => {
    if (acompanhando.current) return;
    acompanhando.current = true;
    while (vivo.current) {
      await new Promise((r) => setTimeout(r, 1300));
      if (!vivo.current) break;
      let x; try { x = await buscar(); } catch { continue; }      // rede oscilou: tenta de novo
      if (x.status !== 'processando' && x.status !== 'recebida') break;
      if (x.status === 'recebida' && !processando.current) break;
    }
    acompanhando.current = false;
  };
  const processando = useRef(false);
  const comecar = async () => {
    setOcupado(true); processando.current = true;
    setA((x) => ({ ...x, status: 'processando', etapa: 'lendo', erro: null }));
    acompanhar();
    try { const d = await post('analises/' + params.id + '/processar'); if (vivo.current) setA(d.analise); }
    catch (e) {
      if (vivo.current) { if (e.status) { app.avisar(e.message, 'alerta'); } try { await buscar(); } catch { /* segue o que já tinha */ } }
    }
    processando.current = false;
    if (vivo.current) { setOcupado(false); app.recarregarEu().catch(() => { /* só o contador do menu */ }); }
  };
  useEffect(() => {
    vivo.current = true;
    buscar().then((x) => {
      const acabouDeEnviar = history.state && history.state.processar;
      if (acabouDeEnviar) history.replaceState(null, '', location.href);
      if (x.status === 'recebida' && acabouDeEnviar) comecar();
      else if (x.status === 'processando') acompanhar();
    }).catch(setErro);
    return () => { vivo.current = false; };
  }, [params.id]);

  const refazer = async (modulo) => { const { id } = await post('analises/' + params.id + '/refazer', modulo ? { modulo } : {}); ir('/vision/app/analise/' + id, { estado: { processar: true } }); };
  const pedirApagar = () => { setMais(false); setPedido({ titulo: 'Apagar esta análise?', texto: 'A foto, as correções e os relatórios desta análise são apagados e não voltam. O uso do mês não muda.', botao: 'Apagar', fazer: async () => { await apagar('analises/' + params.id); app.avisar('Análise apagada'); ir('/vision/app/historico', { trocar: true }); } }); };
  const pedirRefazer = (modulo) => { setMais(false); setOutroTipo(false); setPedido({ titulo: modulo ? 'Analisar como ' + MODULOS[modulo].nome + '?' : 'Analisar de novo?', perigo: false,
    texto: 'A mesma foto passa por uma nova análise, levando em conta o que vocês já responderam e corrigiram. Esta análise continua guardada. Usa 1 análise do plano.', botao: 'Analisar', fazer: () => refazer(modulo) }); };

  if (erro) return html`<${ErroDeTela} erro=${erro} tentar=${() => { setErro(null); buscar().catch(setErro); }}/>`;
  if (!a) return html`<${Carregando}/>`;
  if (a.status === 'processando') return html`<${Processando} a=${a}/>`;
  const conf = html`<${Confirmar} pedido=${pedido} aoFechar=${() => setPedido(null)}/>`;
  if (a.status !== 'concluida') return html`<${Parada} a=${a} comecar=${comecar} ocupado=${ocupado} apagarAnalise=${pedirApagar}/>${conf}`;

  const outros = ORDEM_MODULOS.filter((m) => m !== a.modulo);
  return html`<${Resultado} a=${a} foto=${fotoDe(a)} conferirAgora=${busca.get('conferir') === '1'}
      corrigir=${async (d) => { const r = await post('analises/' + a.id + '/correcoes', d); setA((x) => ({ ...x, resultado: r.resultado, pendencias: r.pendencias, titulo: r.resultado.titulo })); return r; }}
      acoes=${html`${a.podeEditar && html`<${Botao} tipo="forte" icone="relatorio" onClick=${() => setRelatorio(true)}>Gerar relatório<//>`}<${Botao} icone="reticencias" onClick=${() => setMais(true)} aria-label="Mais ações" classe="so-icone"/>`}
      rodape=${html`<dl class="detalhes">
        <div><dt>Enviada por</dt><dd>${a.autor}, ${dataHora(a.criadaEm)}</dd></div>
        ${a.contexto && html`<div><dt>Anotação</dt><dd class="quebra">${a.contexto}</dd></div>`}
        <div><dt>Tipo</dt><dd>${MODULOS[a.modulo].nome}${a.moduloPedido === 'auto' ? ', escolhido pela IA' : ''}</dd></div>
        ${a.comparadaCom && html`<div><dt>Comparada com</dt><dd><a href=${'/vision/app/analise/' + a.comparadaCom.id}>${a.comparadaCom.titulo}, ${dataHora(a.comparadaCom.criadaEm)}</a></dd></div>`}
        ${a.refeitaDe && html`<div><dt>Refeita a partir de</dt><dd><a href=${'/vision/app/analise/' + a.refeitaDe}>análise anterior</a></dd></div>`}
        <div><dt>Foto</dt><dd>${QUALIDADE[a.resultado.foto.qualidade]}, ${a.foto.largura} × ${a.foto.altura}</dd></div>
        <div><dt>Modelo de IA</dt><dd>${a.modelo}, instruções de ${a.instrucoes.split('-').reverse().join('/')}</dd></div>
        ${a.relatorios.length > 0 && html`<div><dt>Relatórios</dt><dd>${a.relatorios.map((r) => html`<a key=${r.id} class="detalhes__rel" href=${'/vision/app/relatorio/' + r.id}>Nº ${r.numero}</a>`)}</dd></div>`}
      </dl><${Correcoes} id=${a.id} versao=${JSON.stringify(a.resultado).length + ':' + a.pendencias}/>`}/>
    <${Dialogo} aberto=${mais} aoFechar=${() => setMais(false)} titulo="Mais ações">
      <ul class="escolhas">
        ${a.podeEditar && html`<li><button type="button" onClick=${() => ir('/vision/app/nova?comparar=' + a.id)}><${Icone} nome="comparar"/><span>Comparar com uma foto nova<small>Mostra o que mudou desde esta</small></span></button></li>
        <li><button type="button" onClick=${() => pedirRefazer('')}><${Icone} nome="repetir"/><span>Analisar de novo<small>Com as respostas e correções de vocês</small></span></button></li>
        <li><button type="button" onClick=${() => { setMais(false); setOutroTipo(true); }}><${Icone} nome="auto"/><span>Analisar como outro tipo<small>Esta foi ${MODULOS[a.modulo].nome}</small></span></button></li>`}
        <li><a href=${fotoDe(a)} download=${(a.titulo || 'foto').replace(/[^\p{L}\p{N} _-]/gu, '').trim() + '.jpg'} onClick=${() => setMais(false)}><${Icone} nome="baixar"/><span>Baixar a foto</span></a></li>
        ${a.podeApagar && html`<li><button type="button" class="escolhas__perigo" onClick=${pedirApagar}><${Icone} nome="lixeira"/><span>Apagar análise</span></button></li>`}
      </ul><//>
    <${Dialogo} aberto=${outroTipo} aoFechar=${() => setOutroTipo(false)} titulo="Analisar como outro tipo">
      <ul class="escolhas">${outros.map((m) => html`<li key=${m}><button type="button" onClick=${() => pedirRefazer(m)}><${Icone} nome=${m}/><span>${MODULOS[m].nome}<small>${MODULOS[m].tema}</small></span></button></li>`)}</ul><//>
    <${NovoRelatorio} aberto=${relatorio} aoFechar=${() => setRelatorio(false)} analise=${a}/>
    ${conf}`;
}

/** Quem mudou o quê. */
const VERBO = { confirmar: 'conferiu', editar: 'corrigiu', remover: 'descartou', adicionar: 'acrescentou', responder: 'respondeu', desfazer: 'desfez a mudança em' };
const nomeDoItem = (c) => { const x = c.antes || c.depois || {}, y = c.depois || {}; return c.item === 'titulo' ? 'o título' : c.item === 'resumo' ? 'o resumo' : x.titulo || x.nome || x.pergunta || x.acao || y.titulo || y.nome || y.acao || (x.rotulo ? x.rotulo : '') || (y.rotulo ? y.rotulo : '') || y.valor || 'um campo'; };
function Correcoes({ id, versao }) {
  const [aberto, setAberto] = useState(false), [lista, setLista] = useState(null);
  useEffect(() => { if (aberto) api('analises/' + id + '/correcoes').then((d) => setLista(d.correcoes)).catch(() => setLista([])); }, [aberto, versao]);
  return html`<details class="registro" onToggle=${(e) => setAberto(e.currentTarget.open)}><summary>Registro de correções</summary>
    ${!lista ? html`<${Carregando}/>` : !lista.length ? html`<p class="t-menor t-2a">Ninguém corrigiu nada ainda.</p>`
      : html`<ul>${lista.map((c, i) => html`<li key=${i}><span>${c.por} ${VERBO[c.acao] || c.acao} <strong>${nomeDoItem(c)}</strong>${c.acao === 'editar' && c.antes && c.antes.valor && c.depois && c.depois.valor ? html` de “${c.antes.valor}” para “${c.depois.valor}”` : ''}</span><time class="t-3a">${dataHora(c.em)}</time></li>`)}</ul>`}</details>`;
}
