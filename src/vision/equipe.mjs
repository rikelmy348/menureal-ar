/* =========================================================================
   Menu Real Vision: usuários da empresa e convites
   ========================================================================= */
import { ErroVision, agora, daquiA, DIA, lerEmail, lerJson, novoId, novoSegredo, responder, sha256, texto } from './http.mjs';
import { PAPEIS, exigir, exigirLogin } from './sessao.mjs';
import { usoDaEmpresa } from './planos.mjs';

const CONVITE_DIAS = 7;

export async function convitePeloToken(env, token) {
  const c = await env.DB.prepare(`SELECT c.id, c.empresa_id, c.email, c.papel, e.nome AS empresa FROM vision_convites c JOIN vision_empresas e ON e.id = c.empresa_id
    WHERE c.token_hash = ? AND c.expira_em > ?`).bind(await sha256(String(token || '').slice(0, 100)), agora()).first();
  return c || null;
}
/** Coloca a pessoa na empresa e gasta o convite (vale uma vez só). */
export async function usarConvite(env, convite, usuarioId) {
  const r = await env.DB.prepare('DELETE FROM vision_convites WHERE id = ?').bind(convite.id).run();
  if (!r.meta.changes) throw new ErroVision(410, 'convite_vencido', 'Este convite já foi usado.');
  await env.DB.prepare('INSERT INTO vision_membros (empresa_id, usuario_id, papel) VALUES (?, ?, ?) ON CONFLICT (empresa_id, usuario_id) DO NOTHING')
    .bind(convite.empresa_id, usuarioId, convite.papel).run();
  return convite.empresa_id;
}

// POST /convite { token }: dados do convite, para a tela de entrada (o token vai no corpo, não no endereço)
export async function verConvite(req, env) {
  const c = await convitePeloToken(env, (await lerJson(req)).token);
  if (!c) throw new ErroVision(410, 'convite_vencido', 'Este convite não vale mais. Peça um novo para a empresa.');
  const existe = await env.DB.prepare('SELECT 1 AS ok FROM vision_usuarios WHERE email = ?').bind(c.email).first();
  return responder({ empresa: c.empresa, email: c.email, papel: PAPEIS[c.papel].nome, temConta: Boolean(existe) });
}
// POST /convite/aceitar { token }: quem já tem conta entra na empresa
export async function aceitarConvite(req, env, { sessao }) {
  exigirLogin(sessao);
  const c = await convitePeloToken(env, (await lerJson(req)).token);
  if (!c) throw new ErroVision(410, 'convite_vencido', 'Este convite não vale mais. Peça um novo para a empresa.');
  if (c.email !== sessao.usuario.email) throw new ErroVision(403, 'convite_outro_email', 'Este convite é para ' + c.email + '. Entre com essa conta para aceitar.');
  const empresaId = await usarConvite(env, c, sessao.usuario.id);
  await env.DB.prepare('UPDATE vision_sessoes SET empresa_id = ? WHERE id = ?').bind(empresaId, sessao.id).run();
  return responder({ ok: true });
}

export async function listarEquipe(req, env, { sessao }) {
  exigir(sessao, 'ver');
  const [membros, convites] = await env.DB.batch([
    env.DB.prepare(`SELECT u.id, u.nome, u.email, m.papel, m.criado_em AS desde FROM vision_membros m JOIN vision_usuarios u ON u.id = m.usuario_id
      WHERE m.empresa_id = ? ORDER BY m.criado_em`).bind(sessao.empresa.id),
    env.DB.prepare('SELECT id, email, papel, expira_em AS expiraEm FROM vision_convites WHERE empresa_id = ? AND expira_em > ? ORDER BY criado_em DESC').bind(sessao.empresa.id, agora())
  ]);
  const uso = await usoDaEmpresa(env, sessao.empresa);
  return responder({ membros: membros.results, convites: convites.results, limite: uso.usuarios.limite });
}

/** Quem não é dono não pode criar nem mexer em administradores e donos. */
function conferirAlcance(sessao, papel) {
  if (sessao.papel !== 'dono' && PAPEIS[papel].nivel >= PAPEIS[sessao.papel].nivel) {
    throw new ErroVision(403, 'sem_permissao', 'Só o dono da empresa pode mexer em administradores.');
  }
}

export async function convidar(req, env, { sessao }) {
  exigir(sessao, 'administrar');
  const d = await lerJson(req);
  const email = lerEmail(d.email);
  const papel = ['admin', 'membro', 'leitura'].includes(d.papel) ? d.papel : 'membro';
  conferirAlcance(sessao, papel);
  const e = sessao.empresa.id;
  const jaTem = await env.DB.prepare('SELECT 1 AS ok FROM vision_membros m JOIN vision_usuarios u ON u.id = m.usuario_id WHERE m.empresa_id = ? AND u.email = ?').bind(e, email).first();
  if (jaTem) throw new ErroVision(409, 'ja_faz_parte', 'Essa pessoa já faz parte da empresa.', { campo: 'email' });
  await env.DB.prepare('DELETE FROM vision_convites WHERE empresa_id = ? AND email = ?').bind(e, email).run();
  const uso = await usoDaEmpresa(env, sessao.empresa);
  const abertos = await env.DB.prepare('SELECT count(*) AS n FROM vision_convites WHERE empresa_id = ? AND expira_em > ?').bind(e, agora()).first();
  if (uso.usuarios.usados + abertos.n >= uso.usuarios.limite) {
    throw new ErroVision(402, 'limite_usuarios', 'O plano ' + uso.plano.nome + ' permite até ' + uso.usuarios.limite + ' usuários, contando os convites abertos.');
  }
  const token = novoSegredo();
  await env.DB.prepare('INSERT INTO vision_convites (id, empresa_id, email, papel, token_hash, criado_por, expira_em) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(novoId('cv'), e, email, papel, await sha256(token), sessao.usuario.id, daquiA(CONVITE_DIAS * DIA)).run();
  // o segredo vai depois do #: não aparece em registros de servidor
  return responder({ ok: true, link: new URL(req.url).origin + '/vision/convite#' + token, dias: CONVITE_DIAS }, 201);
}
export async function cancelarConvite(req, env, { sessao, params }) {
  exigir(sessao, 'administrar');
  await env.DB.prepare('DELETE FROM vision_convites WHERE id = ? AND empresa_id = ?').bind(params.id, sessao.empresa.id).run();
  return responder({ ok: true });
}

async function membro(env, sessao, usuarioId) {
  const m = await env.DB.prepare('SELECT papel FROM vision_membros WHERE empresa_id = ? AND usuario_id = ?').bind(sessao.empresa.id, usuarioId).first();
  if (!m) throw new ErroVision(404, 'nao_encontrado', 'Essa pessoa não faz parte da empresa.');
  return m;
}
async function outroDono(env, sessao, usuarioId) {
  return Boolean(await env.DB.prepare("SELECT 1 AS ok FROM vision_membros WHERE empresa_id = ? AND papel = 'dono' AND usuario_id <> ?").bind(sessao.empresa.id, usuarioId).first());
}

export async function mudarPapel(req, env, { sessao, params }) {
  exigir(sessao, 'administrar');
  const papel = String((await lerJson(req)).papel || '');
  if (!Object.prototype.hasOwnProperty.call(PAPEIS, papel)) throw new ErroVision(400, 'papel_invalido', 'Escolha um tipo de acesso.');
  const m = await membro(env, sessao, params.id);
  conferirAlcance(sessao, m.papel);
  conferirAlcance(sessao, papel);
  if (m.papel === 'dono' && papel !== 'dono' && !(await outroDono(env, sessao, params.id))) {
    throw new ErroVision(409, 'unico_dono', 'A empresa precisa de pelo menos um dono. Escolha outro dono antes.');
  }
  await env.DB.prepare('UPDATE vision_membros SET papel = ? WHERE empresa_id = ? AND usuario_id = ?').bind(papel, sessao.empresa.id, params.id).run();
  return responder({ ok: true });
}
export async function removerMembro(req, env, { sessao, params }) {
  const saindo = sessao && params.id === sessao.usuario.id;
  exigir(sessao, saindo ? 'ver' : 'administrar');
  const m = await membro(env, sessao, params.id);
  if (!saindo) conferirAlcance(sessao, m.papel);
  if (m.papel === 'dono' && !(await outroDono(env, sessao, params.id))) {
    throw new ErroVision(409, 'unico_dono', 'A empresa precisa de pelo menos um dono. Escolha outro dono antes.');
  }
  await env.DB.batch([
    env.DB.prepare('DELETE FROM vision_membros WHERE empresa_id = ? AND usuario_id = ?').bind(sessao.empresa.id, params.id),
    env.DB.prepare("UPDATE vision_sessoes SET empresa_id = '' WHERE empresa_id = ? AND usuario_id = ?").bind(sessao.empresa.id, params.id)
  ]);
  return responder({ ok: true });
}

/** Troca a empresa aberta nesta sessão (para quem faz parte de mais de uma). */
export async function trocarEmpresa(req, env, { sessao }) {
  exigirLogin(sessao);
  const id = texto((await lerJson(req)).id, 40);
  const m = await env.DB.prepare('SELECT 1 AS ok FROM vision_membros WHERE empresa_id = ? AND usuario_id = ?').bind(id, sessao.usuario.id).first();
  if (!m) throw new ErroVision(403, 'sem_permissao', 'Você não faz parte dessa empresa.');
  await env.DB.prepare('UPDATE vision_sessoes SET empresa_id = ? WHERE id = ?').bind(id, sessao.id).run();
  return responder({ ok: true });
}
