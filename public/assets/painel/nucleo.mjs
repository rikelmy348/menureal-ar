/* =========================================================================
   MenuReal, painel: sessão, servidor e avisos
   A sessão é a mesma do painel da loja: quem já entrou lá não entra de novo.
   ========================================================================= */
export * from '/vendor/preact.mjs';
import { useEffect, useRef, useState } from '/vendor/preact.mjs';

const ler = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const gravar = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* navegador sem armazenamento: vale até fechar */ } };
const LOJA = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

export const sessao = { loja: '', token: '' };
export function abrirSessao() {
  const pedida = new URLSearchParams(location.search).get('loja') || '';
  sessao.loja = LOJA.test(pedida) ? pedida : ler('menureal:painel:loja');
  sessao.token = sessao.loja ? ler('menureal:token:' + sessao.loja) : '';
  if (!sessao.token) {                                   // já entrou por outro caminho (página da loja)?
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), s = k.slice(15); if (k.startsWith('menureal:token:') && LOJA.test(s) && (!sessao.loja || s === sessao.loja)) { sessao.loja = s; sessao.token = ler(k); break; } } } catch { /* sem armazenamento */ }
  }
  if (pedida) { const u = new URL(location.href); u.searchParams.delete('loja'); history.replaceState(null, '', u); }
  return Boolean(sessao.token);
}
export function entrarCom({ slug, token }) { sessao.loja = slug; sessao.token = token; gravar('menureal:token:' + slug, token); gravar('menureal:painel:loja', slug); }
export function sair() { gravar('menureal:token:' + sessao.loja, ''); gravar('menureal:painel:loja', ''); sessao.token = ''; dispatchEvent(new Event('painel:saiu')); }

export class ErroApi extends Error { constructor(m, status, codigo, dados) { super(m); this.status = status; this.codigo = codigo; this.dados = dados || {}; this.campo = this.dados.campo; } }
/** Conversa com o servidor. Erros sempre chegam com um texto que a pessoa entende. */
export async function api(metodo, caminho, corpo, { prazo = 45_000, publico = false } = {}) {
  const u = '/api/' + caminho + (publico ? '' : (caminho.includes('?') ? '&' : '?') + 'loja=' + encodeURIComponent(sessao.loja)), h = publico ? {} : { authorization: 'Bearer ' + sessao.token };
  let body, r, t;
  if (corpo instanceof FormData || corpo instanceof Blob || corpo instanceof Uint8Array) body = corpo; else if (corpo !== undefined) { h['content-type'] = 'application/json'; body = JSON.stringify(corpo); }
  try { r = await fetch(u, { method: metodo, headers: h, body, cache: 'no-store', signal: AbortSignal.timeout(prazo) }); t = await r.text(); } catch (e) {
    throw new ErroApi(e.name === 'TimeoutError' ? 'O servidor demorou demais para responder. Tente de novo.' : navigator.onLine === false ? 'Você está sem internet.' : 'A conexão caiu. Tente de novo.', 0, 'rede');
  }
  let d = null; try { d = JSON.parse(t); } catch { /* resposta que não é nossa */ }
  const st = r.ok && d && d.status > 399 ? d.status : r.status;
  if (st >= 400 || !d) {
    if (st === 401 && !publico) sair();
    throw new ErroApi((d && d.erro) || 'O servidor respondeu com erro (' + st + '). Tente de novo.', st, d && d.codigo, d);
  }
  return d;
}

// ---------------------------------------------------------------------------
// Navegação: #/ (produtos), #/novo, #/p/<codigo>/<aba>
// ---------------------------------------------------------------------------
export const rota = () => location.hash.replace(/^#\/?/, '').split('/').map((p) => { try { return decodeURIComponent(p); } catch { return ''; } });
export const ir = (c) => { location.hash = '#/' + c; };
export function useRota() { const [r, set] = useState(rota); useEffect(() => { const f = () => { set(rota()); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []); return r; }

export const avisar = (texto, tipo = '') => dispatchEvent(new CustomEvent('painel:aviso', { detail: { texto, tipo } }));
/** Largura da tela, para as diferenças que o CSS sozinho não resolve. */
export function useTela(q) { const [v, set] = useState(() => matchMedia(q).matches); useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]); return v; }
/** Trabalho com espera e trava contra toque duplo: [ocupado, fazer(fn), erro, setErro] */
export function useTrabalho() {
  const [ocupado, setO] = useState(false), [erro, setErro] = useState(null), preso = useRef(false), vivo = useRef(true);
  useEffect(() => () => { vivo.current = false; }, []);
  const fazer = async (fn) => { if (preso.current) return undefined; preso.current = true; setO(true); setErro(null); try { return await fn(); } catch (e) { if (vivo.current) setErro(e); return undefined; } finally { preso.current = false; if (vivo.current) setO(false); } };
  return [ocupado, fazer, erro, setErro];
}
export const linkDaPagina = (codigo) => location.origin + '/p/' + codigo;
export async function copiar(t) { try { await navigator.clipboard.writeText(t); avisar('Link copiado'); } catch { avisar(t); } }
/** "1.290,50" → 1290.5 */
export function lerPreco(t) { t = String(t == null ? '' : t).replace(/[^\d.,]/g, ''); if (!t) return 0; const v = t.lastIndexOf(','), p = t.lastIndexOf('.'); if (v > p) t = t.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); else t = t.replace(/,/g, ''); return Math.round((parseFloat(t) || 0) * 100) / 100; }
export const mostrarPreco = (v) => (v > 0 ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');
export const lerNumero = (t) => { const n = parseFloat(String(t == null ? '' : t).replace(',', '.')); return n > 0 ? Math.round(n * 100) / 100 : 0; };
