/* =========================================================================
   Menu Real Vision: navegação, sessão e avisos (o que todas as telas usam)
   ========================================================================= */
import { createContext, useContext, useEffect, useRef, useState } from '../vendor/preact.mjs';
import { api } from './api.mjs';

export const Contexto = createContext(null);
export const useApp = () => useContext(Contexto);

/** Vai para outra tela sem recarregar a página. */
export function ir(caminho, { trocar = false, estado = null } = {}) {
  const u = new URL(caminho, location.origin);
  history[trocar ? 'replaceState' : 'pushState'](estado, '', u.pathname + u.search + u.hash);
  dispatchEvent(new Event('vision:rota'));
}
export function lembrarLogin(sim) {
  try { if (sim) localStorage.setItem('vision:logado', '1'); else localStorage.removeItem('vision:logado'); } catch { /* sem armazenamento */ }
}

/** Título da aba. */
export function useTitulo(t) { useEffect(() => { document.title = t ? t + ' | Menu Real Vision' : 'Menu Real Vision'; }, [t]); }

/**
 * Busca dados do servidor: { dados, erro, carregando, recarregar, setDados }.
 * Ignora respostas atrasadas quando o endereço muda no meio.
 */
export function useDados(caminho) {
  const [e, set] = useState({ carregando: Boolean(caminho) });
  const vez = useRef(0);
  const buscar = async (silencioso) => {
    if (!caminho) return undefined;
    const n = ++vez.current;
    if (!silencioso) set((x) => ({ ...x, carregando: true, erro: null }));
    try { const dados = await api(caminho); if (n === vez.current) set({ dados, carregando: false }); return dados; }
    catch (erro) { if (n === vez.current) set((x) => ({ dados: silencioso ? x.dados : undefined, erro, carregando: false })); return undefined; }
  };
  useEffect(() => { buscar(false); return () => { vez.current++; }; }, [caminho]);
  return { ...e, recarregar: buscar, setDados: (f) => set((x) => ({ ...x, dados: typeof f === 'function' ? f(x.dados) : f })) };
}

/** Formulário simples: valores, erro por campo, envio com trava contra toque duplo. */
export function useFormulario(inicial, enviar) {
  const [v, setV] = useState(inicial);
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const ocupado = useRef(false);
  const mudar = (campo) => (e) => { const alvo = e && e.target; const valor = alvo ? (alvo.type === 'checkbox' ? alvo.checked : alvo.value) : e; setV((x) => ({ ...x, [campo]: valor })); if (erro) setErro(null); };
  const aoEnviar = async (e) => {
    if (e) e.preventDefault();
    if (ocupado.current) return;
    ocupado.current = true; setEnviando(true); setErro(null);
    try { await enviar(v); } catch (x) {
      setErro(x);
      if (x.campo) { const el = document.querySelector(`[name="${x.campo}"]`); if (el) el.focus(); }
    } finally { ocupado.current = false; setEnviando(false); }
  };
  return { v, setV, mudar, erro, setErro, enviando, aoEnviar, erroDe: (c) => (erro && erro.campo === c ? erro.message : '') };
}

/** Tema: escuro (padrão), claro ou sistema. */
export function temaAtual() { try { return localStorage.getItem('vision:tema') || 'escuro'; } catch { return 'escuro'; } }
export function mudarTema(t) {
  try { localStorage.setItem('vision:tema', t); } catch { /* vale só até fechar */ }
  const claro = t === 'claro' || (t === 'sistema' && matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.tema = claro ? 'claro' : 'escuro';
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.content = claro ? '#F2F3F3' : '#1A1B1D';
}
