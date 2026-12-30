/* Menu Real Vision: nova análise (foto → tipo → enviar) */
import { html, useEffect, useRef, useState } from '../../vendor/preact.mjs';
import { api } from '../api.mjs';
import { ir, useTitulo } from '../nucleo.mjs';
import { Aviso, Botao, ErroGeral, Icone } from '../pecas.mjs';
import { MODULOS, ORDEM_MODULOS } from '../catalogo.mjs';
import { prepararFoto } from '../foto.mjs';
import { dataCurta, plural } from '../texto.mjs';

const TOQUE = matchMedia('(pointer: coarse)').matches;

export function Nova({ app, busca }) {
  useTitulo('Nova análise');
  const comparar = busca.get('comparar') || '';
  const [modulo, setModulo] = useState(ORDEM_MODULOS.includes(busca.get('tipo')) ? busca.get('tipo') : 'auto');
  const [foto, setFoto] = useState(null), [preparando, setPreparando] = useState(false);
  const [contexto, setContexto] = useState(''), [erro, setErro] = useState(null), [enviando, setEnviando] = useState(false);
  const [anterior, setAnterior] = useState(null), [ia, setIa] = useState('ligada'), [sobre, setSobre] = useState(false);
  const [escolher, setEscolher] = useState(false);
  const camera = useRef(null), galeria = useRef(null);
  const uso = app.eu.uso;

  useEffect(() => { api('estado').then((d) => setIa(d.iaSituacao)).catch(() => { /* o envio avisa */ }); app.recarregarEu().catch(() => { /* idem */ }); }, []);
  useEffect(() => { if (comparar) api('analises/' + comparar).then((d) => setAnterior(d.analise)).catch(setErro); }, [comparar]);
  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.url); }, [foto]);

  const receber = async (arquivo) => {
    if (!arquivo) return;
    setErro(null); setPreparando(true);
    try { setFoto(await prepararFoto(arquivo)); } catch (e) { setErro(e); }
    setPreparando(false);
    for (const i of [camera, galeria]) if (i.current) i.current.value = '';
  };
  useEffect(() => {                                           // colar uma foto (computador)
    const colar = (e) => { const a = [...(e.clipboardData ? e.clipboardData.files : [])].find((x) => x.type.startsWith('image/')); if (a) { e.preventDefault(); receber(a); } };
    addEventListener('paste', colar); return () => removeEventListener('paste', colar);
  }, []);

  const enviar = async () => {
    setEnviando(true); setErro(null);
    try {
      const f = new FormData();
      f.append('foto', foto.foto, 'foto.jpg'); f.append('mini', foto.mini, 'mini.jpg');
      f.append('modulo', modulo); f.append('contexto', contexto.trim());
      if (comparar) f.append('comparar', comparar);
      const { id } = await api('analises', { metodo: 'POST', corpo: f });
      ir('/vision/app/analise/' + id, { trocar: true, estado: { processar: true } });
    } catch (e) { setErro(e); setEnviando(false); }
  };

  const semVaga = uso.analises.restantes < 1;
  if (app.eu.papel === 'leitura') return html`<div class="tela"><h1 class="t-1">Nova análise</h1><${Aviso}>Seu acesso nesta empresa é só para consulta. Peça a um administrador para liberar o envio de fotos.<//></div>`;
  return html`<div class="tela nova">
    <h1 class="t-1">${comparar ? 'Comparar com uma foto nova' : 'Nova análise'}</h1>
    ${ia !== 'ligada' && html`<${Aviso}><strong>${ia === 'fora' ? 'A análise com IA está fora do ar no momento.' : 'A análise com IA ainda não está ligada.'}</strong> <a href="/vision/demonstracao">Veja a demonstração</a> enquanto isso.<//>`}
    ${semVaga && html`<${Aviso}>${uso.situacao === 'vencido' ? 'O plano venceu em ' + dataCurta(uso.ate) + '.' : uso.situacao === 'suspenso' ? 'O acesso desta empresa está suspenso.' : uso.porMes ? 'As análises deste mês acabaram. O limite renova em ' + dataCurta(uso.renovaEm) + '.' : 'As análises da avaliação acabaram.'} <a href="/vision/app/plano">Ver planos</a><//>`}
    ${anterior && html`<div class="nova__antes"><img src=${'/api/vision/analises/' + anterior.id + '/foto?mini'} alt="Foto anterior" width="96" height="72"/><p><strong>${anterior.titulo}</strong><span class="t-menor t-2a">Foto de ${dataCurta(anterior.criadaEm)}. Tire a nova do mesmo ângulo, se puder.</span></p></div>`}

    <input ref=${camera} type="file" accept="image/*" capture="environment" hidden onChange=${(e) => receber(e.target.files[0])}/>
    <input ref=${galeria} type="file" accept="image/*" hidden onChange=${(e) => receber(e.target.files[0])}/>

    ${!foto ? html`<div class=${'soltar' + (sobre ? ' soltar--sobre' : '')} onDragOver=${(e) => { e.preventDefault(); setSobre(true); }} onDragLeave=${() => setSobre(false)} onDrop=${(e) => { e.preventDefault(); setSobre(false); receber(e.dataTransfer.files[0]); }}>
        <span class="visor__cantos" aria-hidden="true"></span>
        ${preparando ? html`<p role="status" class="soltar__espera"><span class="girando"></span>Preparando a foto</p>` : html`
          ${TOQUE && html`<${Botao} tipo="forte" tam="g" icone="camera" onClick=${() => camera.current.click()}>Abrir a câmera<//>`}
          <${Botao} tipo=${TOQUE ? 'contorno' : 'forte'} tam="g" icone="fotos" onClick=${() => galeria.current.click()}>${TOQUE ? 'Escolher da galeria' : 'Escolher foto'}<//>
          ${!TOQUE && html`<p class="t-menor t-3a">Ou arraste a foto para cá, ou cole com Ctrl+V.</p>`}`}
      </div>
      <ul class="dicas t-menor t-2a"><li>Chegue perto e deixe o assunto inteiro na foto.</li><li>Prefira luz de janela ou lâmpada acesa.</li><li>Evite pessoas na foto.</li></ul>`
    : html`<div class="nova__colunas">
      <div class="nova__foto">
        <img src=${foto.url} width=${foto.largura} height=${foto.altura} alt="Foto escolhida"/>
        <div class="nova__trocar">${TOQUE && html`<${Botao} tam="p" icone="camera" onClick=${() => camera.current.click()} disabled=${enviando}>Tirar outra<//>`}<${Botao} tam="p" icone="fotos" onClick=${() => galeria.current.click()} disabled=${enviando}>Trocar foto<//></div>
        ${foto.avisos.map((a) => html`<${Aviso} key=${a.id}>${a.texto}<//>`)}
      </div>
      <div class="nova__opcoes">
        ${!comparar && (!escolher ? html`<div class="tipo-atual"><${Icone} nome=${modulo}/><span><strong>${modulo === 'auto' ? 'Tipo automático' : MODULOS[modulo].nome}</strong><span>${modulo === 'auto' ? 'A IA reconhece pela foto' : MODULOS[modulo].tema}</span></span><${Botao} tam="p" onClick=${() => setEscolher(true)} disabled=${enviando}>Mudar<//></div>` : html`<fieldset class="tipos"><legend class="t-3">Tipo de análise</legend>
          ${['auto', ...ORDEM_MODULOS].map((id) => html`<label key=${id} class="tipo"><input type="radio" name="modulo" value=${id} checked=${modulo === id} onChange=${() => setModulo(id)} disabled=${enviando}/><${Icone} nome=${id}/>
            <span><strong>${id === 'auto' ? 'Automático' : MODULOS[id].nome}</strong><span>${id === 'auto' ? 'A IA reconhece pela foto' : MODULOS[id].tema}</span></span></label>`)}
        </fieldset>`)}
        <div class="campo"><label for="contexto">O que a IA precisa saber? <span class="t-3a">(opcional)</span></label>
          <textarea class="entrada" id="contexto" rows="2" maxlength="500" placeholder="Ex.: bomba da casa de máquinas, faz barulho desde ontem" value=${contexto} onInput=${(e) => setContexto(e.target.value)} disabled=${enviando}></textarea></div>
        <${ErroGeral} erro=${erro}/>
        <div class="nova__enviar"><${Botao} tipo="forte" tam="g" largo ocupado=${enviando} disabled=${semVaga || ia !== 'ligada'} onClick=${enviar}>${enviando ? 'Enviando a foto' : 'Analisar'}<//>
          <p class="t-menor t-3a">${uso.analises.restantes > 0 ? (uso.analises.restantes === 1 ? 'Resta 1 análise' : 'Restam ' + plural(uso.analises.restantes, 'análise', 'análises')) + (uso.porMes ? ' neste mês.' : ' na avaliação.') : ''}</p></div>
      </div></div>`}
    ${!foto && html`<${ErroGeral} erro=${erro}/>`}
  </div>`;
}
