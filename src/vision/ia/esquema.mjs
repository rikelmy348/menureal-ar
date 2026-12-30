/* =========================================================================
   Menu Real Vision: formato da resposta da IA
   montarEsquema(): JSON Schema enviado ao provedor (saída estruturada).
   conferirAnalise(): confere, limpa e completa o que voltou. A IA nunca grava
   direto no banco: tudo passa por aqui.
   O esquema usa só recursos aceitos pela OpenAI (strict) e pela Anthropic:
   todos os campos obrigatórios, sem uniões e sem limites numéricos (os
   limites são aplicados na conferência).
   ========================================================================= */
import { MODULOS, ORDEM_MODULOS } from '../modulos/index.mjs';
import { ErroIA } from './erros.mjs';

const CONFIANCA = ['alta', 'media', 'baixa'];
const PRIORIDADE = ['alta', 'media', 'baixa'];
const FONTE = ['visivel', 'texto_na_foto', 'estimativa'];
const MUDANCA = ['apareceu', 'sumiu', 'mudou', 'igual'];

const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const str = (description) => (description ? { type: 'string', description } : { type: 'string' });
const lista = (items, description) => ({ type: 'array', items, ...(description ? { description } : {}) });
const uma = (valores, description) => ({ type: 'string', enum: valores, ...(description ? { description } : {}) });
const caixa = () => ({ ...obj({ x1: { type: 'integer' }, y1: { type: 'integer' }, x2: { type: 'integer' }, y2: { type: 'integer' } }),
  description: 'Retângulo em pixels da foto. Quatro zeros se não houver lugar definido.' });

function campoDoBloco(c) {
  if (c.forma === 'lista') return lista(str(), c.rotulo);
  if (c.forma === 'opcao') return uma(Object.keys(c.opcoes), c.rotulo);
  if (c.forma === 'pontos') return lista(obj(Object.fromEntries(Object.entries(c.partes).map(([k, r]) => [k, str(r)]))), c.rotulo);
  return str(c.rotulo);
}

export function montarEsquema(modulo, { comparacao = false } = {}) {
  const m = MODULOS[modulo];
  const p = {
    foto: obj({
      analisavel: { type: 'boolean', description: 'false só quando não dá para tirar nenhuma informação útil da foto.' },
      qualidade: uma(['boa', 'regular', 'ruim']),
      problemas: lista(str(), 'O que atrapalha a leitura da foto. Vazio se nada atrapalha.'),
      dica: str('Uma frase dizendo como refazer a foto. Vazio se ela está boa.')
    }),
    elementos: lista(obj({ nome: str(), detalhe: str('Uma frase curta'), quantidade: { type: 'integer', description: 'Unidades visíveis. 0 se não dá para contar.' }, confianca: uma(CONFIANCA), caixa: caixa() })),
    caracteristicas: lista(obj({ rotulo: str('Ex.: Cor'), valor: str('Ex.: azul-marinho'), fonte: uma(FONTE), confianca: uma(CONFIANCA) })),
    observacoes: lista(obj({
      tipo: uma(Object.keys(m.tipos)),
      titulo: str('Até 8 palavras'),
      visto: str('O que aparece na foto, de forma neutra'),
      significado: str('Continuação da frase "Pode ser…". Vazio se não houver hipótese razoável.'),
      prioridade: uma(PRIORIDADE), confianca: uma(CONFIANCA), caixa: caixa()
    }))
  };
  if (comparacao) {
    p.comparacao = lista(obj({ mudanca: uma(MUDANCA), titulo: str('Até 8 palavras'), detalhe: str('O que mudou da foto 1 para a foto 2'), confianca: uma(CONFIANCA), caixa: caixa() }),
      'Diferenças entre a foto 1 (antes) e a foto 2 (agora). Caixas em pixels da foto 2.');
  }
  p.perguntas = lista(obj({ pergunta: str(), motivo: str('Por que a resposta ajuda') }), 'Só o que uma pessoa no local responde em segundos e que muda a análise.');
  p.limites = lista(str(), 'O que não dá para saber por esta foto.');
  p.acoes = lista(obj({ acao: str('Começa com verbo'), motivo: str(), prioridade: uma(PRIORIDADE) }));
  p[m.bloco.chave] = obj(Object.fromEntries(m.bloco.campos.map((c) => [c.chave, campoDoBloco(c)])));
  p.titulo = str('Nome curto desta análise, até 6 palavras. Ex.: "Prateleira de bebidas"');
  p.resumo = str('De 1 a 3 frases com o mais importante para a empresa.');
  return obj(p);
}

export const ESQUEMA_ESCOLHA = obj({ modulo: uma(ORDEM_MODULOS), motivo: str() });

// ---------------------------------------------------------------------------
// Conferência
// ---------------------------------------------------------------------------
const limpar = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, max);
const itens = (v, max) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === 'object').slice(0, max);
const textos = (v, max, tam) => (Array.isArray(v) ? v : []).map((x) => limpar(x, tam)).filter(Boolean).slice(0, max);
/** Alguns modelos mudam maiúsculas nos valores combinados: compara sem diferenciar. */
const escolher = (v, valores, padrao) => { const t = String(v == null ? '' : v).toLowerCase().trim(); return valores.includes(t) ? t : padrao; };

/** A tela escreve "Pode ser:" antes da hipótese; tira a repetição se a IA também escrever. */
const hipotese = (t) => { const s = t.replace(/^(isso |isto |talvez )?(pode|poderia|deve) (ser|indicar|ter sido|significar)\s+/i, ''); return s ? s[0].toUpperCase() + s.slice(1) : ''; };

/** Caixa em pixels → [x, y, largura, altura] em frações da foto (0 a 1), ou null. */
export function lerCaixa(c, [largura, altura]) {
  if (!c || typeof c !== 'object') return null;
  let [x1, y1, x2, y2] = [c.x1, c.y1, c.x2, c.y2].map(Number);
  if (![x1, y1, x2, y2].every(Number.isFinite)) return null;
  if (x1 > x2) [x1, x2] = [x2, x1];
  if (y1 > y2) [y1, y2] = [y2, y1];
  const dentro = (v) => Math.min(1, Math.max(0, v));
  const a = dentro(x1 / largura), b = dentro(y1 / altura), l = dentro(x2 / largura) - a, t = dentro(y2 / altura) - b;
  if (l < 0.012 || t < 0.012) return null;                          // zeros ou um risco: sem lugar definido
  return [a, b, l, t].map((v) => Math.round(v * 1e4) / 1e4);
}

/**
 * Transforma a resposta da IA no resultado que o sistema guarda.
 * vista: tamanho (em pixels) em que o modelo viu a foto principal.
 */
export function conferirAnalise(bruto, { modulo, vista, comparacao = false }) {
  if (!bruto || typeof bruto !== 'object' || !bruto.foto || typeof bruto.foto !== 'object') throw new ErroIA('resposta_invalida', 'faltou o campo foto');
  const m = MODULOS[modulo];
  const foto = {
    analisavel: bruto.foto.analisavel !== false,
    qualidade: escolher(bruto.foto.qualidade, ['boa', 'regular', 'ruim'], 'regular'),
    problemas: textos(bruto.foto.problemas, 5, 120),
    dica: limpar(bruto.foto.dica, 220)
  };
  const elementos = itens(bruto.elementos, 20).map((e) => ({
    nome: limpar(e.nome, 80), detalhe: limpar(e.detalhe, 220), quantidade: Math.min(9999, Math.max(0, Math.round(Number(e.quantidade)) || 0)),
    confianca: escolher(e.confianca, CONFIANCA, 'media'), caixa: lerCaixa(e.caixa, vista)
  })).filter((e) => e.nome);
  const caracteristicas = itens(bruto.caracteristicas, 20).map((c) => ({
    rotulo: limpar(c.rotulo, 50), valor: limpar(c.valor, 200), fonte: escolher(c.fonte, FONTE, 'estimativa'), confianca: escolher(c.confianca, CONFIANCA, 'media')
  })).filter((c) => c.rotulo && c.valor);
  const tipos = Object.keys(m.tipos);
  const observacoes = itens(bruto.observacoes, 12).map((o) => ({
    tipo: escolher(o.tipo, tipos, tipos[tipos.length - 1]), titulo: limpar(o.titulo, 90), visto: limpar(o.visto, 400), significado: hipotese(limpar(o.significado, 400)),
    prioridade: escolher(o.prioridade, PRIORIDADE, 'media'), confianca: escolher(o.confianca, CONFIANCA, 'media'), caixa: lerCaixa(o.caixa, vista)
  })).filter((o) => o.titulo && o.visto);
  const mudancas = comparacao ? itens(bruto.comparacao, 12).map((x) => ({
    mudanca: escolher(x.mudanca, MUDANCA, 'mudou'), titulo: limpar(x.titulo, 90), detalhe: limpar(x.detalhe, 400), confianca: escolher(x.confianca, CONFIANCA, 'media'), caixa: lerCaixa(x.caixa, vista)
  })).filter((x) => x.titulo) : null;

  const blocoBruto = bruto[m.bloco.chave] && typeof bruto[m.bloco.chave] === 'object' ? bruto[m.bloco.chave] : {};
  const campos = m.bloco.campos.map((c) => {
    const v = blocoBruto[c.chave];
    if (c.forma === 'lista') return { chave: c.chave, itens: textos(v, 15, 120) };
    if (c.forma === 'opcao') return { chave: c.chave, valor: escolher(v, Object.keys(c.opcoes), 'nao_avaliavel') };
    if (c.forma === 'pontos') {
      const chaves = Object.keys(c.partes);
      return { chave: c.chave, itens: itens(v, 10).map((x) => Object.fromEntries(chaves.map((k) => [k, limpar(x[k], 300)]))).filter((x) => x[chaves[0]]) };
    }
    return { chave: c.chave, valor: limpar(v, c.forma === 'texto' ? 900 : 120) };
  });

  const r = {
    versao: 1, modulo,
    titulo: limpar(bruto.titulo, 70) || m.tema,
    resumo: limpar(bruto.resumo, 700),
    foto,
    elementos, caracteristicas, observacoes,
    perguntas: itens(bruto.perguntas, 6).map((q) => ({ pergunta: limpar(q.pergunta, 200), motivo: limpar(q.motivo, 200), resposta: '' })).filter((q) => q.pergunta),
    limites: textos(bruto.limites, 8, 220),
    acoes: itens(bruto.acoes, 8).map((a) => ({ acao: limpar(a.acao, 160), motivo: limpar(a.motivo, 240), prioridade: escolher(a.prioridade, PRIORIDADE, 'media') })).filter((a) => a.acao),
    bloco: { chave: m.bloco.chave, campos }
  };
  if (mudancas) r.comparacao = mudancas;

  if (foto.analisavel && !elementos.length && !caracteristicas.length && !observacoes.length) throw new ErroIA('resposta_invalida', 'análise vazia');
  if (foto.analisavel && !r.resumo) throw new ErroIA('resposta_invalida', 'faltou o resumo');

  // Regras da casa, que não dependem da boa vontade do modelo:
  // 1) problema aparente sempre passa por uma pessoa; 2) o que não está claro também.
  for (const o of observacoes) o.confirmar = Boolean(m.tipos[o.tipo].sempreConfirmar) || o.confianca !== 'alta';
  for (const c of caracteristicas) c.confirmar = c.confianca !== 'alta' || c.fonte === 'estimativa';
  for (const e of elementos) e.confirmar = e.confianca !== 'alta';
  for (const x of mudancas || []) x.confirmar = x.mudanca !== 'igual' || x.confianca !== 'alta';
  const peso = { alta: 0, media: 1, baixa: 2 };
  observacoes.sort((a, b) => peso[a.prioridade] - peso[b.prioridade]);
  r.acoes.sort((a, b) => peso[a.prioridade] - peso[b.prioridade]);

  // identificação estável de cada item: é por ela que as correções são registradas
  const numerar = (l, letra) => (l || []).forEach((x, i) => { x.id = letra + (i + 1); x.estado = 'ia'; });
  numerar(elementos, 'e'); numerar(caracteristicas, 'c'); numerar(observacoes, 'o'); numerar(r.perguntas, 'p'); numerar(r.acoes, 'a'); numerar(campos, 'b'); numerar(mudancas, 'm');
  return r;
}

export function conferirEscolha(bruto) {
  const modulo = escolher(bruto && bruto.modulo, ORDEM_MODULOS, '');
  if (!modulo) throw new ErroIA('resposta_invalida', 'módulo desconhecido');
  return { modulo, motivo: limpar(bruto.motivo, 160) };
}
