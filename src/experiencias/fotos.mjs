/* =========================================================================
   MenuReal: fotos da página do produto
   O navegador manda cada foto em três tamanhos (g até 2048 px, m até 1080 px,
   p até 360 px). Aqui o servidor confere os bytes, tira a localização que o
   celular grava e guarda no KV, na pasta da loja.
   ========================================================================= */
import { erro } from './http.mjs';

export const TAMANHOS = { g: { bytes: 3_500_000, lado: 2400 }, m: { bytes: 900_000, lado: 1300 }, p: { bytes: 160_000, lado: 480 } };
const EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };

/** Tipo pelos bytes (não pelo nome do arquivo) e tamanho em pixels. → { tipo, largura, altura } ou null */
export function lerCabecalho(b) {
  if (!b || b.length < 32) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b[0] === 0xFF && b[1] === 0xD8) return lerJpeg(b, v);
  if (v.getUint32(0) === 0x89504E47 && v.getUint32(4) === 0x0D0A1A0A) return { tipo: 'image/png', largura: v.getUint32(16), altura: v.getUint32(20) };
  if (v.getUint32(0) === 0x52494646 && v.getUint32(8) === 0x57454250) return lerWebp(b, v);
  return null;
}
function lerJpeg(b, v) {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xFF) return null;
    const m = b[i + 1];
    if (m === 0xFF) { i++; continue; }
    const tam = v.getUint16(i + 2);
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { tipo: 'image/jpeg', altura: v.getUint16(i + 5), largura: v.getUint16(i + 7) };
    if (m === 0xDA || m === 0xD9 || tam < 2) return null;
    i += 2 + tam;
  }
  return null;
}
function lerWebp(b, v) {
  const f = String.fromCharCode(b[12], b[13], b[14], b[15]);
  if (f === 'VP8X') return { tipo: 'image/webp', largura: 1 + (b[24] | b[25] << 8 | b[26] << 16), altura: 1 + (b[27] | b[28] << 8 | b[29] << 16) };
  if (f === 'VP8 ') return { tipo: 'image/webp', largura: v.getUint16(26, true) & 0x3FFF, altura: v.getUint16(28, true) & 0x3FFF };
  if (f === 'VP8L') { const n = v.getUint32(21, true); return { tipo: 'image/webp', largura: (n & 0x3FFF) + 1, altura: ((n >> 14) & 0x3FFF) + 1 }; }
  return null;
}
/** Tira do JPEG os blocos de informação (EXIF, XMP), onde o celular grava a localização. O navegador já refaz a foto; isto é a segunda tranca. */
export function semMetadados(b) {
  if (!(b[0] === 0xFF && b[1] === 0xD8)) return b;
  const partes = [b.subarray(0, 2)];
  let i = 2, tirou = false;
  while (i + 4 <= b.length && b[i] === 0xFF) {
    const m = b[i + 1];
    if (m === 0xDA) break;                                    // começa a imagem: o resto vai inteiro
    const fim = i + 2 + (b[i + 2] << 8 | b[i + 3]);
    if (fim <= i + 3 || fim > b.length) return b;             // estrutura estranha: não mexe
    if ((m >= 0xE1 && m <= 0xEF && m !== 0xE2 && m !== 0xEE) || m === 0xFE) tirou = true; else partes.push(b.subarray(i, fim));   // mantém cor (APP2) e Adobe (APP14)
    i = fim;
  }
  if (!tirou) return b;
  partes.push(b.subarray(i));
  const saida = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of partes) { saida.set(p, o); o += p.length; }
  return saida;
}
export function conferirFoto(bytes, tam) {
  const lim = TAMANHOS[tam];
  if (!bytes || !bytes.length) throw erro(400, 'sem_foto', 'Escolha uma foto.');
  if (bytes.length > lim.bytes) throw erro(413, 'foto_grande', 'A foto ficou pesada demais. Tente outra.');
  const info = lerCabecalho(bytes);
  if (!info || !info.largura || !info.altura) throw erro(415, 'formato', 'Este arquivo não é uma foto que dá para ler. Use JPG, PNG ou WebP.');
  if (Math.max(info.largura, info.altura) > lim.lado) throw erro(400, 'foto_enorme', 'A foto chegou maior do que o esperado. Recarregue a página e tente de novo.');
  if (tam === 'g' && Math.min(info.largura, info.altura) < 240) throw erro(400, 'foto_pequena', 'A foto é pequena demais (' + info.largura + ' × ' + info.altura + ' pixels). Use uma com pelo menos 240 pixels de cada lado.');
  return info;
}
export function paraBase64(bytes) {
  if (typeof bytes.toBase64 === 'function') return bytes.toBase64();
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const pasta = (loja, codigo) => `imagens/${loja}/produto-${codigo}-`;
export async function guardarFoto(env, loja, codigo, nome, bytes, info) {
  const chave = pasta(loja, codigo) + nome + '.' + EXT[info.tipo];
  await env.MODELOS.put(chave, semMetadados(bytes), { metadata: { tipo: info.tipo, em: Date.now() } });
  return 'api/arquivo/' + chave;
}
/** Foto para a IA: vem do armazenamento, nunca de um endereço que o navegador mandou. */
export async function lerParaIA(env, url) {
  const ab = await env.MODELOS.get(url.replace(/^api\/arquivo\//, ''), 'arrayBuffer');
  const b = ab && new Uint8Array(ab), info = b && lerCabecalho(b);
  return info ? { tipo: info.tipo, largura: info.largura, altura: info.altura, base64: paraBase64(b) } : null;
}
/**
 * Apaga os arquivos desta página que ninguém usa mais. Sem `emUso`, apaga todos (produto excluído).
 * Foto recente fica: pode estar num rascunho aberto em outro aparelho.
 */
export async function limparFotos(env, loja, codigo, emUso = null) {
  const prefix = pasta(loja, codigo);
  let cursor, apagadas = 0;
  do {
    const r = await env.MODELOS.list({ prefix, cursor, limit: 500 });
    for (const k of r.keys) {
      if (emUso && (emUso.has('api/arquivo/' + k.name) || Date.now() - ((k.metadata && k.metadata.em) || 0) < 864e5)) continue;
      await env.MODELOS.delete(k.name);
      if (++apagadas >= 200) return apagadas;                 // o resto fica para a próxima publicação
    }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return apagadas;
}
