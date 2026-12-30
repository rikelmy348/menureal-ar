/* =========================================================================
   Menu Real Vision: respostas HTTP, erros e cookies
   ========================================================================= */

/** Erro que pode ser mostrado para quem usa. `codigo` é estável (a tela decide o que fazer com ele). */
export class ErroVision extends Error {
  constructor(status, codigo, mensagem, extra = null) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
    this.extra = extra;
  }
}

const CABECALHOS_API = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin'
};

export function responder(dados, status = 200, cabecalhos = {}) {
  return new Response(JSON.stringify(dados), { status, headers: { ...CABECALHOS_API, ...cabecalhos } });
}

export function responderErro(e) {
  const corpo = { erro: e.message, codigo: e.codigo || 'erro' };
  if (e.extra) Object.assign(corpo, e.extra);
  const cab = e.status === 429 && e.extra && e.extra.esperar ? { 'retry-after': String(e.extra.esperar) } : {};
  return responder(corpo, e.status || 500, cab);
}

/**
 * Resposta que pode levar um ou dois minutos. Manda um espaço a cada poucos segundos, porque celular
 * e rede desistem de uma conexão parada; no fim vem o JSON (espaço antes de JSON não atrapalha).
 * Quando dá errado, o cabeçalho 200 já saiu: a falha vai no corpo, com o status dela.
 */
export function responderDevagar(trabalho, ritmo = 8000) {
  const { readable, writable } = new TransformStream();
  const saida = writable.getWriter(), cod = new TextEncoder();
  const mandar = (t) => saida.write(cod.encode(t));
  const pulso = setInterval(() => { mandar(' ').catch(() => clearInterval(pulso)); }, ritmo);
  mandar(' ').catch(() => { /* idem */ });
  trabalho.then((d) => JSON.stringify(d), (e) => {
    const conhecido = Boolean(e && e.codigo && e.status);
    if (!conhecido) console.error('vision: resposta longa', e);
    return JSON.stringify({ erro: conhecido ? e.message : 'Algo deu errado do nosso lado. Tente de novo em instantes.', codigo: conhecido ? e.codigo : 'erro_interno', status: conhecido ? e.status : 500 });
  }).then(async (t) => { clearInterval(pulso); await mandar(t); await saida.close(); })
    .catch(() => clearInterval(pulso));                       // quem pediu foi embora: o resultado já está no banco
  return new Response(readable, { headers: { ...CABECALHOS_API, 'cache-control': 'no-store, no-transform' } });
}

/** Lê o corpo JSON com limite de tamanho. */
export async function lerJson(req, limite = 64_000) {
  if (Number(req.headers.get('content-length') || 0) > limite) throw new ErroVision(413, 'grande_demais', 'Dados grandes demais.');
  const texto = await req.text();
  if (texto.length > limite) throw new ErroVision(413, 'grande_demais', 'Dados grandes demais.');
  let dados;
  try { dados = texto ? JSON.parse(texto) : {}; } catch { throw new ErroVision(400, 'json_invalido', 'Requisição inválida.'); }
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw new ErroVision(400, 'json_invalido', 'Requisição inválida.');
  return dados;
}

/** Texto limpo: sem caracteres de controle, sem espaços nas pontas, com tamanho máximo. */
export function texto(v, max) {
  // eslint-disable-next-line no-control-regex
  return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function lerEmail(v) {
  const e = texto(v, 120).toLowerCase();
  if (!EMAIL_OK.test(e)) throw new ErroVision(400, 'email_invalido', 'Confira o e-mail.', { campo: 'email' });
  return e;
}

export function lerCookie(req, nome) {
  const bruto = req.headers.get('cookie') || '';
  for (const parte of bruto.split(';')) {
    const i = parte.indexOf('=');
    if (i > 0 && parte.slice(0, i).trim() === nome) return parte.slice(i + 1).trim();
  }
  return '';
}

/**
 * Quem altera dados precisa vir da própria página (proteção contra CSRF, junto com SameSite=Lax).
 * O navegador manda Origin em todo POST/PUT/PATCH/DELETE; Sec-Fetch-Site cobre os poucos casos sem Origin.
 */
export function exigirMesmaOrigem(req) {
  const origem = req.headers.get('origin');
  if (origem) {
    if (origem !== new URL(req.url).origin) throw new ErroVision(403, 'origem', 'Pedido recusado: veio de outro site.');
    return;
  }
  if (req.headers.get('sec-fetch-site') !== 'same-origin') throw new ErroVision(403, 'origem', 'Pedido recusado: origem desconhecida.');
}

const ALFABETO = 'abcdefghjkmnpqrstuvwxyz23456789';
/** Identificador curto e aleatório: 'an_' + 16 letras (≈79 bits). */
export function novoId(prefixo) {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return prefixo + '_' + [...b].map((x) => ALFABETO[x % ALFABETO.length]).join('');
}
/** Segredo para links e sessões (256 bits). */
export function novoSegredo() {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export async function sha256(t) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
  return [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export const agora = () => new Date().toISOString();
export const daquiA = (ms) => new Date(Date.now() + ms).toISOString();
export const DIA = 864e5;
