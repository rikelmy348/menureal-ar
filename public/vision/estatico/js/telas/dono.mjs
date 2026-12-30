/* Menu Real Vision: painel do dono da plataforma */
import { html, useEffect, useState } from '../../vendor/preact.mjs';
import { api } from '../api.mjs';
import { useFormulario, useTitulo } from '../nucleo.mjs';
import { Aviso, Botao, Campo, Dialogo, ErroGeral, Icone, Marca } from '../pecas.mjs';
import { dataCurta, dataHora, mesPorExtenso, numero, plural, reais } from '../texto.mjs';

const SITUACAO = { avaliacao: 'Avaliação', ativo: 'Em dia', vencido: 'Vencido', suspenso: 'Suspenso' };

export function Dono({ app }) {
  useTitulo('Painel do dono');
  const [codigo, setCodigo] = useState(() => { try { return sessionStorage.getItem('vision:dono') || ''; } catch { return ''; } });
  const [d, setD] = useState(null), [aba, setAba] = useState('geral'), [empresa, setEmpresa] = useState(null), [testando, setTestando] = useState(false);
  const chamar = (caminho, dados, c = codigo) => api(caminho, { metodo: dados ? 'POST' : 'GET', dados, cabecalhos: { 'x-menureal-codigo': c } });
  const carregar = async (c = codigo) => { const x = await chamar('dono', undefined, c); setD(x); return x; };
  const sair = () => { try { sessionStorage.removeItem('vision:dono'); } catch { /* nada guardado */ } setCodigo(''); setD(null); };
  useEffect(() => { if (codigo) carregar().catch(sair); }, []);
  const f = useFormulario({ codigo: '' }, async (v) => { await carregar(v.codigo); setCodigo(v.codigo); try { sessionStorage.setItem('vision:dono', v.codigo); } catch { /* pede de novo na próxima vez */ } });
  const agir = async (dados, aviso) => { try { await chamar('dono', dados); await carregar(); if (aviso) app.avisar(aviso); return true; } catch (e) { app.avisar(e.message, 'alerta'); return false; } };
  const testar = async () => { setTestando(true); try { const { teste } = await chamar('dono/testar-ia', {}); setD((x) => ({ ...x, ia: { ...x.ia, ultimoTeste: teste } })); carregar().catch(() => { /* fica o resultado do teste */ }); } catch (e) { app.avisar(e.message, 'alerta'); } setTestando(false); };

  if (!d) return html`<main class="acesso" id="conteudo" tabindex="-1"><${Marca}/><form class="acesso__caixa" onSubmit=${f.aoEnviar}><div class="acesso__cabeca"><h1 class="t-1">Painel do dono</h1><p class="t-2a">O mesmo código do painel do MenuReal 3D.</p></div>
    <${Campo} rotulo="Código" tipo="password" value=${f.v.codigo} onInput=${f.mudar('codigo')} autocomplete="off"/><${ErroGeral} erro=${f.erro}/><button class="botao botao--forte botao--largo" type="submit" disabled=${f.enviando || !f.v.codigo}>Abrir</button></form></main>`;

  const t = d.ia.ultimoTeste, abas = [['geral', 'Geral'], ['empresas', 'Empresas'], ['limites', 'Planos e limites'], ['custo', 'Custo da IA'], ['erros', 'Erros']];
  return html`<div class="demo"><header class="demo__topo"><div class="demo__marca"><${Marca}/><${Botao} tam="p" tipo="limpo" onClick=${sair}>Sair<//></div>
      <nav class="subabas" aria-label="Painel">${abas.map(([id, nome]) => html`<a key=${id} href="#" aria-current=${aba === id ? 'page' : undefined} onClick=${(e) => { e.preventDefault(); e.stopPropagation(); setAba(id); carregar().catch(() => { /* fica com o que já tinha */ }); }}>${nome}</a>`)}</nav></header>
    <main class="demo__miolo tela" id="conteudo" tabindex="-1"><h1 class="t-1">${abas.find(([id]) => id === aba)[1]}</h1>
    ${aba === 'geral' && html`
      <section class="parte parte--primeira" aria-labelledby="t-ia"><h2 class="t-2" id="t-ia">Inteligência artificial</h2>
        ${!d.ia.ligada ? html`<${Aviso}><strong>Nenhuma chave de IA cadastrada.</strong> No painel da Cloudflare, abra o Worker menureal-ar, vá em Configurações, Variáveis e segredos, e crie OPENAI_API_KEY ou ANTHROPIC_API_KEY como segredo. Nunca envie a chave por mensagem.<//>`
          : html`<dl class="detalhes">${d.ia.provedores.map((p, i) => html`<div key=${p.id}><dt>${i ? 'Reserva' : 'Principal'}</dt><dd>${p.nome}, modelo ${p.modelo}</dd></div>`)}</dl>
            ${t && (t.ok ? html`<div class="aviso aviso--ok"><${Icone} nome="certo"/><div><strong>Funcionando.</strong> Teste de ${dataHora(t.em)}: ${t.modelo} respondeu em ${String(t.segundos).replace('.', ',')} s${t.modeloRapido ? ', e ' + t.modeloRapido + ' reconhece o tipo da foto' : ''}${t.viu ? '' : ', mas não reconheceu a figura de teste'}.${(t.avisos || []).map((a, i) => html`<p key=${i} class="t-menor">Antes disso houve uma falha: ${a.resolver} <span class="quebra">(${a.mensagem})</span></p>`)}</div></div>`
              : html`<div class="aviso aviso--alerta"><${Icone} nome="alerta"/><div><strong>Não funcionou.</strong> ${t.resolver}<p class="t-menor t-2a">Mensagem do provedor: ${t.mensagem}</p><p class="t-menor t-3a">${dataHora(t.em)}</p></div></div>`)}
            ${d.ia.situacao === 'fora' && html`<p class="t-2a">Por causa da última falha, o site avisa que a análise está fora do ar e não aceita fotos novas. Volta sozinho quando o teste der certo.</p>`}
            <div><${Botao} tipo="forte" ocupado=${testando} onClick=${testar}>${testando ? 'Testando' : 'Testar a IA agora'}<//><p class="t-menor t-3a">Manda uma figura simples para o provedor. Custa poucos centavos.</p></div>`}</section>
      <section class="parte" aria-labelledby="t-ped"><h2 class="t-2" id="t-ped">Pedidos de plano</h2>${d.pedidos.length ? html`<ul class="lista">${d.pedidos.map((p) => html`<li key=${p.id} class="pedido"><div><strong>${p.empresa}</strong> quer o plano ${d.planos.find((x) => x.id === p.plano).nome}<p class="t-menor t-3a">${p.pessoa || 'Usuário removido'}, ${p.email}, ${dataHora(p.criadoEm)}</p></div>
          <div class="acoes-linha"><${Botao} tam="p" tipo="forte" onClick=${() => agir({ acao: 'plano', empresa: p.empresaId, plano: p.plano, dias: 30 }, 'Plano liberado por 30 dias')}>Pago, liberar 30 dias<//><${Botao} tam="p" tipo="limpo" onClick=${() => agir({ acao: 'recusar_pedido', pedido: p.id }, 'Pedido retirado')}>Retirar<//></div></li>`)}</ul>` : html`<p class="nada">Nenhum pedido aberto.</p>`}</section>
      <section class="parte" aria-labelledby="t-pag"><h2 class="t-2" id="t-pag">Página inicial de menureal.com.br</h2><p class="t-2a">Os dois produtos continuam no ar. As lojas não mudam de endereço.</p>
        <fieldset class="temas"><legend class="so-leitor">Página inicial</legend>${[['vision', 'Menu Real Vision'], ['3d', 'MenuReal 3D']].map(([id, nome]) => html`<label key=${id}><input type="radio" name="inicial" checked=${d.paginaInicial === id} onChange=${() => agir({ acao: 'pagina_inicial', pagina: id }, 'Pronto. A troca aparece em até 1 minuto')}/><span>${nome}</span></label>`)}</fieldset></section>
      <section class="parte" aria-labelledby="t-lig"><h2 class="t-2" id="t-lig">Ligações</h2><dl class="detalhes"><div><dt>E-mail</dt><dd>${d.email ? 'Ligado' : 'Desligado: a senha é recuperada só pelo código'}</dd></div><div><dt>Cobrança</dt><dd>${d.pagamento ? 'Ligada' : 'Manual: você combina e libera por aqui'}</dd></div></dl></section>`}

    ${aba === 'empresas' && html`<p class="t-2a t-num">${plural(d.empresas.length, 'empresa', 'empresas')}</p><ul class="lista">${d.empresas.map((e) => html`<li key=${e.id}><button type="button" class="linha-empresa" onClick=${() => setEmpresa(e)}><span class="linha-analise__texto"><strong>${e.nome}</strong><span><span>${d.planos.find((p) => p.id === e.plano).nome}</span><span class="t-num">${plural(e.noMes, 'análise', 'análises')} no mês</span><span class="so-largo">${e.email}</span></span></span>
      <span class=${'situacao' + (['vencido', 'suspenso'].includes(e.situacao) ? ' situacao--alerta' : '')}>${e.situacao === 'avaliacao' ? '' : SITUACAO[e.situacao]}${e.ate && e.situacao === 'ativo' ? ' até ' + dataCurta(e.ate) : ''}</span><${Icone} nome="direita"/></button></li>`)}</ul>`}
    ${aba === 'limites' && html`<${Limites} d=${d} agir=${agir}/>`}
    ${aba === 'custo' && html`<p class="t-2a">Estimativa com os preços públicos de dezembro de 2026. O valor certo é o da fatura do provedor.</p>${d.gasto.length ? html`<div class="rolagem"><table class="tabela-uso"><thead><tr><th scope="col">Mês</th><th scope="col">Modelo</th><th scope="col">Análises</th><th scope="col">Tokens</th><th scope="col">Custo</th></tr></thead><tbody>${d.gasto.map((g) => html`<tr key=${g.mes + g.modelo}><th scope="row">${mesPorExtenso(g.mes)}</th><td>${g.modelo}</td><td>${numero(g.analises)}</td><td>${numero(g.entrada + g.saida)}</td><td>${g.custo == null ? 'sem preço' : 'US$ ' + g.custo.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td></tr>`)}</tbody></table></div>` : html`<p class="nada">Nenhuma chamada à IA ainda.</p>`}`}
    ${aba === 'erros' && html`<p class="t-2a">Os últimos 60. Somem sozinhos depois de 90 dias.</p>${d.erros.length ? html`<ul class="lista">${d.erros.map((e, i) => html`<li key=${i} class="erro-linha"><strong>${e.resolver || e.codigo}</strong><span class="t-3a">${e.onde}${e.empresa ? ', ' + e.empresa : ''}, ${dataHora(e.em)}</span><p class="t-menor t-2a">${e.resolver ? e.codigo + ': ' : ''}${e.mensagem}</p></li>`)}</ul><div><${Botao} onClick=${() => agir({ acao: 'limpar_erros' }, 'Registro limpo')}>Limpar o registro<//></div>` : html`<p class="nada">Nenhum erro registrado.</p>`}`}
    </main><${Empresa} e=${empresa} d=${d} agir=${agir} aoFechar=${() => setEmpresa(null)}/></div>`;
}

function Empresa({ e, d, agir, aoFechar }) {
  const [plano, setPlano] = useState('inicial'), [dias, setDias] = useState('30'), [extra, setExtra] = useState('0');
  useEffect(() => { if (e) { setPlano(e.plano === 'avaliacao' ? 'inicial' : e.plano); setDias('30'); setExtra(String(e.extra)); } }, [e]);
  if (!e) return html`<${Dialogo} aberto=${false}/>`;
  const fazer = async (dados, aviso) => { if (await agir({ empresa: e.id, ...dados }, aviso)) aoFechar(); };
  return html`<${Dialogo} aberto aoFechar=${aoFechar} titulo=${e.nome}><div class="formulario">
    <dl class="detalhes"><div><dt>Dono</dt><dd>${e.email}</dd></div><div><dt>Situação</dt><dd>${SITUACAO[e.situacao]}${e.ate ? ', até ' + dataCurta(e.ate) : ''}</dd></div><div><dt>Uso</dt><dd>${numero(e.noMes)} no mês, ${numero(e.noTotal)} no total, ${plural(e.usuarios, 'usuário', 'usuários')}</dd></div><div><dt>Desde</dt><dd>${dataCurta(e.criadaEm)}</dd></div></dl>
    <${Campo} rotulo="Plano" value=${plano} onChange=${(x) => setPlano(x.target.value)} opcoes=${d.planos.map((p) => ({ id: p.id, nome: p.nome + (p.preco ? ', ' + reais(p.preco) : '') }))}/>
    ${plano !== 'avaliacao' && html`<${Campo} rotulo="Dias de validade" inputmode="numeric" value=${dias} onInput=${(x) => setDias(x.target.value.replace(/\D/g, ''))} ajuda=${e.plano === plano && e.situacao === 'ativo' ? 'Soma aos dias que ainda faltam.' : 'Conta a partir de hoje.'}/>`}
    <${Botao} tipo="forte" onClick=${() => fazer({ acao: 'plano', plano, dias: Number(dias) }, 'Plano de ' + e.nome + ' atualizado')}>Salvar plano<//>
    <${Campo} rotulo="Análises extras" inputmode="numeric" value=${extra} onInput=${(x) => setExtra(x.target.value.replace(/\D/g, ''))} ajuda="Somadas ao limite do plano, todo mês."/>
    <div class="acoes-linha"><${Botao} disabled=${extra === '' || Number(extra) === e.extra} onClick=${() => fazer({ acao: 'extra', extra: Number(extra) }, 'Análises extras salvas')}>Salvar extras<//>
      ${e.situacao === 'suspenso' ? html`<${Botao} onClick=${() => fazer({ acao: 'reativar' }, e.nome + ' voltou a ter acesso')}>Reativar<//>` : html`<${Botao} tipo="perigo" onClick=${() => fazer({ acao: 'suspender' }, e.nome + ' foi suspensa')}>Suspender análises<//>`}</div></div><//>`;
}

function Limites({ d, agir }) {
  const [v, setV] = useState(() => Object.fromEntries(d.planos.map((p) => [p.id, { analises: String(p.analises), usuarios: String(p.usuarios), regras: String(p.regras) }]))), [teto, setTeto] = useState(String(d.tetoDia));
  const mudar = (id, c) => (e) => setV({ ...v, [id]: { ...v[id], [c]: e.target.value.replace(/\D/g, '') } });
  return html`<section class="parte parte--primeira"><p class="t-2a">Os preços são R$ 49, R$ 99 e R$ 299. Os limites abaixo valem na hora, para todas as empresas.</p>
      <div class="limites-form">${d.planos.map((p) => html`<fieldset key=${p.id}><legend class="t-3">${p.nome}</legend>${[['analises', p.id === 'avaliacao' ? 'Análises no total' : 'Análises por mês'], ['usuarios', 'Usuários'], ['regras', 'Regras']].map(([c, rot]) => html`<${Campo} key=${c} rotulo=${rot} inputmode="numeric" value=${v[p.id][c]} onInput=${mudar(p.id, c)}/>`)}</fieldset>`)}</div>
      <div><${Botao} tipo="forte" onClick=${() => agir({ acao: 'limites', planos: Object.fromEntries(Object.entries(v).map(([id, x]) => [id, Object.fromEntries(Object.entries(x).map(([c, n]) => [c, Number(n)]))])) }, 'Limites salvos')}>Salvar limites<//></div></section>
    <section class="parte"><h2 class="t-2">Teto diário da plataforma</h2><p class="t-2a">Protege a sua conta de IA: ao chegar neste total no dia, somando todas as empresas, as análises param até o dia seguinte.</p>
      <div class="formulario formulario--curto"><${Campo} rotulo="Análises por dia" inputmode="numeric" value=${teto} onInput=${(e) => setTeto(e.target.value.replace(/\D/g, ''))}/><div><${Botao} disabled=${!teto || Number(teto) === d.tetoDia} onClick=${() => agir({ acao: 'teto', teto: Number(teto) }, 'Teto salvo')}>Salvar teto<//></div></div></section>`;
}
