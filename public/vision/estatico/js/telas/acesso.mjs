/* Menu Real Vision: entrar, criar conta, recuperar senha e aceitar convite */
import { html, useEffect, useState } from '../../vendor/preact.mjs';
import { api, post } from '../api.mjs';
import { ir, lembrarLogin, useFormulario, useTitulo } from '../nucleo.mjs';
import { BotaoCopiar, Botao, Campo, Carregando, ErroDeTela, ErroGeral, Marca } from '../pecas.mjs';

function Quadro({ titulo, texto, children, pe }) {
  return html`<main class="acesso" id="conteudo" tabindex="-1"><${Marca}/>
    <div class="acesso__caixa"><div class="acesso__cabeca"><h1 class="t-1">${titulo}</h1>${texto && html`<p class="t-2a">${texto}</p>`}</div>${children}</div>
    ${pe && html`<p class="acesso__pe">${pe}</p>`}</main>`;
}
/** Só volta para endereços do próprio aplicativo. */
const destino = (busca) => { const v = busca.get('volta') || ''; return /^\/vision\/app(\/|$|\?)/.test(v) ? v : '/vision/app'; };

export function Entrar({ app, busca }) {
  useTitulo('Entrar');
  const f = useFormulario({ email: '', senha: '' }, async (v) => {
    await post('entrar', v);
    lembrarLogin(true);
    await app.recarregarEu();
    ir(destino(busca), { trocar: true });
  });
  return html`<${Quadro} titulo="Entrar" pe=${html`Ainda não tem conta? <a href="/vision/criar-conta">Criar conta</a>`}>
    <form class="formulario" onSubmit=${f.aoEnviar} novalidate>
      <${Campo} rotulo="E-mail" tipo="email" name="email" value=${f.v.email} onInput=${f.mudar('email')} autocomplete="username" inputmode="email" autocapitalize="none" required/>
      <${Campo} rotulo="Senha" tipo="password" name="senha" value=${f.v.senha} onInput=${f.mudar('senha')} autocomplete="current-password" required/>
      <${ErroGeral} erro=${f.erro}/>
      <button class="botao botao--forte botao--largo" type="submit" disabled=${f.enviando || !f.v.email || !f.v.senha}>${f.enviando ? html`<span class="girando"></span>Entrando` : 'Entrar'}</button>
      <a class="acesso__link" href="/vision/recuperar">Esqueci a senha</a>
    </form>
    <p class="acesso__outro t-menor">É lojista do MenuReal 3D? <a href="/3d">Entre na sua loja por aqui</a></p>
  <//>`;
}

function useSegmentos() {
  const [s, set] = useState([{ id: 'outro', nome: 'Outro ramo' }]);
  useEffect(() => { api('estado').then((d) => set(d.segmentos)).catch(() => { /* fica só "outro" */ }); }, []);
  return s;
}

export function CriarConta({ app }) {
  useTitulo('Criar conta');
  const segmentos = useSegmentos();
  const f = useFormulario({ nome: '', empresa: '', segmento: 'varejo', email: '', senha: '', site: '' }, async (v) => {
    const r = await post('contas', v);
    lembrarLogin(true);
    try { sessionStorage.setItem('vision:codigo', r.codigo); } catch { /* o código também aparece em Conta */ }
    await app.recarregarEu();
    ir('/vision/boas-vindas', { trocar: true });
  });
  return html`<${Quadro} titulo="Criar conta" texto="Comece com a avaliação, sem cartão." pe=${html`Já tem conta? <a href="/vision/entrar">Entrar</a>`}>
    <form class="formulario" onSubmit=${f.aoEnviar} novalidate>
      <${Campo} rotulo="Seu nome" name="nome" value=${f.v.nome} onInput=${f.mudar('nome')} erro=${f.erroDe('nome')} autocomplete="name" maxlength="60" required/>
      <${Campo} rotulo="Nome da empresa" name="empresa" value=${f.v.empresa} onInput=${f.mudar('empresa')} erro=${f.erroDe('empresa')} autocomplete="organization" maxlength="80" required/>
      <${Campo} rotulo="Ramo" name="segmento" value=${f.v.segmento} onChange=${f.mudar('segmento')} opcoes=${segmentos} ajuda="A análise leva o ramo em conta."/>
      <${Campo} rotulo="E-mail" tipo="email" name="email" value=${f.v.email} onInput=${f.mudar('email')} erro=${f.erroDe('email')} autocomplete="username" inputmode="email" autocapitalize="none" maxlength="120" required/>
      <${Campo} rotulo="Senha" tipo="password" name="senha" value=${f.v.senha} onInput=${f.mudar('senha')} erro=${f.erroDe('senha')} ajuda="Pelo menos 8 caracteres." autocomplete="new-password" required/>
      <div class="so-leitor" aria-hidden="true"><label>Não preencha<input name="site" tabindex="-1" autocomplete="off" value=${f.v.site} onInput=${f.mudar('site')}/></label></div>
      <${ErroGeral} erro=${f.erro}/>
      <button class="botao botao--forte botao--largo" type="submit" disabled=${f.enviando}>${f.enviando ? html`<span class="girando"></span>Criando a conta` : 'Criar conta'}</button>
      <p class="t-menor t-3a">Ao criar a conta, você aceita os <a href="/vision/termos" target="_blank" rel="noopener">termos de uso e a política de privacidade</a>. Menores de 18 anos precisam da autorização de um responsável.</p>
    </form>
  <//>`;
}

/** Código que troca a senha quando não há e-mail: aparece uma vez só. */
export function CodigoDeRecuperacao({ codigo, children }) {
  return html`<div class="codigo"><p class="codigo__valor t-num">${codigo}</p><${BotaoCopiar} texto=${codigo} rotulo="Copiar código"/></div>${children}`;
}

export function Recuperar({ app }) {
  useTitulo('Trocar a senha');
  const [token] = useState(() => location.hash.slice(1));
  const [etapa, setEtapa] = useState(token ? 'link' : 'email');         // email · enviado · codigo · link · feito
  const [novo, setNovo] = useState('');
  useEffect(() => { if (token) history.replaceState(null, '', location.pathname); }, []);
  const pedir = useFormulario({ email: '' }, async (v) => { const r = await post('recuperar', v); setEtapa(r.porEmail ? 'enviado' : 'codigo'); });
  const trocar = useFormulario({ codigo: '', senha: '' }, async (v) => {
    const r = await post('nova-senha', token ? { token, senha: v.senha } : { email: pedir.v.email, codigo: v.codigo, senha: v.senha });
    lembrarLogin(true);
    await app.recarregarEu();
    setNovo(r.codigo); setEtapa('feito');
  });
  const voltar = html`<a href="/vision/entrar">Voltar para entrar</a>`;
  if (etapa === 'email') return html`<${Quadro} titulo="Esqueci a senha" texto="Escreva o e-mail da sua conta." pe=${voltar}>
    <form class="formulario" onSubmit=${pedir.aoEnviar} novalidate>
      <${Campo} rotulo="E-mail" tipo="email" name="email" value=${pedir.v.email} onInput=${pedir.mudar('email')} erro=${pedir.erroDe('email')} autocomplete="username" inputmode="email" autocapitalize="none" required/>
      <${ErroGeral} erro=${pedir.erro}/>
      <button class="botao botao--forte botao--largo" type="submit" disabled=${pedir.enviando || !pedir.v.email}>Continuar</button>
      <button type="button" class="acesso__link" onClick=${() => setEtapa('codigo')}>Tenho o código de recuperação</button>
    </form><//>`;
  if (etapa === 'enviado') return html`<${Quadro} titulo="Veja o seu e-mail" texto=${'Se existir uma conta com ' + pedir.v.email + ', o link para trocar a senha chega em alguns minutos. Ele vale por 1 hora.'} pe=${voltar}>
    <${Botao} largo onClick=${() => setEtapa('codigo')}>Usar o código de recuperação<//><//>`;
  if (etapa === 'feito') return html`<${Quadro} titulo="Senha trocada" texto="O código antigo deixou de valer. Guarde este novo num lugar seguro: ele troca a senha se você esquecer de novo.">
    <${CodigoDeRecuperacao} codigo=${novo}/><${Botao} tipo="forte" largo href="/vision/app">Já guardei, abrir minha conta<//><//>`;
  return html`<${Quadro} titulo="Escolha uma nova senha" texto=${etapa === 'codigo' ? 'Use o código de recuperação que apareceu quando a conta foi criada.' : ''} pe=${voltar}>
    <form class="formulario" onSubmit=${trocar.aoEnviar} novalidate>
      ${etapa === 'codigo' && html`<${Campo} rotulo="E-mail" tipo="email" name="email" value=${pedir.v.email} onInput=${pedir.mudar('email')} erro=${trocar.erroDe('email')} autocomplete="username" inputmode="email" autocapitalize="none" required/>
        <${Campo} rotulo="Código de recuperação" name="codigo" value=${trocar.v.codigo} onInput=${trocar.mudar('codigo')} erro=${trocar.erroDe('codigo')} placeholder="XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false"/>`}
      <${Campo} rotulo="Nova senha" tipo="password" name="senha" value=${trocar.v.senha} onInput=${trocar.mudar('senha')} erro=${trocar.erroDe('senha')} ajuda="Pelo menos 8 caracteres." autocomplete="new-password" required/>
      <${ErroGeral} erro=${trocar.erro}/>
      <button class="botao botao--forte botao--largo" type="submit" disabled=${trocar.enviando}>Trocar a senha</button>
    </form><//>`;
}

export function Convite({ app }) {
  useTitulo('Convite');
  const [token] = useState(() => location.hash.slice(1));
  const [info, setInfo] = useState(null), [erro, setErro] = useState(null);
  useEffect(() => { post('convite', { token }).then(setInfo).catch(setErro); }, []);
  const f = useFormulario({ nome: '', senha: '' }, async (v) => {
    const r = await post('contas', { ...v, email: info.email, convite: token });
    lembrarLogin(true);
    try { sessionStorage.setItem('vision:codigo', r.codigo); } catch { /* também dá para gerar outro em Conta */ }
    await app.recarregarEu();
    ir('/vision/boas-vindas', { trocar: true });
  });
  const entrar = useFormulario({ senha: '' }, async (v) => { await post('entrar', { email: info.email, senha: v.senha }); lembrarLogin(true); await post('convite/aceitar', { token }); await app.recarregarEu(); ir('/vision/app', { trocar: true }); });
  const aceitar = useFormulario({}, async () => { await post('convite/aceitar', { token }); await app.recarregarEu(); ir('/vision/app', { trocar: true }); });
  if (erro) return html`<${Quadro} titulo="Convite"><${ErroDeTela} erro=${erro}/><//>`;
  if (!info) return html`<${Quadro} titulo="Convite"><${Carregando}/><//>`;
  const texto = `Você foi convidado para usar o Menu Real Vision com ${info.empresa}. Acesso: ${info.papel.toLowerCase()}.`;
  if (app.eu && app.eu.usuario.email === info.email) return html`<${Quadro} titulo=${'Entrar em ' + info.empresa} texto=${texto}><${ErroGeral} erro=${aceitar.erro}/><${Botao} tipo="forte" largo ocupado=${aceitar.enviando} onClick=${aceitar.aoEnviar}>Aceitar convite<//><//>`;
  if (app.eu) return html`<${Quadro} titulo="Convite para outra conta" texto=${`Este convite é para ${info.email}. Você está na conta ${app.eu.usuario.email}.`}><${Botao} largo onClick=${async () => { await post('sair'); lembrarLogin(false); location.reload(); }}>Sair desta conta e continuar<//><//>`;
  if (info.temConta) return html`<${Quadro} titulo=${'Entrar em ' + info.empresa} texto=${texto}>
    <form class="formulario" onSubmit=${entrar.aoEnviar} novalidate>
      <${Campo} rotulo="E-mail" name="email" value=${info.email} readonly autocomplete="username"/>
      <${Campo} rotulo="Senha da sua conta" tipo="password" name="senha" value=${entrar.v.senha} onInput=${entrar.mudar('senha')} autocomplete="current-password"/>
      <${ErroGeral} erro=${entrar.erro}/><button class="botao botao--forte botao--largo" type="submit" disabled=${entrar.enviando || !entrar.v.senha}>Entrar e aceitar</button>
    </form><//>`;
  return html`<${Quadro} titulo=${'Entrar em ' + info.empresa} texto=${texto}>
    <form class="formulario" onSubmit=${f.aoEnviar} novalidate>
      <${Campo} rotulo="E-mail" name="email" value=${info.email} readonly autocomplete="username"/>
      <${Campo} rotulo="Seu nome" name="nome" value=${f.v.nome} onInput=${f.mudar('nome')} erro=${f.erroDe('nome')} autocomplete="name" maxlength="60"/>
      <${Campo} rotulo="Crie uma senha" tipo="password" name="senha" value=${f.v.senha} onInput=${f.mudar('senha')} erro=${f.erroDe('senha')} ajuda="Pelo menos 8 caracteres." autocomplete="new-password"/>
      <${ErroGeral} erro=${f.erro}/>
      <button class="botao botao--forte botao--largo" type="submit" disabled=${f.enviando}>Criar conta e entrar</button>
      <p class="t-menor t-3a">Ao criar a conta, você aceita os <a href="/vision/termos" target="_blank" rel="noopener">termos de uso e a política de privacidade</a>.</p>
    </form><//>`;
}
