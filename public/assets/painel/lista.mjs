/* MenuReal, painel: os produtos da loja */
import { api, avisar, copiar, html, ir, linkDaPagina, mostrarPreco, sair, sessao, useEffect, useMemo, useState, useTrabalho } from './nucleo.mjs';
import { Aviso, Botao, Confirmar, Erro, Icone, Marca, Menu } from './pecas.mjs';

const GRUPOS = [['todos', 'Todos'], ['noar', 'No ar'], ['rascunho', 'Rascunhos'], ['fora', 'Fora do ar']];
const grupoDe = (p) => (p.pagina && p.pagina.situacao === 'rascunho' ? 'rascunho' : p.oculto || (p.pagina && p.pagina.situacao === 'inativa') ? 'fora' : p.pagina ? 'noar' : 'sem');
const semAcento = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const plural = (n, um, mais) => n + ' ' + (n === 1 ? um : mais);

export function Topo({ loja }) {
  return html`<header class="topo"><${Marca}/><div class="topo__loja">${loja && html`<span>${loja.nome}</span>`}
    <${Menu} rotulo="Opções da loja" itens=${[{ nome: 'Ver a loja', icone: 'loja', href: '/' + sessao.loja, fora: true }, { nome: 'Configurações da loja', icone: 'ajustes', href: '/' + sessao.loja + '?painel=1' }, { nome: 'Sair', icone: 'sair', fazer: sair }]}/></div></header>`;
}

export function Lista() {
  const [d, setD] = useState(null), [erro, setErro] = useState(null), [grupo, setGrupo] = useState('todos'), [q, setQ] = useState(''), [pedido, setPedido] = useState(null), [abrindo, fazer] = useTrabalho(), [qual, setQual] = useState('');
  const buscar = () => { setErro(null); return api('GET', 'experiencias').then(setD, setErro); };
  useEffect(() => { document.title = 'Produtos | MenuReal'; buscar(); }, []);
  const conta = useMemo(() => { const c = { todos: 0, noar: 0, rascunho: 0, fora: 0 }; for (const p of d ? d.produtos : []) { c.todos++; const g = grupoDe(p); if (g in c) c[g]++; } return c; }, [d]);
  const lista = useMemo(() => { const w = semAcento(q).split(/\s+/).filter(Boolean); return (d ? d.produtos : []).filter((p) => (grupo === 'todos' || grupoDe(p) === grupo) && w.every((x) => semAcento(p.nome + ' ' + p.categoria).includes(x))); }, [d, grupo, q]);
  const abrir = (p) => { if (p.pagina) return ir('p/' + p.pagina.codigo); setQual(p.id); return fazer(async () => { try { const r = await api('POST', 'experiencias', { produto: p.id }); ir('p/' + r.codigo); } catch (e) { avisar(e.message, 'erro'); } }); };
  const mudar = async (p, acao, dito) => { try { await api('POST', 'experiencias', { produto: p.id, acao }); await buscar(); avisar(dito); } catch (e) { avisar(e.message, 'erro'); } };
  const opcoes = (p) => {
    const g = grupoDe(p), noAr = g === 'noar', cod = p.pagina && p.pagina.codigo;
    return [noAr && { nome: 'Ver a página', icone: 'externo', href: '/p/' + cod, fora: true }, noAr && { nome: 'Copiar o link', icone: 'elo', fazer: () => copiar(linkDaPagina(cod)) },
      g !== 'rascunho' && (p.esgotado ? { nome: 'Marcar como disponível', icone: 'certo', fazer: () => mudar(p, 'disponivel', 'Marcado como disponível') } : { nome: 'Marcar como esgotado', icone: 'fechar', fazer: () => mudar(p, 'esgotado', 'Marcado como esgotado') }),
      g === 'fora' ? { nome: 'Colocar no ar', icone: 'olho', fazer: () => mudar(p, 'ativar', 'No ar de novo') } : g !== 'rascunho' && { nome: 'Tirar do ar', icone: 'olho_fechado', fazer: () => mudar(p, 'desativar', 'Fora do ar. Nada foi apagado.') },
      { nome: 'Apagar', icone: 'lixeira', perigo: true, fazer: () => setPedido({ titulo: 'Apagar ' + p.nome + '?', texto: 'O produto sai da sua loja' + (p.pagina ? ', junto com a página, as fotos e os pontos' : '') + '. Isso não tem volta. Para só esconder dos clientes, use “Tirar do ar”.', botao: 'Apagar', fazer: async () => { await api('DELETE', 'experiencias?produto=' + encodeURIComponent(p.id)); await buscar(); avisar('Produto apagado'); } }) }];
  };
  const fora = d && ['vencido', 'bloqueado'].includes(d.loja.situacao);
  return html`<${Topo} loja=${d && d.loja}/><main class="lista">
    <div class="lista__cab"><h1>Produtos</h1><${Botao} tipo="forte" icone="mais" href="#/novo">Novo produto<//></div>
    ${fora && html`<${Aviso} tipo="erro" titulo="O plano da loja não está ativo" acoes=${html`<${Botao} p href=${'/' + sessao.loja + '?painel=1'}>Ver os planos<//>`}>As páginas dos produtos estão fora do ar para os clientes. Nada foi apagado.<//>`}
    ${erro ? html`<${Erro} erro=${erro}/><${Botao} onClick=${buscar}>Tentar de novo<//>` : !d ? html`<ul class="prods" aria-busy="true">${[1, 2, 3, 4].map((i) => html`<li key=${i} class="prod prod--vazio"><i></i><span></span></li>`)}</ul>`
      : !d.produtos.length ? html`<section class="comeco"><h2>Comece por uma foto</h2><p>Envie a foto de um produto. A IA sugere os pontos, você confere e a página fica pronta para mandar no WhatsApp.</p><p class="comeco__bts"><${Botao} tipo="forte" icone="camera" href="#/novo">Criar o primeiro produto<//><${Botao} href="/p/demo-tenis" target="_blank" rel="noopener">Ver um exemplo<//></p></section>`
        : html`<div class="filtros"><div class="filtros__g" role="group" aria-label="Mostrar">${GRUPOS.filter(([k]) => k === 'todos' || conta[k]).map(([k, n]) => html`<button key=${k} type="button" aria-pressed=${String(grupo === k)} onClick=${() => setGrupo(k)}>${n} <span>${conta[k]}</span></button>`)}</div>
          ${d.produtos.length > 6 && html`<label class="busca"><${Icone} nome="busca" tam=${18}/><span class="so-leitor">Buscar produto</span><input type="search" placeholder="Buscar" value=${q} onInput=${(e) => setQ(e.target.value)}/></label>`}</div>
        ${lista.length ? html`<ul class="prods">${lista.map((p) => html`<li key=${p.id} class="prod"><button type="button" class="prod__abrir" onClick=${() => abrir(p)} disabled=${abrindo}>
            <span class="prod__foto" style=${{ background: p.cor || undefined }}>${p.foto ? html`<img src=${'/' + p.foto} alt="" loading="lazy" decoding="async"/>` : html`<${Icone} nome=${p.modelo ? 'cubo' : 'camera'}/>`}${abrindo && qual === p.id && html`<i class="gira"></i>`}</span>
            <span class="prod__t"><strong>${p.nome}</strong><span>${p.preco > 0 ? 'R$ ' + mostrarPreco(p.preco) : 'Sem preço'}${p.esgotado ? ', esgotado' : ''}</span><${Situacao} p=${p}/></span></button>
            <${Menu} rotulo=${'Opções de ' + p.nome} itens=${opcoes(p)}/></li>`)}</ul>` : html`<p class="nada">Nenhum produto ${q ? 'com “' + q + '”' : 'aqui'}.</p>`}`}
    ${d && d.ia.situacao === 'ligada' && d.produtos.length > 0 && html`<p class="rodape">Leituras de fotos com IA ${d.ia.porMes ? 'neste mês' : 'no teste grátis'}: ${d.ia.usados} de ${d.ia.limite}.</p>`}
  </main><${Confirmar} pedido=${pedido} aoFechar=${() => setPedido(null)}/>`;
}
function Situacao({ p }) {
  const g = grupoDe(p), x = p.pagina;
  if (g === 'sem') return html`<em class="selo">Criar página</em>`;
  if (g === 'rascunho') return html`<em class="selo selo--rasc">Rascunho${x.sugestoes ? html`<span>, ${plural(x.sugestoes, 'sugestão', 'sugestões')} para conferir</span>` : ''}</em>`;
  if (g === 'fora') return html`<em class="selo selo--fora">Fora do ar</em>`;
  return html`<em class="selo selo--ok">No ar<span>${x.pendente ? ', com mudanças para publicar' : x.visitas ? ', ' + plural(x.visitas, 'visita', 'visitas') + ' em 30 dias' : ''}</span></em>`;
}
