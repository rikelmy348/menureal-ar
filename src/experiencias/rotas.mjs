/* =========================================================================
   MenuReal: API das páginas de produto. Sempre com ?loja=slug e o login da loja.
     GET    /api/experiencias                     produtos da loja, situação das páginas e da IA
     POST   /api/experiencias                     { produto } ou { novo: { nome, … } }  → cria a página
                                                  { produto, acao: ativar | desativar | esgotado | disponivel }
     DELETE /api/experiencias?produto=id          apaga o produto e a página
     GET    /api/experiencias/<codigo>            para o editor
     PUT    /api/experiencias/<codigo>            { versao, base, conteudo }  grava o rascunho
     POST   /api/experiencias/<codigo>/publicar   { versao, og }
     POST   /api/experiencias/<codigo>/fotos      multipart: g, m, p (três tamanhos da mesma foto) ou og
     POST   /api/experiencias/<codigo>/analisar   { fotos: [ids], pistas }  a IA lê as fotos (resposta demorada)
     POST   /api/experiencias/<codigo>/descrever  multipart: ponto (id), anotacao, recorte (imagem) · ou alvo=produto
     GET    /api/experiencias/<codigo>/numeros    visitas, pontos mais vistos, cliques nos botões
   ========================================================================= */
import { autorizar, ehMestre, lerSlug } from '../lib/comum.mjs';
import { dentroDoLimite, lerConfig } from '../lib/banco.mjs';
import { conferirPublicacao, novoId } from '../../public/assets/exp/conteudo.mjs';
import { LIMITE_IA, apagarProduto, buscar, contarIA, criar, listar, lojaPorSlug, mudarSituacao, numeros, paraEditar, publicar, salvar, usoDaIA, usoDeTodas } from './banco.mjs';
import { MAX_FOTOS_POR_LEITURA, descreverPonto, descreverProduto, lerFotos } from './ia.mjs';
import { conferirFoto, guardarFoto, lerParaIA, limparFotos, paraBase64 } from './fotos.mjs';
import { anotarSaude, conferirSozinho, situacaoDaIA, testar } from '../ia/saude.mjs';
import { estadoDaIA } from '../ia/index.mjs';
import { ErroIA } from '../ia/erros.mjs';
import { agora, erro, lerCorpo, responder, responderDevagar, responderErro } from './http.mjs';

const LEITURAS_POR_DIA = 300;        // de todas as lojas juntas: uma trava contra conta alta
const FOTOS_POR_HORA = 200;          // por loja: ninguém enche o armazenamento de propósito
const metodo = (req, ...aceitos) => { if (!aceitos.includes(req.method)) throw erro(405, 'metodo', 'Use ' + aceitos.join(' ou ') + '.'); };

export default async function experiencias(req, env, ctx) {
  try {
    const partes = new URL(req.url).pathname.replace(/\/+$/, '').split('/').slice(3).map((p) => { try { return decodeURIComponent(p); } catch { return ''; } });
    if (partes[0] === 'ia') return await iaDoDono(req, env);
    const slug = lerSlug(req);
    if (!slug) throw erro(400, 'sem_loja', 'Informe a loja.');
    await autorizar(req, env, slug);
    const loja = await lojaPorSlug(env, slug);
    if (!loja) throw erro(404, 'loja', 'Loja não encontrada.');
    const [codigo, acao] = partes;
    if (!codigo) return await colecao(req, env, ctx, loja);

    const achado = await buscar(env, codigo, slug);
    if (!achado) throw erro(404, 'nao_encontrada', 'Esta página não existe mais.');
    if (!acao) return await uma(req, env, loja, achado);
    if (acao === 'numeros') { metodo(req, 'GET'); return responder(await numeros(env, slug, codigo)); }
    metodo(req, 'POST');
    if (acao === 'fotos') return await enviarFoto(req, env, loja, achado);
    if (acao === 'publicar') return await colocarNoAr(req, env, ctx, loja, achado);
    if (acao === 'analisar') return await analisar(req, env, ctx, loja, achado);
    if (acao === 'descrever') return await descrever(req, env, loja, achado);
    throw erro(404, 'endereco', 'Endereço não encontrado.');
  } catch (e) { return responderErro(e); }
}

async function colecao(req, env, ctx, loja) {
  metodo(req, 'GET', 'POST', 'DELETE');
  if (req.method === 'GET') {
    ctx.waitUntil(conferirSozinho(env).catch((e) => console.error('ia: teste sozinho', e)));
    return responder({ loja: paraPainel(loja), produtos: await listar(env, loja.slug), ia: { situacao: await situacaoDaIA(env), ...(await usoDaIA(env, loja)) } });
  }
  if (req.method === 'DELETE') {
    const codigo = await apagarProduto(env, loja.slug, String(new URL(req.url).searchParams.get('produto') || '').slice(0, 80));
    if (codigo) ctx.waitUntil(limparFotos(env, loja.slug, codigo).catch((e) => console.error('limparFotos', e)));
    return responder({ ok: true });
  }
  const d = await lerCorpo(req, 20_000);
  if (d.acao) { await mudarSituacao(env, loja.slug, String(d.produto || '').slice(0, 80), d.acao); return responder({ ok: true }); }
  if (!d.produto && !d.novo) throw erro(400, 'sem_produto', 'Diga qual é o produto.');
  const codigo = await criar(env, loja, d);
  return responder(paraEditar(await buscar(env, codigo, loja.slug)), 201);
}
const paraPainel = (l) => ({ slug: l.slug, nome: l.nome, tipo: l.tipo, whatsapp: l.whatsapp, categorias: l.categorias, visual: l.visual, pedido: { parcelas: l.pedido.parcelas }, situacao: l.situacao });

async function uma(req, env, loja, achado) {
  metodo(req, 'GET', 'PUT');
  if (req.method === 'GET') return responder({ ...paraEditar(achado), loja: paraPainel(loja), ia: { situacao: await situacaoDaIA(env), ...(await usoDaIA(env, loja)) } });
  return responder(await salvar(env, achado, await lerCorpo(req)));
}

async function enviarFoto(req, env, loja, achado) {
  if (!(await dentroDoLimite(env, 'exp-foto:' + loja.slug, FOTOS_POR_HORA, 36e5))) throw erro(429, 'muitas', 'Muitas fotos em pouco tempo. Espere alguns minutos e continue.');
  let f;
  try { f = await req.formData(); } catch { throw erro(400, 'envio', 'A foto não chegou inteira. Tente de novo.'); }
  const bytes = async (k) => { const x = f.get(k); return x && typeof x !== 'string' ? new Uint8Array(await x.arrayBuffer()) : null; };
  const codigo = achado.linha.codigo;
  const og = await bytes('og');
  if (og) { const i = conferirFoto(og, 'm'); return responder({ url: await guardarFoto(env, loja.slug, codigo, 'og-' + Date.now().toString(36), og, i) }, 201); }
  const id = novoId(), r = { id };
  const lidas = [];
  for (const k of ['g', 'm', 'p']) { const b = await bytes(k); lidas.push([k, b, conferirFoto(b, k)]); }
  for (const [k, b, i] of lidas) r[k] = await guardarFoto(env, loja.slug, codigo, id + '-' + k, b, i);
  return responder({ ...r, l: lidas[0][2].largura, a: lidas[0][2].altura }, 201);
}

async function colocarNoAr(req, env, ctx, loja, achado) {
  const d = await lerCorpo(req, 5000), e = achado.linha;
  if (Number(d.versao) !== e.versao) throw erro(409, 'versao_antiga', 'Este produto foi alterado em outra aba ou aparelho. Recarregue antes de publicar.');
  if (['vencido', 'bloqueado'].includes(loja.situacao)) throw erro(403, 'plano', 'O plano da loja não está ativo. Escolha um plano para publicar.');
  const ed = paraEditar(achado), faltas = conferirPublicacao(ed.conteudo, ed.base, loja).filter((f) => f.nivel === 'erro');
  if (faltas.length) throw erro(422, 'incompleto', faltas[0].texto, { faltas });
  const publicadaEm = await publicar(env, achado, loja, d.og);
  ctx.waitUntil((async () => {
    const novo = await buscar(env, e.codigo, loja.slug);
    if (!novo) return;
    const usadas = new Set([novo.linha.rascunho, novo.linha.publicado, novo.produto.opcoes].join(' ').match(/api\/arquivo\/imagens\/[\w./-]+/g) || []);
    await limparFotos(env, loja.slug, e.codigo, usadas);
  })().catch((x) => console.error('limparFotos', x)));
  return responder({ publicadaEm, versao: e.versao, endereco: '/p/' + e.codigo });
}

// ---------------------------------------------------------------------------
// IA
// ---------------------------------------------------------------------------
async function podeUsarIA(env, loja, mestre) {
  if (!estadoDaIA(env).ligada) throw new ErroIA('nao_configurada');
  const uso = await usoDaIA(env, loja);
  if (!mestre && uso.usados >= uso.limite) {
    throw erro(403, 'limite_ia', uso.limite === 0 ? 'O plano da loja não está ativo.' : uso.porMes ? 'Você já usou as ' + uso.limite + ' leituras com IA deste mês. O limite renova no dia 1º. Os pontos podem ser criados à mão.'
      : 'Você já usou as ' + uso.limite + ' leituras com IA do teste grátis. Os pontos podem ser criados à mão.');
  }
}
const comoErro = async (env, e) => { if (e instanceof ErroIA) { await anotarSaude(env, e.codigo); console.error('ia', e.codigo, e.tecnico); return erro(e.status, 'ia_' + e.codigo, e.message); } return e; };
const informacoes = (ed, pistas = '') => ({ nome: ed.base.nome, categoria: ed.base.categoria, descricao: ed.conteudo.descricao, specs: ed.conteudo.specs.filter((s) => s.nome && s.valor), materiais: ed.conteudo.materiais.filter((s) => s.nome && s.valor), medidas: ed.conteudo.medidas, pistas: String(pistas || '').trim().slice(0, 1500) });

async function analisar(req, env, ctx, loja, achado) {
  const d = await lerCorpo(req, 5000), mestre = ehMestre(req, env), ed = paraEditar(achado), codigo = ed.codigo;
  const fotos = ed.conteudo.fotos.filter((f) => !Array.isArray(d.fotos) || !d.fotos.length || d.fotos.includes(f.id)).slice(0, MAX_FOTOS_POR_LEITURA);
  if (!fotos.length) throw erro(400, 'sem_foto', 'Envie uma foto primeiro.');
  try { await podeUsarIA(env, loja, mestre); } catch (e) { throw await comoErro(env, e); }
  if (!mestre && !(await dentroDoLimite(env, 'ia:' + loja.slug, 12, 36e5))) throw erro(429, 'muitas', 'Muitas leituras seguidas. Espere alguns minutos.');
  if (!(await dentroDoLimite(env, 'ia:todas', LEITURAS_POR_DIA, 864e5))) throw erro(429, 'muitas', 'A IA atingiu o limite de hoje. Tente amanhã ou crie os pontos à mão.');
  const trabalho = (async () => {
    try {
      const imagens = (await Promise.all(fotos.map((f) => lerParaIA(env, f.m))));
      if (imagens.some((i) => !i)) throw erro(404, 'foto_sumiu', 'Uma das fotos não está mais guardada. Envie de novo.');
      const r = await lerFotos(env, { imagens, ids: fotos.map((f) => f.id), info: { ...informacoes(ed, d.pistas), categorias: loja.categorias }, existentes: ed.conteudo.pontos });
      const leitura = { id: novoId(), em: agora(), ...r.resultado };
      await env.DB.prepare('UPDATE experiencias SET leitura = ? WHERE codigo = ? AND loja = ?').bind(JSON.stringify(leitura), codigo, loja.slug).run();
      if (!mestre) await contarIA(env, loja.slug, r.uso);
      await anotarSaude(env);
      return { leitura, ia: { situacao: 'ligada', ...(await usoDaIA(env, loja)) } };
    } catch (e) { throw await comoErro(env, e); }
  })();
  ctx.waitUntil(trabalho.catch(() => {}));      // se o celular fechar, a leitura termina e fica guardada
  return responderDevagar(trabalho);
}

async function descrever(req, env, loja, achado) {
  let f;
  try { f = await req.formData(); } catch { throw erro(400, 'envio', 'O pedido não chegou inteiro. Tente de novo.'); }
  const mestre = ehMestre(req, env), ed = paraEditar(achado), campo = (k, max) => { const v = f.get(k); return typeof v === 'string' ? v.trim().slice(0, max) : ''; };
  if (!estadoDaIA(env).ligada) throw await comoErro(env, new ErroIA('nao_configurada'));
  if (['vencido', 'bloqueado'].includes(loja.situacao) && !mestre) throw erro(403, 'plano', 'O plano da loja não está ativo.');
  if (!mestre && !(await dentroDoLimite(env, 'ia-texto:' + loja.slug, 60, 36e5))) throw erro(429, 'muitas', 'Muitos textos seguidos. Espere alguns minutos.');
  if (!(await dentroDoLimite(env, 'ia-texto:todas', LEITURAS_POR_DIA * 6, 864e5))) throw erro(429, 'muitas', 'A IA atingiu o limite de hoje. Escreva à mão ou tente amanhã.');
  const info = informacoes(ed, campo('pistas', 1500));
  const trabalho = (async () => {
    try {
      let r;
      if (campo('alvo', 10) === 'produto') {
        const imagens = (await Promise.all(ed.conteudo.fotos.slice(0, 2).map((x) => lerParaIA(env, x.m)))).filter(Boolean);
        if (!imagens.length) throw erro(400, 'sem_foto', 'Envie uma foto primeiro.');
        r = await descreverProduto(env, { imagens, info, pontos: ed.conteudo.pontos.filter((p) => p.situacao === 'publicado' && p.titulo) });
      } else {
        const foto = ed.conteudo.fotos.find((x) => x.id === campo('foto', 16)), rec = f.get('recorte');
        if (!foto || !rec || typeof rec === 'string') throw erro(400, 'sem_recorte', 'Não consegui ler esta parte da foto. Tente de novo.');
        const b = new Uint8Array(await rec.arrayBuffer()), i = conferirFoto(b, 'm'), inteira = await lerParaIA(env, foto.p);
        r = await descreverPonto(env, { imagens: [{ tipo: i.tipo, largura: i.largura, altura: i.altura, base64: paraBase64(b) }, ...(inteira ? [inteira] : [])], info, anotacao: campo('anotacao', 500), titulo: campo('titulo', 60) });
      }
      await anotarSaude(env);
      return r.resultado;
    } catch (e) { throw await comoErro(env, e); }
  })();
  return responderDevagar(trabalho);
}

/** GET /api/experiencias/ia → situação para o dono da plataforma · POST → testa a chave agora (código mestre) */
async function iaDoDono(req, env) {
  metodo(req, 'GET', 'POST');
  if (!ehMestre(req, env)) throw erro(401, 'codigo', 'Código de acesso incorreto.');
  if (req.method === 'POST') return responder({ teste: await testar(env) });
  return responder({ ...estadoDaIA(env), situacao: await situacaoDaIA(env), teste: await lerConfig(env, 'ia_teste'), uso: await usoDeTodas(env), limites: { ...LIMITE_IA, porDia: LEITURAS_POR_DIA } });
}
