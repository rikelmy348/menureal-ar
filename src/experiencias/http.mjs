/* MenuReal: respostas e erros das rotas de experiências */
export const agora = () => new Date().toISOString();
/** Erro com status, código estável e texto para a pessoa. */
export function erro(status, codigo, mensagem, extra = {}) { const e = new Error(mensagem); e.status = status; e.codigo = codigo; e.extra = extra; return e; }

const CABECALHOS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store, no-transform' };
export const responder = (dados, status = 200) => new Response(JSON.stringify(dados), { status, headers: CABECALHOS });
export const responderErro = (e) => {
  const conhecido = Boolean(e && e.status && e.status < 600 && e.message);
  if (!conhecido || e.status === 500) console.error('experiencias', e);
  return responder({ erro: conhecido ? e.message : 'Algo deu errado do nosso lado. Tente de novo em instantes.', codigo: (e && e.codigo) || 'erro_interno', ...((e && e.extra) || {}) }, conhecido ? e.status : 500);
};
/**
 * Resposta que pode levar um minuto (a IA lendo fotos). Manda um espaço a cada poucos segundos, porque
 * celular e rede desistem de uma conexão parada; no fim vem o JSON. A falha vai no corpo, com o status.
 */
export function responderDevagar(trabalho, ritmo = 8000) {
  const { readable, writable } = new TransformStream();
  const saida = writable.getWriter(), cod = new TextEncoder();
  const mandar = (t) => saida.write(cod.encode(t));
  const pulso = setInterval(() => { mandar(' ').catch(() => clearInterval(pulso)); }, ritmo);
  mandar(' ').catch(() => { /* quem pediu foi embora */ });
  trabalho.then((d) => JSON.stringify(d), async (e) => { const r = responderErro(e); return JSON.stringify({ ...(await r.json()), status: r.status }); })
    .then(async (t) => { clearInterval(pulso); await mandar(t); await saida.close(); }).catch(() => clearInterval(pulso));
  return new Response(readable, { headers: CABECALHOS });
}
export async function lerCorpo(req, max = 200_000) {
  const t = await req.text();
  if (t.length > max) throw erro(413, 'grande_demais', 'Conteúdo grande demais.');
  try { const d = JSON.parse(t || '{}'); if (d && typeof d === 'object' && !Array.isArray(d)) return d; } catch { /* abaixo */ }
  throw erro(400, 'json_invalido', 'Requisição inválida.');
}
