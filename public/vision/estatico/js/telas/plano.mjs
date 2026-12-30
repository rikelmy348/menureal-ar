/* Menu Real Vision: plano, utilização e limites */
import { html, useState } from '../../vendor/preact.mjs';
import { apagar, post } from '../api.mjs';
import { useDados, useTitulo } from '../nucleo.mjs';
import { Aviso, Botao, Confirmar, ErroDeTela, Esqueleto, Icone, Medidor } from '../pecas.mjs';
import { MODULOS, ORDEM_MODULOS } from '../catalogo.mjs';
import { dataCurta, linkWhats, mesPorExtenso, numero, reais } from '../texto.mjs';
import { NavegacaoConta } from './conta.mjs';

export function Plano({ app }) {
  useTitulo('Plano e utilização');
  const { dados, erro, recarregar } = useDados('uso');
  const [pedido, setPedido] = useState(null);
  const manda = app.eu.papel === 'dono' || app.eu.papel === 'admin';
  let corpo;
  if (erro) corpo = html`<${ErroDeTela} erro=${erro} tentar=${recarregar}/>`;
  else if (!dados) corpo = html`<${Esqueleto} linhas=${5}/>`;
  else {
    const { uso, historico, planos, pedido: aberto, suporte } = dados;
    const nomeDe = (id) => planos.find((p) => p.id === id).nome;
    const conversa = (plano) => linkWhats(suporte, `Olá! Quero o plano ${nomeDe(plano)} do Menu Real Vision para ${app.eu.empresa.nome}. Minha conta: ${app.eu.usuario.email}`);
    const pedir = (p) => setPedido({ titulo: 'Pedir o plano ' + p.nome + '?', perigo: false, texto: `${reais(p.preco)} por mês. Nada é cobrado agora: o pedido chega para a nossa equipe, que combina o pagamento com você e libera o plano.`, botao: 'Fazer o pedido',
      fazer: async () => { const r = await post('pedidos', { plano: p.id }); if (r.url) { location.href = r.url; return; } await recarregar(true); app.avisar('Pedido enviado'); } });
    const linhas = [['Análises', uso.analises.usadas, uso.analises.limite], ['Usuários', uso.usuarios.usados, uso.usuarios.limite], ['Regras', uso.regras.usadas, uso.regras.limite]];
    corpo = html`
      ${uso.situacao === 'vencido' && html`<${Aviso}>O plano ${uso.plano.nome} venceu em ${dataCurta(uso.ate)}. O histórico continua aberto; novas análises voltam quando ele for renovado.<//>`}
      ${uso.situacao === 'suspenso' && html`<${Aviso} tipo="alerta">O acesso desta empresa está suspenso. <a href=${linkWhats(suporte)} target="_blank" rel="noopener">Falar com o suporte</a><//>`}
      <section class="parte parte--primeira" aria-labelledby="t-atual"><h2 class="t-2" id="t-atual">Plano ${uso.plano.nome}</h2>
        <p class="t-2a">${uso.plano.preco ? reais(uso.plano.preco) + ' por mês.' : 'Para conhecer, sem cartão.'} ${uso.situacao === 'ativo' && uso.ate ? 'Válido até ' + dataCurta(uso.ate) + '.' : ''}</p>
        <div class="limites">${linhas.map(([nome, n, max]) => html`<div key=${nome}><p><span>${nome}</span><span class="t-num"><strong>${numero(n)}</strong> de ${numero(max)}</span></p><${Medidor} usadas=${n} limite=${max} rotulo=${nome}/></div>`)}</div>
        <p class="t-menor t-3a">${uso.porMes ? 'O limite de análises renova em ' + dataCurta(uso.renovaEm) + ' e não acumula.' : 'As análises da avaliação não vencem.'} Tentativa que falha ou foto sem leitura não desconta.</p></section>

      <section class="parte" aria-labelledby="t-uso"><h2 class="t-2" id="t-uso">Análises por mês</h2>
        ${historico.length ? html`<div class="rolagem"><table class="tabela-uso"><thead><tr><th scope="col">Mês</th><th scope="col">Total</th>${ORDEM_MODULOS.map((id) => html`<th key=${id} scope="col">${MODULOS[id].curto}</th>`)}</tr></thead>
          <tbody>${historico.map((h) => html`<tr key=${h.mes}><th scope="row">${mesPorExtenso(h.mes)}</th><td><strong>${h.total}</strong></td>${ORDEM_MODULOS.map((id) => html`<td key=${id}>${h.modulos[id] || '0'}</td>`)}</tr>`)}</tbody></table></div>` : html`<p class="nada">Nenhuma análise concluída ainda.</p>`}</section>

      <section class="parte" aria-labelledby="t-planos"><h2 class="t-2" id="t-planos">Mudar de plano</h2>
        ${aberto && html`<div class="aviso aviso--ok"><${Icone} nome="certo"/><div><strong>Pedido do plano ${nomeDe(aberto.plano)} enviado em ${dataCurta(aberto.criadoEm)}.</strong> Para agilizar, chame a nossa equipe no WhatsApp.<div class="acoes-linha"><${Botao} tam="p" icone="mensagem" href=${conversa(aberto.plano)} target="_blank" rel="noopener">Abrir conversa<//>${manda && html`<${Botao} tam="p" tipo="limpo" onClick=${async () => { try { await apagar('pedidos'); await recarregar(true); } catch (e) { app.avisar(e.message, 'alerta'); } }}>Cancelar pedido<//>`}</div></div></div>`}
        <div class="planos-app">${planos.filter((p) => p.id !== 'avaliacao').map((p) => { const meu = uso.plano.id === p.id; return html`<article key=${p.id} class=${'plano-app' + (meu ? ' plano-app--meu' : '')}><h3 class="t-3">${p.nome}${meu && html`<span class="t-menor t-3a">Plano atual</span>`}</h3><p class="plano-app__preco">${reais(p.preco)}<span> por mês</span></p>
            <ul class="lista-seca"><li>${numero(p.analises)} análises por mês</li><li>${numero(p.usuarios)} usuários</li><li>${numero(p.regras)} regras da empresa</li></ul>
            ${manda && html`<${Botao} largo tipo=${meu ? 'contorno' : 'forte'} disabled=${Boolean(aberto && aberto.plano === p.id)} onClick=${() => pedir(p)}>${aberto && aberto.plano === p.id ? 'Pedido enviado' : meu ? 'Renovar' : 'Pedir este plano'}<//>`}</article>`; })}</div>
        ${!manda && html`<p class="t-menor t-3a">Quem muda o plano é o dono ou um administrador da empresa.</p>`}</section>`;
  }
  return html`<div class="tela"><h1 class="t-1">Conta</h1><${NavegacaoConta} atual="plano"/>${corpo}<${Confirmar} pedido=${pedido} aoFechar=${() => setPedido(null)}/></div>`;
}
