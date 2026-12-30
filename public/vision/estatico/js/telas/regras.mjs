/* Menu Real Vision: regras da empresa */
import { html, useState } from '../../vendor/preact.mjs';
import { apagar, patch, post } from '../api.mjs';
import { useDados, useFormulario, useTitulo } from '../nucleo.mjs';
import { Botao, Campo, Confirmar, Dialogo, ErroDeTela, ErroGeral, Esqueleto, Icone, Vazio } from '../pecas.mjs';
import { MODULOS, ORDEM_MODULOS } from '../catalogo.mjs';
import { quando } from '../texto.mjs';

const TIPOS = [{ id: 'todos', nome: 'Todos os tipos de análise' }, ...ORDEM_MODULOS.map((id) => ({ id, nome: 'Só ' + MODULOS[id].nome }))];

export function Regras({ app }) {
  useTitulo('Regras');
  const { dados, erro, recarregar } = useDados('regras');
  const [editando, setEditando] = useState(null), [pedido, setPedido] = useState(null);
  const pode = app.eu.papel === 'dono' || app.eu.papel === 'admin', podeCriar = app.eu.papel !== 'leitura';
  const f = useFormulario({ texto: '', modulo: 'todos' }, async (v) => {
    if (editando.id) await patch('regras/' + editando.id, v); else await post('regras', v);
    await recarregar(true); setEditando(null); app.avisar(editando.id ? 'Regra salva' : 'Regra criada');
  });
  const abrir = (r) => { f.setV(r ? { texto: r.texto, modulo: r.modulo } : { texto: '', modulo: 'todos' }); f.setErro(null); setEditando(r || {}); };
  const ligar = async (r) => { try { await patch('regras/' + r.id, { ativa: !r.ativa }); await recarregar(true); } catch (e) { app.avisar(e.message, 'alerta'); } };
  return html`<div class="tela"><div class="cabeca-tela"><div><h1 class="t-1">Regras da empresa</h1><p class="t-2a">O que só vocês sabem. Cada regra entra nas próximas análises desta empresa. A IA não aprende sozinha: ela segue esta lista.</p></div>
      ${podeCriar && dados && dados.regras.length > 0 && html`<${Botao} tipo="forte" icone="mais" disabled=${dados.regras.length >= dados.limite} onClick=${() => abrir(null)}>Nova regra<//>`}</div>
    ${erro ? html`<${ErroDeTela} erro=${erro} tentar=${recarregar}/>` : !dados ? html`<${Esqueleto}/>`
      : !dados.regras.length ? html`<${Vazio} icone="regras" titulo="Nenhuma regra ainda" acao=${podeCriar && html`<${Botao} tipo="forte" icone="mais" onClick=${() => abrir(null)}>Escrever a primeira<//>`}>Exemplos: “A ponta da gôndola fica vazia de propósito”, “Nossas mesas são sempre de MDF”, “A bomba 2 está desativada”.<//>`
      : html`<p class="t-menor t-3a t-num">${dados.regras.length} de ${dados.limite} regras do plano</p><ul class="lista regras">${dados.regras.map((r) => html`<li key=${r.id} class=${r.ativa ? '' : 'regras__desligada'}><div><p>${r.texto}</p><p class="t-menor t-3a">${TIPOS.find((t) => t.id === r.modulo).nome}. ${r.origem === 'correcao' ? 'Criada a partir de uma correção' : 'Escrita'} por ${r.autor}, ${quando(r.criadaEm).toLowerCase()}.</p></div>
          ${pode && html`<div class="regras__acoes"><label class="chave"><input type="checkbox" role="switch" checked=${r.ativa} onChange=${() => ligar(r)}/><span>${r.ativa ? 'Ligada' : 'Desligada'}</span></label>
            <button type="button" class="botao-icone" aria-label="Editar regra" onClick=${() => abrir(r)}><${Icone} nome="lapis"/></button>
            <button type="button" class="botao-icone" aria-label="Apagar regra" onClick=${() => setPedido({ titulo: 'Apagar esta regra?', texto: '“' + r.texto + '” deixa de entrar nas próximas análises. As análises já feitas não mudam.', botao: 'Apagar', fazer: async () => { await apagar('regras/' + r.id); await recarregar(true); } })}><${Icone} nome="lixeira"/></button></div>`}</li>`)}</ul>`}
    <${Dialogo} aberto=${Boolean(editando)} aoFechar=${() => setEditando(null)} titulo=${editando && editando.id ? 'Editar regra' : 'Nova regra'} pe=${html`<${Botao} onClick=${() => setEditando(null)}>Voltar<//><${Botao} tipo="forte" ocupado=${f.enviando} onClick=${f.aoEnviar}>Salvar<//>`}>
      <form class="formulario" onSubmit=${f.aoEnviar}><${Campo} rotulo="Regra" name="texto" linhas=${3} value=${f.v.texto} onInput=${f.mudar('texto')} erro=${f.erroDe('texto')} maxlength="300" contador=${300} placeholder="Ex.: a ponta da gôndola fica vazia de propósito"/>
        <${Campo} rotulo="Vale para" value=${f.v.modulo} onChange=${f.mudar('modulo')} opcoes=${TIPOS}/>
        <p class="t-menor t-3a">A regra ajuda a interpretar a foto. Ela não faz a IA afirmar algo que não aparece.</p><${ErroGeral} erro=${f.erro}/></form><//>
    <${Confirmar} pedido=${pedido} aoFechar=${() => setPedido(null)}/></div>`;
}
