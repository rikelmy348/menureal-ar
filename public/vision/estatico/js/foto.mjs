/* =========================================================================
   Menu Real Vision: preparo da foto no aparelho
   Reduz para no máximo 1600 px, vira JPEG novo (sem localização nem outros
   dados escondidos), faz a miniatura e avisa se a foto está ruim de ler.
   ========================================================================= */
const LADO = 1600, LADO_MINI = 480;

async function abrir(arquivo) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(arquivo, { imageOrientation: 'from-image' }); } catch { /* tenta do outro jeito */ }
  }
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 10_000); }
}
function desenhar(fonte, l, a, lado) {
  const k = Math.min(1, lado / Math.max(l, a));
  const c = document.createElement('canvas');
  c.width = Math.round(l * k); c.height = Math.round(a * k);
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);          // PNG com fundo transparente
  x.drawImage(fonte, 0, 0, c.width, c.height);
  return c;
}
const paraJpeg = (c, q) => new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('jpeg'))), 'image/jpeg', q));

/** Luz e nitidez, medidas numa versão pequena da foto. */
export function avaliar(c) {
  const m = desenhar(c, c.width, c.height, 320), l = m.width, a = m.height;
  const d = m.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, l, a).data;
  const g = new Float32Array(l * a);
  let soma = 0, claros = 0;
  for (let i = 0; i < g.length; i++) { g[i] = .299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2]; soma += g[i]; if (g[i] > 250) claros++; }
  const media = soma / g.length;
  // nitidez: variação do laplaciano, comparada com o contraste da própria foto; olha os melhores blocos,
  // para não reclamar de foto com fundo liso ou desfocado de propósito
  const B = 8, lb = Math.floor(l / B), ab = Math.floor(a / B), blocos = [];
  for (let by = 0; by < B; by++) for (let bx = 0; bx < B; bx++) {
    let s = 0, s2 = 0, n = 0;
    for (let y = Math.max(1, by * ab); y < Math.min(a - 1, (by + 1) * ab); y++) for (let x = Math.max(1, bx * lb); x < Math.min(l - 1, (bx + 1) * lb); x++) {
      const i = y * l + x, v = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - l] - g[i + l];
      s += v; s2 += v * v; n++;
    }
    blocos.push(n ? s2 / n - (s / n) ** 2 : 0);
  }
  blocos.sort((p, q) => q - p);
  const nitidez = blocos.slice(0, 10).reduce((p, q) => p + q, 0) / 10;
  const avisos = [];
  if (media < 48) avisos.push({ id: 'escura', texto: 'A foto está escura. Acenda a luz ou chegue mais perto de uma janela.' });
  else if (claros / g.length > .38) avisos.push({ id: 'estourada', texto: 'A foto está clara demais em boa parte. Evite a luz direta na câmera.' });
  if (nitidez < 70 * Math.max(.35, Math.min(1, media / 110))) avisos.push({ id: 'tremida', texto: 'A foto parece tremida ou fora de foco. Apoie o celular e toque no objeto para focar.' });
  return { media, nitidez, avisos };
}

/** → { foto, mini, url, largura, altura, avisos }. Lança erro com mensagem para a pessoa. */
export async function prepararFoto(arquivo) {
  if (!arquivo) throw new Error('Escolha uma foto.');
  if (arquivo.type && !arquivo.type.startsWith('image/')) throw new Error('Esse arquivo não é uma foto. Use JPG, PNG ou WebP.');
  if (arquivo.size > 60_000_000) throw new Error('Essa foto é grande demais. Use uma com menos de 60 MB.');
  let img;
  try { img = await abrir(arquivo); } catch {
    throw new Error(/hei[cf]/i.test(arquivo.type + arquivo.name) ? 'Este navegador não abre fotos HEIC. Envie em JPG ou tire a foto por aqui.' : 'Não consegui abrir essa foto. Use JPG, PNG ou WebP.');
  }
  const l = img.width || img.naturalWidth, a = img.height || img.naturalHeight;
  if (Math.min(l, a) < 200) throw new Error('A foto é pequena demais para analisar (' + l + ' × ' + a + '). Use uma com pelo menos 200 pixels de cada lado.');
  const grande = desenhar(img, l, a, LADO);
  if (Math.min(grande.width, grande.height) < 200) throw new Error('A foto é estreita demais para analisar. Recorte ou tire outra.');
  let foto = await paraJpeg(grande, .87);
  if (foto.size > 3_600_000) foto = await paraJpeg(grande, .72);
  let mini = await paraJpeg(desenhar(grande, grande.width, grande.height, LADO_MINI), .74);
  if (mini.size > 118_000) mini = await paraJpeg(desenhar(grande, grande.width, grande.height, 360), .6);
  if (img.close) img.close();
  return { foto, mini, url: URL.createObjectURL(foto), largura: grande.width, altura: grande.height, ...avaliar(grande) };
}
