/* =========================================================================
   MenuReal, painel: o 3D do produto
   Só aparece para o cliente quando existe um arquivo 3D de verdade: enviado pela
   loja ou criado pela IA a partir das fotos.
   ========================================================================= */
import { api, avisar, html, useEffect, useRef, useState, useTrabalho } from './nucleo.mjs';
import { Aviso, Botao, Confirmar, Erro, Escolher, Icone } from './pecas.mjs';
import { paraJpeg } from './foto.mjs';
import { prepararModelo } from './modelo3d.mjs';
import { carregarBiblioteca, temWebGL } from '../exp/tresd.mjs';
import { LADOS, medidasCompletas } from '../exp/conteudo.mjs';
import { Numero } from './aba-infos.mjs';

const mb = (n) => (n / 1048576).toFixed(1).replace('.', ',') + ' MB', cm = (m) => LADOS.map((k) => String(m[k]).replace('.', ',')).join(' × ') + ' cm';
const chave = (c) => 'menureal:3d:' + c, lerTarefa = (c) => { try { return JSON.parse(localStorage.getItem(chave(c)) || 'null'); } catch { return null; } }, guardar = (c, v) => { try { if (v) localStorage.setItem(chave(c), JSON.stringify(v)); else localStorage.removeItem(chave(c)); } catch { /* segue sem retomar */ } };

export function Aba3D({ r }) {
  const url = r.base.modelo, c = r.conteudo, [oc, fazer, erro] = useTrabalho(), [passo, setPasso] = useState(''), [arq, setArq] = useState(null), [pedido, setPedido] = useState(null);
  const enviar = (l) => fazer(async () => {
    const m = await prepararModelo(l, setPasso); setPasso('Enviando o 3D');
    const j = await api('POST', 'modelo-arquivo?nome=' + r.codigo, m.glb, { prazo: 240_000 }), novas = !medidasCompletas(c.medidas) && normal(m.medidas);
    r.mudar((d) => { d.base.modelo = j.url; d.conteudo.pontos.forEach((p) => { p.p3 = null; }); if (novas) d.conteudo.medidas = m.medidas; }); setArq(m); avisar('3D pronto');
  });
  const ajustar = () => fazer(async () => { setPasso('Ajustando o tamanho'); const j = await api('POST', 'modelo-3d', { acao: 'reescalar', url: r.base.modelo, dim: r.conteudo.medidas, produto: r.codigo }, { prazo: 120_000 }); r.mudar((d) => { d.base.modelo = j.url; d.conteudo.pontos.forEach((p) => { p.p3 = null; }); }); setArq((a) => a && { ...a, medidas: doServidor(j.medidasCm) || c.medidas }); avisar('Tamanho ajustado'); });
  const difere = arq && medidasCompletas(c.medidas) && LADOS.some((k) => Math.abs(arq.medidas[k] - c.medidas[k]) / c.medidas[k] > 0.05);
  return html`<div class="infos infos--3d"><section><h2>${url ? 'O 3D do produto' : 'Produto em 3D'}</h2>
      ${url ? html`<${Modelo} r=${r} url=${url}/>` : html`<p>Com um arquivo 3D, o cliente gira o produto, aproxima e, em celular compatível, vê no espaço dele pela câmera. Sem arquivo, a página fica só com as fotos.</p>`}
      <div class="linha linha--bts"><${Escolher} aoEscolher=${enviar} aceita=".glb,.gltf,.bin,.png,.jpg,.jpeg,.webp,model/gltf-binary,model/gltf+json" varios icone="enviar" tipo=${url ? '' : 'forte'} ocupado=${oc}>${oc ? passo : url ? 'Trocar o arquivo' : 'Enviar arquivo 3D'}<//>
        ${url && html`<${Botao} tipo="leve" icone="lixeira" onClick=${() => setPedido({ titulo: 'Tirar o 3D?', texto: 'A página volta a mostrar só as fotos. Dá para voltar com o botão Desfazer.', botao: 'Tirar', fazer: async () => { r.mudar((d) => { d.base.modelo = ''; d.conteudo.pontos.forEach((p) => { p.p3 = null; }); }); setArq(null); } })}>Tirar o 3D<//>`}</div>
      <p class="nota">Aceita .glb (um arquivo só) ou .gltf com os arquivos dele, escolhidos juntos.</p><${Erro} erro=${erro}/>
      ${arq && arq.depois < arq.antes * 0.95 && html`<${Aviso} tipo="ok">O arquivo ficou mais leve: de ${mb(arq.antes)} para ${mb(arq.depois)}.<//>`}
      ${arq && !normal(arq.medidas) && html`<${Aviso} titulo="O tamanho do arquivo parece errado">Ele mede ${cm(arq.medidas)}. Deve ter sido feito em outra unidade. Preencha as medidas reais em Informações e toque em “Ajustar”.<//>`}
      ${difere && html`<${Aviso} titulo="As medidas não batem" acoes=${html`<${Botao} p ocupado=${oc} onClick=${ajustar}>Ajustar o 3D às medidas informadas<//><${Botao} p onClick=${() => { r.mudar((d) => { d.conteudo.medidas = { ...arq.medidas }; }); }}>Usar as do arquivo<//>`}>O arquivo mede ${cm(arq.medidas)} e você informou ${cm(c.medidas)}.<//>`}</section>
    ${url && c.pontos.some((p) => p.situacao === 'publicado') && html`<p class="nota">Para mostrar um ponto também no 3D, escolha o ponto na lista e toque no lugar dele no modelo.</p>`}
    <${CriarComIA} r=${r} tem=${Boolean(url)} aoCriar=${(u, medidas) => { r.mudar((d) => { d.base.modelo = u; d.conteudo.pontos.forEach((p) => { p.p3 = null; }); }); setArq(medidas ? { medidas, antes: 0, depois: 0 } : null); avisar('3D pronto'); }}/><${Confirmar} pedido=${pedido} aoFechar=${() => setPedido(null)}/></div>`;
}
const doServidor = (a) => (Array.isArray(a) ? { largura: a[0], altura: a[1], profundidade: a[2] } : null);      // a rota de 3D responde [largura, altura, profundidade]
const normal = (m) => { const x = Math.max(...LADOS.map((k) => m[k])); return x >= 1 && x <= 1500; };

/** O modelo, com os pontos que a loja quiser mostrar nele. */
function Modelo({ r, url }) {
  const caixa = useRef(null), mv = useRef(null), [estado, setEstado] = useState('abrindo'), [marcando, setMarcando] = useState(''), pontos = r.conteudo.pontos.filter((p) => p.situacao === 'publicado' && p.titulo), ref = useRef(''); ref.current = marcando;
  useEffect(() => {
    let vivo = true; setEstado('abrindo'); if (!temWebGL()) { setEstado('sem'); return undefined; }
    carregarBiblioteca().then(() => {
      if (!vivo) return; const m = document.createElement('model-viewer');
      for (const [k, v] of Object.entries({ src: '/' + url, alt: 'Modelo 3D', 'camera-controls': '', 'touch-action': 'pan-y', 'interaction-prompt': 'none', 'environment-image': '/assets/estudio.hdr', 'tone-mapping': 'neutral', 'shadow-intensity': '1', 'camera-orbit': '28deg 74deg 108%' })) m.setAttribute(k, v);
      m.addEventListener('load', () => vivo && setEstado('pronto')); m.addEventListener('error', () => vivo && setEstado('erro'));
      m.addEventListener('click', (e) => { const id = ref.current; if (!id) return; const p = m.positionAndNormalFromPoint(e.clientX, e.clientY); if (!p) { avisar('Toque em cima do produto.', 'erro'); return; } r.mudar((d) => { const q = d.conteudo.pontos.find((x) => x.id === id); if (q) q.p3 = { p: [p.position.x, p.position.y, p.position.z], n: [p.normal.x, p.normal.y, p.normal.z] }; }); setMarcando(''); });
      caixa.current.replaceChildren(m); mv.current = m;
    }, () => vivo && setEstado('erro'));
    return () => { vivo = false; mv.current = null; };
  }, [url]);
  useEffect(() => { const m = mv.current; if (!m || estado !== 'pronto') return; m.querySelectorAll('[slot^=hotspot]').forEach((x) => x.remove()); pontos.forEach((p, i) => { if (!p.p3) return; const b = document.createElement('i'); b.className = 'bola bola--3d'; b.slot = 'hotspot-' + p.id; b.dataset.position = p.p3.p.join(' '); b.dataset.normal = p.p3.n.join(' '); b.textContent = i + 1; m.append(b); }); }, [estado, r.conteudo.pontos]);
  return html`<div class=${'modelo' + (marcando ? ' modelo--marca' : '')}><div class="modelo__cx" ref=${caixa}></div>${estado === 'abrindo' && html`<p class="modelo__e"><i class="gira"></i>Abrindo o 3D</p>`}${estado === 'erro' && html`<p class="modelo__e">O 3D não abriu. Confira a internet ou envie o arquivo de novo.</p>`}${estado === 'sem' && html`<p class="modelo__e">Este aparelho não mostra 3D, mas o arquivo está guardado.</p>`}</div>
    ${estado === 'pronto' && pontos.length > 0 && html`<ul class="pts pts--3d">${pontos.map((p, i) => html`<li key=${p.id}><button type="button" class="pts__b" aria-pressed=${String(marcando === p.id)} onClick=${() => setMarcando(marcando === p.id ? '' : p.id)}><i class="bola bola--publicado">${i + 1}</i><span><strong>${p.titulo}</strong><small>${marcando === p.id ? 'Agora toque no lugar dele no 3D' : p.p3 ? 'Também aparece no 3D' : 'Só na foto'}</small></span></button>${p.p3 && html`<${Botao} p tipo="leve" onClick=${() => r.mudar((d) => { d.conteudo.pontos.find((x) => x.id === p.id).p3 = null; })}>Tirar<//>`}</li>`)}</ul>`}`;
}

// ---------------------------------------------------------------------------
// Criar o 3D a partir das fotos (provedor configurado no servidor)
// ---------------------------------------------------------------------------
function CriarComIA({ r, tem, aoCriar }) {
  const [info, setInfo] = useState(null), [uso, setUso] = useState(null), [marc, setMarc] = useState(() => r.conteudo.fotos.slice(0, 4).map((f) => f.id)), [t, setT] = useState(() => lerTarefa(r.codigo)), [pct, setPct] = useState(0), [oc, fazer, erro, setErro] = useTrabalho(), c = r.conteudo, vivo = useRef(true);
  useEffect(() => { api('GET', 'modelo-3d?metodos=1', undefined, { publico: true }).then((x) => vivo.current && setInfo(x), () => {}); api('GET', 'modelo-3d?uso=1').then((x) => vivo.current && setUso(x), () => {}); return () => { vivo.current = false; }; }, []);
  useEffect(() => {
    if (!t) return undefined; let id, falhas = 0;
    const ver = async () => {
      try { const j = await api('GET', `modelo-3d?tarefa=${encodeURIComponent(t.tarefa)}&produto=${r.codigo}&largura=${t.dim.largura}&profundidade=${t.dim.profundidade}&altura=${t.dim.altura}`, undefined, { prazo: 90_000 }); falhas = 0; if (!vivo.current) return;
        if (j.status === 'SUCCEEDED') { guardar(r.codigo, null); setT(null); aoCriar(j.url, doServidor(j.medidasCm)); return; } if (j.status === 'FAILED') { guardar(r.codigo, null); setT(null); setErro(new Error(j.erro || 'A criação falhou. Tente com outras fotos.')); return; } setPct(j.progresso || 0);
      } catch (e) { if (++falhas > 5) { if (vivo.current) { setErro(e); setT(null); } return; } }
      id = setTimeout(ver, 6000);
    };
    ver(); return () => clearTimeout(id);
  }, [t && t.tarefa]);
  if (!info || (!info.configurado && !t)) return info ? html`<section><h2>Criar com IA</h2><p class="nota">Criar o 3D a partir das fotos ainda não está ligado neste site. O envio de arquivo funciona normalmente.</p></section>` : null;
  const acabou = uso && uso.usados >= uso.limite, falta = !medidasCompletas(c.medidas), criar = () => fazer(async () => {
    const fotos = c.fotos.filter((f) => marc.includes(f.id)).slice(0, 4), imagens = []; for (const f of fotos) imagens.push(await paraJpeg(f));
    const j = await api('POST', 'modelo-3d', { imagens, metodo: imagens.length === 1 ? 'foto_unica' : 'varias_fotos', produto: r.produto, nome: r.base.nome, qualidade: 'alta' }, { prazo: 120_000 }), v = { tarefa: j.tarefa, dim: { ...c.medidas } }; guardar(r.codigo, v); setPct(0); setT(v); setUso((u) => u && { ...u, usados: u.usados + 1 });
  });
  return html`<section><h2>${tem ? 'Refazer com IA' : 'Criar com IA a partir das fotos'}</h2>${t ? html`<div class="fazendo" role="status"><p><i class="gira"></i>Criando o 3D, ${Math.round(pct)}%</p><progress max="100" value=${pct}></progress><p class="nota">Leva de 2 a 5 minutos. Pode sair desta tela: o acompanhamento continua quando você voltar.</p></div>` : html`
      <p>A IA estima as partes que as fotos não mostram. Fotos do mesmo produto, de lados diferentes e com fundo liso, dão um resultado mais fiel.</p>
      ${c.fotos.length ? html`<div class="escolhe" role="group" aria-label="Fotos para usar, até 4">${c.fotos.map((f, i) => { const on = marc.includes(f.id); return html`<button key=${f.id} type="button" aria-pressed=${String(on)} aria-label=${'Foto ' + (i + 1)} onClick=${() => setMarc(on ? marc.filter((x) => x !== f.id) : [...marc, f.id].slice(-4))}><img src=${'/' + f.p} alt=""/>${on && html`<${Icone} nome="certo" tam=${16}/>`}</button>`; })}</div>` : html`<p class="nota">Envie as fotos primeiro, na aba Fotos e pontos.</p>`}
      ${c.fotos.length > 0 && html`<p class="campo__rot">Tamanho real do produto</p><div class="linha linha--3">${LADOS.map((k) => html`<${Numero} key=${k} rotulo=${k.charAt(0).toUpperCase() + k.slice(1)} sufixo="cm" valor=${c.medidas[k]} aoMudar=${(v) => r.mudar((d) => { d.conteudo.medidas[k] = v; }, 'med' + k)}/>`)}</div>`}
      <${Botao} icone="cubo" ocupado=${oc} disabled=${!marc.length || falta || acabou} onClick=${criar}>${oc ? 'Enviando as fotos' : 'Criar o 3D'}<//>
      <p class="nota">${falta && c.fotos.length ? 'Preencha as três medidas para o 3D sair no tamanho certo. ' : ''}${uso ? (acabou ? 'Você já usou as ' + uso.limite + ' criações ' + (uso.porMes ? 'deste mês.' : 'do teste grátis.') : `Usadas ${uso.usados} de ${uso.limite} criações ${uso.porMes ? 'deste mês' : 'do teste grátis'}.`) : ''}</p>`}<${Erro} erro=${erro}/></section>`;
}
