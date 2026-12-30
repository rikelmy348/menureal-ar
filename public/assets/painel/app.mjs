/* =========================================================================
   MenuReal, painel das páginas de produto
   ========================================================================= */
import { abrirSessao, api, entrarCom, html, render, useEffect, useRota, useState, useTrabalho } from './nucleo.mjs';
import { Botao, Campo, Erro, Icone, Marca } from './pecas.mjs';
import { Lista } from './lista.mjs';
import { Novo } from './novo.mjs';
import { Editor } from './editor.mjs';

function Entrar({ aoEntrar }) {
  const [modo, setModo] = useState('entrar'), [v, setV] = useState({ email: '', senha: '', codigo: '' }), [novo, setNovo] = useState(null), [oc, fazer, erro, setErro] = useTrabalho();
  const por = (k) => ({ value: v[k], onInput: (e) => { setV({ ...v, [k]: e.target.value }); setErro(null); } }), trocar = (m) => () => { setModo(m); setErro(null); };
  const enviar = (e) => {
    e.preventDefault();
    fazer(async () => {
      if (modo === 'entrar') { entrarCom(await api('POST', 'entrar', { email: v.email.trim(), senha: v.senha }, { publico: true })); aoEntrar(); } else {
        const r = await api('POST', 'recuperar', { email: v.email.trim(), codigo: v.codigo.trim(), senha: v.senha }, { publico: true }); entrarCom(r); setNovo(r.codigo);
      }
    });
  };
  if (novo) return html`<main class="entrar"><${Marca}/><h1>Senha trocada</h1><p>Este é o seu novo código de recuperação. Guarde num lugar seguro: ele vale uma vez e é com ele que você troca a senha se esquecer.</p><p class="codigo">${novo}</p><${Botao} tipo="forte" onClick=${aoEntrar}>Já guardei, abrir o painel<//></main>`;
  return html`<main class="entrar"><${Marca}/><h1>${modo === 'entrar' ? 'Entre na sua loja' : 'Recupere a sua senha'}</h1>
    <form onSubmit=${enviar}>${modo === 'recuperar' && html`<p>Use o código que apareceu quando a loja foi criada, no formato ABCD-EFGH-JKLM.</p>`}
      <${Campo} rotulo="E-mail" tipo="email" autocomplete="username" required ...${por('email')}/>
      ${modo === 'recuperar' && html`<${Campo} rotulo="Código de recuperação" autocomplete="off" autocapitalize="characters" required ...${por('codigo')}/>`}
      <${Campo} rotulo=${modo === 'entrar' ? 'Senha' : 'Nova senha, com 8 letras ou mais'} tipo="password" autocomplete=${modo === 'entrar' ? 'current-password' : 'new-password'} minlength=${modo === 'entrar' ? undefined : 8} required ...${por('senha')}/>
      <${Erro} erro=${erro}/><button class="bt bt--forte" type="submit" disabled=${oc} aria-busy=${oc}>${oc && html`<i class="gira"></i>`}<span>${modo === 'entrar' ? 'Entrar' : 'Trocar a senha'}</span></button></form>
    <p class="entrar__pe">${modo === 'entrar' ? html`<button type="button" class="elo" onClick=${trocar('recuperar')}>Esqueci a senha</button><a class="elo" href="/criar">Criar minha loja</a>` : html`<button type="button" class="elo" onClick=${trocar('entrar')}>Voltar para entrar</button>`}</p></main>`;
}

function Avisos() {
  const [a, set] = useState(null);
  useEffect(() => {
    let t; const sair = new AbortController(), o = { signal: sair.signal };
    addEventListener('painel:aviso', (e) => { set({ ...e.detail, id: Date.now() }); clearTimeout(t); t = setTimeout(() => set(null), e.detail.tipo === 'erro' ? 6000 : 3000); }, o);
    addEventListener('pointerdown', () => set((x) => (x && Date.now() - x.id > 350 ? null : x)), o);       // a pessoa já está fazendo outra coisa: o recado não fica na frente
    return () => { clearTimeout(t); sair.abort(); };
  }, []);
  return html`<div class="recados" role="status" aria-live="polite">${a && html`<p key=${a.id} class=${'recado ' + (a.tipo ? 'recado--' + a.tipo : '')}><${Icone} nome=${a.tipo === 'erro' ? 'alerta' : 'certo'} tam=${18}/>${a.texto}</p>`}</div>`;
}

function App() {
  const [dentro, setDentro] = useState(abrirSessao), r = useRota();
  useEffect(() => { const f = () => setDentro(false); addEventListener('painel:saiu', f); return () => removeEventListener('painel:saiu', f); }, []);
  const tela = !dentro ? html`<${Entrar} aoEntrar=${() => setDentro(true)}/>` : r[0] === 'novo' ? html`<${Novo}/>` : r[0] === 'p' && r[1] ? html`<${Editor} key=${r[1]} codigo=${r[1]} aba=${r[2] || 'fotos'}/>` : html`<${Lista}/>`;
  return html`${tela}<${Avisos}/>`;
}
const raiz = document.getElementById('app'); raiz.textContent = ''; render(html`<${App}/>`, raiz);
