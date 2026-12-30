/* =========================================================================
   Menu Real Vision: sessões e permissões
   O login fica num cookie HttpOnly (o JavaScript da página não consegue ler)
   e a sessão mora no banco: dá para encerrar um aparelho na hora.
   ========================================================================= */
import { ErroVision, agora, daquiA, DIA, lerCookie, novoSegredo, sha256, texto } from './http.mjs';

const DIAS = 30;
const COOKIE = '__Host-mrvision';
const COOKIE_LOCAL = 'mrvision-local'; // só em http://localhost, onde o prefixo __Host- não é aceito

function ehLocal(req) {
  const u = new URL(req.url);
  return u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname);
}
function cookieDaSessao(req, valor, segundos) {
  const local = ehLocal(req);
  return `${local ? COOKIE_LOCAL : COOKIE}=${valor}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${segundos}${local ? '' : '; Secure'}`;
}

/** "Chrome no Android": o suficiente para a pessoa reconhecer o aparelho, sem guardar o IP. */
export function descreverAparelho(req) {
  const ua = req.headers.get('user-agent') || '';
  const nav = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Navegador';
  const so = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone ou iPad' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  return texto(nav + (so ? ' no ' + so : ''), 60);
}

export async function criarSessao(env, req, usuarioId, empresaId) {
  const token = novoSegredo();
  await env.DB.prepare('INSERT INTO vision_sessoes (id, usuario_id, empresa_id, aparelho, expira_em) VALUES (?, ?, ?, ?, ?)')
    .bind(await sha256(token), usuarioId, empresaId || '', descreverAparelho(req), daquiA(DIAS * DIA)).run();
  return { 'set-cookie': cookieDaSessao(req, token, DIAS * 86400) };
}
export function cookieVazio(req) { return { 'set-cookie': cookieDaSessao(req, '', 0) }; }

/** Lê a sessão do cookie. Devolve null se não houver login válido. */
export async function lerSessao(env, req) {
  const token = lerCookie(req, ehLocal(req) ? COOKIE_LOCAL : COOKIE);
  if (!token || token.length > 100) return null;
  const id = await sha256(token);
  const l = await env.DB.prepare(`SELECT s.id, s.vista_em, s.expira_em, u.id AS u_id, u.nome AS u_nome, u.email AS u_email,
      m.papel, e.id AS e_id, e.nome AS e_nome, e.segmento, e.plano, e.plano_ate, e.suspensa, e.extra, e.boas_vindas, e.criada_em
    FROM vision_sessoes s
    JOIN vision_usuarios u ON u.id = s.usuario_id
    LEFT JOIN vision_membros m ON m.usuario_id = s.usuario_id AND m.empresa_id = s.empresa_id
    LEFT JOIN vision_empresas e ON e.id = m.empresa_id
    WHERE s.id = ?`).bind(id).first();
  if (!l || l.expira_em < agora()) return null;
  // no máximo uma gravação por hora, para mostrar "visto por último" sem pesar
  if (Date.parse(l.vista_em) < Date.now() - 36e5) {
    await env.DB.prepare('UPDATE vision_sessoes SET vista_em = ?, expira_em = ? WHERE id = ?').bind(agora(), daquiA(DIAS * DIA), id).run();
  }
  return {
    id,
    usuario: { id: l.u_id, nome: l.u_nome, email: l.u_email },
    papel: l.papel || '',
    empresa: l.e_id ? { id: l.e_id, nome: l.e_nome, segmento: l.segmento, plano: l.plano, plano_ate: l.plano_ate, suspensa: Boolean(l.suspensa),
      extra: l.extra, boas_vindas: Boolean(l.boas_vindas), criada_em: l.criada_em } : null
  };
}

// ---------------------------------------------------------------------------
// Papéis: quem pode o quê dentro da empresa
// ---------------------------------------------------------------------------
export const PAPEIS = {
  dono: { nome: 'Dono', nivel: 4 },
  admin: { nome: 'Administrador', nivel: 3 },
  membro: { nome: 'Equipe', nivel: 2 },
  leitura: { nome: 'Só leitura', nivel: 1 }
};
/** ver: consultar · analisar: enviar, corrigir e gerar relatório · administrar: equipe, regras, plano · possuir: apagar a empresa */
const NIVEL_MINIMO = { ver: 1, analisar: 2, administrar: 3, possuir: 4 };

export function pode(sessao, acao) {
  const p = sessao && PAPEIS[sessao.papel];
  return Boolean(p && p.nivel >= NIVEL_MINIMO[acao]);
}
export function exigirLogin(sessao) {
  if (!sessao) throw new ErroVision(401, 'sem_login', 'Entre na sua conta para continuar.');
  return sessao;
}
export function exigir(sessao, acao = 'ver') {
  exigirLogin(sessao);
  if (!sessao.empresa) throw new ErroVision(403, 'sem_empresa', 'Sua conta não está em nenhuma empresa.');
  if (!pode(sessao, acao)) throw new ErroVision(403, 'sem_permissao', 'Seu acesso nesta empresa não permite fazer isso.');
  return sessao;
}
