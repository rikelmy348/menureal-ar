/* MenuReal, painel: criar um produto. Foto, nome e, se quiser, o que a loja já sabe. */
import { api, html, ir, lerPreco, useEffect, useRef, useState, useTrabalho } from './nucleo.mjs';
import { Aviso, Botao, BotaoIcone, Campo, Erro, Escolher, Icone } from './pecas.mjs';
import { prepararFoto } from './foto.mjs';
import { LIMITES } from '../exp/conteudo.mjs';
import { Topo } from './lista.mjs';

export async function enviarFoto(codigo, pronta) {
  const f = new FormData(); for (const k of ['g', 'm', 'p']) f.append(k, pronta.partes[k], k);
  return { ...(await api('POST', `experiencias/${codigo}/fotos`, f, { prazo: 120_000 })), ...pronta.dados, legenda: '' };
}

export function Novo() {
  const [fotos, setFotos] = useState([]), [v, setV] = useState({ nome: '', preco: '', saber: '' }), [d, setD] = useState(null), [avisos, setAvisos] = useState([]), [oc, fazer, erro, setErro] = useTrabalho(), [passo, setPasso] = useState(null), [sobre, setSobre] = useState(false), nome = useRef(null);
  useEffect(() => { document.title = 'Novo produto | MenuReal'; api('GET', 'experiencias').then(setD, setErro); }, []);
  const ligada = d && d.ia.situacao === 'ligada' && d.ia.usados < d.ia.limite, por = (k) => (e) => { setV((x) => ({ ...x, [k]: e.target.value })); setErro(null); };
  const juntar = async (arqs) => {
    const cabe = LIMITES.fotos - fotos.length, falhas = arqs.length > cabe ? ['Cada produto tem até ' + LIMITES.fotos + ' fotos. Usei as primeiras.'] : []; setAvisos([]);
    for (const a of arqs.slice(0, cabe)) {
      const id = Math.random().toString(36).slice(2); setFotos((l) => [...l, { id }]);
      try { const p = await prepararFoto(a); setFotos((l) => l.map((x) => (x.id === id ? { id, ...p } : x))); } catch (e) { falhas.push(e.message); setFotos((l) => l.filter((x) => x.id !== id)); }
    }
    setAvisos(falhas); if (nome.current && matchMedia('(pointer: fine)').matches) nome.current.querySelector('input').focus();
  };
  const largar = (e) => { e.preventDefault(); setSobre(false); const l = [...e.dataTransfer.files]; if (l.length) juntar(l); };
  const criar = (comIA) => fazer(async () => {
    if (!v.nome.trim()) { const e = new Error('Escreva o nome do produto.'); e.campo = 'nome'; nome.current.querySelector('input').focus(); throw e; }
    try {
      setPasso({ t: 'Criando o produto' });
      const c = await api('POST', 'experiencias', { novo: { nome: v.nome, preco: lerPreco(v.preco), descricao: comIA ? '' : v.saber } }), prontas = [];
      for (const [i, f] of fotos.entries()) { setPasso({ t: fotos.length > 1 ? `Enviando a foto ${i + 1} de ${fotos.length}` : 'Enviando a foto' }); prontas.push(await enviarFoto(c.codigo, f)); }
      if (prontas.length) await api('PUT', 'experiencias/' + c.codigo, { versao: c.versao, base: c.base, conteudo: { ...c.conteudo, fotos: prontas } });
      if (comIA && prontas.length) {
        setPasso({ t: 'Lendo as fotos', ia: true, codigo: c.codigo });
        try { await api('POST', `experiencias/${c.codigo}/analisar`, { pistas: v.saber }, { prazo: 200_000 }); } catch (e) { setPasso({ falhou: e.message, codigo: c.codigo }); return; }
      }
      ir('p/' + c.codigo + '/fotos');
    } catch (e) { setPasso(null); throw e; }
  });
  if (passo) return html`<${Topo} loja=${d && d.loja}/><${Espera} passo=${passo} foto=${fotos[0]}/>`;
  const preparando = fotos.some((f) => !f.partes);
  return html`<${Topo} loja=${d && d.loja}/><main class="novo"><a class="voltar" href="#/"><${Icone} nome="voltar" tam=${18}/>Produtos</a><h1>Novo produto</h1>
    <form onSubmit=${(e) => { e.preventDefault(); criar(ligada && fotos.length > 0); }}>
      <div class=${'soltar ' + (sobre ? 'soltar--sobre ' : '') + (fotos.length ? 'soltar--com' : '')} onDragOver=${(e) => { e.preventDefault(); setSobre(true); }} onDragLeave=${() => setSobre(false)} onDrop=${largar}>
        ${fotos.length ? html`<ul class="miudas">${fotos.map((f, i) => html`<li key=${f.id}>${f.url ? html`<img src=${f.url} alt=${'Foto ' + (i + 1)}/>` : html`<i class="gira"></i>`}${i === 0 && html`<span>Capa</span>`}<${BotaoIcone} nome="fechar" rotulo=${'Tirar a foto ' + (i + 1)} onClick=${() => setFotos((l) => l.filter((x) => x.id !== f.id))}/></li>`)}${fotos.length < LIMITES.fotos && html`<li class="miudas__mais"><${Escolher} aoEscolher=${juntar} aceita="image/*" varios icone="mais" aria-label="Adicionar mais fotos"/></li>`}</ul>`
          : html`<p class="soltar__t">Fotos do produto</p><p>Uma já basta. De ângulos diferentes, o cliente vê mais detalhes.</p><div class="soltar__bts"><${Escolher} aoEscolher=${juntar} aceita="image/*" varios tipo="forte" icone="fotos">Escolher fotos<//>${matchMedia('(pointer: coarse)').matches && html`<${Escolher} aoEscolher=${juntar} aceita="image/*" camera icone="camera">Tirar foto<//>`}</div>`}
      </div>
      ${avisos.map((a) => html`<${Aviso} key=${a}>${a}<//>`)}${[...new Set(fotos.map((f) => f.aviso).filter(Boolean))].map((a) => html`<${Aviso} key=${a}>${a} Você pode usar mesmo assim.<//>`)}
      <div ref=${nome} class="linha"><${Campo} rotulo="Nome" maxlength="60" value=${v.nome} onInput=${por('nome')} erro=${erro && erro.campo === 'nome' ? erro.message : ''} autocomplete="off"/><${Campo} classe="campo--preco" rotulo="Preço (opcional)" prefixo="R$" inputmode="decimal" value=${v.preco} onInput=${por('preco')} autocomplete="off"/></div>
      <${Campo} rotulo="O que você sabe sobre ele (opcional)" linhas=${3} maxlength="1500" placeholder="Material, medidas, peso, cores, garantia, para que serve" value=${v.saber} onInput=${por('saber')} ajuda=${ligada ? 'A IA usa isto como verdade. O que não der para ver na foto nem estiver aqui, ela deixa para você preencher.' : 'Vira a descrição do produto. Depois você completa o resto.'}/>
      ${erro && erro.campo !== 'nome' && html`<${Erro} erro=${erro}/>`}
      ${d && d.ia.situacao !== 'ligada' && html`<${Aviso} icone="ia">A IA que lê as fotos ${d.ia.situacao === 'fora' ? 'está fora do ar agora' : 'ainda não está ligada'}. Você marca os pontos à mão: é só tocar na foto.<//>`}
      ${d && d.ia.situacao === 'ligada' && !ligada && html`<${Aviso} icone="ia">Você já usou as ${d.ia.limite} leituras com IA ${d.ia.porMes ? 'deste mês' : 'do teste grátis'}. Marque os pontos à mão: é só tocar na foto.<//>`}
      <div class="novo__pe"><button class="bt bt--forte" type="submit" disabled=${!d || oc || preparando || !fotos.length}><${Icone} nome=${ligada ? 'ia' : 'certo'}/><span>${preparando ? 'Preparando as fotos' : ligada ? 'Ler as fotos com IA' : 'Criar o produto'}</span></button>
        ${ligada && html`<${Botao} disabled=${oc || preparando || !fotos.length} onClick=${() => criar(false)}>Marcar os pontos à mão<//>`}</div>
    </form></main>`;
}

/** Enquanto a IA lê: a régua passa pela foto. */
export function Espera({ passo, foto }) {
  const [s, setS] = useState(0);
  useEffect(() => { setS(0); const t = setInterval(() => setS((x) => x + 1), 1000); return () => clearInterval(t); }, [passo.t]);
  if (passo.falhou) return html`<main class="lendo"><h1>A IA não terminou a leitura</h1><p>${passo.falhou}</p><p>O produto e as fotos já estão salvos. Você pode marcar os pontos à mão ou pedir a leitura de novo lá dentro.</p><${Botao} tipo="forte" href=${'#/p/' + passo.codigo + '/fotos'}>Abrir o produto<//></main>`;
  return html`<main class="lendo"><div class=${'lendo__foto ' + (passo.ia ? 'lendo__foto--ia' : '')}>${foto && foto.url && html`<img src=${foto.url} alt=""/>`}${passo.ia && html`<i></i>`}</div>
    <h1 role="status">${passo.t}</h1>${passo.ia ? html`<p>Procurando as partes que valem a pena mostrar. Costuma levar de 20 a 60 segundos${s > 8 ? html`<span aria-hidden="true">, já foram ${s}</span>` : ''}.</p>${s > 20 && html`<p class="lendo__pode">Pode deixar a tela aberta e fazer outra coisa. Se fechar, o que a IA terminar aparece quando você voltar ao produto.</p>`}` : html`<p>Não feche esta página.</p>`}</main>`;
}
