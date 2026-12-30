/* =========================================================================
   Menu Real Vision: relatórios
   Um relatório é um retrato da análise no momento em que foi gerado: tem
   número próprio e não muda se a análise for corrigida depois. O PDF é
   montado no navegador a partir destes dados.
   ========================================================================= */
import { ErroVision, agora, daquiA, DIA, lerJson, novoId, novoSegredo, responder, texto } from './http.mjs';
import { exigir, pode } from './sessao.mjs';
import { buscarAnalise, lerResultado } from './analises.mjs';
import { responderFoto } from './imagens.mjs';
import { contarPendencias } from '../../public/vision/estatico/js/catalogo.mjs';

const PRAZOS = [7, 30, 90, 365];

export async function criarRelatorio(req, env, { sessao }) {
  exigir(sessao, 'analisar');
  const d = await lerJson(req);
  const a = await buscarAnalise(env, sessao.empresa.id, texto(d.analise, 40));
  if (a.status !== 'concluida') throw new ErroVision(409, 'nao_concluida', 'Só dá para gerar relatório de uma análise concluída.');
  const r = lerResultado(a.resultado);
  const semPendentes = d.pendentes === false;
  const fica = (x) => x.estado !== 'removido' && !(semPendentes && x.confirmar && x.estado === 'ia');
  for (const l of ['elementos', 'caracteristicas', 'observacoes', 'acoes', 'comparacao']) if (r[l]) r[l] = r[l].filter(fica);
  r.perguntas = r.perguntas.filter((p) => p.resposta);     // no relatório entram só as respondidas
  const autor = await env.DB.prepare('SELECT nome FROM vision_usuarios WHERE id = ?').bind(a.usuario_id).first();
  const foto = await env.DB.prepare('SELECT largura, altura FROM vision_imagens WHERE analise_id = ?').bind(a.id).first();
  const titulo = texto(d.titulo, 90) || r.titulo;
  const dados = {
    versao: 1, empresa: sessao.empresa.nome, titulo, comentario: texto(d.comentario, 1500), resultado: r, foto,
    pendencias: contarPendencias({ ...r, perguntas: [] }),
    analise: { feitaEm: a.concluida_em, autor: autor ? autor.nome : 'Usuário removido', modelo: a.modelo, instrucoes: a.instrucoes, contexto: a.contexto },
    geradoPor: sessao.usuario.nome
  };
  const id = novoId('re');
  const n = await env.DB.prepare('UPDATE vision_empresas SET numero_relatorio = numero_relatorio + 1 WHERE id = ? RETURNING numero_relatorio AS n').bind(sessao.empresa.id).first();
  await env.DB.prepare('INSERT INTO vision_relatorios (id, empresa_id, analise_id, numero, titulo, dados, criado_por) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, sessao.empresa.id, a.id, n.n, titulo, JSON.stringify(dados), sessao.usuario.id).run();
  return responder({ ok: true, id, numero: n.n }, 201);
}

const linkDe = (req, r) => (r.link && r.link_ate > agora() ? { url: new URL(req.url).origin + '/vision/r/' + r.link, ate: r.link_ate, aberturas: r.aberturas } : null);

async function buscar(env, sessao, id) {
  const r = await env.DB.prepare('SELECT * FROM vision_relatorios WHERE id = ? AND empresa_id = ?').bind(id, sessao.empresa.id).first();
  if (!r) throw new ErroVision(404, 'nao_encontrado', 'Relatório não encontrado.');
  return r;
}

export async function listarRelatorios(req, env, { sessao }) {
  exigir(sessao, 'ver');
  const { results } = await env.DB.prepare(`SELECT r.id, r.numero, r.titulo, r.criado_em, r.link, r.link_ate, r.aberturas, r.analise_id, a.modulo, u.nome AS autor
      FROM vision_relatorios r JOIN vision_analises a ON a.id = r.analise_id LEFT JOIN vision_usuarios u ON u.id = r.criado_por
      WHERE r.empresa_id = ? ORDER BY r.numero DESC LIMIT 200`).bind(sessao.empresa.id).all();
  return responder({ relatorios: results.map((r) => ({ id: r.id, numero: r.numero, titulo: r.titulo, criadoEm: r.criado_em, analise: r.analise_id, modulo: r.modulo, autor: r.autor || 'Usuário removido', link: linkDe(req, r) })) });
}
export async function verRelatorio(req, env, { sessao, params }) {
  exigir(sessao, 'ver');
  const r = await buscar(env, sessao, params.id);
  return responder({ relatorio: { id: r.id, numero: r.numero, criadoEm: r.criado_em, analise: r.analise_id, dados: lerResultado(r.dados), link: linkDe(req, r) },
    podeCompartilhar: pode(sessao, 'analisar'), podeApagar: pode(sessao, 'administrar') || (pode(sessao, 'analisar') && r.criado_por === sessao.usuario.id) });
}
export async function apagarRelatorio(req, env, { sessao, params }) {
  exigir(sessao, 'analisar');
  const r = await buscar(env, sessao, params.id);
  if (!pode(sessao, 'administrar') && r.criado_por !== sessao.usuario.id) throw new ErroVision(403, 'sem_permissao', 'Só quem gerou o relatório ou um administrador pode apagar.');
  await env.DB.prepare('DELETE FROM vision_relatorios WHERE id = ?').bind(r.id).run();
  return responder({ ok: true });
}

/** Cria (ou renova) o link público. Quem tem o link vê só este relatório, até o prazo. */
export async function compartilhar(req, env, { sessao, params }) {
  exigir(sessao, 'analisar');
  const r = await buscar(env, sessao, params.id);
  const dias = Number((await lerJson(req)).dias);
  if (!PRAZOS.includes(dias)) throw new ErroVision(400, 'prazo_invalido', 'Escolha por quanto tempo o link vale.');
  const novo = !r.link || r.link_ate <= agora();
  const link = novo ? novoSegredo() : r.link, ate = daquiA(dias * DIA);
  await env.DB.prepare('UPDATE vision_relatorios SET link = ?, link_ate = ?, aberturas = CASE WHEN ? THEN 0 ELSE aberturas END WHERE id = ?').bind(link, ate, novo ? 1 : 0, r.id).run();
  return responder({ link: linkDe(req, { link, link_ate: ate, aberturas: novo ? 0 : r.aberturas }) });
}
export async function pararDeCompartilhar(req, env, { sessao, params }) {
  exigir(sessao, 'analisar');
  const r = await buscar(env, sessao, params.id);
  await env.DB.prepare("UPDATE vision_relatorios SET link = '', link_ate = '' WHERE id = ?").bind(r.id).run();
  return responder({ ok: true });
}

// ---------------------------------------------------------------------------
// Acesso pelo link (sem login)
// ---------------------------------------------------------------------------
async function peloLink(env, token) {
  const r = /^[\w-]{43}$/.test(token || '') && (await env.DB.prepare('SELECT * FROM vision_relatorios WHERE link = ? AND link_ate > ?').bind(token, agora()).first());
  if (!r) throw new ErroVision(404, 'link_invalido', 'Este link não existe ou não vale mais.');
  return r;
}
const NAO_INDEXAR = { 'x-robots-tag': 'noindex, nofollow' };
export async function verPublico(req, env, { params }) {
  const r = await peloLink(env, params.token);
  await env.DB.prepare('UPDATE vision_relatorios SET aberturas = aberturas + 1 WHERE id = ?').bind(r.id).run();
  const dados = lerResultado(r.dados);
  delete dados.analise.contexto;                 // anotação interna não sai no link público
  return responder({ relatorio: { numero: r.numero, criadoEm: r.criado_em, dados } }, 200, NAO_INDEXAR);
}
export async function fotoPublica(req, env, { params }) {
  const r = await peloLink(env, params.token);
  const img = await env.DB.prepare('SELECT * FROM vision_imagens WHERE analise_id = ?').bind(r.analise_id).first();
  if (!img) throw new ErroVision(404, 'foto_ausente', 'A foto não está mais disponível.');
  const resp = await responderFoto(req, env, img, false);
  resp.headers.set('x-robots-tag', NAO_INDEXAR['x-robots-tag']);
  return resp;
}
