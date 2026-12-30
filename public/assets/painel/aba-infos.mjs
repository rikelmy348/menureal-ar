/* MenuReal, painel: informações do produto. Bloco vazio não aparece na página. */
import { api, avisar, html, lerNumero, lerPreco, mostrarPreco, useState, useTrabalho } from './nucleo.mjs';
import { Aviso, Blocos, Botao, BotaoIcone, Campo, Erro, Icone, Pares } from './pecas.mjs';
import { DISPONIBILIDADES, LADOS, LIMITES } from '../exp/conteudo.mjs';
import { aceitarTudo } from './rascunho.mjs';

const NOMES = { largura: 'Largura', profundidade: 'Profundidade', altura: 'Altura' }, PRONTOS = ['Entrega', 'Garantia', 'Troca e devolução', 'Cuidados'];

/** Número com vírgula: guarda o texto enquanto a pessoa digita. */
export function Numero({ valor, aoMudar, ler = lerNumero, mostrar = (v) => (v ? String(v).replace('.', ',') : ''), ...r }) {
  const [t, setT] = useState(null);
  return html`<${Campo} inputmode="decimal" autocomplete="off" value=${t == null ? mostrar(valor) : t} onInput=${(e) => { setT(e.target.value); aoMudar(ler(e.target.value)); }} onBlur=${() => setT(null)} ...${r}/>`;
}
function Sugestao({ children, usar, tirar, rotulo = 'Usar' }) {
  return html`<div class="sugestao"><${Icone} nome="ia" tam=${18}/><div>${children}</div><${Botao} p onClick=${usar}>${rotulo}<//><${BotaoIcone} nome="fechar" rotulo="Descartar sugestão" onClick=${tirar}/></div>`;
}

export function AbaInfos({ r }) {
  const { base: b, conteudo: c } = r, s = c.sugestoes, ia = r.ia || {}, [oc, fazer, erro] = useTrabalho();
  const naBase = (k, v) => r.mudar((d) => { d.base[k] = v; }, 'b' + k), no = (k, v, ch) => r.mudar((d) => { d.conteudo[k] = v; }, ch === undefined ? '' : k + ch), mudar = (fn) => r.mudar((d) => fn(d.conteudo, d.conteudo.sugestoes));
  const escrever = () => fazer(async () => { await r.salvar(); const f = new FormData(); f.append('alvo', 'produto'); const d = await api('POST', `experiencias/${r.codigo}/descrever`, f, { prazo: 100_000 }); mudar((x, y) => { y.descricao = d.descricao; y.destaques = d.destaques.filter((z) => !x.destaques.includes(z)); }); });
  const faltando = (campo) => s.preencher.map((x, i) => ({ ...x, i })).filter((x) => x.campo === campo), falta = (campo) => { const l = faltando(campo); return l.length ? html`<div class="falta-ia"><p>Não dá para ver na foto. O cliente costuma perguntar:</p><div>${l.map((x) => html`<button key=${x.nome} type="button" class="ficha" onClick=${() => mudar((k, y) => { y.preencher.splice(x.i, 1); k[campo].push({ nome: x.nome, valor: '' }); })}><${Icone} nome="mais" tam=${16}/>${x.nome}</button>`)}</div></div>` : null; };
  const esgotado = b.esgotado || c.disponibilidade === 'esgotado';
  const textos = (s.descricao && !c.descricao ? 1 : 0) + s.destaques.length + s.specs.length;
  return html`<div class="infos">
    ${textos > 1 && html`<${Aviso} tipo="ia" titulo="A IA sugeriu textos para esta página" acoes=${html`<${Botao} p tipo="forte" onClick=${() => { r.mudar((d) => aceitarTudo(d, { pontos: false })); avisar('Textos aceitos'); }}>Usar todos<//>`}>Estão com esta cor, em cada parte. Confira antes de usar.${s.materiais.length ? ' Os materiais você confirma um por um.' : ''}<//>`}
    <section><h2>O básico</h2><${Campo} rotulo="Nome" maxlength="60" value=${b.nome} erro=${b.nome.trim() ? '' : 'Escreva o nome do produto.'} onInput=${(e) => naBase('nome', e.target.value)}/>
      <${Campo} rotulo="Categoria na loja" maxlength="40" list="categorias" placeholder=${r.loja.categorias.length ? 'Ex.: ' + r.loja.categorias[0] : ''} value=${b.categoria} onInput=${(e) => naBase('categoria', e.target.value)}/><datalist id="categorias">${r.loja.categorias.map((x) => html`<option key=${x} value=${x}/>`)}</datalist>
      <div class="linha"><${Numero} rotulo="Preço" prefixo="R$" ler=${lerPreco} mostrar=${mostrarPreco} valor=${b.preco} aoMudar=${(v) => naBase('preco', v)} ajuda=${b.preco > 0 ? '' : 'Vazio mostra “Consulte o preço”.'}/><${Numero} rotulo="Preço antigo (opcional)" prefixo="R$" ler=${lerPreco} mostrar=${mostrarPreco} valor=${b.precoDe} aoMudar=${(v) => naBase('precoDe', v)} erro=${b.precoDe > 0 && b.precoDe <= b.preco ? 'Precisa ser maior que o preço.' : ''}/></div>
      ${r.tamanhos.length > 0 && html`<p class="nota">Este produto tem tamanhos com preços próprios, cadastrados nas configurações da loja. A página mostra “a partir de” e a lista.</p>`}
      <div class="linha"><${Campo} rotulo="Disponibilidade" opcoes=${DISPONIBILIDADES} value=${esgotado ? 'esgotado' : c.disponibilidade} onChange=${(e) => { const v = e.target.value; r.mudar((d) => { d.conteudo.disponibilidade = v; d.base.esgotado = v === 'esgotado'; }); }}/><${Campo} rotulo="Prazo (opcional)" maxlength="80" placeholder="Ex.: pronto em 20 dias" value=${c.prazo} onInput=${(e) => no('prazo', e.target.value, 'd')}/></div></section>
    <section><h2>Descrição</h2><p class="nota">A primeira frase aparece logo abaixo do preço. O resto vai em “Sobre o produto”.</p>
      <${Campo} rotulo="Texto" linhas=${5} maxlength="1500" value=${c.descricao} onInput=${(e) => no('descricao', e.target.value, 'd')} contar=${c.descricao.length > 1100 ? 1500 : 0} extra=${ia.situacao === 'ligada' && html`<${Botao} p tipo="leve" icone="ia" ocupado=${oc} onClick=${escrever}>${oc ? 'Escrevendo' : 'Escrever com IA'}<//>`}/><${Erro} erro=${erro}/>
      ${s.descricao && html`<${Sugestao} rotulo=${c.descricao ? 'Trocar' : 'Usar'} usar=${() => mudar((x, y) => { x.descricao = y.descricao; y.descricao = ''; })} tirar=${() => mudar((x, y) => { y.descricao = ''; })}>${s.descricao}<//>`}</section>
    <section><h2>Destaques</h2><p class="nota">Frases curtas, em letra grande. De 3 a 5 funcionam bem.</p>
      <div class="frases">${c.destaques.map((x, i) => html`<div key=${i}><input aria-label=${'Destaque ' + (i + 1)} maxlength="120" value=${x} onInput=${(e) => no('destaques', c.destaques.map((y, j) => (j === i ? e.target.value : y)), i)}/><${BotaoIcone} nome="lixeira" rotulo=${'Apagar destaque ' + (i + 1)} onClick=${() => no('destaques', c.destaques.filter((_, j) => j !== i))}/></div>`)}
        ${c.destaques.length < LIMITES.destaques && html`<${Botao} p tipo="leve" icone="mais" onClick=${() => no('destaques', [...c.destaques, ''])}>Adicionar destaque<//>`}</div>
      ${s.destaques.map((x, i) => html`<${Sugestao} key=${x} usar=${() => mudar((k, y) => { y.destaques.splice(i, 1); if (k.destaques.length < LIMITES.destaques) k.destaques.push(x); })} tirar=${() => mudar((k, y) => { y.destaques.splice(i, 1); })}>${x}<//>`)}</section>
    <section><h2>${r.loja.tipo === 'alimentos' ? 'Ingredientes' : 'Materiais e acabamentos'}</h2><${Pares} lista=${c.materiais} aoMudar=${(l, ch) => no('materiais', l, ch)} max=${LIMITES.materiais} nomes=${['Parte', 'Material']} exemplos=${['Ex.: Estrutura', 'Ex.: MDF de 18 mm']} botao="Adicionar material"/>
      ${s.materiais.map((x, i) => html`<${Sugestao} key=${x.nome + x.valor} rotulo="Está certo" usar=${() => mudar((k, y) => { y.materiais.splice(i, 1); k.materiais.push(x); })} tirar=${() => mudar((k, y) => { y.materiais.splice(i, 1); })}><strong>${x.nome}:</strong> ${x.valor}<br/><small>A IA só vê a aparência. Confirme antes de usar.</small><//>`)}${falta('materiais')}</section>
    <section><h2>Medidas</h2><p class="nota">Em centímetros. Com a altura e mais uma, a página desenha o produto ao lado de algo conhecido, para o cliente ter noção do tamanho.</p>
      <div class="linha linha--3">${LADOS.map((k) => html`<${Numero} key=${k} rotulo=${NOMES[k]} sufixo="cm" valor=${c.medidas[k]} aoMudar=${(v) => no('medidas', { ...r.conteudo.medidas, [k]: v }, k)}/>`)}</div>
      ${faltando('medidas').length > 0 && html`<p class="falta-ia"><span>O cliente também costuma perguntar: ${faltando('medidas').map((x) => x.nome.toLowerCase()).join(', ')}. Se souber, coloque em Especificações.</span></p>`}</section>
    <section><h2>Especificações</h2><${Pares} lista=${c.specs} aoMudar=${(l, ch) => no('specs', l, ch)} max=${LIMITES.specs} exemplos=${['Ex.: Peso', 'Ex.: 12 kg']} botao="Adicionar especificação"/>
      ${s.specs.map((x, i) => html`<${Sugestao} key=${x.nome + x.valor} usar=${() => mudar((k, y) => { y.specs.splice(i, 1); k.specs.push(x); })} tirar=${() => mudar((k, y) => { y.specs.splice(i, 1); })}><strong>${x.nome}:</strong> ${x.valor}<//>`)}${falta('specs')}</section>
    <section><h2>Por que este produto</h2><p class="nota">O que ele tem que os outros não têm.</p><${Blocos} lista=${c.diferenciais} aoMudar=${(l, ch) => no('diferenciais', l, ch)} max=${LIMITES.diferenciais} exemplo=${['Ex.: Feito sob medida', 'Explique em uma ou duas frases']} limites=${[60, 300]} botao="Adicionar diferencial"/></section>
    <section><h2>Mais informações</h2><p class="nota">Ficam fechadas na página. O cliente abre a que quiser.</p><${Blocos} lista=${c.extras} aoMudar=${(l, ch) => no('extras', l, ch)} max=${LIMITES.extras} exemplo=${['Ex.: Garantia', 'Ex.: 12 meses contra defeito de fabricação']} limites=${[60, 800]} botao="Adicionar informação"/>
      ${c.extras.length < LIMITES.extras && html`<div class="fichas">${PRONTOS.filter((x) => !c.extras.some((y) => y.titulo === x)).map((x) => html`<button key=${x} type="button" class="ficha" onClick=${() => no('extras', [...c.extras, { titulo: x, texto: '' }])}><${Icone} nome="mais" tam=${16}/>${x}</button>`)}</div>`}</section></div>`;
}
