/* =========================================================================
   Menu Real Vision: cadastro, login, senha e perfil
   ========================================================================= */
import { hashSenha, conferirSenha, gerarCodigo, hashCodigo, conferirCodigo, ipDe } from '../lib/comum.mjs';
import { dentroDoLimite } from '../lib/banco.mjs';
import { emailConfigurado, enviar } from '../lib/resumo.mjs';
import { ErroVision, agora, daquiA, lerEmail, lerJson, novoId, novoSegredo, responder, sha256, texto } from './http.mjs';
import { cookieVazio, criarSessao, exigirLogin, lerSessao } from './sessao.mjs';
import { usoDaEmpresa } from './planos.mjs';
import { limparSegmento } from './setores.mjs';
import { convitePeloToken, usarConvite } from './equipe.mjs';

const COMUNS = new Set(['12345678', '123456789', '1234567890', '87654321', '11111111', '00000000', 'password', 'password1', 'senha123', 'senha1234', 'senha12345',
  'mudar123', 'mudar1234', 'brasil123', 'qwerty123', 'qwertyui', 'abcd1234', 'abc12345', 'abc123456', 'teste123', 'teste1234', 'admin123', 'administrador', 'iloveyou',
  'flamengo', 'corinthians', 'palmeiras', 'saopaulo', 'jesus123', 'deus1234', 'gabriel1', 'menureal', 'menureal1', 'menureal123']);
export function lerSenhaNova(v, campo = 'senha', email = '') {
  const s = String(v == null ? '' : v);
  if (s.length < 8) throw new ErroVision(400, 'senha_curta', 'A senha precisa ter pelo menos 8 caracteres.', { campo });
  if (s.length > 200) throw new ErroVision(400, 'senha_longa', 'A senha pode ter no máximo 200 caracteres.', { campo });
  const m = s.toLowerCase();
  if (COMUNS.has(m) || /^(.)\1+$/.test(m) || (email && m === email)) {
    throw new ErroVision(400, 'senha_fraca', 'Essa senha é fácil de adivinhar. Escolha outra.', { campo });
  }
  return s;
}

/** 20 mil repetições cabem no plano gratuito da Cloudflare. No pago, defina SENHA_ITERACOES=100000. */
function iteracoes(env) { return Math.min(100000, Math.max(20000, Number(env.SENHA_ITERACOES) || 20000)); }
const guardarSenha = (env, senha) => hashSenha(senha, iteracoes(env));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function limite(env, chave, max, janela, mensagem) {
  if (!(await dentroDoLimite(env, 'vision:' + chave, max, janela))) throw new ErroVision(429, 'muitas_tentativas', mensagem, { esperar: Math.round(janela / 1000) });
}
const usuarioPorEmail = (env, email) => env.DB.prepare('SELECT * FROM vision_usuarios WHERE email = ?').bind(email).first();

/** Empresa que abre depois do login: a última usada, ou a primeira de que a pessoa faz parte. */
async function empresaInicial(env, usuarioId) {
  const l = await env.DB.prepare(`SELECT m.empresa_id AS id FROM vision_membros m
      LEFT JOIN (SELECT empresa_id, max(vista_em) AS vista FROM vision_sessoes WHERE usuario_id = ?1 GROUP BY empresa_id) s ON s.empresa_id = m.empresa_id
      WHERE m.usuario_id = ?1 ORDER BY s.vista DESC, m.criado_em LIMIT 1`).bind(usuarioId).first();
  return l ? l.id : '';
}

// ---------------------------------------------------------------------------
// POST /contas { nome, email, senha, empresa, segmento }  ou  { nome, email, senha, convite }
// ---------------------------------------------------------------------------
export async function criarConta(req, env) {
  const d = await lerJson(req);
  if (texto(d.site, 10)) throw new ErroVision(400, 'recusado', 'Requisição inválida.'); // campo isca: só robô preenche
  const nome = texto(d.nome, 60);
  if (nome.length < 2) throw new ErroVision(400, 'nome_invalido', 'Escreva o seu nome.', { campo: 'nome' });
  const email = lerEmail(d.email);
  const senha = lerSenhaNova(d.senha, 'senha', email);
  const convite = d.convite ? await convitePeloToken(env, d.convite) : null;
  if (d.convite && !convite) throw new ErroVision(410, 'convite_vencido', 'Este convite não vale mais. Peça um novo para a empresa.');
  if (convite && convite.email !== email) throw new ErroVision(400, 'convite_outro_email', 'Este convite foi enviado para ' + convite.email + '.', { campo: 'email' });
  const nomeEmpresa = texto(d.empresa, 80);
  if (!convite && nomeEmpresa.length < 2) throw new ErroVision(400, 'empresa_invalida', 'Escreva o nome da empresa.', { campo: 'empresa' });

  await limite(env, 'cadastro:' + ipDe(req), 5, 864e5, 'Muitas contas criadas nesta conexão hoje. Tente amanhã ou fale com o suporte.');
  if (await usuarioPorEmail(env, email)) throw new ErroVision(409, 'email_em_uso', 'Já existe uma conta com este e-mail. Entre ou recupere a senha.', { campo: 'email' });

  const usuarioId = novoId('us');
  const codigo = gerarCodigo();
  const criar = env.DB.prepare('INSERT INTO vision_usuarios (id, email, nome, senha_hash, codigo_hash) VALUES (?, ?, ?, ?, ?)')
    .bind(usuarioId, email, nome, await guardarSenha(env, senha), await hashCodigo(usuarioId, codigo));
  let empresaId;
  if (convite) {
    await criar.run();
    empresaId = await usarConvite(env, convite, usuarioId);
  } else {
    empresaId = novoId('em');
    await env.DB.batch([
      criar,
      env.DB.prepare('INSERT INTO vision_empresas (id, nome, segmento) VALUES (?, ?, ?)').bind(empresaId, nomeEmpresa, limparSegmento(d.segmento)),
      env.DB.prepare("INSERT INTO vision_membros (empresa_id, usuario_id, papel) VALUES (?, ?, 'dono')").bind(empresaId, usuarioId)
    ]);
  }
  return responder({ ok: true, codigo }, 201, await criarSessao(env, req, usuarioId, empresaId));
}

// POST /entrar { email, senha }
export async function entrar(req, env) {
  const d = await lerJson(req);
  const email = texto(d.email, 120).toLowerCase();
  const senha = String(d.senha || '').slice(0, 200);
  const aviso = 'Muitas tentativas de entrar. Espere 15 minutos.';
  await limite(env, 'entrar:' + ipDe(req), 20, 9e5, aviso);
  if (email) await limite(env, 'entrar-email:' + email, 10, 9e5, aviso);
  const u = email ? await usuarioPorEmail(env, email) : null;
  if (!u || !(await conferirSenha(senha, u.senha_hash))) {
    await espera(500 + Math.random() * 300);
    throw new ErroVision(401, 'login_incorreto', 'E-mail ou senha incorretos.');
  }
  // reforça o hash antigo quando a configuração do servidor permitir mais repetições
  if (Number(u.senha_hash.split('$')[1]) < iteracoes(env)) {
    await env.DB.prepare('UPDATE vision_usuarios SET senha_hash = ? WHERE id = ?').bind(await guardarSenha(env, senha), u.id).run();
  }
  return responder({ ok: true }, 200, await criarSessao(env, req, u.id, await empresaInicial(env, u.id)));
}

// POST /sair
export async function sair(req, env, { sessao }) {
  if (sessao) await env.DB.prepare('DELETE FROM vision_sessoes WHERE id = ?').bind(sessao.id).run();
  return responder({ ok: true }, 200, cookieVazio(req));
}

// POST /recuperar { email }: manda o link por e-mail, se o serviço de e-mail estiver configurado
export async function pedirRecuperacao(req, env) {
  const d = await lerJson(req);
  const email = lerEmail(d.email);
  await limite(env, 'recuperar:' + ipDe(req), 6, 36e5, 'Muitos pedidos. Espere uma hora e tente de novo.');
  if (!emailConfigurado(env)) return responder({ porEmail: false });
  const u = await usuarioPorEmail(env, email);
  if (u) {
    const token = novoSegredo();
    await env.DB.prepare('INSERT INTO vision_recuperacoes (token_hash, usuario_id, expira_em) VALUES (?, ?, ?)').bind(await sha256(token), u.id, daquiA(36e5)).run();
    const link = new URL(req.url).origin + '/vision/recuperar#' + token;
    await enviar(env, email, 'Troque a sua senha do Menu Real Vision',
      `<!doctype html><html><body style="margin:0;padding:32px 16px;background:#F4F5F5;font-family:Arial,Helvetica,sans-serif;color:#17181A">
       <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:28px">
       <h1 style="margin:0 0 12px;font-size:20px">Troque a sua senha</h1>
       <p style="margin:0 0 20px;font-size:15px;line-height:1.5">Recebemos um pedido para trocar a senha da sua conta no Menu Real Vision. O link vale por 1 hora.</p>
       <p style="margin:0 0 20px"><a href="${link}" style="display:inline-block;background:#17181A;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:700">Escolher nova senha</a></p>
       <p style="margin:0;font-size:13px;color:#63686D">Se não foi você, ignore este e-mail. A senha atual continua valendo.</p></div></body></html>`,
      'Troque a sua senha do Menu Real Vision: ' + link + '\nO link vale por 1 hora. Se não foi você, ignore este e-mail.');
  }
  return responder({ porEmail: true }); // a mesma resposta exista ou não a conta
}

// POST /nova-senha { token, senha }  ou  { email, codigo, senha }
export async function novaSenha(req, env) {
  const d = await lerJson(req);
  await limite(env, 'nova-senha:' + ipDe(req), 8, 36e5, 'Muitas tentativas. Espere uma hora e tente de novo.');
  let u = null;
  if (d.token) {
    const hash = await sha256(String(d.token).slice(0, 100));
    const r = await env.DB.prepare('SELECT usuario_id FROM vision_recuperacoes WHERE token_hash = ? AND expira_em > ?').bind(hash, agora()).first();
    if (!r) throw new ErroVision(410, 'link_vencido', 'Este link não vale mais. Peça outro.');
    u = await env.DB.prepare('SELECT * FROM vision_usuarios WHERE id = ?').bind(r.usuario_id).first();
  } else {
    const email = lerEmail(d.email);
    const conta = await usuarioPorEmail(env, email);
    if (conta && conta.codigo_hash && (await conferirCodigo(conta.id, d.codigo, conta.codigo_hash))) u = conta;
    if (!u) {
      await espera(500 + Math.random() * 300);
      throw new ErroVision(401, 'codigo_incorreto', 'E-mail ou código de recuperação incorretos.', { campo: 'codigo' });
    }
  }
  const senha = lerSenhaNova(d.senha, 'senha', u.email);
  const codigo = gerarCodigo();
  // troca a senha, invalida o código e os links usados e encerra todos os aparelhos
  await env.DB.batch([
    env.DB.prepare('UPDATE vision_usuarios SET senha_hash = ?, codigo_hash = ? WHERE id = ?').bind(await guardarSenha(env, senha), await hashCodigo(u.id, codigo), u.id),
    env.DB.prepare('DELETE FROM vision_recuperacoes WHERE usuario_id = ?').bind(u.id),
    env.DB.prepare('DELETE FROM vision_sessoes WHERE usuario_id = ?').bind(u.id)
  ]);
  return responder({ ok: true, codigo }, 200, await criarSessao(env, req, u.id, await empresaInicial(env, u.id)));
}

// ---------------------------------------------------------------------------
// Conta de quem está logado
// ---------------------------------------------------------------------------
export async function euMesmo(req, env, { sessao }) {
  exigirLogin(sessao);
  const { results: empresas } = await env.DB.prepare(`SELECT e.id, e.nome, m.papel FROM vision_membros m JOIN vision_empresas e ON e.id = m.empresa_id
    WHERE m.usuario_id = ? ORDER BY e.nome`).bind(sessao.usuario.id).all();
  // saiu da empresa que estava aberta, mas faz parte de outra: abre a outra
  if (!sessao.empresa && empresas.length) {
    await env.DB.prepare('UPDATE vision_sessoes SET empresa_id = ? WHERE id = ?').bind(empresas[0].id, sessao.id).run();
    sessao = await lerSessao(env, req);
  }
  const e = sessao.empresa;
  return responder({
    usuario: { ...sessao.usuario },
    papel: sessao.papel,
    empresa: e ? { id: e.id, nome: e.nome, segmento: e.segmento, boasVindas: e.boas_vindas } : null,
    empresas,
    uso: e ? await usoDaEmpresa(env, e) : null
  });
}

export async function editarEu(req, env, { sessao }) {
  exigirLogin(sessao);
  const nome = texto((await lerJson(req)).nome, 60);
  if (nome.length < 2) throw new ErroVision(400, 'nome_invalido', 'Escreva o seu nome.', { campo: 'nome' });
  await env.DB.prepare('UPDATE vision_usuarios SET nome = ? WHERE id = ?').bind(nome, sessao.usuario.id).run();
  return responder({ ok: true, nome });
}

/** Confere a senha de quem está logado (ações sensíveis pedem a senha de novo). */
export async function exigirSenha(env, req, sessao, senha, campo = 'atual') {
  await limite(env, 'senha:' + sessao.usuario.id, 10, 36e5, 'Muitas tentativas. Espere uma hora.');
  const u = await env.DB.prepare('SELECT senha_hash FROM vision_usuarios WHERE id = ?').bind(sessao.usuario.id).first();
  if (!u || !(await conferirSenha(String(senha || '').slice(0, 200), u.senha_hash))) {
    await espera(400);
    throw new ErroVision(403, 'senha_incorreta', 'Senha incorreta.', { campo });
  }
}

export async function trocarSenha(req, env, { sessao }) {
  exigirLogin(sessao);
  const d = await lerJson(req);
  const nova = lerSenhaNova(d.nova, 'nova', sessao.usuario.email);
  await exigirSenha(env, req, sessao, d.atual);
  await env.DB.batch([
    env.DB.prepare('UPDATE vision_usuarios SET senha_hash = ? WHERE id = ?').bind(await guardarSenha(env, nova), sessao.usuario.id),
    env.DB.prepare('DELETE FROM vision_sessoes WHERE usuario_id = ? AND id <> ?').bind(sessao.usuario.id, sessao.id)
  ]);
  return responder({ ok: true });
}

export async function novoCodigo(req, env, { sessao }) {
  exigirLogin(sessao);
  await exigirSenha(env, req, sessao, (await lerJson(req)).senha, 'senha');
  const codigo = gerarCodigo();
  await env.DB.prepare('UPDATE vision_usuarios SET codigo_hash = ? WHERE id = ?').bind(await hashCodigo(sessao.usuario.id, codigo), sessao.usuario.id).run();
  return responder({ ok: true, codigo });
}

export async function listarSessoes(req, env, { sessao }) {
  exigirLogin(sessao);
  const { results } = await env.DB.prepare('SELECT id, aparelho, criada_em, vista_em FROM vision_sessoes WHERE usuario_id = ? AND expira_em > ? ORDER BY vista_em DESC LIMIT 30')
    .bind(sessao.usuario.id, agora()).all();
  // o identificador que sai daqui é só um pedaço do hash: serve para encerrar, não para entrar
  return responder({ sessoes: results.map((s) => ({ id: s.id.slice(0, 16), aparelho: s.aparelho, criadaEm: s.criada_em, vistaEm: s.vista_em, atual: s.id === sessao.id })) });
}
export async function encerrarSessoes(req, env, { sessao, params }) {
  exigirLogin(sessao);
  if (params.id) {
    if (!/^[0-9a-f]{16}$/.test(params.id)) throw new ErroVision(400, 'id_invalido', 'Sessão inválida.');
    await env.DB.prepare('DELETE FROM vision_sessoes WHERE usuario_id = ? AND substr(id, 1, 16) = ? AND id <> ?').bind(sessao.usuario.id, params.id, sessao.id).run();
  } else {
    await env.DB.prepare('DELETE FROM vision_sessoes WHERE usuario_id = ? AND id <> ?').bind(sessao.usuario.id, sessao.id).run();
  }
  return responder({ ok: true });
}

/** Apaga a conta da pessoa. Quem é o único dono de uma empresa precisa apagar a empresa antes. */
export async function apagarEu(req, env, { sessao }) {
  exigirLogin(sessao);
  await exigirSenha(env, req, sessao, (await lerJson(req)).senha, 'senha');
  const { results } = await env.DB.prepare(`SELECT e.nome FROM vision_membros m JOIN vision_empresas e ON e.id = m.empresa_id
    WHERE m.usuario_id = ?1 AND m.papel = 'dono'
      AND NOT EXISTS (SELECT 1 FROM vision_membros o WHERE o.empresa_id = m.empresa_id AND o.papel = 'dono' AND o.usuario_id <> ?1)`).bind(sessao.usuario.id).all();
  if (results.length) throw new ErroVision(409, 'unico_dono', 'Você é o único dono de ' + results.map((r) => r.nome).join(', ') + '. Apague a empresa ou passe o papel de dono para outra pessoa antes.');
  await env.DB.prepare('DELETE FROM vision_usuarios WHERE id = ?').bind(sessao.usuario.id).run();
  return responder({ ok: true }, 200, cookieVazio(req));
}
