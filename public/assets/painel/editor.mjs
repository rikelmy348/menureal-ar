/* =========================================================================
   MenuReal, painel: o editor de um produto
   Quatro abas (fotos e pontos, informações, 3D, botões), prévia idêntica à
   página do cliente e publicação. O rascunho salva sozinho.
   ========================================================================= */
import { api, avisar, copiar, html, ir, linkDaPagina, useEffect, useMemo, useState, useTela, useTrabalho } from './nucleo.mjs';
import { Abas, Aviso, Botao, BotaoIcone, Carregando, Confirmar, Erro, Icone, Janela, Menu } from './pecas.mjs';
import { Rascunho, emBranco, pontosSugeridos, sugestoesDeTexto, useRascunho } from './rascunho.mjs';
import { Previa, dadosDaPrevia } from './previa.mjs';
import { imagemDoLink } from './foto.mjs';
import { AbaFotos } from './aba-fotos.mjs';
import { AbaInfos } from './aba-infos.mjs';
import { Aba3D } from './aba-3d.mjs';
import { AbaBotoes } from './aba-botoes.mjs';
import { conferirPublicacao } from '../exp/conteudo.mjs';
import { brl, tema } from '../exp/modelo.mjs';

export function Editor({ codigo, aba }) {
  const [r, setR] = useState(null), [erro, setErro] = useState(null);
  const abrir = () => { setErro(null); api('GET', 'experiencias/' + codigo).then((d) => setR(new Rascunho(d)), setErro); };
  useEffect(() => { abrir(); }, [codigo]);
  if (erro) return html`<main class="lendo"><h1>${erro.status === 404 ? 'Este produto não existe mais' : 'Não consegui abrir'}</h1><p>${erro.message}</p><p class="linha"><${Botao} tipo="forte" href="#/">Ver os produtos<//>${erro.status !== 404 && html`<${Botao} onClick=${abrir}>Tentar de novo<//>`}</p></main>`;
  if (!r) return html`<${Carregando} texto="Abrindo o produto"/>`;
  return html`<${Aberto} r=${r} aba=${aba}/>`;
}

const ESTADOS = { salvo: 'Tudo salvo', mudou: 'Salvando', salvando: 'Salvando', erro: 'Não salvou ainda', conflito: 'Aberto em outro lugar' };
function Aberto({ r, aba }) {
  useRascunho(r);
  const [previa, setPrevia] = useState(false), [publicar, setPublicar] = useState(false), [pedido, setPedido] = useState(null), largo = useTela('(min-width: 1120px)'), c = r.conteudo;
  useEffect(() => { document.title = (r.base.nome || 'Produto') + ' | MenuReal'; }, [r.base.nome]);
  useEffect(() => {
    const sair = (e) => { if (r.sujo || r.salvando) { r.salvar().catch(() => {}); e.preventDefault(); } }, some = () => { if (document.visibilityState === 'hidden' && r.sujo) r.salvar().catch(() => {}); }, volta = () => { if (r.sujo) r.salvar().catch(() => {}); };
    const teclas = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !e.target.closest('input, textarea')) { e.preventDefault(); r.desfazer(); } };
    addEventListener('beforeunload', sair); document.addEventListener('visibilitychange', some); addEventListener('online', volta); addEventListener('keydown', teclas);
    return () => { if (r.sujo) r.salvar().catch(() => {}); removeEventListener('beforeunload', sair); document.removeEventListener('visibilitychange', some); removeEventListener('online', volta); removeEventListener('keydown', teclas); };
  }, [r]);
  const ps = pontosSugeridos(c), ts = sugestoesDeTexto(c.sugestoes), noAr = r.situacao === 'publicada', abas = [{ id: 'fotos', nome: 'Fotos e pontos', n: ps }, { id: 'infos', nome: 'Informações', n: ts }, { id: '3d', nome: '3D' }, { id: 'botoes', nome: 'Botões' }];
  const mudarSituacao = async (acao, situacao, dito) => { try { await api('POST', 'experiencias', { produto: r.produto, acao }); r.situacao = situacao; r.avisarTodos(); avisar(dito); } catch (e) { avisar(e.message, 'erro'); } };
  const Tela = { fotos: AbaFotos, infos: AbaInfos, '3d': Aba3D, botoes: AbaBotoes }[aba] || AbaFotos, comPrevia = largo && (aba === 'infos' || aba === 'botoes');
  return html`<header class="ed-topo"><a class="bi" href="#/" aria-label="Voltar aos produtos"><${Icone} nome="voltar"/></a>
      <div class="ed-topo__t"><strong>${r.base.nome || 'Sem nome'}</strong><span class=${'ed-topo__e ed-topo__e--' + r.estado} role="status">${noAr ? (r.pendente ? 'No ar, com mudanças para publicar' : 'No ar') : r.situacao === 'inativa' ? 'Fora do ar' : 'Rascunho'}<i>${ESTADOS[r.estado]}</i></span></div>
      <${BotaoIcone} classe="ed-topo__volta" nome="desfazer" rotulo="Desfazer" disabled=${!r.passado.length} onClick=${() => r.desfazer()}/>
      <${Botao} classe="ed-topo__ver" icone="olho" onClick=${() => setPrevia(true)}>Ver como cliente<//>
      <${Botao} tipo="forte" onClick=${() => setPublicar(true)} disabled=${noAr && !r.pendente}>${noAr ? (r.pendente ? 'Publicar mudanças' : 'Publicado') : 'Publicar'}<//>
      <${Menu} rotulo="Mais opções" itens=${[r.passado.length > 0 && !largo && { nome: 'Desfazer', icone: 'desfazer', fazer: () => r.desfazer() }, noAr && { nome: 'Abrir a página', icone: 'externo', href: '/p/' + r.codigo, fora: true }, noAr && { nome: 'Copiar o link', icone: 'elo', fazer: () => copiar(linkDaPagina(r.codigo)) }, noAr && { nome: 'Números da página', icone: 'numeros', fazer: () => setPedido('numeros') },
        noAr && { nome: 'Tirar do ar', icone: 'olho_fechado', fazer: () => mudarSituacao('desativar', 'inativa', 'Fora do ar. Nada foi apagado.') }, r.situacao === 'inativa' && { nome: 'Colocar no ar', icone: 'olho', fazer: () => mudarSituacao('ativar', 'publicada', 'No ar de novo') },
        { nome: 'Apagar o produto', icone: 'lixeira', perigo: true, fazer: () => setPedido({ titulo: 'Apagar ' + (r.base.nome || 'este produto') + '?', texto: 'O produto sai da sua loja junto com a página, as fotos e os pontos. Isso não tem volta.', botao: 'Apagar', fazer: async () => { await api('DELETE', 'experiencias?produto=' + encodeURIComponent(r.produto)); r.sujo = false; avisar('Produto apagado'); ir(''); } }) }]}/></header>
    <${Abas} rotulo="Partes do produto" abas=${abas} atual=${aba} aoMudar=${(a) => ir('p/' + r.codigo + '/' + a)}/>
    ${r.estado === 'erro' && html`<div class="ed-aviso"><${Aviso} tipo="erro" acoes=${html`<${Botao} p onClick=${() => r.salvar().catch(() => {})}>Tentar agora<//>`}>${r.erro.message} As mudanças estão guardadas nesta tela.<//></div>`}
    <main class=${'ed ed--' + aba + (comPrevia ? ' ed--duas' : '')} role="tabpanel" aria-labelledby=${'aba-' + aba}><div class="ed__conteudo"><${Tela} r=${r}/></div>
      ${comPrevia && html`<aside class="ed__previa"><${Previa} r=${r} aparelho="celular" fixa/></aside>`}</main>
    ${previa && html`<${JanelaPrevia} r=${r} aoFechar=${() => setPrevia(false)}/>`}
    ${publicar && html`<${Publicar} r=${r} aoFechar=${() => setPublicar(false)} aoVer=${() => { setPublicar(false); setPrevia(true); }}/>`}
    ${pedido === 'numeros' ? html`<${Numeros} r=${r} aoFechar=${() => setPedido(null)}/>` : html`<${Confirmar} pedido=${pedido} aoFechar=${() => setPedido(null)}/>`}
    <${Janela} aberta=${r.estado === 'conflito'} aoFechar=${() => {}} classe="janela--p" titulo="Este produto mudou em outro lugar" pe=${html`<${Botao} tipo="forte" onClick=${() => r.recarregar().catch((e) => avisar(e.message, 'erro'))}>Abrir a versão mais nova<//>`}><p>Alguém salvou este produto em outra aba ou aparelho. Para não apagar aquele trabalho, abra a versão mais nova e refaça o que mudou por último aqui.</p><//>`;
}

function JanelaPrevia({ r, aoFechar }) {
  const pc = useTela('(min-width: 900px)'), [ap, setAp] = useState(pc ? 'computador' : 'celular');
  useEffect(() => { const t = (e) => { if (e.key === 'Escape') aoFechar(); }; addEventListener('keydown', t); document.documentElement.classList.add('travada'); return () => { removeEventListener('keydown', t); document.documentElement.classList.remove('travada'); }; }, []);
  return html`<div class="ver" role="dialog" aria-modal="true" aria-label="Prévia da página"><header><strong>Assim o cliente vê</strong>
      ${pc && html`<div class="troca" role="group" aria-label="Aparelho">${[['celular', 'Celular'], ['computador', 'Computador']].map(([k, n]) => html`<button key=${k} type="button" aria-pressed=${String(ap === k)} onClick=${() => setAp(k)}><${Icone} nome=${k === 'celular' ? 'celular' : 'monitor'} tam=${18}/>${n}</button>`)}</div>`}<${BotaoIcone} nome="fechar" rotulo="Fechar a prévia" onClick=${aoFechar}/></header><${Previa} r=${r} aparelho=${pc ? ap : 'cheia'}/></div>`;
}

// ---------------------------------------------------------------------------
// Publicar
// ---------------------------------------------------------------------------
function Publicar({ r, aoFechar, aoVer }) {
  useRascunho(r);
  const [oc, fazer, erro] = useTrabalho(), [feito, setFeito] = useState(false), lista = useMemo(() => conferirPublicacao(r.conteudo, r.base, r.loja), [r.conteudo, r.base]), impede = lista.filter((x) => x.nivel === 'erro'), avisos = lista.filter((x) => x.nivel === 'aviso'), link = linkDaPagina(r.codigo);
  useEffect(() => { if (r.conteudo.pontos.some(emBranco)) r.mudar((d) => { d.conteudo.pontos = d.conteudo.pontos.filter((p) => !emBranco(p)); }); }, []);
  const onde = { fotos: 'Fotos e pontos', info: 'Informações', infos: 'Informações', botoes: 'Botões' }, item = (x) => html`<li key=${x.texto} class=${'falta falta--' + x.nivel}><${Icone} nome=${x.nivel === 'erro' ? 'fechar' : 'alerta'} tam=${18}/><span>${x.texto}</span><button type="button" class="elo" onClick=${() => { aoFechar(); ir('p/' + r.codigo + '/' + (x.onde === 'info' ? 'infos' : x.onde)); }}>${onde[x.onde]}</button></li>`;
  const publicar = () => fazer(async () => {
    await r.salvar(); let og = '';
    try { const f = r.conteudo.fotos[0], form = new FormData(), d = dadosDaPrevia(r); form.append('og', await imagemDoLink({ foto: f, nome: r.base.nome, preco: d.produto.preco > 0 ? brl(d.produto.preco) : '', tema: tema(d) }), 'og.jpg'); og = (await api('POST', `experiencias/${r.codigo}/fotos`, form, { prazo: 90_000 })).url; } catch (e) { console.warn('imagem do link', e); }     // sem ela, o link usa a foto
    const p = await api('POST', `experiencias/${r.codigo}/publicar`, { versao: r.versao, og }); if (og) r.conteudo = { ...r.conteudo, og };
    r.situacao = 'publicada'; r.pendente = false; r.publicadaEm = p.publicadaEm; r.avisarTodos(); setFeito(true);
  });
  if (feito) return html`<${Janela} aberta aoFechar=${aoFechar} titulo="Está no ar" pe=${html`<${Botao} icone="elo" onClick=${() => copiar(link)}>Copiar<//><${Botao} tipo="forte" href=${'https://wa.me/?text=' + encodeURIComponent(r.base.nome + ': ' + link)} target="_blank" rel="noopener">Mandar no WhatsApp<//>`}><p>Qualquer pessoa com o link já consegue ver, sem criar conta.</p><p class="linkao"><a href=${link} target="_blank" rel="noopener">${link.replace(/^https?:\/\//, '')}</a></p><p class="nota">A página também aparece na sua loja, no botão “Explorar” do produto.</p><//>`;
  return html`<${Janela} aberta aoFechar=${aoFechar} titulo=${impede.length ? 'Falta pouco' : r.situacao === 'publicada' ? 'Publicar as mudanças' : 'Publicar a página'} pe=${html`<${Botao} icone="olho" onClick=${aoVer}>Ver antes<//><${Botao} tipo="forte" ocupado=${oc} disabled=${impede.length > 0} onClick=${publicar}>Publicar agora<//>`}>
    ${impede.length > 0 && html`<p>Antes de publicar:</p><ul class="faltas">${impede.map(item)}</ul>`}${avisos.length > 0 && html`<p>${impede.length ? 'E vale conferir:' : 'Dá para publicar assim. Só confira:'}</p><ul class="faltas">${avisos.map(item)}</ul>`}${!lista.length && html`<p>Tudo certo. O cliente vai ver exatamente o que está na prévia.</p>`}
    <${Erro} erro=${erro}/><//>`;
}

function Numeros({ r, aoFechar }) {
  const [n, setN] = useState(null), [erro, setErro] = useState(null); useEffect(() => { api('GET', `experiencias/${r.codigo}/numeros`).then(setN, setErro); }, []);
  const pontos = n ? Object.entries(n.pontos).map(([id, v]) => [r.conteudo.pontos.find((p) => p.id === id), v]).filter(([p]) => p).sort((a, b) => b[1] - a[1]) : [], maior = pontos.length ? pontos[0][1] : 1;
  return html`<${Janela} aberta aoFechar=${aoFechar} titulo="Últimos 30 dias">${erro ? html`<${Erro} erro=${erro}/>` : !n ? html`<${Carregando}/>` : html`<dl class="numeros">${[['Visitas', n.visitas], ['Toques em Comprar', n.comprar], ['Consultas e WhatsApp', n.consultar], ['Compartilhamentos', n.partilhar], ...(r.base.modelo ? [['Abriram o 3D', n.modelo]] : [])].map(([k, v]) => html`<div key=${k}><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
    ${pontos.length > 0 && html`<h3>O que mais abriram</h3><ul class="barras">${pontos.map(([p, v]) => html`<li key=${p.id}><span>${p.titulo}</span><b>${v}</b><i style=${{ width: (v / maior) * 100 + '%' }}></i></li>`)}</ul>`}${!n.visitas && html`<p>Ainda sem visitas. Mande o link para os clientes pelo WhatsApp.</p>`}`}<//>`;
}
