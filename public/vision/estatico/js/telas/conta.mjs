/* Menu Real Vision: configurações (perfil, empresa, equipe, segurança e dados) */
import { html, useEffect, useState } from '../../vendor/preact.mjs';
import { api, apagar, patch, post } from '../api.mjs';
import { ir, mudarTema, temaAtual, useDados, useFormulario, useTitulo } from '../nucleo.mjs';
import { Botao, BotaoCopiar, Campo, Confirmar, Dialogo, ErroDeTela, ErroGeral, Esqueleto, Icone } from '../pecas.mjs';
import { linkWhats, quando } from '../texto.mjs';
import { CodigoDeRecuperacao } from './acesso.mjs';

const PAPEIS = { dono: 'Dono', admin: 'Administrador', membro: 'Equipe', leitura: 'Só leitura' };
const O_QUE_FAZ = { admin: 'Tudo, menos apagar a empresa', membro: 'Envia fotos, corrige e gera relatórios', leitura: 'Só consulta' };
const manda = (app) => ['dono', 'admin'].includes(app.eu.papel);

export function NavegacaoConta({ atual }) {
  const abas = [['perfil', '/vision/app/conta', 'Perfil'], ['empresa', '/vision/app/conta/empresa', 'Empresa'], ['equipe', '/vision/app/conta/equipe', 'Equipe'], ['plano', '/vision/app/plano', 'Plano'], ['seguranca', '/vision/app/conta/seguranca', 'Segurança'], ['dados', '/vision/app/conta/dados', 'Dados']];
  useEffect(() => { const el = document.querySelector('.subabas [aria-current="page"]'); if (el) el.parentElement.scrollLeft = el.offsetLeft - 24; }, [atual]);
  return html`<nav class="subabas" aria-label="Configurações">${abas.map(([id, href, nome]) => html`<a key=${id} href=${href} aria-current=${atual === id ? 'page' : undefined}>${nome}</a>`)}</nav>`;
}
const TELAS = { perfil: Perfil, empresa: Empresa, equipe: Equipe, seguranca: Seguranca, dados: Dados };
export function Conta({ app, params }) {
  const aba = TELAS[params.aba] ? params.aba : 'perfil', Tela = TELAS[aba];
  useTitulo('Conta');
  return html`<div class="tela"><h1 class="t-1">Conta</h1><${NavegacaoConta} atual=${aba}/><${Tela} app=${app}/></div>`;
}

function Perfil({ app }) {
  const [tema, setTema] = useState(temaAtual());
  const f = useFormulario({ nome: app.eu.usuario.nome }, async (v) => { await patch('eu', v); await app.recarregarEu(); app.avisar('Nome salvo'); });
  return html`<section class="parte parte--primeira"><h2 class="t-2">Seus dados</h2>
      <form class="formulario formulario--curto" onSubmit=${f.aoEnviar}><${Campo} rotulo="Nome" name="nome" value=${f.v.nome} onInput=${f.mudar('nome')} erro=${f.erroDe('nome')} maxlength="60" autocomplete="name"/>
        <${Campo} rotulo="E-mail" value=${app.eu.usuario.email} readonly ajuda="Para trocar o e-mail, fale com o suporte."/><${ErroGeral} erro=${f.erro}/>
        <div><button class="botao botao--forte" type="submit" disabled=${f.enviando || f.v.nome.trim() === app.eu.usuario.nome}>Salvar</button></div></form></section>
    <section class="parte"><h2 class="t-2">Aparência</h2><fieldset class="temas"><legend class="so-leitor">Tema</legend>${[['escuro', 'lua', 'Escuro'], ['claro', 'sol', 'Claro'], ['sistema', 'monitor', 'Igual ao aparelho']].map(([id, icone, nome]) => html`<label key=${id}><input type="radio" name="tema" checked=${tema === id} onChange=${() => { mudarTema(id); setTema(id); }}/><${Icone} nome=${icone}/><span>${nome}</span></label>`)}</fieldset></section>
    <section class="parte"><${Botao} icone="sair" onClick=${app.sair}>Sair da conta<//></section>`;
}

function Empresa({ app }) {
  const [segmentos, setSegmentos] = useState([]);
  useEffect(() => { api('estado').then((d) => setSegmentos(d.segmentos)).catch(() => { /* o campo fica com o valor atual */ }); }, []);
  const e = app.eu.empresa, pode = manda(app);
  const f = useFormulario({ nome: e.nome, segmento: e.segmento }, async (v) => { await patch('empresa', v); await app.recarregarEu(); app.avisar('Empresa salva'); });
  const [nova, setNova] = useState(false);
  const g = useFormulario({ nome: '' }, async (v) => { await post('empresas', v); await app.recarregarEu(); setNova(false); ir('/vision/app'); });
  return html`<section class="parte parte--primeira"><h2 class="t-2">Dados da empresa</h2>
      <form class="formulario formulario--curto" onSubmit=${f.aoEnviar}><${Campo} rotulo="Nome da empresa" name="empresa" value=${f.v.nome} onInput=${f.mudar('nome')} erro=${f.erroDe('empresa')} maxlength="80" readonly=${!pode} ajuda="Aparece no topo dos relatórios."/>
        <${Campo} rotulo="Ramo" value=${f.v.segmento} onChange=${f.mudar('segmento')} disabled=${!pode} opcoes=${segmentos.length ? segmentos : [{ id: e.segmento, nome: 'Carregando' }]} ajuda="A análise leva o ramo em conta."/><${ErroGeral} erro=${f.erro}/>
        ${pode && html`<div><button class="botao botao--forte" type="submit" disabled=${f.enviando || (f.v.nome.trim() === e.nome && f.v.segmento === e.segmento)}>Salvar</button></div>`}</form></section>
    <section class="parte"><h2 class="t-2">Outra empresa</h2><p class="t-2a">Cada empresa tem as próprias fotos, equipe e plano.</p><div><${Botao} icone="mais" onClick=${() => setNova(true)}>Criar outra empresa<//></div></section>
    <${Dialogo} aberto=${nova} aoFechar=${() => setNova(false)} titulo="Criar outra empresa" pe=${html`<${Botao} onClick=${() => setNova(false)}>Voltar<//><${Botao} tipo="forte" ocupado=${g.enviando} onClick=${g.aoEnviar}>Criar<//>`}><form class="formulario" onSubmit=${g.aoEnviar}><${Campo} rotulo="Nome da empresa" name="empresa" value=${g.v.nome} onInput=${g.mudar('nome')} erro=${g.erroDe('empresa')} maxlength="80"/><${ErroGeral} erro=${g.erro}/></form><//>`;
}

function Equipe({ app }) {
  const { dados, erro, recarregar } = useDados('equipe');
  const [aberto, setAberto] = useState(false), [link, setLink] = useState(null), [pedido, setPedido] = useState(null);
  const pode = manda(app), souDono = app.eu.papel === 'dono', eu = app.eu.usuario.id;
  const f = useFormulario({ email: '', papel: 'membro' }, async (v) => { const r = await post('equipe/convites', v); setLink({ ...r, email: v.email }); await recarregar(true); });
  const mudar = async (m, papel) => { try { await patch('equipe/' + m.id, { papel }); await recarregar(true); if (m.id === eu) await app.recarregarEu(); app.avisar('Acesso de ' + m.nome + ' mudou'); } catch (e) { app.avisar(e.message, 'alerta'); recarregar(true); } };
  const tirar = (m) => setPedido(m.id === eu ? { titulo: 'Sair de ' + app.eu.empresa.nome + '?', texto: 'Você deixa de ver as fotos e os relatórios desta empresa. O que você enviou continua com ela.', botao: 'Sair da empresa', fazer: async () => { await apagar('equipe/' + m.id); await app.recarregarEu(); ir('/vision/app'); } }
    : { titulo: 'Tirar ' + m.nome + ' da empresa?', texto: 'A pessoa perde o acesso na hora. O que ela enviou continua guardado.', botao: 'Tirar da empresa', fazer: async () => { await apagar('equipe/' + m.id); await recarregar(true); } });
  if (erro) return html`<${ErroDeTela} erro=${erro} tentar=${recarregar}/>`;
  if (!dados) return html`<${Esqueleto} linhas=${3}/>`;
  const cheio = dados.membros.length + dados.convites.length >= dados.limite, umDonoSo = dados.membros.filter((m) => m.papel === 'dono').length === 1;
  const papeis = Object.entries(PAPEIS).filter(([id]) => souDono || !['dono', 'admin'].includes(id)).map(([id, nome]) => ({ id, nome }));
  return html`<section class="parte parte--primeira"><div class="cabeca-lista"><h2 class="t-2">Equipe</h2><span class="t-menor t-3a t-num">${dados.membros.length} de ${dados.limite} usuários</span></div>
      <ul class="lista equipe">${dados.membros.map((m) => { const unico = m.papel === 'dono' && umDonoSo, fixo = !pode || unico || (!souDono && ['dono', 'admin'].includes(m.papel)); return html`<li key=${m.id}><span class="letra" aria-hidden="true">${m.nome[0]}</span><span class="equipe__nome"><strong>${m.nome}${m.id === eu ? ' (você)' : ''}</strong><span>${m.email}</span></span>
          ${fixo ? html`<span class="t-2a">${PAPEIS[m.papel]}</span>` : html`<select class="entrada entrada--p" aria-label=${'Acesso de ' + m.nome} value=${m.papel} onChange=${(e) => mudar(m, e.target.value)}>${papeis.map((p) => html`<option key=${p.id} value=${p.id}>${p.nome}</option>`)}</select>`}
          ${!unico && (!fixo || m.id === eu) && html`<button type="button" class="botao-icone" aria-label=${m.id === eu ? 'Sair da empresa' : 'Tirar ' + m.nome} onClick=${() => tirar(m)}><${Icone} nome=${m.id === eu ? 'sair' : 'fechar'}/></button>`}</li>`; })}</ul>
      ${dados.convites.length > 0 && html`<h3 class="t-3">Convites abertos</h3><ul class="lista equipe">${dados.convites.map((c) => html`<li key=${c.id}><span class="letra letra--vazia"><${Icone} nome="email" classe="icone--p"/></span><span class="equipe__nome"><strong>${c.email}</strong><span>${PAPEIS[c.papel]}, vale até ${quando(c.expiraEm).toLowerCase()}</span></span>${pode && html`<${Botao} tam="p" tipo="limpo" onClick=${async () => { await apagar('equipe/convites/' + c.id); recarregar(true); }}>Cancelar<//>`}</li>`)}</ul>`}
      ${pode && html`<div><${Botao} tipo="forte" icone="mais" disabled=${cheio} onClick=${() => { setLink(null); f.setV({ email: '', papel: 'membro' }); f.setErro(null); setAberto(true); }}>Convidar pessoa<//>${cheio && html`<p class="t-menor t-3a">O plano chegou ao limite de usuários. <a href="/vision/app/plano">Ver planos</a></p>`}</div>`}</section>
    <${Dialogo} aberto=${aberto} aoFechar=${() => setAberto(false)} titulo=${link ? 'Convite pronto' : 'Convidar pessoa'} pe=${link ? html`<${Botao} tipo="forte" onClick=${() => setAberto(false)}>Pronto<//>` : html`<${Botao} onClick=${() => setAberto(false)}>Voltar<//><${Botao} tipo="forte" ocupado=${f.enviando} onClick=${f.aoEnviar}>Criar convite<//>`}>
      ${link ? html`<div class="formulario"><p>Mande este link para <strong>${link.email}</strong>. Ele vale por ${link.dias} dias e só uma vez.</p><input class="entrada" readonly value=${link.link} onFocus=${(e) => e.target.select()} aria-label="Link do convite"/>
          <div class="acoes-linha"><${BotaoCopiar} texto=${link.link} rotulo="Copiar link" tam=""/><${Botao} icone="mensagem" href=${linkWhats('', `Você foi convidado para usar o Menu Real Vision com ${app.eu.empresa.nome}: ${link.link}`)} target="_blank" rel="noopener">WhatsApp<//></div></div>`
        : html`<form class="formulario" onSubmit=${f.aoEnviar}><${Campo} rotulo="E-mail da pessoa" tipo="email" name="email" value=${f.v.email} onInput=${f.mudar('email')} erro=${f.erroDe('email')} inputmode="email" autocapitalize="none"/>
          <fieldset class="tipos tipos--curto"><legend class="t-3">Acesso</legend>${Object.keys(O_QUE_FAZ).filter((p) => souDono || p !== 'admin').map((p) => html`<label key=${p} class="tipo"><input type="radio" name="papel" value=${p} checked=${f.v.papel === p} onChange=${f.mudar('papel')}/><span><strong>${PAPEIS[p]}</strong><span>${O_QUE_FAZ[p]}</span></span></label>`)}</fieldset><${ErroGeral} erro=${f.erro}/></form>`}<//>
    <${Confirmar} pedido=${pedido} aoFechar=${() => setPedido(null)}/>`;
}

function Seguranca({ app }) {
  const { dados, erro, recarregar } = useDados('eu/sessoes');
  const [codigo, setCodigo] = useState('');
  const f = useFormulario({ atual: '', nova: '' }, async (v) => { await post('eu/senha', v); f.setV({ atual: '', nova: '' }); recarregar(true); app.avisar('Senha trocada. Os outros aparelhos saíram da conta.'); });
  const g = useFormulario({ senha: '' }, async (v) => { const r = await post('eu/codigo', v); setCodigo(r.codigo); g.setV({ senha: '' }); });
  return html`<section class="parte parte--primeira"><h2 class="t-2">Trocar a senha</h2><form class="formulario formulario--curto" onSubmit=${f.aoEnviar}><input type="email" autocomplete="username" value=${app.eu.usuario.email} hidden readonly/>
      <${Campo} rotulo="Senha atual" tipo="password" name="atual" value=${f.v.atual} onInput=${f.mudar('atual')} erro=${f.erroDe('atual')} autocomplete="current-password"/>
      <${Campo} rotulo="Nova senha" tipo="password" name="nova" value=${f.v.nova} onInput=${f.mudar('nova')} erro=${f.erroDe('nova')} ajuda="Pelo menos 8 caracteres." autocomplete="new-password"/><${ErroGeral} erro=${f.erro}/>
      <div><button class="botao botao--forte" type="submit" disabled=${f.enviando || !f.v.atual || !f.v.nova}>Trocar a senha</button></div></form></section>
    <section class="parte"><h2 class="t-2">Código de recuperação</h2><p class="t-2a">Ele troca a senha se você esquecer. Ao gerar um novo, o anterior deixa de valer.</p>
      ${codigo ? html`<${CodigoDeRecuperacao} codigo=${codigo}><p class="t-menor t-3a">Anote agora: ele não aparece de novo.</p><//>` : html`<form class="formulario formulario--curto" onSubmit=${g.aoEnviar}><${Campo} rotulo="Sua senha" tipo="password" name="senha" value=${g.v.senha} onInput=${g.mudar('senha')} erro=${g.erroDe('senha')} autocomplete="current-password"/><${ErroGeral} erro=${g.erro}/><div><button class="botao botao--contorno" type="submit" disabled=${g.enviando || !g.v.senha}>Gerar novo código</button></div></form>`}</section>
    <section class="parte"><h2 class="t-2">Aparelhos conectados</h2>${erro ? html`<${ErroDeTela} erro=${erro} tentar=${recarregar}/>` : !dados ? html`<${Esqueleto} linhas=${2}/>` : html`<ul class="lista equipe">${dados.sessoes.map((s) => html`<li key=${s.id}><span class="letra letra--vazia"><${Icone} nome=${/Android|iPhone/.test(s.aparelho) ? 'celular' : 'monitor'} classe="icone--p"/></span><span class="equipe__nome"><strong>${s.aparelho}</strong><span>${s.atual ? 'Este aparelho' : 'Visto ' + quando(s.vistaEm).toLowerCase()}</span></span>${!s.atual && html`<${Botao} tam="p" tipo="limpo" onClick=${async () => { await apagar('eu/sessoes/' + s.id); recarregar(true); }}>Encerrar<//>`}</li>`)}</ul>
      ${dados.sessoes.length > 1 && html`<div><${Botao} onClick=${async () => { await apagar('eu/sessoes'); recarregar(true); app.avisar('Os outros aparelhos saíram da conta'); }}>Encerrar todos os outros<//></div>`}`}</section>`;
}

function Dados({ app }) {
  const [abrir, setAbrir] = useState(''), souDono = app.eu.papel === 'dono';
  const e = useFormulario({ nome: '', senha: '' }, async (v) => { await apagar('empresa', v); await app.recarregarEu(); setAbrir(''); ir('/vision/app'); });
  const c = useFormulario({ senha: '' }, async (v) => { await apagar('eu', v); try { localStorage.removeItem('vision:logado'); } catch { /* nada guardado */ } location.href = '/vision'; });
  return html`<section class="parte parte--primeira"><h2 class="t-2">Baixar os dados</h2><p class="t-2a">Um arquivo com as análises, correções, regras e relatórios da empresa. As fotos são baixadas em cada análise.</p>${manda(app) ? html`<div><${Botao} icone="baixar" href="/api/vision/empresa/exportar" download>Baixar dados<//></div>` : html`<p class="t-menor t-3a">Peça ao dono ou a um administrador da empresa.</p>`}</section>
    <section class="parte"><h2 class="t-2">O que fica guardado</h2><ul class="lista-seca"><li>A foto, sem a localização, e o resultado de cada análise, até alguém apagar.</li><li>Quem enviou, corrigiu e gerou relatórios.</li><li>A foto é enviada ao provedor de IA só para ser analisada. <a href="/vision/termos#dados" target="_blank" rel="noopener">Ler a política</a></li></ul></section>
    ${souDono && html`<section class="parte"><h2 class="t-2">Apagar a empresa</h2><p class="t-2a">Apaga as fotos, análises, relatórios, regras e acessos de ${app.eu.empresa.nome}. Não dá para voltar atrás.</p><div><${Botao} tipo="perigo" onClick=${() => setAbrir('empresa')}>Apagar a empresa<//></div></section>`}
    <section class="parte"><h2 class="t-2">Apagar a minha conta</h2><p class="t-2a">Apaga o seu login. O que você enviou continua com a empresa, sem o seu nome.</p><div><${Botao} tipo="perigo" onClick=${() => setAbrir('conta')}>Apagar a minha conta<//></div></section>
    <${Dialogo} aberto=${abrir === 'empresa'} aoFechar=${() => setAbrir('')} titulo="Apagar a empresa" pe=${html`<${Botao} onClick=${() => setAbrir('')}>Voltar<//><${Botao} tipo="perigo" ocupado=${e.enviando} disabled=${e.v.nome !== app.eu.empresa.nome || !e.v.senha} onClick=${e.aoEnviar}>Apagar para sempre<//>`}>
      <form class="formulario" onSubmit=${e.aoEnviar}><p>Baixe os dados antes, se precisar deles. Para confirmar, escreva <strong>${app.eu.empresa.nome}</strong>.</p><${Campo} rotulo="Nome da empresa" name="nome" value=${e.v.nome} onInput=${e.mudar('nome')} erro=${e.erroDe('nome')} autocomplete="off"/><${Campo} rotulo="Sua senha" tipo="password" name="senha" value=${e.v.senha} onInput=${e.mudar('senha')} erro=${e.erroDe('senha')} autocomplete="current-password"/><${ErroGeral} erro=${e.erro}/></form><//>
    <${Dialogo} aberto=${abrir === 'conta'} aoFechar=${() => setAbrir('')} titulo="Apagar a minha conta" pe=${html`<${Botao} onClick=${() => setAbrir('')}>Voltar<//><${Botao} tipo="perigo" ocupado=${c.enviando} disabled=${!c.v.senha} onClick=${c.aoEnviar}>Apagar a minha conta<//>`}>
      <form class="formulario" onSubmit=${c.aoEnviar}><p>Você perde o acesso na hora, em todos os aparelhos.</p><${Campo} rotulo="Sua senha" tipo="password" name="senha" value=${c.v.senha} onInput=${c.mudar('senha')} erro=${c.erroDe('senha')} autocomplete="current-password"/><${ErroGeral} erro=${c.erro}/></form><//>`;
}
