/* =========================================================================
   MenuReal, painel: o rascunho aberto no editor
   Salva sozinho pouco depois de cada mudança, guarda o que dá para desfazer e
   nunca passa por cima do que outro aparelho gravou (o servidor confere a versão).
   ========================================================================= */
import { ErroApi, api, useEffect, useState } from './nucleo.mjs';
import { LIMITES, novoId } from '../exp/conteudo.mjs';

export class Rascunho {
  constructor(d) { this.ouvintes = new Set(); this.receber(d); }
  receber(d) {
    Object.assign(this, { codigo: d.codigo, produto: d.produto, situacao: d.situacao, versao: d.versao, pendente: d.pendente, publicadaEm: d.publicadaEm, base: d.base, conteudo: d.conteudo, tamanhos: d.tamanhos || [], loja: d.loja || this.loja, ia: d.ia || this.ia, fotosDaVitrine: d.fotosDaVitrine || [], leitura: d.leitura });
    this.passado = []; this.sujo = false; this.estado = 'salvo'; this.erro = null; this.trazer(d.leitura, true); this.avisarTodos();
  }
  avisarTodos() { this.vez = (this.vez || 0) + 1; this.ouvintes.forEach((f) => f(this.vez)); }
  por(estado, erro = null) { this.estado = estado; this.erro = erro; this.avisarTodos(); }

  /** fn recebe uma cópia { base, conteudo } e altera à vontade. `chave` junta digitação seguida num "desfazer" só. */
  mudar(fn, chave = '') {
    const antes = { base: this.base, conteudo: this.conteudo }, novo = structuredClone(antes); fn(novo);
    const agora = Date.now(); if (!chave || chave !== this.ultChave || agora - this.ultHora > 1500) { this.passado.push(antes); if (this.passado.length > 60) this.passado.shift(); }
    this.ultChave = chave; this.ultHora = agora;
    this.base = novo.base; this.conteudo = novo.conteudo; this.marcar();
  }
  desfazer() { const a = this.passado.pop(); if (!a) return; this.base = a.base; this.conteudo = a.conteudo; this.ultChave = ''; this.marcar(); }
  marcar() { this.sujo = true; this.pendente = true; if (this.estado !== 'conflito') this.por('mudou'); clearTimeout(this.t); this.t = setTimeout(() => this.salvar().catch(() => {}), 900); }

  salvar() {
    clearTimeout(this.t);
    if (this.salvando) return this.salvando.then(() => (this.sujo ? this.salvar() : undefined));
    if (!this.sujo) return Promise.resolve();
    if (this.estado === 'conflito') return Promise.reject(this.erro);
    this.salvando = (async () => {
      this.sujo = false; this.por('salvando');
      try { const r = await api('PUT', 'experiencias/' + this.codigo, { versao: this.versao, base: this.base, conteudo: this.conteudo }); this.versao = r.versao; this.por(this.sujo ? 'mudou' : 'salvo'); } catch (e) {
        this.sujo = true; this.por(e.codigo === 'versao_antiga' ? 'conflito' : 'erro', e);
        if (e instanceof ErroApi && (e.status === 0 || e.status >= 500)) this.t = setTimeout(() => this.salvar().catch(() => {}), 7000);     // sem internet: tenta de novo sozinho
        throw e;
      } finally { this.salvando = null; }
    })();
    return this.salvando;
  }
  async recarregar() { clearTimeout(this.t); this.receber(await api('GET', 'experiencias/' + this.codigo)); }

  // -------------------------------------------------------------------------
  // O que a IA sugeriu entra no rascunho como sugestão
  // -------------------------------------------------------------------------
  /** Traz uma leitura que ainda não entrou. Vale também para a que terminou com o celular fechado. */
  trazer(l, abrindo = false) {
    if (!l || !l.id || l.id === this.conteudo.leitura) return false;
    const c = structuredClone(this.conteudo), ids = new Set(c.fotos.map((f) => f.id)); c.leitura = l.id;
    const perto = (p) => c.pontos.some((q) => q.foto === p.foto && Math.hypot(q.x - p.x, q.y - p.y) < 0.045);
    for (const p of l.pontos || []) if (ids.has(p.foto) && !perto(p) && c.pontos.length < LIMITES.pontos) c.pontos.push({ dados: [], imagem: null, p3: null, ...p, id: c.pontos.some((q) => q.id === p.id) ? novoId() : p.id });
    for (const f of c.fotos) if (!f.sujeito && l.produtoEm && l.produtoEm[f.id]) f.sujeito = l.produtoEm[f.id];
    c.sugestoes = { ...c.sugestoes, ...l.sugestoes };
    if (!this.base.categoria && l.categoria) this.base = { ...this.base, categoria: l.categoria };
    this.conteudo = c; this.sujo = true; this.pendente = true; this.novidade = abrindo;
    if (!abrindo) this.marcar(); else setTimeout(() => this.marcar(), 0);
    return true;
  }
}
export function useRascunho(r) { const [, set] = useState(0); useEffect(() => { r.ouvintes.add(set); return () => r.ouvintes.delete(set); }, [r]); return r; }

export const sugestoesDeTexto = (s) => (s.descricao ? 1 : 0) + s.destaques.length + s.specs.length + s.materiais.length;
export const pontosSugeridos = (c) => c.pontos.filter((p) => p.situacao === 'sugestao').length;
/** Ponto criado com um toque sem querer e deixado em branco. */
export const emBranco = (p) => !p.titulo && !p.texto && p.origem !== 'ia' && !p.dados.length && !p.imagem;
/** Descrição, destaques e características que se veem na foto. Materiais ficam para a loja confirmar um por um. */
export function aceitarTudo({ conteudo: c }, { pontos = true } = {}) {
  if (pontos) c.pontos.forEach((p) => { if (p.situacao === 'sugestao' && p.titulo) p.situacao = 'publicado'; });
  const s = c.sugestoes; if (s.descricao && !c.descricao) { c.descricao = s.descricao; s.descricao = ''; }
  c.destaques = [...c.destaques, ...s.destaques].slice(0, LIMITES.destaques); s.destaques = []; c.specs = [...c.specs, ...s.specs].slice(0, LIMITES.specs); s.specs = [];
}
