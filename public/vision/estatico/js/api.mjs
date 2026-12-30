/* Menu Real Vision: conversa com o servidor */
export class ErroApi extends Error {
  constructor(status, d) {
    super(d.erro || 'Algo deu errado. Tente de novo.');
    this.status = status; this.codigo = d.codigo || 'erro'; this.campo = d.campo || ''; this.dados = d;
  }
}
let aoPerderSessao = () => {};
export function quandoPerderSessao(f) { aoPerderSessao = f; }

/** api('analises/x', { metodo: 'POST', dados: {...} })   corpo: FormData ou outro corpo pronto */
export async function api(caminho, { metodo = 'GET', dados, corpo, cabecalhos = {}, sinal } = {}) {
  let r;
  try {
    r = await fetch('/api/vision/' + caminho, {
      method: metodo, signal: sinal,
      headers: { ...(dados !== undefined ? { 'content-type': 'application/json' } : {}), ...cabecalhos },
      body: corpo || (dados !== undefined ? JSON.stringify(dados) : undefined)
    });
  } catch (e) {
    if (e && e.name === 'AbortError') throw e;
    throw new ErroApi(0, { erro: 'Sem conexão com o servidor. Confira a internet e tente de novo.', codigo: 'sem_conexao' });
  }
  let d;
  try { d = await r.json(); } catch {
    if (r.ok) throw new ErroApi(0, { erro: 'A conexão caiu no meio da resposta. Confira a internet e tente de novo.', codigo: 'sem_conexao' });
    d = { erro: 'O servidor não respondeu direito (' + r.status + '). Tente de novo.' };
  }
  if (r.ok && !d.erro) return d;
  const e = new ErroApi(r.ok ? d.status || 500 : r.status, d);      // resposta longa: a falha vem no corpo
  if (r.status === 401 && e.codigo === 'sem_login') aoPerderSessao();
  throw e;
}
export const post = (c, dados = {}) => api(c, { metodo: 'POST', dados });
export const patch = (c, dados) => api(c, { metodo: 'PATCH', dados });
export const apagar = (c, dados) => api(c, { metodo: 'DELETE', ...(dados ? { dados } : {}) });
