/* Menu Real Vision: tela inicial da conta */
import { html, useEffect, useState } from '../../vendor/preact.mjs';
import { api } from '../api.mjs';
import { useDados, useTitulo } from '../nucleo.mjs';
import { Aviso, ErroDeTela, Esqueleto, Icone, Medidor } from '../pecas.mjs';
import { MODULOS, ORDEM_MODULOS } from '../catalogo.mjs';
import { dataCurta, numero, plural, primeiroNome, saudacao } from '../texto.mjs';
import { LinhaDeAnalise } from './historico.mjs';

export function Inicio({ app }) {
  useTitulo('Início');
  const { eu } = app;
  const { dados, erro, recarregar } = useDados('painel');
  const [ia, setIa] = useState('ligada');
  useEffect(() => { app.recarregarEu().catch(() => { /* mantém o que já tinha */ }); api('estado').then((d) => setIa(d.iaSituacao)).catch(() => { /* idem */ }); }, []);
  const uso = eu.uso, podeAnalisar = eu.papel !== 'leitura';
  if (erro) return html`<${ErroDeTela} erro=${erro} tentar=${recarregar}/>`;
  return html`<div class="inicio">
    <h1 class="t-1">${saudacao()}, ${primeiroNome(eu.usuario.nome)}</h1>
    ${ia !== 'ligada' && html`<${Aviso}><strong>${ia === 'fora' ? 'A análise com IA está fora do ar no momento.' : 'A análise com IA ainda não está ligada.'}</strong> ${ia === 'fora' ? 'O histórico e os relatórios continuam abertos.' : 'Suas fotos poderão ser enviadas assim que ela for ativada.'} <a href="/vision/demonstracao">Ver a demonstração</a><//>`}
    ${uso.situacao === 'vencido' && html`<${Aviso}>O plano venceu em ${dataCurta(uso.ate)}. O histórico continua aberto. <a href="/vision/app/plano">Renovar</a><//>`}
    ${uso.situacao === 'suspenso' && html`<${Aviso} tipo="alerta">O acesso desta empresa está suspenso. Fale com o suporte para voltar a analisar.<//>`}

    ${podeAnalisar && html`<a class="visor" href="/vision/app/nova">
      <span class="visor__cantos" aria-hidden="true"></span>
      <span class="visor__icone"><${Icone} nome="camera" classe="icone--g"/></span>
      <span><strong>Nova análise</strong><span>Tire uma foto ou escolha uma da galeria</span></span>
    </a>`}

    <div class="inicio__colunas">
      <div class="inicio__principal">
        ${dados && dados.pendentes.length > 0 && html`<section aria-labelledby="t-pend">
          <h2 class="t-2" id="t-pend">Esperando você</h2>
          <ul class="lista">${dados.pendentes.map((a) => html`<li key=${a.id}><a class="linha-pendente" href=${'/vision/app/analise/' + a.id + '?conferir=1'}>
            <span class="numero numero--voce">${a.pendencias}</span><span><strong>${a.titulo}</strong><span>${plural(a.pendencias, 'ponto para conferir', 'pontos para conferir')}</span></span><${Icone} nome="direita"/></a></li>`)}</ul>
        </section>`}
        <section aria-labelledby="t-rec">
          <div class="cabeca-lista"><h2 class="t-2" id="t-rec">Análises recentes</h2>${dados && dados.total > 0 && html`<a href="/vision/app/historico">Ver todas</a>`}</div>
          ${!dados ? html`<${Esqueleto} foto/>` : dados.recentes.length ? html`<ul class="lista">${dados.recentes.map((a) => html`<${LinhaDeAnalise} key=${a.id} a=${a}/>`)}</ul>`
            : html`<p class="nada">Nenhuma análise ainda. ${podeAnalisar ? 'A primeira foto leva menos de um minuto para enviar.' : 'Quando alguém da equipe enviar uma foto, ela aparece aqui.'}</p>`}
        </section>
      </div>
      <div class="inicio__lado">
        <section class="quadro" aria-labelledby="t-uso">
          <h2 class="t-3" id="t-uso">Plano ${uso.plano.nome}</h2>
          <p class="quadro__numero t-num"><strong>${numero(uso.analises.usadas)}</strong> de ${numero(uso.analises.limite)} análises</p>
          <${Medidor} usadas=${uso.analises.usadas} limite=${uso.analises.limite} rotulo="Análises usadas"/>
          <p class="t-menor t-3a">${uso.porMes ? 'Renova em ' + dataCurta(uso.renovaEm) : 'Total da avaliação'}${dados ? `. ${plural(dados.semana, 'análise', 'análises')} nos últimos 7 dias.` : '.'}</p>
          <a class="t-menor" href="/vision/app/plano">Uso e planos</a>
        </section>
        ${podeAnalisar && html`<section aria-labelledby="t-mod">
          <h2 class="t-3" id="t-mod">Começar por tipo</h2>
          <ul class="atalhos">${ORDEM_MODULOS.map((id) => html`<li key=${id}><a href=${'/vision/app/nova?tipo=' + id}><${Icone} nome=${id}/><span><strong>${MODULOS[id].nome}</strong><span>${MODULOS[id].tema}</span></span></a></li>`)}</ul>
        </section>`}
      </div>
    </div>
  </div>`;
}
