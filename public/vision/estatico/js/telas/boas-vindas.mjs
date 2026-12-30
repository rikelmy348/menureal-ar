/* Menu Real Vision: três passos rápidos depois de criar a conta */
import { html, useEffect, useState } from '../../vendor/preact.mjs';
import { api, patch } from '../api.mjs';
import { ir, useTitulo } from '../nucleo.mjs';
import { Botao, Icone, Marca } from '../pecas.mjs';
import { MODULOS, ORDEM_MODULOS } from '../catalogo.mjs';
import { CodigoDeRecuperacao } from './acesso.mjs';

export function BoasVindas({ app }) {
  useTitulo('Boas-vindas');
  const [codigo] = useState(() => { try { return sessionStorage.getItem('vision:codigo') || ''; } catch { return ''; } });
  const [passo, setPasso] = useState(codigo ? 0 : 1);
  const [ia, setIa] = useState(true);
  useEffect(() => { api('estado').then((d) => setIa(d.ia)).catch(() => { /* a próxima tela avisa */ }); }, []);
  const terminar = async (para) => {
    try { sessionStorage.removeItem('vision:codigo'); } catch { /* nada guardado */ }
    if (app.eu.papel === 'dono' || app.eu.papel === 'admin') { try { await patch('empresa', { boasVindas: true }); await app.recarregarEu(); } catch { /* na próxima entrada pergunta de novo */ } }
    ir(para, { trocar: true });
  };
  const passos = [
    { titulo: 'Guarde este código', corpo: html`<p class="t-2a">Se você esquecer a senha, é ele que devolve o acesso. Anote ou tire um print: ele não aparece de novo.</p><${CodigoDeRecuperacao} codigo=${codigo}/>`, botao: 'Já guardei' },
    { titulo: 'O traço diz a certeza', corpo: html`<ul class="tracos-legenda">
        <li><span class="amostra-p amostra-p--visto"></span><div><strong>Traço cheio</strong><p>Está nítido na foto.</p></div></li>
        <li><span class="amostra-p amostra-p--voce"></span><div><strong>Tracejado</strong><p>Precisa de você: confirme, corrija ou descarte.</p></div></li>
        <li><span class="amostra-p amostra-p--ok"><${Icone} nome="certo"/></span><div><strong>Verde</strong><p>Uma pessoa já conferiu.</p></div></li></ul>
        <p class="t-2a">A análise descreve o que aparece na foto. Diagnóstico e laudo continuam sendo trabalho de um profissional.</p>`, botao: 'Entendi' },
    { titulo: 'O que dá para fotografar', corpo: html`<ul class="lista-modulos">${ORDEM_MODULOS.map((id) => html`<li key=${id}><${Icone} nome=${id}/><div><strong>${MODULOS[id].tema}</strong><p>${MODULOS[id].devolve.join(', ').toLowerCase().replace(/^./, (c) => c.toUpperCase())}.</p></div></li>`)}</ul>
        <p class="t-2a">Não precisa escolher: a IA reconhece o tipo pela foto.</p>${!ia && html`<p class="aviso aviso--voce"><${Icone} nome="alerta"/><span>A análise com IA não está disponível agora. Enquanto isso, veja a demonstração.</span></p>`}`, botao: ia ? 'Fazer a primeira análise' : 'Ver a demonstração' }
  ];
  const p = passos[passo], total = codigo ? 3 : 2, atual = codigo ? passo + 1 : passo;
  return html`<main class="acesso" id="conteudo" tabindex="-1"><${Marca} href="/vision/app"/>
    <div class="acesso__caixa"><div class="acesso__cabeca"><p class="t-menor t-3a">Passo ${atual} de ${total}</p><h1 class="t-1">${p.titulo}</h1></div>
      <div class="passo" key=${passo}>${p.corpo}</div>
      <${Botao} tipo="forte" largo onClick=${() => (passo < 2 ? setPasso(passo + 1) : terminar(ia ? '/vision/app/nova' : '/vision/demonstracao'))}>${p.botao}<//>
      ${passo === 2 && html`<${Botao} tipo="limpo" largo onClick=${() => terminar('/vision/app')}>Ir para o início<//>`}
    </div></main>`;
}
