/* =========================================================================
   Menu Real Vision: análises (enviar, processar, consultar, corrigir, apagar)
   ========================================================================= */
import { dentroDoLimite, lerConfig, mesBrasil, diaBrasil } from '../lib/banco.mjs';
import { ErroVision, agora, lerJson, novoId, responder, responderDevagar, texto } from './http.mjs';
import { exigir, pode } from './sessao.mjs';
import { exigirVaga } from './planos.mjs';
import { registrarErro } from './banco.mjs';
import { apagarFotos, chaveDaFoto, conferirFoto, guardar, lerCabecalho, lerFoto, MAX_FOTO, MAX_MINI, paraBase64, responderFoto, semMetadados } from './imagens.mjs';
import { ehModulo, MODULOS, ESCOLHA_DO_MODULO } from './modulos/index.mjs';
import { perguntar } from './ia/index.mjs';
import { anotarSaude, situacaoDaIA } from './ia/saude.mjs';
import { ErroIA } from './ia/erros.mjs';
import { ESQUEMA_ESCOLHA, conferirAnalise, conferirEscolha, montarEsquema } from './ia/esquema.mjs';
import { montarAnalise, VERSAO } from './ia/instrucoes.mjs';
import { regrasAtivas } from './regras.mjs';
import { contarPendencias } from '../../public/vision/estatico/js/catalogo.mjs';

const PARADA = 4 * 60e3;         // sem novidade por 4 minutos: a análise foi interrompida
export const TETO_DIA = 300;     // análises por dia em toda a plataforma (protege a conta de IA); o dono muda no painel
const JUNTAS = 4;                // análises ao mesmo tempo por empresa: também impede passar do limite com pedidos simultâneos

async function exigirIA(env) {
  const s = await situacaoDaIA(env);
  if (s === 'desligada') throw new ErroIA('nao_configurada');
  if (s === 'fora') throw new ErroVision(503, 'ia_fora', 'A análise com IA está fora do ar no momento. Já registramos o erro. Tente de novo mais tarde.');
}
export async function buscarAnalise(env, empresaId, id) {
  const a = await env.DB.prepare('SELECT * FROM vision_analises WHERE id = ? AND empresa_id = ?').bind(id, empresaId).first();
  if (!a) throw new ErroVision(404, 'nao_encontrada', 'Análise não encontrada.');
  return a;
}
const imagemDa = (env, a) => env.DB.prepare('SELECT * FROM vision_imagens WHERE analise_id = ? AND empresa_id = ?').bind(a.id, a.empresa_id).first();
const parada = (a) => a.status === 'processando' && Date.parse(a.atualizada_em) < Date.now() - PARADA;
export const lerResultado = (t) => { try { return t ? JSON.parse(t) : null; } catch { return null; } };

// ---------------------------------------------------------------------------
// POST /analises   (multipart: foto, mini, modulo, contexto, comparar)
// ---------------------------------------------------------------------------
export async function enviarAnalise(req, env, { sessao }) {
  exigir(sessao, 'analisar');
  await exigirIA(env);
  await exigirVaga(env, sessao.empresa);
  if (!(await dentroDoLimite(env, 'vision:enviar:' + sessao.empresa.id, 60, 36e5))) throw new ErroVision(429, 'muitos_envios', 'Muitas fotos enviadas nesta hora. Espere um pouco e tente de novo.', { esperar: 600 });
  if (Number(req.headers.get('content-length') || 0) > MAX_FOTO + MAX_MINI + 20_000) throw new ErroVision(413, 'foto_grande', 'A foto passou de 4 MB. Envie uma versão menor.');
  let f;
  try { f = await req.formData(); } catch { throw new ErroVision(400, 'envio_invalido', 'O envio falhou no meio do caminho. Tente de novo.'); }
  const foto = f.get('foto');
  if (!foto || typeof foto === 'string') throw new ErroVision(400, 'sem_foto', 'Escolha uma foto.');
  if (foto.size > MAX_FOTO) throw new ErroVision(413, 'foto_grande', 'A foto passou de 4 MB. Envie uma versão menor.');
  const bytes = semMetadados(new Uint8Array(await foto.arrayBuffer()));
  const info = conferirFoto(bytes);
  const pedido = String(f.get('modulo') || 'auto');
  if (pedido !== 'auto' && !ehModulo(pedido)) throw new ErroVision(400, 'modulo_invalido', 'Escolha um tipo de análise.');

  const anterior = texto(f.get('comparar'), 40);
  let modulo = pedido;
  if (anterior) {
    const antes = await buscarAnalise(env, sessao.empresa.id, anterior);
    if (antes.status !== 'concluida') throw new ErroVision(409, 'anterior_incompleta', 'A análise anterior ainda não terminou.');
    modulo = antes.modulo;                          // comparação usa sempre o mesmo tipo da anterior
  }

  let mini = f.get('mini');
  mini = mini && typeof mini !== 'string' && mini.size <= MAX_MINI ? new Uint8Array(await mini.arrayBuffer()) : null;
  if (mini && (lerCabecalho(mini) || {}).tipo !== 'image/jpeg') mini = null;

  const id = novoId('an');
  await gravarFoto(env, sessao, id, bytes, info, mini, { modulo, contexto: texto(f.get('contexto'), 500), comparada: anterior });
  return responder({ id }, 201);
}

async function gravarFoto(env, sessao, id, bytes, info, mini, { modulo, contexto, comparada = '', refeita = '' }) {
  const imagemId = novoId('im');
  const e = sessao.empresa.id;
  const chave = chaveDaFoto(e, imagemId), chaveMini = mini ? chaveDaFoto(e, imagemId, true) : '';
  await guardar(env, chave, bytes, info.tipo);
  if (mini) await guardar(env, chaveMini, mini, 'image/jpeg');
  await env.DB.batch([
    env.DB.prepare('INSERT INTO vision_analises (id, empresa_id, usuario_id, modulo_pedido, contexto, comparada_com, refeita_de) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, e, sessao.usuario.id, modulo, contexto, comparada, refeita),
    env.DB.prepare('INSERT INTO vision_imagens (id, empresa_id, analise_id, tipo, largura, altura, bytes, chave, chave_mini) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(imagemId, e, id, info.tipo, info.largura, info.altura, bytes.length, chave, chaveMini)
  ]);
}

// ---------------------------------------------------------------------------
// POST /analises/:id/processar   a tela espera a resposta e acompanha as etapas por GET
// ---------------------------------------------------------------------------
export async function processarAnalise(req, env, { sessao, params, ctx }) {
  exigir(sessao, 'analisar');
  const a = await buscarAnalise(env, sessao.empresa.id, params.id);
  if (a.status === 'concluida' || a.status === 'sem_resultado') return responder({ analise: await montar(env, sessao, a) });
  await exigirVaga(env, sessao.empresa);
  await exigirTeto(env);
  // trava: só um pedido por vez processa a mesma análise, e poucas ao mesmo tempo por empresa
  const r = await env.DB.prepare(`UPDATE vision_analises SET status = 'processando', etapa = 'lendo', tentativas = tentativas + 1, erro = '', erro_codigo = '', atualizada_em = ?1
      WHERE id = ?2 AND empresa_id = ?3 AND (status IN ('recebida', 'falhou') OR (status = 'processando' AND atualizada_em < ?4))
        AND (SELECT count(*) FROM vision_analises WHERE empresa_id = ?3 AND status = 'processando' AND atualizada_em >= ?4) < ?5`)
    .bind(agora(), a.id, sessao.empresa.id, new Date(Date.now() - PARADA).toISOString(), JUNTAS).run();
  if (!r.meta.changes) {
    const atual = await buscarAnalise(env, sessao.empresa.id, a.id);
    if (atual.status === 'recebida' || atual.status === 'falhou') throw new ErroVision(429, 'muitas_juntas', 'Já há ' + JUNTAS + ' análises em andamento na empresa. Espere uma terminar. A foto está guardada.', { esperar: 30 });
    return responder({ analise: await montar(env, sessao, atual) }, 202);
  }

  const trabalho = executar(env, sessao, a);
  if (ctx && ctx.waitUntil) ctx.waitUntil(trabalho);          // se a conexão cair, ainda tem alguns segundos para terminar
  return responderDevagar(trabalho.then(async () => ({ analise: await montar(env, sessao, await buscarAnalise(env, sessao.empresa.id, a.id)) })));
}

async function exigirTeto(env) {
  const teto = Number(await lerConfig(env, 'vision_teto_dia')) || TETO_DIA;
  const inicio = new Date(diaBrasil() + 'T03:00:00.000Z').toISOString();
  const hoje = await env.DB.prepare('SELECT count(*) AS n FROM vision_consumo WHERE criado_em >= ?').bind(inicio).first();
  if (hoje.n >= teto) {
    await registrarErro(env, { onde: 'analise', codigo: 'teto_diario', mensagem: 'A plataforma chegou ao teto de ' + teto + ' análises no dia.' });
    throw new ErroVision(503, 'teto_diario', 'A plataforma chegou ao limite de análises de hoje. Sua foto está guardada: tente de novo amanhã.');
  }
}

const marcarEtapa = (env, id, etapa, modulo = null) => env.DB.prepare('UPDATE vision_analises SET etapa = ?, modulo = coalesce(?, modulo), atualizada_em = ? WHERE id = ?').bind(etapa, modulo, agora(), id).run();

async function executar(env, sessao, a) {
  const gasto = { entrada: 0, saida: 0, provedor: '', modelo: '' };
  const somar = (u) => { if (u) { gasto.entrada += u.entrada; gasto.saida += u.saida; } };
  let modulo = a.modulo || (ehModulo(a.modulo_pedido) ? a.modulo_pedido : '');
  try {
    const img = await imagemDa(env, a);
    const bytes = img && (await lerFoto(env, img.chave));
    if (!bytes) throw new ErroVision(404, 'foto_ausente', 'A foto não está mais disponível. Envie de novo.');
    const principal = { tipo: img.tipo, largura: img.largura, altura: img.altura, base64: paraBase64(bytes) };

    if (!modulo) {
      await marcarEtapa(env, a.id, 'escolhendo');
      // para escolher o tipo basta a miniatura: mais rápido e mais barato
      const mini = img.chave_mini && (await lerFoto(env, img.chave_mini));
      const cab = mini && lerCabecalho(mini);
      const pequena = cab ? { tipo: cab.tipo, largura: cab.largura, altura: cab.altura, base64: paraBase64(mini) } : principal;
      const escolher = (rapido) => perguntar(env, { imagens: [pequena], esquema: ESQUEMA_ESCOLHA, rapido, maxTokens: 2000, tempo: 30_000, tempoTotal: 45_000,
        montar: () => ({ sistema: ESCOLHA_DO_MODULO, texto: 'Qual é o tipo de análise desta foto?' + (a.contexto ? '\nO usuário escreveu: ' + a.contexto : '') }), conferir: conferirEscolha });
      let e;
      try { e = await escolher(true); } catch (x) {
        // o modelo rápido não está liberado nesta conta: o principal também sabe escolher
        if (!(x instanceof ErroIA) || !['modelo_inexistente', 'sem_permissao', 'requisicao_recusada'].includes(x.codigo)) throw x;
        await registrarErro(env, { empresaId: a.empresa_id, onde: 'ia', codigo: x.codigo, mensagem: x.tecnico + ' (escolha do tipo feita com o modelo principal)' });
        e = await escolher(false);
      }
      somar(e.uso);
      modulo = e.resultado.modulo;
    }
    await marcarEtapa(env, a.id, 'analisando', modulo);

    let comparacao = null;
    const imagens = [principal];
    if (a.comparada_com) {
      const antes = await env.DB.prepare('SELECT * FROM vision_analises WHERE id = ? AND empresa_id = ?').bind(a.comparada_com, a.empresa_id).first();
      const imgAntes = antes && (await imagemDa(env, antes));
      const bAntes = imgAntes && (await lerFoto(env, imgAntes.chave));
      if (!bAntes) throw new ErroVision(409, 'anterior_ausente', 'A foto anterior foi apagada. Faça uma análise nova, sem comparação.');
      imagens.unshift({ tipo: imgAntes.tipo, largura: imgAntes.largura, altura: imgAntes.altura, base64: paraBase64(bAntes) });
      comparacao = { quando: new Date(Date.parse(antes.criada_em) - 3 * 36e5).toISOString().slice(0, 10).split('-').reverse().join('/') };
    }
    const regras = await regrasAtivas(env, a.empresa_id, modulo);
    const r = await perguntar(env, {
      imagens, esquema: montarEsquema(modulo, { comparacao: Boolean(comparacao) }),
      montar: ({ vistas }) => montarAnalise({ modulo, vistas, empresa: sessao.empresa, regras, contexto: a.contexto, comparacao }),
      conferir: (dados, { vistas }) => conferirAnalise(dados, { modulo, vista: vistas[vistas.length - 1], comparacao: Boolean(comparacao) })
    });
    somar(r.uso);
    gasto.provedor = r.provedor; gasto.modelo = r.modelo;
    for (const f of r.falhas) await registrarErro(env, { empresaId: a.empresa_id, onde: 'ia', codigo: f.codigo, mensagem: f.tecnico + ' (resolvido na nova tentativa)' });
    await marcarEtapa(env, a.id, 'conferindo');
    await anotarSaude(env);

    const analisavel = r.resultado.foto.analisavel;
    const json = JSON.stringify(r.resultado);
    await env.DB.batch([
      env.DB.prepare(`UPDATE vision_analises SET status = ?, etapa = '', modulo = ?, titulo = ?, resultado_ia = ?, resultado = ?, pendencias = ?, provedor = ?, modelo = ?, instrucoes = ?,
          atualizada_em = ?, concluida_em = ? WHERE id = ?`)
        .bind(analisavel ? 'concluida' : 'sem_resultado', modulo, r.resultado.titulo, json, json, analisavel ? contarPendencias(r.resultado) : 0, r.provedor, r.modelo, VERSAO, agora(), agora(), a.id),
      consumo(env, a, modulo, analisavel ? 1 : 0, gasto)      // foto sem leitura não desconta do limite
    ]);
  } catch (e) {
    const daIA = e instanceof ErroIA, conhecido = daIA || e instanceof ErroVision;
    if (daIA && e.uso) somar(e.uso);
    if (!conhecido) console.error('vision: análise', a.id, e);
    const comandos = [env.DB.prepare("UPDATE vision_analises SET status = 'falhou', etapa = '', erro_codigo = ?, erro = ?, atualizada_em = ? WHERE id = ?")
      .bind(conhecido ? e.codigo : 'erro_interno', conhecido ? e.message : 'Algo deu errado do nosso lado. Já registramos o erro. Tente de novo.', agora(), a.id)];
    if (gasto.entrada || gasto.saida) comandos.push(consumo(env, a, modulo, 0, gasto));
    await env.DB.batch(comandos);
    if (daIA) await anotarSaude(env, e.codigo);
    const falhas = (daIA && e.falhas) || [{ codigo: conhecido ? e.codigo : 'erro_interno', tecnico: (daIA && e.tecnico) || (e && e.message) }];
    for (const f of falhas) await registrarErro(env, { empresaId: a.empresa_id, onde: daIA ? 'ia' : 'analise', codigo: f.codigo, mensagem: f.tecnico });
  }
}
function consumo(env, a, modulo, conta, g) {
  return env.DB.prepare('INSERT INTO vision_consumo (id, empresa_id, analise_id, mes, conta, modulo, provedor, modelo, tokens_entrada, tokens_saida) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(novoId('co'), a.empresa_id, a.id, mesBrasil(), conta, modulo, g.provedor, g.modelo, g.entrada, g.saida);
}

// ---------------------------------------------------------------------------
// Consultar
// ---------------------------------------------------------------------------
async function montar(env, sessao, a) {
  const [img, autor, relatorios, antes] = (await env.DB.batch([
    env.DB.prepare('SELECT largura, altura FROM vision_imagens WHERE analise_id = ?').bind(a.id),
    env.DB.prepare('SELECT nome FROM vision_usuarios WHERE id = ?').bind(a.usuario_id),
    env.DB.prepare('SELECT id, numero, criado_em AS criadoEm FROM vision_relatorios WHERE analise_id = ? AND empresa_id = ? ORDER BY numero DESC').bind(a.id, a.empresa_id),
    env.DB.prepare('SELECT id, titulo, criada_em AS criadaEm FROM vision_analises WHERE id = ? AND empresa_id = ?').bind(a.comparada_com || '-', a.empresa_id)
  ])).map((r) => r.results);
  const interrompida = parada(a);
  return {
    id: a.id, status: interrompida ? 'falhou' : a.status, etapa: a.etapa, moduloPedido: a.modulo_pedido, modulo: a.modulo, titulo: a.titulo, contexto: a.contexto,
    pendencias: a.pendencias, resultado: lerResultado(a.resultado),
    erro: interrompida ? { codigo: 'interrompida', mensagem: 'A análise foi interrompida no meio. Tente de novo: ela não descontou do seu limite.' } : a.erro ? { codigo: a.erro_codigo, mensagem: a.erro } : null,
    foto: img[0] || null, autor: autor[0] ? autor[0].nome : 'Usuário removido', relatorios,
    comparadaCom: antes[0] || null, refeitaDe: a.refeita_de || '',
    modelo: a.modelo, instrucoes: a.instrucoes, criadaEm: a.criada_em, concluidaEm: a.concluida_em,
    podeEditar: pode(sessao, 'analisar'), podeApagar: pode(sessao, 'administrar') || (pode(sessao, 'analisar') && a.usuario_id === sessao.usuario.id)
  };
}
export async function verAnalise(req, env, { sessao, params }) {
  exigir(sessao, 'ver');
  return responder({ analise: await montar(env, sessao, await buscarAnalise(env, sessao.empresa.id, params.id)) });
}
export async function fotoDaAnalise(req, env, { sessao, params }) {
  exigir(sessao, 'ver');
  const img = await imagemDa(env, await buscarAnalise(env, sessao.empresa.id, params.id));
  if (!img) throw new ErroVision(404, 'foto_ausente', 'A foto não está mais disponível.');
  return responderFoto(req, env, img, new URL(req.url).searchParams.has('mini'));
}

// GET /analises?modulo=&status=&busca=&antes=     lista em páginas de 24
const POR_PAGINA = 24;
export async function listarAnalises(req, env, { sessao }) {
  exigir(sessao, 'ver');
  const q = new URL(req.url).searchParams;
  const onde = ['a.empresa_id = ?'], valores = [sessao.empresa.id];
  if (ehModulo(q.get('modulo'))) { onde.push('a.modulo = ?'); valores.push(q.get('modulo')); }
  if (q.get('status') === 'pendentes') onde.push("a.status = 'concluida' AND a.pendencias > 0");
  else if (q.get('status') === 'falhas') onde.push("a.status IN ('falhou', 'sem_resultado')");
  const busca = texto(q.get('busca'), 60);
  if (busca) {
    const t = '%' + busca.replace(/[\\%_]/g, (c) => '\\' + c) + '%';
    onde.push("(a.titulo LIKE ? ESCAPE '\\' OR a.contexto LIKE ? ESCAPE '\\')"); valores.push(t, t);
  }
  const antes = texto(q.get('antes'), 60);
  if (antes) { const [data, id] = antes.split('~'); onde.push('(a.criada_em < ? OR (a.criada_em = ? AND a.id < ?))'); valores.push(data, data, id || ''); }
  const limite = Math.min(POR_PAGINA, Math.max(1, Number(q.get('limite')) || POR_PAGINA));
  const { results } = await env.DB.prepare(`SELECT a.id, a.status, a.modulo, a.modulo_pedido, a.titulo, a.contexto, a.pendencias, a.erro, a.criada_em, a.atualizada_em, u.nome AS autor
      FROM vision_analises a LEFT JOIN vision_usuarios u ON u.id = a.usuario_id
      WHERE ${onde.join(' AND ')} ORDER BY a.criada_em DESC, a.id DESC LIMIT ${limite + 1}`).bind(...valores).all();
  const lista = results.slice(0, limite).map((a) => ({
    id: a.id, status: parada(a) ? 'falhou' : a.status, modulo: a.modulo || (a.modulo_pedido === 'auto' ? '' : a.modulo_pedido), titulo: a.titulo, contexto: a.contexto,
    pendencias: a.pendencias, erro: a.erro, autor: a.autor || 'Usuário removido', criadaEm: a.criada_em
  }));
  const ultima = lista[lista.length - 1];
  return responder({ analises: lista, proxima: results.length > limite ? ultima.criadaEm + '~' + ultima.id : '' });
}

/** Números da tela inicial. */
export async function painel(req, env, { sessao }) {
  exigir(sessao, 'ver');
  const e = sessao.empresa.id;
  const [totais, pendentes, recentes] = await env.DB.batch([
    env.DB.prepare("SELECT count(*) AS total, sum(CASE WHEN criada_em >= ? THEN 1 ELSE 0 END) AS semana FROM vision_analises WHERE empresa_id = ? AND status = 'concluida'").bind(new Date(Date.now() - 7 * 864e5).toISOString(), e),
    env.DB.prepare("SELECT id, titulo, modulo, pendencias, criada_em AS criadaEm FROM vision_analises WHERE empresa_id = ? AND status = 'concluida' AND pendencias > 0 ORDER BY criada_em DESC LIMIT 4").bind(e),
    env.DB.prepare(`SELECT a.id, a.status, a.modulo, a.titulo, a.pendencias, a.criada_em AS criadaEm, a.atualizada_em, u.nome AS autor FROM vision_analises a LEFT JOIN vision_usuarios u ON u.id = a.usuario_id
      WHERE a.empresa_id = ? ORDER BY a.criada_em DESC LIMIT 6`).bind(e)
  ]);
  return responder({
    total: totais.results[0].total || 0, semana: totais.results[0].semana || 0, pendentes: pendentes.results,
    recentes: recentes.results.map((a) => ({ ...a, status: parada(a) ? 'falhou' : a.status, autor: a.autor || 'Usuário removido', atualizada_em: undefined }))
  });
}

// ---------------------------------------------------------------------------
// POST /analises/:id/correcoes { acao, item, dados, lembrar }   correção humana, com histórico
// ---------------------------------------------------------------------------
const LISTAS = { e: 'elementos', c: 'caracteristicas', o: 'observacoes', p: 'perguntas', a: 'acoes', m: 'comparacao' };
/** Campos que uma pessoa pode corrigir em cada tipo de item, com o tamanho máximo. */
const EDITAVEL = {
  e: { nome: 80, detalhe: 220 }, c: { rotulo: 50, valor: 200 }, o: { titulo: 90, visto: 400, significado: 400 }, m: { titulo: 90, detalhe: 400 }, a: { acao: 160, motivo: 240 }
};
const OBRIGATORIO = { e: 'nome', c: 'valor', o: 'titulo', m: 'titulo', a: 'acao' };

export async function corrigirAnalise(req, env, { sessao, params }) {
  exigir(sessao, 'analisar');
  const d = await lerJson(req);
  const a = await buscarAnalise(env, sessao.empresa.id, params.id);
  if (a.status !== 'concluida') throw new ErroVision(409, 'nao_concluida', 'Só dá para corrigir uma análise concluída.');
  const r = lerResultado(a.resultado), original = lerResultado(a.resultado_ia);
  const acao = String(d.acao || ''), item = String(d.item || '');
  const quando = agora();
  let antes = null, depois = null;

  if (item === 'titulo' || item === 'resumo') {
    const v = texto(d.dados && d.dados.valor, item === 'titulo' ? 70 : 700);
    if (acao !== 'editar' || !v) throw new ErroVision(400, 'correcao_invalida', 'Escreva o texto novo.');
    antes = { valor: r[item] }; r[item] = v; depois = { valor: v };
  } else if (/^b\d+$/.test(item)) {
    const campo = r.bloco.campos.find((c) => c.id === item);
    const def = campo && MODULOS[r.modulo].bloco.campos.find((c) => c.chave === campo.chave);
    if (!def || acao !== 'editar' || !d.dados) throw new ErroVision(400, 'correcao_invalida', 'Não dá para fazer essa correção.');
    antes = { valor: campo.valor, itens: campo.itens };
    if (def.forma === 'lista') campo.itens = (Array.isArray(d.dados.itens) ? d.dados.itens : []).map((x) => texto(x, 120)).filter(Boolean).slice(0, 15);
    else if (def.forma === 'opcao') { if (!def.opcoes[d.dados.valor]) throw new ErroVision(400, 'correcao_invalida', 'Escolha uma das opções.'); campo.valor = d.dados.valor; }
    else if (def.forma === 'pontos') {
      const chaves = Object.keys(def.partes);
      campo.itens = (Array.isArray(d.dados.itens) ? d.dados.itens : []).slice(0, 15).map((x) => Object.fromEntries(chaves.map((k) => [k, texto(x && x[k], 300)]))).filter((x) => x[chaves[0]]);
    } else campo.valor = texto(d.dados.valor, def.forma === 'texto' ? 900 : 120);
    Object.assign(campo, { estado: 'corrigido', por: sessao.usuario.nome, em: quando });
    depois = { valor: campo.valor, itens: campo.itens };
  } else if (acao === 'adicionar' && ['e', 'c', 'o', 'a'].includes(item)) {
    const lista = r[LISTAS[item]];
    if (lista.length >= 40) throw new ErroVision(409, 'lista_cheia', 'Esta lista já tem itens demais.');
    const novo = lerCampos(item, d.dados);
    const n = Math.max(0, ...lista.map((x) => Number(String(x.id).slice(1)) || 0)) + 1;
    const extra = { e: { quantidade: 0, caixa: null }, c: { fonte: 'visivel' }, o: { tipo: tipoValido(r.modulo, d.dados.tipo), prioridade: 'media', caixa: null }, a: { prioridade: 'media' } }[item];
    lista.push({ ...(item === 'c' ? { rotulo: '' } : {}), ...(item === 'o' ? { visto: '', significado: '' } : {}), ...(item === 'e' ? { detalhe: '' } : {}), ...(item === 'a' ? { motivo: '' } : {}),
      ...novo, ...extra, id: item + n, confianca: 'alta', confirmar: false, estado: 'adicionado', por: sessao.usuario.nome, em: quando });
    depois = novo;
  } else {
    const letra = item[0], lista = Object.prototype.hasOwnProperty.call(LISTAS, letra) ? r[LISTAS[letra]] : null;
    const x = lista && lista.find((i) => i.id === item);
    if (!x) throw new ErroVision(404, 'item_nao_encontrado', 'Este item não existe mais nesta análise. Atualize a página.');
    antes = { ...x };
    const assinar = (estado) => Object.assign(x, { estado, por: sessao.usuario.nome, em: quando });
    if (letra === 'p') {
      if (acao === 'responder') { const v = texto(d.dados && d.dados.resposta, 300); if (!v) throw new ErroVision(400, 'correcao_invalida', 'Escreva a resposta.'); assinar('confirmado'); x.resposta = v; }
      else if (acao === 'remover') { assinar('removido'); x.resposta = ''; }
      else if (acao === 'desfazer') { x.estado = 'ia'; x.resposta = ''; delete x.por; delete x.em; }
      else throw new ErroVision(400, 'correcao_invalida', 'Não dá para fazer essa correção.');
    } else if (acao === 'confirmar') assinar('confirmado');
    else if (acao === 'remover') assinar('removido');
    else if (acao === 'editar') { Object.assign(x, lerCampos(letra, d.dados)); if (letra === 'o' && d.dados.tipo) x.tipo = tipoValido(r.modulo, d.dados.tipo); assinar('corrigido'); }
    else if (acao === 'desfazer') {
      const o = original && (original[LISTAS[letra]] || []).find((i) => i.id === item);
      if (o) { for (const k of Object.keys(x)) delete x[k]; Object.assign(x, o); }
      else lista.splice(lista.indexOf(x), 1);                  // item acrescentado por uma pessoa: some
    } else throw new ErroVision(400, 'correcao_invalida', 'Não dá para fazer essa correção.');
    depois = lista.includes(x) ? { ...x } : null;
  }

  const comandos = [
    // só grava se ninguém corrigiu no meio tempo
    env.DB.prepare('UPDATE vision_analises SET resultado = ?, titulo = ?, pendencias = ?, atualizada_em = ? WHERE id = ? AND empresa_id = ? AND resultado = ?')
      .bind(JSON.stringify(r), r.titulo, contarPendencias(r), quando, a.id, a.empresa_id, a.resultado)
  ];
  const [gravou] = await env.DB.batch(comandos);
  if (!gravou.meta.changes) throw new ErroVision(409, 'mudou_no_meio', 'Outra pessoa corrigiu esta análise agora há pouco. Atualize a página e tente de novo.');
  await env.DB.prepare('INSERT INTO vision_correcoes (id, empresa_id, analise_id, usuario_id, item, acao, antes, depois) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(novoId('cr'), a.empresa_id, a.id, sessao.usuario.id, item, acao, antes ? JSON.stringify(antes) : '', depois ? JSON.stringify(depois) : '').run();
  return responder({ resultado: r, pendencias: contarPendencias(r) });
}
function lerCampos(letra, dados) {
  const limites = EDITAVEL[letra];
  const novo = {};
  for (const [c, max] of Object.entries(limites)) if (dados && dados[c] !== undefined) novo[c] = texto(dados[c], max);
  if (!novo[OBRIGATORIO[letra]]) throw new ErroVision(400, 'correcao_invalida', 'Preencha o campo principal.', { campo: OBRIGATORIO[letra] });
  return novo;
}
const tipoValido = (modulo, t) => (Object.prototype.hasOwnProperty.call(MODULOS[modulo].tipos, t) ? t : Object.keys(MODULOS[modulo].tipos)[0]);

export async function historicoDeCorrecoes(req, env, { sessao, params }) {
  exigir(sessao, 'ver');
  await buscarAnalise(env, sessao.empresa.id, params.id);
  const { results } = await env.DB.prepare(`SELECT c.item, c.acao, c.antes, c.depois, c.criada_em AS em, u.nome AS por FROM vision_correcoes c LEFT JOIN vision_usuarios u ON u.id = c.usuario_id
    WHERE c.analise_id = ? AND c.empresa_id = ? ORDER BY c.criada_em DESC LIMIT 100`).bind(params.id, sessao.empresa.id).all();
  return responder({ correcoes: results.map((c) => ({ ...c, por: c.por || 'Usuário removido', antes: lerResultado(c.antes), depois: lerResultado(c.depois) })) });
}

// ---------------------------------------------------------------------------
// POST /analises/:id/refazer { modulo }   nova análise com a mesma foto e o que as pessoas já informaram
// ---------------------------------------------------------------------------
export async function refazerAnalise(req, env, { sessao, params }) {
  exigir(sessao, 'analisar');
  const d = await lerJson(req);
  await exigirIA(env);
  const a = await buscarAnalise(env, sessao.empresa.id, params.id);
  await exigirVaga(env, sessao.empresa);
  const img = await imagemDa(env, a);
  const bytes = img && (await lerFoto(env, img.chave));
  if (!bytes) throw new ErroVision(404, 'foto_ausente', 'A foto não está mais disponível. Envie de novo.');
  const mini = img.chave_mini ? await lerFoto(env, img.chave_mini) : null;
  const r = lerResultado(a.resultado);
  const informado = !r ? [] : [
    ...r.perguntas.filter((p) => p.resposta).map((p) => `${p.pergunta} ${p.resposta}`),
    ...['caracteristicas', 'elementos', 'observacoes'].flatMap((l) => (r[l] || []).filter((x) => x.estado === 'corrigido' || x.estado === 'adicionado')
      .map((x) => 'Confirmado por uma pessoa: ' + (x.rotulo ? x.rotulo + ': ' + x.valor : x.nome || x.titulo)))
  ];
  const contexto = texto([a.contexto, ...informado].filter(Boolean).join('\n'), 1200);
  const id = novoId('an');
  await gravarFoto(env, sessao, id, bytes, { tipo: img.tipo, largura: img.largura, altura: img.altura }, mini,
    { modulo: ehModulo(d.modulo) ? d.modulo : a.modulo || a.modulo_pedido, contexto, comparada: d.modulo && d.modulo !== a.modulo ? '' : a.comparada_com, refeita: a.id });
  return responder({ id }, 201);
}

export async function apagarAnalise(req, env, { sessao, params }) {
  exigir(sessao, 'analisar');
  const a = await buscarAnalise(env, sessao.empresa.id, params.id);
  if (!pode(sessao, 'administrar') && a.usuario_id !== sessao.usuario.id) throw new ErroVision(403, 'sem_permissao', 'Só quem enviou a foto ou um administrador pode apagar.');
  const img = await imagemDa(env, a);
  await env.DB.prepare('DELETE FROM vision_analises WHERE id = ? AND empresa_id = ?').bind(a.id, a.empresa_id).run();   // leva junto foto, correções e relatórios
  if (img) await apagarFotos(env, [img.chave, img.chave_mini]);
  return responder({ ok: true });
}
