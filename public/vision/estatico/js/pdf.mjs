/* =========================================================================
   Menu Real Vision: relatório em PDF (A4), montado no aparelho da pessoa
   A foto não passa por nenhum outro serviço para virar PDF.
   ========================================================================= */
import { PDFDocument, StandardFonts, rgb } from '../vendor/pdf-lib.mjs';
import { MODULOS, MUDANCA, PRIORIDADE } from './catalogo.mjs';
import { marcasDe, modoDe, textoDaCerteza } from './foto-marcada.mjs';
import { dataCurta, dataHora, plural } from './texto.mjs';

const L = 595.28, A = 841.89, M = 50, PE = 58;
const cor = (h) => rgb(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));
const TINTA = cor('#1A1B1D'), TINTA2 = cor('#4B5055'), TINTA3 = cor('#6A7075'), LINHA = cor('#CDD2D4'), VOCE = cor('#875000'), OK = cor('#0A664E'), BRANCO = rgb(1, 1, 1);
const TRACO = { visto: BRANCO, voce: cor('#FFC44F'), ok: cor('#7FE3C4') };

async function abrirFoto(doc, url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('foto ' + r.status);
  let b = await r.blob();
  if (b.type !== 'image/jpeg') {
    const img = await createImageBitmap(b), c = document.createElement('canvas');
    c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
    b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', .9));
  }
  return doc.embedJpg(await b.arrayBuffer());
}

export async function montarPdf(rel, urlFoto, { demonstracao = false } = {}) {
  const d = rel.dados, r = d.resultado, m = MODULOS[r.modulo];
  const doc = await PDFDocument.create();
  doc.setTitle(d.titulo); doc.setAuthor(d.empresa); doc.setCreator('Menu Real Vision'); doc.setProducer('Menu Real Vision'); doc.setLanguage('pt-BR'); doc.setCreationDate(new Date(rel.criadoEm));
  const F = { n: await doc.embedFont(StandardFonts.Helvetica), b: await doc.embedFont(StandardFonts.HelveticaBold), i: await doc.embedFont(StandardFonts.HelveticaOblique) };
  const aceitos = new Set(F.n.getCharacterSet());
  /** As fontes padrão do PDF não têm emoji nem alfabetos fora do latino: tira o que não existe. */
  const limpo = (t) => [...String(t == null ? '' : t).normalize('NFC').replace(/\s+/g, ' ')].filter((c) => aceitos.has(c.codePointAt(0))).join('').trim();
  let pag, y;
  const novaPagina = () => { pag = doc.addPage([L, A]); y = A - M; };
  const garantir = (h) => { if (y - h < PE) novaPagina(); };
  const quebrar = (t, f, tam, larg) => {
    const linhas = []; let atual = '';
    for (let palavra of limpo(t).split(' ')) {
      while (f.widthOfTextAtSize(palavra, tam) > larg) {          // palavra maior que a linha (código, link)
        let n = palavra.length; while (n > 1 && f.widthOfTextAtSize(palavra.slice(0, n), tam) > larg - (atual ? f.widthOfTextAtSize(atual + ' ', tam) : 0)) n--;
        linhas.push((atual ? atual + ' ' : '') + palavra.slice(0, n)); atual = ''; palavra = palavra.slice(n);
      }
      const tenta = atual ? atual + ' ' + palavra : palavra;
      if (f.widthOfTextAtSize(tenta, tam) <= larg) atual = tenta; else { linhas.push(atual); atual = palavra; }
    }
    if (atual) linhas.push(atual);
    return linhas;
  };
  const escrever = (t, { f = F.n, tam = 10.5, c = TINTA, x = M, larg = L - M - x, alt = tam * 1.42, depois = 0 } = {}) => {
    for (const linha of quebrar(t, f, tam, larg)) { garantir(alt); pag.drawText(linha, { x, y: y - tam, size: tam, font: f, color: c }); y -= alt; }
    y -= depois;
  };
  const paragrafos = (t, o) => { const ps = String(t).split(/\n+/).filter((p) => limpo(p)); ps.forEach((p, i) => escrever(p, { ...o, depois: i < ps.length - 1 ? 5 : (o && o.depois) || 0 })); };
  const secao = (t) => { garantir(54); y -= 18; pag.drawText(limpo(t), { x: M, y: y - 13, size: 13, font: F.b, color: TINTA }); y -= 24; };
  const certeza = (x) => ({ texto: modoDe(x) === 'voce' ? 'A confirmar' : textoDaCerteza(x), c: modoDe(x) === 'voce' ? VOCE : modoDe(x) === 'ok' ? OK : TINTA3 });
  /** quadradinho que repete a regra do traço: cheio, tracejado ou verde */
  const sinal = (x, yy, modo) => pag.drawRectangle({ x, y: yy, width: 9, height: 6.5, borderWidth: 1, borderColor: modo === 'voce' ? VOCE : modo === 'ok' ? OK : TINTA3, ...(modo === 'voce' ? { borderDashArray: [2, 1.4] } : {}) });
  const meta = (partes, x, k) => {
    garantir(15); let px = x;
    for (const p of partes.filter(Boolean)) { pag.drawText(limpo(p), { x: px, y: y - 9, size: 9, font: F.n, color: TINTA3 }); px += F.n.widthOfTextAtSize(limpo(p), 9) + 14; }
    if (k) { const q = certeza(k); sinal(px, y - 9, modoDe(k)); pag.drawText(limpo(q.texto), { x: px + 14, y: y - 9, size: 9, font: F.b, color: q.c }); }
    y -= 15;
  };
  const tabela = (linhas) => {
    const lr = 150, lv = L - 2 * M - lr - 14;
    for (const [rot, val, item] of linhas) {
      const pedacos = Array.isArray(val) ? val : [val];
      const a = quebrar(rot, F.n, 10, lr), b = pedacos.flatMap((p) => quebrar(p.t || p, p.b ? F.b : F.n, 10.5, lv).map((t, i) => ({ t, f: p.b ? F.b : F.n, antes: i === 0 && p.b ? 4 : 0 })));
      if (b[0]) b[0].antes = 0;
      const h = Math.max(a.length * 14, b.reduce((n, l) => n + 15 + l.antes, 0)) + 11;
      garantir(Math.min(h, 200));
      pag.drawLine({ start: { x: M, y }, end: { x: L - M, y }, thickness: .6, color: LINHA });
      const topo = y - 5; let ya = topo;
      for (const l of a) { pag.drawText(l, { x: M, y: ya - 10, size: 10, font: F.n, color: TINTA3 }); ya -= 14; }
      const pagRot = pag; y = topo;
      for (const l of b) { y -= l.antes; garantir(15); pag.drawText(l.t, { x: M + lr + 14, y: y - 10.5, size: 10.5, font: l.f, color: TINTA }); y -= 15; }
      if (item && modoDe(item) === 'voce') { garantir(14); sinal(M + lr + 14, y - 8, 'voce'); pag.drawText('A confirmar', { x: M + lr + 28, y: y - 8, size: 9, font: F.b, color: VOCE }); y -= 14; }
      if (pagRot === pag) y = Math.min(y, ya);
      y -= 6;
    }
  };

  // ---------- cabeçalho ----------
  novaPagina();
  if (demonstracao) { pag.drawRectangle({ x: 0, y: A - 24, width: L, height: 24, color: cor('#FFF3DC') }); pag.drawText('Demonstração: exemplo preparado antes, com imagem ilustrativa.', { x: M, y: A - 16, size: 9, font: F.b, color: VOCE }); y -= 10; }
  const lado = 118, topo = y;
  escrever(d.empresa, { f: F.b, tam: 10.5, c: TINTA2, larg: L - 2 * M - lado - 20, depois: 3 });
  escrever(d.titulo, { f: F.b, tam: 21, larg: L - 2 * M - lado - 20, alt: 25 });
  let yl = topo;
  for (const [a, b] of [['Relatório', 'Nº ' + rel.numero], ['Data', dataCurta(rel.criadoEm)]]) { pag.drawText(a, { x: L - M - lado, y: yl - 9, size: 9, font: F.n, color: TINTA3 }); pag.drawText(limpo(b), { x: L - M - lado + 52, y: yl - 9.5, size: 10.5, font: F.b, color: TINTA }); yl -= 17; }
  y = Math.min(y, yl) - 10;
  pag.drawLine({ start: { x: M, y }, end: { x: L - M, y }, thickness: 1.2, color: TINTA }); y -= 4;
  if (d.comentario) { secao('Comentário'); paragrafos(d.comentario, { depois: 3 }); escrever(d.geradoPor, { tam: 9.5, c: TINTA3 }); }
  secao('Resumo'); escrever(r.resumo, { depois: 12 });

  // ---------- foto com as marcas ----------
  const img = await abrirFoto(doc, urlFoto);
  const k = Math.min((L - 2 * M) / img.width, 330 / img.height), fl = img.width * k, fa = img.height * k;
  garantir(fa + 10);
  const fx = M, fy = y - fa;
  pag.drawImage(img, { x: fx, y: fy, width: fl, height: fa });
  const observacoes = r.observacoes;
  for (const q of marcasDe(observacoes, 'titulo')) {
    const [cx, cy, cl, ca] = q.caixa, x = fx + cx * fl, w = cl * fl, h = ca * fa, by = fy + fa - (cy + ca) * fa;
    pag.drawRectangle({ x, y: by, width: w, height: h, borderWidth: 2.8, borderColor: rgb(.05, .05, .06), borderOpacity: .5 });
    pag.drawRectangle({ x, y: by, width: w, height: h, borderWidth: 1.4, borderColor: TRACO[q.modo], ...(q.modo === 'voce' ? { borderDashArray: [5, 3.5] } : {}) });
    const n = String(q.n), ly = Math.min(fy + fa - 14, by + h);
    pag.drawRectangle({ x, y: ly, width: 14, height: 14, color: TRACO[q.modo] });
    pag.drawText(n, { x: x + 7 - F.b.widthOfTextAtSize(n, 9) / 2, y: ly + 4, size: 9, font: F.b, color: TINTA });
  }
  y = fy - 4;

  // ---------- conteúdo ----------
  if (r.comparacao && r.comparacao.length) {
    secao('O que mudou');
    for (const x of r.comparacao) { garantir(44); escrever(x.titulo, { f: F.b, tam: 11 }); escrever(MUDANCA[x.mudanca] + '. ' + x.detalhe); meta([], M, x); y -= 6; }
  }
  if (observacoes.length) {
    secao('Observações');
    observacoes.forEach((x, i) => {
      garantir(48); const n = String(i + 1), x0 = M + 26;
      pag.drawRectangle({ x: M, y: y - 14, width: 16, height: 14, borderWidth: 1, borderColor: modoDe(x) === 'voce' ? VOCE : modoDe(x) === 'ok' ? OK : TINTA3, ...(modoDe(x) === 'voce' ? { borderDashArray: [2.6, 1.8] } : {}) });
      pag.drawText(n, { x: M + 8 - F.b.widthOfTextAtSize(n, 9) / 2, y: y - 10.4, size: 9, font: F.b, color: TINTA });
      escrever(x.titulo, { f: F.b, tam: 11, x: x0 });
      if (x.visto) escrever(x.visto, { x: x0 });
      if (x.significado) escrever('Pode ser: ' + x.significado, { f: F.i, x: x0, c: TINTA2 });
      meta([m.tipos[x.tipo] && m.tipos[x.tipo].nome, x.prioridade === 'alta' && PRIORIDADE.alta], x0, x); y -= 7;
    });
  }
  if (r.perguntas.length) { secao('Informado pela empresa'); tabela(r.perguntas.map((p) => [p.pergunta, p.resposta])); }
  const campos = r.bloco.campos.map((c) => ({ ...c, def: m.bloco.campos.find((q) => q.chave === c.chave) })).filter((c) => c.def && (c.itens ? c.itens.length : c.valor));
  if (campos.length) {
    secao(m.bloco.titulo);
    tabela(campos.map((c) => [c.def.rotulo, c.def.forma === 'opcao' ? c.def.opcoes[c.valor] : c.def.forma === 'lista' ? c.itens.join(', ')
      : c.def.forma === 'pontos' ? c.itens.flatMap((p) => { const [q, ...qs] = Object.keys(c.def.partes); return [{ t: p[q], b: true }, ...qs.filter((z) => p[z]).map((z) => (qs.length > 1 ? c.def.partes[z] + ': ' : '') + p[z])]; }) : c.valor]));
  }
  if (r.caracteristicas.length) { secao('Características'); tabela(r.caracteristicas.map((c) => [c.rotulo, c.valor, c])); }
  if (r.elementos.length) { secao('Elementos na foto'); escrever(r.elementos.map((e) => e.nome + (e.quantidade > 1 ? ' (' + e.quantidade + ')' : '')).join(', ') + '.'); }
  const pontilhar = (lista) => { for (const t of lista) { garantir(18); pag.drawLine({ start: { x: M, y: y - 7.5 }, end: { x: M + 6, y: y - 7.5 }, thickness: 1.1, color: TINTA3 }); escrever(t, { x: M + 14, depois: 4 }); } };
  if (r.acoes.length) { secao('Próximos passos sugeridos'); pontilhar(r.acoes.map((x) => x.acao + '. ' + x.motivo)); }
  if (r.limites.length) { secao('O que a foto não permite saber'); pontilhar(r.limites); }
  y -= 14; garantir(66);
  pag.drawLine({ start: { x: M, y }, end: { x: L - M, y }, thickness: .6, color: LINHA }); y -= 8;
  escrever(`Análise visual feita por inteligência artificial em ${dataHora(d.analise.feitaEm)}, a partir de uma foto enviada por ${d.analise.autor}${d.pendencias ? `, com ${plural(d.pendencias, 'ponto ainda a confirmar', 'pontos ainda a confirmar')}` : ''}. Descreve a aparência e não substitui laudo, diagnóstico ou vistoria de um profissional.`, { tam: 8.5, c: TINTA3 });

  // ---------- rodapé em todas as páginas ----------
  const ps = doc.getPages();
  ps.forEach((p, i) => {
    p.drawText('Menu Real Vision', { x: M, y: 30, size: 8.5, font: F.b, color: TINTA3 });
    const t = limpo('Relatório nº ' + rel.numero + ', página ' + (i + 1) + ' de ' + ps.length);
    p.drawText(t, { x: L - M - F.n.widthOfTextAtSize(t, 8.5), y: 30, size: 8.5, font: F.n, color: TINTA3 });
  });
  return doc.save();
}
