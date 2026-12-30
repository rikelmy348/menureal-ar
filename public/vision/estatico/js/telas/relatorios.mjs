/* Menu Real Vision: lista de relatórios */
import { html } from '../../vendor/preact.mjs';
import { useDados, useTitulo } from '../nucleo.mjs';
import { ErroDeTela, Esqueleto, Icone, Vazio } from '../pecas.mjs';
import { MODULOS } from '../catalogo.mjs';
import { dataCurta, quando } from '../texto.mjs';

export function Relatorios() {
  useTitulo('Relatórios');
  const { dados, erro, recarregar } = useDados('relatorios');
  return html`<div class="tela"><h1 class="t-1">Relatórios</h1>
    ${erro ? html`<${ErroDeTela} erro=${erro} tentar=${recarregar}/>` : !dados ? html`<${Esqueleto} linhas=${5}/>`
      : !dados.relatorios.length ? html`<${Vazio} icone="relatorio" titulo="Nenhum relatório ainda">Abra uma análise e toque em “Gerar relatório”. Ele sai em PDF, com a foto marcada, e pode ser compartilhado por link.<//>`
      : html`<ul class="lista">${dados.relatorios.map((r) => html`<li key=${r.id}><a class="linha-relatorio" href=${'/vision/app/relatorio/' + r.id}><span class="linha-relatorio__n t-num">${r.numero}</span>
          <span class="linha-analise__texto"><strong>${r.titulo}</strong><span><span>${MODULOS[r.modulo] ? MODULOS[r.modulo].curto : ''}</span><time datetime=${r.criadoEm}>${quando(r.criadoEm)}</time><span class="so-largo">${r.autor}</span></span></span>
          ${r.link && html`<span class="situacao"><${Icone} nome="elo" classe="icone--p"/><span class="so-largo">Link até ${dataCurta(r.link.ate)}</span></span>`}<${Icone} nome="direita"/></a></li>`)}</ul>`}</div>`;
}
