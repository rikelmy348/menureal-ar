/* =========================================================================
   MenuReal, painel: fotos e pontos
   Tocar na foto cria um ponto; arrastar muda de lugar. As sugestões da IA são
   pontos com borda tracejada: só vão para o cliente depois de aceitas.
   ========================================================================= */
import { api, avisar, html, useEffect, useRef, useState, useTrabalho } from './nucleo.mjs';
import { Aviso, Botao, BotaoIcone, Campo, Confirmar, Erro, Escolher, Icone, Interruptor, Menu, Pares } from './pecas.mjs';
import { aceitarTudo, emBranco, pontosSugeridos } from './rascunho.mjs';
import { prepararFoto, recortar } from './foto.mjs';
import { enviarFoto } from './novo.mjs';
import { CATEGORIAS, LIMITES, novoId } from '../exp/conteudo.mjs';

const prende = (v) => Math.min(1, Math.max(0, v)), plural = (n, um, mais) => n + ' ' + (n === 1 ? um : mais);

export function AbaFotos({ r }) {
  const c = r.conteudo, [qual, setQual] = useState(c.fotos[0] ? c.fotos[0].id : ''), [sel, setSel] = useState(''), [enviando, setEnviando] = useState(0), [falhas, setFalhas] = useState([]), [lendo, setLendo] = useState(false), [erroIA, setErroIA] = useState(null), [pedido, setPedido] = useState(null);
  const f = c.fotos.find((x) => x.id === qual) || c.fotos[0], ponto = c.pontos.find((p) => p.id === sel), vivo = useRef(true), lado = useRef(null);
  useEffect(() => () => { vivo.current = false; }, []);
  useEffect(() => { if (r.novidade) { r.novidade = false; if (pontosSugeridos(r.conteudo)) avisar('A IA terminou de ler as fotos'); } }, []);
  let n = 0; const numero = new Map(); for (const p of c.pontos) if (p.situacao === 'publicado') numero.set(p.id, ++n);

  const limpar = (id) => { const p = r.conteudo.pontos.find((x) => x.id === id); if (p && emBranco(p)) r.mudar((d) => { d.conteudo.pontos = d.conteudo.pontos.filter((x) => x.id !== id); }); }, aberto = useRef(''); aberto.current = sel;
  useEffect(() => () => { if (aberto.current) limpar(aberto.current); }, []);
  const escolher = (id) => { if (sel && sel !== id) limpar(sel); setSel(id); if (id) { const p = r.conteudo.pontos.find((x) => x.id === id); if (p) setQual(p.foto); } };
  const criar = (x, y) => {
    if (c.pontos.length >= LIMITES.pontos) return avisar('Cada produto tem até ' + LIMITES.pontos + ' pontos.', 'erro');
    if (sel) limpar(sel);
    const id = novoId(), k = 0.2; r.mudar((d) => { const l = d.conteudo.pontos, depois = l.map((p) => p.foto).lastIndexOf(f.id) + 1; l.splice(depois || l.length, 0, { id, foto: f.id, x, y, area: [k, Math.min(1, (k * f.l) / f.a)], titulo: '', texto: '', categoria: 'detalhe', dados: [], imagem: null, situacao: 'publicado', origem: 'pessoa', p3: null }); });
    setSel(id); return undefined;
  };
  const mover = (id, x, y) => r.mudar((d) => { const p = d.conteudo.pontos.find((q) => q.id === id); p.x = Math.round(x * 1e4) / 1e4; p.y = Math.round(y * 1e4) / 1e4; }, 'mover' + id);

  async function juntar(arqs) {
    const cabe = LIMITES.fotos - r.conteudo.fotos.length, ruins = arqs.length > cabe ? ['Cada produto tem até ' + LIMITES.fotos + ' fotos.'] : []; setFalhas([]);
    const l = arqs.slice(0, cabe); setEnviando(l.length);
    for (const a of l) {
      try { const nova = await enviarFoto(r.codigo, await prepararFoto(a)); r.mudar((d) => { d.conteudo.fotos.push(nova); }); if (vivo.current) setQual(nova.id); } catch (e) { ruins.push(e.message); }
      if (vivo.current) setEnviando((x) => x - 1);
    }
    if (vivo.current) setFalhas(ruins);
  }
  const daVitrine = async () => { setEnviando(r.fotosDaVitrine.length); const l = []; for (const u of r.fotosDaVitrine) { try { const b = await (await fetch('/' + u)).blob(); l.push(new File([b], u.split('/').pop(), { type: b.type })); } catch { /* foto que não existe mais */ } } await juntar(l); };
  async function ler() {
    setLendo(true); setErroIA(null);
    try {
      await r.salvar(); const semPonto = r.conteudo.fotos.filter((x) => !r.conteudo.pontos.some((p) => p.foto === x.id)), alvo = (semPonto.length ? semPonto : r.conteudo.fotos).slice(0, 4).map((x) => x.id);
      const d = await api('POST', `experiencias/${r.codigo}/analisar`, { fotos: alvo }, { prazo: 200_000 }), antes = pontosSugeridos(r.conteudo); r.trazer(d.leitura); r.ia = d.ia; r.avisarTodos();
      const novos = pontosSugeridos(r.conteudo) - antes; avisar(novos ? 'A IA sugeriu ' + plural(novos, 'ponto', 'pontos') : 'A IA não achou pontos novos'); const p = r.conteudo.pontos.find((x) => x.situacao === 'sugestao'); if (p && vivo.current) setQual(p.foto);
    } catch (e) { if (vivo.current) setErroIA(e); }
    if (vivo.current) setLendo(false);
  }
  const mexerFoto = (fn) => r.mudar((d) => fn(d.conteudo.fotos, d.conteudo)), i = f ? c.fotos.indexOf(f) : -1;
  const apagarFoto = () => { const k = c.pontos.filter((p) => p.foto === f.id).length, fazer = async () => { setSel(''); mexerFoto((l, d) => { l.splice(l.findIndex((x) => x.id === f.id), 1); d.pontos = d.pontos.filter((p) => p.foto !== f.id); }); setQual((c.fotos[i + 1] || c.fotos[i - 1] || {}).id || ''); }; if (k) setPedido({ titulo: 'Apagar esta foto?', texto: plural(k, 'ponto sai', 'pontos saem') + ' junto com ela. Dá para voltar com o botão Desfazer.', botao: 'Apagar', fazer }); else fazer(); };
  const mandar = (n_) => mexerFoto((l) => { const [x] = l.splice(i, 1); l.splice(n_, 0, x); });

  if (!f) return html`<section class="semfoto"><div class="soltar" onDragOver=${(e) => e.preventDefault()} onDrop=${(e) => { e.preventDefault(); juntar([...e.dataTransfer.files]); }}><p class="soltar__t">${enviando ? 'Enviando' : 'Comece pela foto'}</p><p>Fundo liso e luz boa deixam a página mais bonita. A primeira foto vira a capa.</p><div class="soltar__bts"><${Escolher} aoEscolher=${juntar} aceita="image/*" varios tipo="forte" icone="fotos" ocupado=${enviando > 0}>Escolher fotos<//>${r.fotosDaVitrine.length > 0 && html`<${Botao} onClick=${daVitrine} disabled=${enviando > 0}>Usar as fotos da loja (${r.fotosDaVitrine.length})<//>`}</div></div>${falhas.map((x) => html`<${Aviso} key=${x} tipo="erro">${x}<//>`)}</section>`;
  const desta = c.pontos.filter((p) => p.foto === f.id), sug = pontosSugeridos(c), usa = r.ia || {};
  return html`<div class="fotos">${sug > 0 && !ponto && html`<div class="fotos__aviso"><${Aviso} tipo="ia" titulo=${'Confira ' + plural(sug, 'sugestão', 'sugestões') + ' da IA'} acoes=${html`<${Botao} p tipo="forte" onClick=${() => escolher(c.pontos.find((p) => p.situacao === 'sugestao').id)}>Conferir uma a uma<//><${Botao} p onClick=${() => { r.mudar(aceitarTudo); avisar('Sugestões aceitas'); }}>Aceitar todas<//><${Botao} p tipo="leve" onClick=${() => { r.mudar((d) => { d.conteudo.pontos = d.conteudo.pontos.filter((p) => p.situacao !== 'sugestao'); }); avisar('Sugestões descartadas'); }}>Descartar<//>`}>O cliente só vê o que você aceitar.<//></div>`}
    <section class="fotos__palco" aria-label="Foto">
      <div class="tira"><ul>${c.fotos.map((x, k) => html`<li key=${x.id}><button type="button" aria-pressed=${String(x === f)} aria-label=${'Foto ' + (k + 1) + (x.legenda ? ', ' + x.legenda : '')} onClick=${() => { escolher(''); setQual(x.id); }}><img src=${'/' + x.p} alt="" style=${{ background: x.cor }}/>${k === 0 && html`<span>Capa</span>`}</button></li>`)}${Array.from({ length: enviando }, (_, k) => html`<li key=${'e' + k} class="tira__vai"><i class="gira"></i></li>`)}
        ${c.fotos.length < LIMITES.fotos && html`<li><${Escolher} aoEscolher=${juntar} aceita="image/*" varios icone="mais" classe="tira__mais" aria-label="Adicionar fotos"/></li>`}</ul>
        <${Menu} rotulo="Opções desta foto" itens=${[i > 0 && { nome: 'Usar como capa', icone: 'estrela', fazer: () => mandar(0) }, i > 0 && { nome: 'Mover para a esquerda', icone: 'esquerda', fazer: () => mandar(i - 1) }, i < c.fotos.length - 1 && { nome: 'Mover para a direita', icone: 'direita', fazer: () => mandar(i + 1) }, { nome: 'Apagar a foto', icone: 'lixeira', perigo: true, fazer: apagarFoto }]}/></div>
      ${falhas.map((x) => html`<${Aviso} key=${x} tipo="erro">${x}<//>`)}
      <${Tela} f=${f} pontos=${desta} numero=${numero} sel=${sel} aoEscolher=${(id) => { escolher(id); if (id && lado.current && matchMedia('(max-width: 899px)').matches) requestAnimationFrame(() => lado.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); }} aoCriar=${criar} aoMover=${mover}/>
      <div class=${'legenda' + (ponto ? ' legenda--some' : '')}><label for="legenda">Legenda</label><input id="legenda" maxlength="60" placeholder=${i ? 'Ex.: De lado' : 'Ex.: De frente'} value=${f.legenda} onInput=${(e) => { const v = e.target.value; r.mudar((d) => { d.conteudo.fotos.find((x) => x.id === f.id).legenda = v; }, 'leg' + f.id); }}/></div></section>
    <section class="fotos__lado" ref=${lado} aria-label="Pontos">${ponto ? html`<${Formulario} key=${ponto.id} r=${r} p=${ponto} f=${c.fotos.find((x) => x.id === ponto.foto)} n=${numero.get(ponto.id)} aoFechar=${() => escolher('')} aoIr=${escolher}/>` : html`
      ${c.sugestoes.avisos.map((a, k) => html`<${Aviso} key=${a} acoes=${html`<${Botao} p tipo="leve" onClick=${() => r.mudar((d) => { d.conteudo.sugestoes.avisos.splice(k, 1); })}>Entendi<//>`}>${a}<//>`)}
      <h2>Pontos desta foto</h2>${desta.length ? html`<ul class="pts">${desta.map((p, k) => html`<li key=${p.id}><button type="button" class="pts__b" onClick=${() => escolher(p.id)}><${Bolinha} p=${p} n=${numero.get(p.id)}/><span><strong>${p.titulo || 'Sem título'}</strong><small>${p.situacao === 'sugestao' ? 'Sugestão da IA' : p.situacao === 'oculto' ? 'Escondido do cliente' : CATEGORIAS[p.categoria]}</small></span></button>
        <${Menu} rotulo=${'Opções de ' + (p.titulo || 'ponto')} itens=${[k > 0 && { nome: 'Mostrar antes', icone: 'subir', fazer: () => r.mudar((d) => trocar(d.conteudo.pontos, p.id, desta[k - 1].id)) }, k < desta.length - 1 && { nome: 'Mostrar depois', icone: 'descer', fazer: () => r.mudar((d) => trocar(d.conteudo.pontos, p.id, desta[k + 1].id)) }, { nome: 'Apagar', icone: 'lixeira', perigo: true, fazer: () => r.mudar((d) => { d.conteudo.pontos = d.conteudo.pontos.filter((x) => x.id !== p.id); }) }]}/></li>`)}</ul>` : html`<p class="nada">Toque na foto, em cima da parte que você quer explicar.</p>`}
      <div class="ia"><${Botao} icone="ia" tipo=${c.pontos.length ? '' : 'forte'} ocupado=${lendo} disabled=${usa.situacao !== 'ligada' || usa.usados >= usa.limite} onClick=${ler}>${lendo ? html`<${Contando}/>` : c.pontos.length ? 'Pedir mais sugestões à IA' : 'Ler as fotos com IA'}<//>
        <p class="nota">${usa.situacao === 'desligada' ? 'A IA que lê as fotos ainda não está ligada.' : usa.situacao === 'fora' ? 'A IA que lê as fotos está fora do ar agora.' : `Usadas ${usa.usados} de ${usa.limite} leituras ${usa.porMes ? 'deste mês' : 'do teste grátis'}.`}</p><${Erro} erro=${erroIA}/></div>`}</section>
    <${Confirmar} pedido=${pedido} aoFechar=${() => setPedido(null)}/></div>`;
}
function trocar(l, a, b) { const i = l.findIndex((p) => p.id === a), j = l.findIndex((p) => p.id === b); [l[i], l[j]] = [l[j], l[i]]; }
function Contando() { const [s, set] = useState(0); useEffect(() => { const t = setInterval(() => set((x) => x + 1), 1000); return () => clearInterval(t); }, []); return html`Lendo as fotos${s > 3 ? ', ' + s + ' s' : ''}`; }
const Bolinha = ({ p, n }) => html`<i class=${'bola bola--' + p.situacao}>${p.situacao === 'publicado' ? n : html`<${Icone} nome=${p.situacao === 'sugestao' ? 'ia' : 'olho_fechado'} tam=${15}/>`}</i>`;

// ---------------------------------------------------------------------------
// A foto com os pontos
// ---------------------------------------------------------------------------
function Tela({ f, pontos, numero, sel, aoEscolher, aoCriar, aoMover }) {
  const ref = useRef(null), [arr, setArr] = useState(null), limpa = useRef(null), marcado = pontos.find((p) => p.id === sel);
  useEffect(() => () => limpa.current && limpa.current.abort(), []);
  const pos = (e) => { const q = ref.current.getBoundingClientRect(); return [(e.clientX - q.left) / q.width, (e.clientY - q.top) / q.height, q]; };
  const baixar = (e) => {
    if (e.button || limpa.current) return;
    const alvo = e.target.closest('[data-id]'), id = alvo ? alvo.dataset.id : '', p = pontos.find((x) => x.id === id), [x0, y0] = pos(e), dx = p ? x0 - p.x : 0, dy = p ? y0 - p.y : 0, ini = [e.clientX, e.clientY, e.timeStamp], toque = e.pointerType !== 'mouse';
    let ult = null; const fim = limpa.current = new AbortController(), o = { signal: fim.signal }, acabou = () => { fim.abort(); limpa.current = null; setArr(null); };
    addEventListener('pointermove', (m) => { if (m.pointerId !== e.pointerId || !p) return; if (!ult && Math.hypot(m.clientX - ini[0], m.clientY - ini[1]) < (toque ? 7 : 4)) return; m.preventDefault(); const [x, y, q] = pos(m); ult = { id, x: prende(x - dx), y: prende(y - dy) }; setArr({ ...ult, toque, l: q.width, a: q.height, cx: m.clientX, cy: m.clientY }); }, o);
    addEventListener('pointerup', (u) => { if (u.pointerId !== e.pointerId) return; const andou = Math.hypot(u.clientX - ini[0], u.clientY - ini[1]) > 9; acabou(); if (ult) { aoMover(id, ult.x, ult.y); aoEscolher(id); } else if (id) aoEscolher(id); else if (!andou && u.timeStamp - ini[2] < 700) aoCriar(prende(x0), prende(y0)); }, o);
    addEventListener('pointercancel', (u) => { if (u.pointerId === e.pointerId) acabou(); }, o);
  };
  const teclas = (e, p) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); const k = e.shiftKey ? 0.02 : 0.004; aoMover(p.id, prende(p.x + d[0] * k), prende(p.y + d[1] * k * f.l / f.a)); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); aoEscolher(p.id); } };
  const onde = (p) => (arr && arr.id === p.id ? arr : p), z = 2.6;
  return html`<div class="tela-caixa" style=${{ '--r': f.l / f.a, background: f.lisa ? f.cor : undefined }}><div ref=${ref} class=${'tela' + (arr ? ' tela--arrasta' : '')} onPointerDown=${baixar} style=${{ aspectRatio: f.l + ' / ' + f.a }}>
      <img src=${'/' + f.m} srcset=${`/${f.m} 1080w, /${f.g} ${f.l}w`} sizes="(min-width: 900px) 60vw, 100vw" alt=${f.legenda || 'Foto do produto'} draggable=${false}/>
      ${marcado && marcado.area && !arr && html`<i class="tela__area" style=${{ left: (marcado.x - marcado.area[0] / 2) * 100 + '%', top: (marcado.y - marcado.area[1] / 2) * 100 + '%', width: marcado.area[0] * 100 + '%', height: marcado.area[1] * 100 + '%' }}></i>`}
      ${pontos.map((p) => { const o = onde(p); return html`<button key=${p.id} type="button" data-id=${p.id} class=${'pino' + (p.id === sel ? ' pino--sel' : '')} style=${{ left: o.x * 100 + '%', top: o.y * 100 + '%' }} aria-label=${(p.titulo || 'Ponto sem título') + '. Use as setas para mover.'} onKeyDown=${(e) => teclas(e, p)}><${Bolinha} p=${p} n=${numero.get(p.id)}/></button>`; })}
    </div>${arr && arr.toque && html`<div class="lupa" aria-hidden="true" style=${{ left: Math.min(innerWidth - 74, Math.max(74, arr.cx)) + 'px', top: (arr.cy > 190 ? arr.cy - 108 : arr.cy + 108) + 'px', backgroundImage: `url("/${f.g}")`, backgroundSize: `${arr.l * z}px ${arr.a * z}px`, backgroundPosition: `${66 - arr.x * arr.l * z}px ${66 - arr.y * arr.a * z}px` }}></div>`}</div>`;
}

// ---------------------------------------------------------------------------
// Um ponto
// ---------------------------------------------------------------------------
function Formulario({ r, p, f, n, aoFechar, aoIr }) {
  const [oc, fazer, erro] = useTrabalho(), [sobe, fazerFoto, erroFoto] = useTrabalho(), ref = useRef(null), pontos = r.conteudo.pontos, k = pontos.indexOf(p), sug = p.situacao === 'sugestao', ia = r.ia || {};
  useEffect(() => { if (!p.titulo && ref.current) { const i = ref.current.querySelector('input'); if (i) i.focus({ preventScroll: matchMedia('(min-width: 900px)').matches }); } }, []);
  const por = (campo, v) => r.mudar((d) => { d.conteudo.pontos.find((x) => x.id === p.id)[campo] = v; }, campo + p.id), dig = (campo) => (e) => por(campo, e.target.value);
  const proxima = () => pontos.find((x, i) => i > k && x.situacao === 'sugestao') || pontos.find((x) => x.situacao === 'sugestao' && x !== p);
  const aceitar = () => { const s = proxima(); por('situacao', 'publicado'); if (s) aoIr(s.id); else { avisar('Todas as sugestões foram conferidas'); aoFechar(); } }, tirar = () => { const s = sug && proxima(); r.mudar((d) => { d.conteudo.pontos = d.conteudo.pontos.filter((x) => x.id !== p.id); }); if (s) aoIr(s.id); else aoFechar(); };
  const escrever = () => fazer(async () => {
    await r.salvar(); const form = new FormData(); form.append('foto', p.foto); form.append('titulo', p.titulo); form.append('anotacao', p.texto); form.append('recorte', await recortar(f, p.x, p.y, p.area), 'recorte.jpg');
    const d = await api('POST', `experiencias/${r.codigo}/descrever`, form, { prazo: 100_000 }); if (!d.visivel) throw new Error('A IA não viu nenhuma parte do produto neste lugar. Mova o ponto e tente de novo.');
    r.mudar((x) => { const q = x.conteudo.pontos.find((y) => y.id === p.id); if (!q) return; if (!q.titulo) q.titulo = d.titulo; q.texto = d.texto; if (q.categoria === 'detalhe') q.categoria = d.categoria; });
  });
  const foto = (l) => fazerFoto(async () => { const nova = await enviarFoto(r.codigo, await prepararFoto(l[0])); r.mudar((d) => { const q = d.conteudo.pontos.find((x) => x.id === p.id); if (q) q.imagem = nova; }); });
  const perto = p.area ? Math.round((0.55 - Math.min(0.55, Math.max(p.area[0], (p.area[1] * f.a) / f.l))) * 100) : 38;
  return html`<div class="ponto" ref=${ref}><div class="ponto__topo"><button type="button" class="voltar" onClick=${aoFechar}><${Icone} nome="voltar" tam=${18}/>Pontos</button><span>${sug ? 'Sugestão da IA' : p.situacao === 'oculto' ? 'Escondido' : 'Ponto ' + n}</span><${BotaoIcone} nome="esquerda" rotulo="Ponto anterior" disabled=${k <= 0} onClick=${() => aoIr(pontos[k - 1].id)}/><${BotaoIcone} nome="direita" rotulo="Próximo ponto" disabled=${k >= pontos.length - 1} onClick=${() => aoIr(pontos[k + 1].id)}/></div>
    ${sug && html`<div class="ponto__sug"><p>Está certo? Você pode mudar o texto e arrastar o ponto antes de aceitar.</p><div><${Botao} tipo="forte" icone="certo" onClick=${aceitar} disabled=${!p.titulo}>Aceitar<//><${Botao} onClick=${tirar}>Descartar<//></div></div>`}
    <${Campo} rotulo="Título" maxlength="60" placeholder="Ex.: Costura reforçada" value=${p.titulo} onInput=${dig('titulo')} autocomplete="off"/>
    <${Campo} rotulo="Explicação" linhas=${3} maxlength="500" placeholder="O que é esta parte e por que ela importa" value=${p.texto} onInput=${dig('texto')} contar=${p.texto.length > 380 ? 500 : 0} extra=${ia.situacao === 'ligada' && html`<${Botao} p tipo="leve" icone="ia" ocupado=${oc} onClick=${escrever}>${oc ? 'Escrevendo' : p.texto ? 'Melhorar com IA' : 'Escrever com IA'}<//>`}/><${Erro} erro=${erro}/>
    <${Campo} rotulo="Tipo" opcoes=${CATEGORIAS} value=${p.categoria} onChange=${dig('categoria')}/>
    <fieldset><legend>Dados técnicos</legend><${Pares} lista=${p.dados} aoMudar=${(l, ch) => r.mudar((d) => { d.conteudo.pontos.find((x) => x.id === p.id).dados = l; }, ch && ch + p.id)} max=${LIMITES.dados} exemplos=${['Ex.: Espessura', 'Ex.: 18 mm']} limites=${[40, 80]} botao="Adicionar dado"/></fieldset>
    <fieldset><legend>Foto de detalhe</legend>${p.imagem ? html`<div class="detalhe"><img src=${'/' + p.imagem.p} alt=""/><${Botao} p icone="lixeira" onClick=${() => por('imagem', null)}>Tirar<//></div>` : html`<${Escolher} aoEscolher=${foto} aceita="image/*" p icone="camera" ocupado=${sobe}>${sobe ? 'Enviando' : 'Adicionar foto'}<//>`}<${Erro} erro=${erroFoto}/></fieldset>
    <div class="campo"><div class="campo__rot"><label for="perto">Quanto a câmera chega perto</label></div><input id="perto" type="range" min="0" max="50" value=${perto} onInput=${(e) => { const w = 0.55 - Number(e.target.value) / 100; r.mudar((d) => { d.conteudo.pontos.find((x) => x.id === p.id).area = [w, Math.min(1, (w * f.l) / f.a)].map((v) => Math.round(v * 1e4) / 1e4); }, 'perto' + p.id); }}/></div>
    ${!sug && html`<${Interruptor} rotulo="Mostrar para o cliente" ligado=${p.situacao === 'publicado'} aoMudar=${(v) => por('situacao', v ? 'publicado' : 'oculto')}/><p class="ponto__pe"><${Botao} tipo="forte" onClick=${aoFechar}>Pronto<//><${Botao} tipo="leve" classe="bt--vermelho" icone="lixeira" onClick=${tirar}>Apagar<//></p>`}</div>`;
}
