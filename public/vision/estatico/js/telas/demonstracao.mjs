/* =========================================================================
   Menu Real Vision: modo demonstração
   Separado da conta e identificado o tempo todo. Mostra quatro resultados
   prontos; nenhuma foto é enviada e nenhuma IA é chamada aqui.
   ========================================================================= */
import { html, useEffect, useState } from '../../vendor/preact.mjs';
import { useTitulo } from '../nucleo.mjs';
import { Botao, Dialogo, Icone, Marca } from '../pecas.mjs';
import { MODULOS, ORDEM_MODULOS, contarPendencias } from '../catalogo.mjs';
import { EXEMPLOS } from '../exemplos.mjs';
import { Resultado } from '../resultado.mjs';
import { BotoesPdf, Documento } from './relatorio.mjs';

/** As mesmas correções do servidor, só na memória desta página. */
function aplicar(r, original, d) {
  const n = structuredClone(r), dados = d.dados || {}, assinar = (x, estado) => Object.assign(x, { estado, por: 'você', em: new Date().toISOString() });
  if (d.item === 'titulo' || d.item === 'resumo') { if (!String(dados.valor || '').trim()) throw new Error('Escreva o texto novo.'); n[d.item] = dados.valor.trim(); return n; }
  if (/^b\d+$/.test(d.item)) { const c = n.bloco.campos.find((x) => x.id === d.item); if (dados.itens) c.itens = dados.itens.map((x) => (typeof x === 'string' ? x.trim() : x)).filter((x) => (typeof x === 'string' ? x : Object.values(x)[0])); else c.valor = dados.valor; assinar(c, 'corrigido'); return n; }
  const nome = { e: 'elementos', c: 'caracteristicas', o: 'observacoes', p: 'perguntas', a: 'acoes', m: 'comparacao' }[d.item[0]], lista = n[nome];
  if (d.acao === 'adicionar') { const x = { confianca: 'alta', confirmar: false, caixa: null, quantidade: 0, prioridade: 'media', fonte: 'visivel', ...dados, id: d.item + (100 + lista.length) }; if (!(x.nome || x.valor || x.titulo || x.acao)) throw new Error('Preencha o campo principal.'); lista.push(assinar(x, 'adicionado')); return n; }
  const x = lista.find((i) => i.id === d.item);
  if (d.acao === 'confirmar') assinar(x, 'confirmado');
  else if (d.acao === 'remover') assinar(x, 'removido');
  else if (d.acao === 'responder') { assinar(x, 'confirmado'); x.resposta = dados.resposta.trim(); }
  else if (d.acao === 'editar') { Object.assign(x, dados); assinar(x, 'corrigido'); }
  else if (d.acao === 'desfazer') { const o = original[nome].find((i) => i.id === d.item); if (o) { for (const k of Object.keys(x)) delete x[k]; Object.assign(x, structuredClone(o)); } else lista.splice(lista.indexOf(x), 1); }
  return n;
}

export function Demonstracao({ app, busca }) {
  useTitulo('Demonstração');
  const inicial = ORDEM_MODULOS.includes(busca.get('tipo')) ? busca.get('tipo') : 'stock';
  const [modulo, setModulo] = useState(inicial);
  const [estados, setEstados] = useState({});
  const [rel, setRel] = useState(null);
  const ex = EXEMPLOS[modulo], r = estados[modulo] || ex.resultado;
  useEffect(() => { scrollTo(0, 0); const aba = document.querySelector('.subabas [aria-current]'); if (aba) aba.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [modulo]);
  const corrigir = async (d) => { const n = aplicar(r, ex.resultado, d); setEstados((e) => ({ ...e, [modulo]: n })); return { resultado: n }; };
  const gerar = () => {
    const limpo = structuredClone(r);
    for (const l of ['elementos', 'caracteristicas', 'observacoes', 'acoes']) limpo[l] = limpo[l].filter((x) => x.estado !== 'removido');
    limpo.perguntas = limpo.perguntas.filter((p) => p.resposta);
    setRel({ numero: 1, criadoEm: new Date().toISOString(), dados: { empresa: 'Empresa de exemplo', titulo: r.titulo, comentario: '', resultado: limpo, foto: { largura: ex.largura, altura: ex.altura }, pendencias: contarPendencias({ ...limpo, perguntas: [] }),
      analise: { feitaEm: new Date().toISOString(), autor: 'demonstração', modelo: 'resultado preparado antes' }, geradoPor: 'Demonstração' } });
  };
  const a = { id: 'demo-' + modulo, modulo, titulo: r.titulo, resultado: r, foto: { largura: ex.largura, altura: ex.altura }, podeEditar: true };
  return html`<div class="demo">
    <header class="demo__topo"><div class="demo__marca"><${Marca}/><${Botao} tam="p" tipo="forte" href=${app.eu ? '/vision/app' : '/vision/criar-conta'}>${app.eu ? 'Minha conta' : 'Criar conta'}<//></div>
      <p class="demo__faixa"><${Icone} nome="info" classe="icone--p"/><span><strong>Demonstração.</strong> Resultados preparados antes, com <a href="/vision/estatico/img/CREDITOS.txt" target="_blank">imagens ilustrativas</a>. Nenhuma foto é enviada nem analisada aqui.</span></p>
      <nav class="subabas" aria-label="Exemplos">${ORDEM_MODULOS.map((m) => html`<a key=${m} href=${'/vision/demonstracao?tipo=' + m} aria-current=${m === modulo ? 'page' : undefined} onClick=${(e) => { e.preventDefault(); e.stopPropagation(); setModulo(m); history.replaceState(null, '', '/vision/demonstracao?tipo=' + m); }}>${MODULOS[m].nome}</a>`)}</nav></header>
    <main class="demo__miolo" id="conteudo" tabindex="-1">
      <${Resultado} key=${modulo} a=${a} foto=${ex.foto} corrigir=${corrigir} demonstracao acoes=${html`<${Botao} tipo="forte" icone="relatorio" onClick=${gerar}>Gerar relatório<//>`}
        rodape=${html`<div class="demo__fim"><p>Na sua conta, a análise é feita na hora com a sua foto, fica no histórico e as correções são registradas.</p><${Botao} tipo="forte" href=${app.eu ? '/vision/app/nova' : '/vision/criar-conta'}>${app.eu ? 'Nova análise' : 'Criar conta grátis'}<//></div>`}/>
    </main>
    <${Dialogo} aberto=${Boolean(rel)} aoFechar=${() => setRel(null)} titulo="Relatório de demonstração" classe="dialogo--folha" pe=${rel && html`<${BotoesPdf} rel=${rel} foto=${ex.foto} demonstracao/>`}>${rel && html`<${Documento} rel=${rel} foto=${ex.foto}/>`}<//>
  </div>`;
}
