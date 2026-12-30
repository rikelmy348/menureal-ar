/* =========================================================================
   Menu Real Vision: relatório (gerar, ver, baixar em PDF, compartilhar)
   ========================================================================= */
import { html, useEffect, useState } from '../../vendor/preact.mjs';
import { apagar, post } from '../api.mjs';
import { ir, useDados, useFormulario, useTitulo } from '../nucleo.mjs';
import { Botao, BotaoCopiar, Campo, Carregando, Confirmar, Dialogo, ErroDeTela, ErroGeral, Icone, Marca } from '../pecas.mjs';
import { FotoMarcada, marcasDe, textoDaCerteza, modoDe } from '../foto-marcada.mjs';
import { MODULOS, MUDANCA, PRIORIDADE } from '../catalogo.mjs';
import { copiar, dataCurta, dataHora, linkWhats, plural } from '../texto.mjs';

export function NovoRelatorio({ aberto, aoFechar, analise }) {
  const f = useFormulario({ titulo: '', comentario: '', pendentes: true }, async (v) => { const r = await post('relatorios', { analise: analise.id, ...v }); ir('/vision/app/relatorio/' + r.id); });
  useEffect(() => { if (aberto) f.setV({ titulo: analise.resultado.titulo, comentario: '', pendentes: true }); }, [aberto]);
  return html`<${Dialogo} aberto=${aberto} aoFechar=${aoFechar} titulo="Gerar relatório" pe=${html`<${Botao} onClick=${aoFechar}>Voltar<//><${Botao} tipo="forte" ocupado=${f.enviando} onClick=${f.aoEnviar}>Gerar relatório<//>`}>
    <form class="formulario" onSubmit=${f.aoEnviar}>
      <${Campo} rotulo="Título" value=${f.v.titulo} onInput=${f.mudar('titulo')} maxlength="90"/>
      <${Campo} rotulo="Comentário da empresa" linhas=${4} value=${f.v.comentario} onInput=${f.mudar('comentario')} maxlength="1500" ajuda="Opcional. Aparece no começo do relatório, com o seu nome."/>
      ${analise.pendencias > 0 && html`<label class="marcar"><input type="checkbox" checked=${f.v.pendentes} onChange=${f.mudar('pendentes')}/><span>Incluir o que ainda não foi conferido<small>${plural(analise.pendencias, 'ponto sai marcado', 'pontos saem marcados')} como “a confirmar”.</small></span></label>`}
      <p class="t-menor t-3a">O relatório é um retrato de agora: se a análise mudar depois, gere outro.</p>
      <${ErroGeral} erro=${f.erro}/></form><//>`;
}

// ---------------------------------------------------------------------------
// O documento, igual na conta, no link público e na demonstração
// ---------------------------------------------------------------------------
export function Documento({ rel, foto }) {
  const d = rel.dados, r = d.resultado, m = MODULOS[r.modulo];
  const campos = r.bloco.campos.map((c) => ({ ...c, def: m.bloco.campos.find((x) => x.chave === c.chave) })).filter((c) => c.def && (c.itens ? c.itens.length : c.valor));
  const certeza = (x) => html`<span class=${'certeza certeza--' + modoDe(x)}>${modoDe(x) === 'voce' ? 'A confirmar' : textoDaCerteza(x)}</span>`;
  return html`<article class="folha" data-tema="claro">
    <header class="folha__topo"><div><p class="folha__empresa">${d.empresa}</p><h1>${d.titulo}</h1></div><dl><div><dt>Relatório</dt><dd class="t-num">Nº ${rel.numero}</dd></div><div><dt>Data</dt><dd class="t-num">${dataCurta(rel.criadoEm)}</dd></div></dl></header>
    ${d.comentario && html`<section class="folha__comentario"><h2>Comentário</h2><p class="quebra">${d.comentario}</p><p class="t-menor">${d.geradoPor}</p></section>`}
    <section><h2>Resumo</h2><p>${r.resumo}</p></section>
    <${FotoMarcada} src=${foto} alt=${'Foto de ' + d.titulo} largura=${d.foto.largura} altura=${d.foto.altura} marcas=${marcasDe(r.observacoes, 'titulo')}/>
    ${r.comparacao && r.comparacao.length > 0 && html`<section><h2>O que mudou</h2><ol class="folha__lista">${r.comparacao.map((x) => html`<li key=${x.id}><h3>${x.titulo}</h3><p>${MUDANCA[x.mudanca]}. ${x.detalhe}</p>${certeza(x)}</li>`)}</ol></section>`}
    ${r.observacoes.length > 0 && html`<section><h2>Observações</h2><ol class="folha__lista">${r.observacoes.map((x, i) => html`<li key=${x.id}><span class="folha__n t-num">${i + 1}</span><div><h3>${x.titulo}</h3><p>${x.visto}</p>${x.significado && html`<p><em>Pode ser:</em> ${x.significado}</p>`}<p class="folha__meta"><span>${m.tipos[x.tipo] ? m.tipos[x.tipo].nome : ''}</span>${x.prioridade === 'alta' && html`<span>${PRIORIDADE.alta}</span>`}${certeza(x)}</p></div></li>`)}</ol></section>`}
    ${r.perguntas.length > 0 && html`<section><h2>Informado pela empresa</h2><dl class="folha__tabela">${r.perguntas.map((p) => html`<div key=${p.id}><dt>${p.pergunta}</dt><dd>${p.resposta}</dd></div>`)}</dl></section>`}
    ${campos.length > 0 && html`<section><h2>${m.bloco.titulo}</h2><dl class="folha__tabela">${campos.map((c) => html`<div key=${c.id}><dt>${c.def.rotulo}</dt><dd>${c.def.forma === 'opcao' ? c.def.opcoes[c.valor] : c.def.forma === 'lista' ? c.itens.join(', ')
      : c.def.forma === 'pontos' ? html`<ul>${c.itens.map((p, i) => { const [k, ...ks] = Object.keys(c.def.partes); return html`<li key=${i}><strong>${p[k]}</strong>${ks.filter((q) => p[q]).map((q) => html`<br/>${ks.length > 1 ? c.def.partes[q] + ': ' : ''}${p[q]}`)}</li>`; })}</ul>` : c.valor}</dd></div>`)}</dl></section>`}
    ${r.caracteristicas.length > 0 && html`<section><h2>Características</h2><dl class="folha__tabela">${r.caracteristicas.map((c) => html`<div key=${c.id}><dt>${c.rotulo}</dt><dd>${c.valor} ${c.confirmar && c.estado === 'ia' && certeza(c)}</dd></div>`)}</dl></section>`}
    ${r.elementos.length > 0 && html`<section><h2>Elementos na foto</h2><p>${r.elementos.map((e) => e.nome + (e.quantidade > 1 ? ' (' + e.quantidade + ')' : '')).join(', ')}.</p></section>`}
    ${r.acoes.length > 0 && html`<section><h2>Próximos passos sugeridos</h2><ul class="lista-seca">${r.acoes.map((x) => html`<li key=${x.id}><strong>${x.acao}.</strong> ${x.motivo}</li>`)}</ul></section>`}
    ${r.limites.length > 0 && html`<section><h2>O que a foto não permite saber</h2><ul class="lista-seca">${r.limites.map((l) => html`<li key=${l}>${l}</li>`)}</ul></section>`}
    <footer class="folha__pe"><p>Análise visual feita por inteligência artificial em ${dataHora(d.analise.feitaEm)}, a partir de uma foto enviada por ${d.analise.autor}${d.pendencias ? `, com ${plural(d.pendencias, 'ponto ainda a confirmar', 'pontos ainda a confirmar')}` : ''}. Descreve a aparência e não substitui laudo, diagnóstico ou vistoria de um profissional.</p><p>Menu Real Vision, ${d.analise.modelo}</p></footer>
  </article>`;
}

/** Monta o PDF no aparelho e entrega: compartilhar (celular) ou baixar. */
export function BotoesPdf({ rel, foto, tipo = 'forte', demonstracao = false }) {
  const [ocupado, setOcupado] = useState(''), [erro, setErro] = useState('');
  const podeMandar = typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] });
  const montar = async (acao) => {
    setOcupado(acao); setErro('');
    try {
      const { montarPdf } = await import('../pdf.mjs');
      const bytes = await montarPdf(rel, foto, { demonstracao });
      const nome = `relatorio-${rel.numero}-${rel.dados.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'vision'}.pdf`;
      const arquivo = new File([bytes], nome, { type: 'application/pdf' });
      if (acao === 'mandar') { try { await navigator.share({ files: [arquivo], title: rel.dados.titulo }); setOcupado(''); return; } catch (e) { if (e.name === 'AbortError') { setOcupado(''); return; } /* não deu para abrir o menu: baixa */ } }
      const u = URL.createObjectURL(arquivo), a = document.createElement('a');
      a.href = u; a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30_000);
    } catch (e) { console.error(e); setErro('Não consegui montar o PDF. Confira a internet e tente de novo.'); }
    setOcupado('');
  };
  return html`${podeMandar && html`<${Botao} tipo=${tipo} icone="compartilhar" ocupado=${ocupado === 'mandar'} disabled=${Boolean(ocupado)} onClick=${() => montar('mandar')}>Enviar PDF<//>`}
    <${Botao} tipo=${podeMandar ? 'contorno' : tipo} icone="baixar" ocupado=${ocupado === 'baixar'} disabled=${Boolean(ocupado)} onClick=${() => montar('baixar')}>Baixar PDF<//>${erro && html`<p class="campo__erro" role="alert">${erro}</p>`}`;
}

export function Relatorio({ app, params }) {
  const { dados, erro, recarregar, setDados } = useDados('relatorios/' + params.id);
  const [link, setLink] = useState(false), [pedido, setPedido] = useState(null);
  useTitulo(dados ? 'Relatório nº ' + dados.relatorio.numero : 'Relatório');
  if (erro) return html`<${ErroDeTela} erro=${erro} tentar=${recarregar}/>`;
  if (!dados) return html`<${Carregando}/>`;
  const rel = dados.relatorio, foto = '/api/vision/analises/' + rel.analise + '/foto';
  const mudarLink = (l) => setDados((d) => ({ ...d, relatorio: { ...d.relatorio, link: l } }));
  return html`<div class="tela tela--relatorio">
    <div class="relatorio__barra"><a class="voltar" href="/vision/app/relatorios"><${Icone} nome="voltar"/>Relatórios</a>
      <div class="acoes-linha"><${BotoesPdf} rel=${rel} foto=${foto}/>
        ${dados.podeCompartilhar && html`<${Botao} icone="elo" onClick=${() => setLink(true)}>${rel.link ? 'Link ativo' : 'Criar link'}<//>`}
        <${Botao} tipo="limpo" href=${'/vision/app/analise/' + rel.analise}>Ver análise<//>
        ${dados.podeApagar && html`<${Botao} tipo="limpo" onClick=${() => setPedido({ titulo: 'Apagar o relatório nº ' + rel.numero + '?', texto: 'O relatório e o link dele deixam de existir. A análise continua guardada.', botao: 'Apagar', fazer: async () => { await apagar('relatorios/' + rel.id); app.avisar('Relatório apagado'); ir('/vision/app/relatorios', { trocar: true }); } })}>Apagar<//>`}</div></div>
    <${Documento} rel=${rel} foto=${foto}/>
    <${LinkPublico} aberto=${link} aoFechar=${() => setLink(false)} rel=${rel} mudar=${mudarLink}/>
    <${Confirmar} pedido=${pedido} aoFechar=${() => setPedido(null)}/></div>`;
}

function LinkPublico({ aberto, aoFechar, rel, mudar }) {
  const [dias, setDias] = useState('30'), [ocupado, setOcupado] = useState(''), [erro, setErro] = useState(null);
  const fazer = async (nome, f) => { setOcupado(nome); setErro(null); try { await f(); } catch (e) { setErro(e); } setOcupado(''); };
  const criar = () => fazer('criar', async () => { const r = await post('relatorios/' + rel.id + '/link', { dias: Number(dias) }); mudar(r.link); copiar(r.link.url); });
  const parar = () => fazer('parar', async () => { await apagar('relatorios/' + rel.id + '/link'); mudar(null); });
  const l = rel.link;
  return html`<${Dialogo} aberto=${aberto} aoFechar=${aoFechar} titulo="Link do relatório">
    ${l ? html`<div class="formulario"><p>Quem tiver este link vê só este relatório, sem precisar de conta, até <strong>${dataCurta(l.ate)}</strong>.</p>
        <input class="entrada" readonly value=${l.url} onFocus=${(e) => e.target.select()} aria-label="Link do relatório"/>
        <div class="acoes-linha"><${BotaoCopiar} texto=${l.url} rotulo="Copiar link" tam="" tipo="forte"/><${Botao} icone="mensagem" href=${linkWhats('', 'Relatório ' + rel.dados.titulo + ': ' + l.url)} target="_blank" rel="noopener">WhatsApp<//></div>
        <p class="t-menor t-3a">${l.aberturas ? 'Aberto ' + plural(l.aberturas, 'vez', 'vezes') + '.' : 'Ainda não foi aberto.'}</p>
        <${Botao} tipo="perigo" ocupado=${ocupado === 'parar'} onClick=${parar}>Encerrar o link agora<//></div>`
      : html`<div class="formulario"><p class="t-2a">Quem receber o link vê este relatório e a foto, sem precisar de conta. Você pode encerrar quando quiser.</p>
        <${Campo} rotulo="O link vale por" value=${dias} onChange=${(e) => setDias(e.target.value)} opcoes=${[{ id: '7', nome: '7 dias' }, { id: '30', nome: '30 dias' }, { id: '90', nome: '90 dias' }, { id: '365', nome: '1 ano' }]}/>
        <${Botao} tipo="forte" largo ocupado=${ocupado === 'criar'} onClick=${criar}>Criar e copiar o link<//></div>`}
    <${ErroGeral} erro=${erro}/><//>`;
}

/** Página do link público: sem menu, sem login, sem dados internos. */
export function RelatorioPublico({ params }) {
  const { dados, erro } = useDados('publico/' + params.token);
  useTitulo(dados ? dados.relatorio.dados.titulo : 'Relatório');
  if (erro) return html`<main class="acesso" id="conteudo" tabindex="-1"><${Marca}/><div class="vazio"><${Icone} nome="elo" classe="icone--g"/><h1 class="t-2">${erro.status === 404 ? 'Este link não vale mais' : 'Não deu para abrir'}</h1><p>${erro.status === 404 ? 'O prazo terminou ou quem compartilhou encerrou o acesso. Peça um link novo para a empresa.' : erro.message}</p></div></main>`;
  if (!dados) return html`<main class="acesso acesso--espera"><${Carregando}/></main>`;
  const foto = '/api/vision/publico/' + params.token + '/foto';
  return html`<main class="publico" id="conteudo" tabindex="-1"><div class="publico__barra"><${Marca}/><div class="acoes-linha"><${BotoesPdf} rel=${dados.relatorio} foto=${foto} tipo="contorno"/></div></div><${Documento} rel=${dados.relatorio} foto=${foto}/></main>`;
}
