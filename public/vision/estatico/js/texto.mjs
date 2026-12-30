/* Menu Real Vision: datas, números e textos curtos */
const FUSO = 'America/Sao_Paulo';
const fmt = (o) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, ...o });
const DIA_MES = fmt({ day: 'numeric', month: 'short' }), COMPLETA = fmt({ day: '2-digit', month: '2-digit', year: 'numeric' }), HORA = fmt({ hour: '2-digit', minute: '2-digit' }), DIA_KEY = fmt({ year: 'numeric', month: '2-digit', day: '2-digit' });

export const dataCurta = (iso) => (iso ? COMPLETA.format(new Date(iso)) : '');
export const hora = (iso) => (iso ? HORA.format(new Date(iso)) : '');
export const dataHora = (iso) => (iso ? COMPLETA.format(new Date(iso)) + ' às ' + HORA.format(new Date(iso)) : '');
/** "Hoje, 14:05", "Ontem, 09:12", "12 de dez." */
export function quando(iso) {
  if (!iso) return '';
  const d = new Date(iso), dia = DIA_KEY.format(d);
  if (dia === DIA_KEY.format(new Date())) return 'Hoje, ' + HORA.format(d);
  if (dia === DIA_KEY.format(new Date(Date.now() - 864e5))) return 'Ontem, ' + HORA.format(d);
  return d.getFullYear() === new Date().getFullYear() ? DIA_MES.format(d).replace('.', '') : COMPLETA.format(d);
}
/** Separador de dias do histórico. */
export function diaDe(iso) {
  const d = new Date(iso), dia = DIA_KEY.format(d);
  if (dia === DIA_KEY.format(new Date())) return 'Hoje';
  if (dia === DIA_KEY.format(new Date(Date.now() - 864e5))) return 'Ontem';
  return fmt({ day: 'numeric', month: 'long', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }).format(d);
}
export const mesPorExtenso = (aaaamm) => { const t = fmt({ month: 'long', year: 'numeric' }).format(new Date(aaaamm + '-15T12:00:00Z')); return t[0].toUpperCase() + t.slice(1); };
export const numero = (n) => Number(n || 0).toLocaleString('pt-BR');
export const reais = (centavos) => (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: centavos % 100 ? 2 : 0 });
export const plural = (n, um, varios) => numero(n) + ' ' + (n === 1 ? um : varios);
export function saudacao() {
  const h = Number(fmt({ hour: 'numeric', hour12: false }).format(new Date()));
  return h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite';
}
export const primeiroNome = (n) => String(n || '').trim().split(/\s+/)[0] || '';
export async function copiar(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* navegador antigo ou sem permissão */ }
  const a = document.createElement('textarea');
  a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.append(a); a.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* sem suporte */ }
  a.remove(); return ok;
}
export const linkWhats = (numeroZap, texto) => 'https://wa.me/' + numeroZap + (texto ? '?text=' + encodeURIComponent(texto) : '');
