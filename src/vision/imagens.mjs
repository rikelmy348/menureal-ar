/* =========================================================================
   Menu Real Vision: fotos privadas
   As fotos nunca têm endereço público. Elas saem só por rotas que conferem
   o login da empresa (ou o link de um relatório compartilhado).
   Guardadas no KV do site com o prefixo vision/, que a rota pública de
   arquivos das lojas (/api/arquivo) não consegue abrir.
   Para usar o R2 da Cloudflare, ligue um bucket com o nome VISION_FOTOS no
   wrangler.jsonc: nada mais muda.
   ========================================================================= */
import { ErroVision } from './http.mjs';

export const MAX_FOTO = 4_000_000;
export const MAX_MINI = 120_000;
const MIN_LADO = 200;
const MAX_LADO = 4096;

// ---------------------------------------------------------------------------
// Conferência do arquivo: tipo pelos bytes (não pelo nome) e tamanho em pixels
// ---------------------------------------------------------------------------
/** → { tipo, largura, altura } ou null */
export function lerCabecalho(b) {
  if (b.length < 32) return null;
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

/** Tira do JPEG os blocos de informação (EXIF, XMP): é onde o celular grava a localização da foto. */
export function semMetadados(b) {
  if (!(b[0] === 0xFF && b[1] === 0xD8)) return b;
  const partes = [b.subarray(0, 2)];
  let i = 2, tirou = false;
  while (i + 4 <= b.length && b[i] === 0xFF) {
    const m = b[i + 1];
    if (m === 0xDA) break;                                    // começa a imagem: o resto vai inteiro
    const fim = i + 2 + (b[i + 2] << 8 | b[i + 3]);
    if (fim <= i + 3 || fim > b.length) return b;             // estrutura estranha: não mexe
    const info = (m >= 0xE1 && m <= 0xEF && m !== 0xE2 && m !== 0xEE) || m === 0xFE; // mantém cor (APP2) e Adobe (APP14)
    if (info) tirou = true; else partes.push(b.subarray(i, fim));
    i = fim;
  }
  if (!tirou) return b;
  partes.push(b.subarray(i));
  const total = partes.reduce((n, p) => n + p.length, 0);
  const saida = new Uint8Array(total);
  let o = 0;
  for (const p of partes) { saida.set(p, o); o += p.length; }
  return saida;
}

/** Confere uma foto enviada. Lança erro com uma mensagem que diz o que fazer. */
export function conferirFoto(bytes) {
  if (!bytes || !bytes.length) throw new ErroVision(400, 'sem_foto', 'Escolha uma foto.');
  if (bytes.length > MAX_FOTO) throw new ErroVision(413, 'foto_grande', 'A foto passou de 4 MB. Envie uma versão menor.');
  const info = lerCabecalho(bytes);
  if (!info || !info.largura || !info.altura) throw new ErroVision(415, 'formato', 'Este arquivo não é uma foto que dá para ler. Use JPG, PNG ou WebP.');
  if (Math.min(info.largura, info.altura) < MIN_LADO) throw new ErroVision(400, 'foto_pequena', 'A foto é pequena demais para analisar (' + info.largura + ' × ' + info.altura + '). Use uma com pelo menos ' + MIN_LADO + ' pixels de cada lado.');
  if (Math.max(info.largura, info.altura) > MAX_LADO) throw new ErroVision(400, 'foto_enorme', 'A foto tem mais de ' + MAX_LADO + ' pixels. Envie uma versão menor.');
  return info;
}

/** Base64 rápido (nativo quando o servidor tem). */
export function paraBase64(bytes) {
  if (typeof bytes.toBase64 === 'function') return bytes.toBase64();
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// ---------------------------------------------------------------------------
// Armazenamento
// ---------------------------------------------------------------------------
export const chaveDaFoto = (empresaId, imagemId, mini) => `vision/${empresaId}/${imagemId}${mini ? '-mini' : ''}`;

export async function guardar(env, chave, bytes, tipo) {
  if (env.VISION_FOTOS) await env.VISION_FOTOS.put(chave, bytes, { httpMetadata: { contentType: tipo } });
  else await env.MODELOS.put(chave, bytes, { metadata: { tipo } });
}
export async function lerFoto(env, chave) {
  if (env.VISION_FOTOS) { const o = await env.VISION_FOTOS.get(chave); return o ? new Uint8Array(await o.arrayBuffer()) : null; }
  const ab = await env.MODELOS.get(chave, 'arrayBuffer');
  return ab ? new Uint8Array(ab) : null;
}
export async function apagarFotos(env, chaves) {
  for (const c of chaves.filter(Boolean)) {
    if (env.VISION_FOTOS) await env.VISION_FOTOS.delete(c); else await env.MODELOS.delete(c);
  }
}
/** Apaga todas as fotos de uma empresa. Devolve true quando terminou; false se ainda falta (o serviço diário continua). */
export async function apagarTodas(env, empresaId, max = 800) {
  const prefix = `vision/${empresaId}/`;
  let feitas = 0;
  for (;;) {
    const lista = env.VISION_FOTOS ? await env.VISION_FOTOS.list({ prefix, limit: 500 }) : await env.MODELOS.list({ prefix, limit: 500 });
    const nomes = env.VISION_FOTOS ? lista.objects.map((o) => o.key) : lista.keys.map((k) => k.name);
    if (!nomes.length) return true;
    for (const n of nomes) {
      if (feitas >= max) return false;
      if (env.VISION_FOTOS) await env.VISION_FOTOS.delete(n); else await env.MODELOS.delete(n);
      feitas++;
    }
    // o KV pode demorar a tirar da lista o que já foi apagado: não insiste na mesma chamada
    if (!env.VISION_FOTOS && (lista.list_complete || nomes.length < 500)) return true;
  }
}

/** Resposta com a foto. O navegador confere o acesso a cada uso, mas não baixa de novo se já tem. */
export async function responderFoto(req, env, imagem, mini) {
  const etag = `"${imagem.id}${mini ? '-m' : ''}"`;
  const cab = { 'cache-control': 'private, no-cache', etag, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'", 'cross-origin-resource-policy': 'same-origin' };
  if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: cab });
  const usarMini = mini && imagem.chave_mini;
  const bytes = await lerFoto(env, usarMini ? imagem.chave_mini : imagem.chave);
  if (!bytes) throw new ErroVision(404, 'foto_ausente', 'A foto não está mais disponível.');
  return new Response(bytes, { headers: { ...cab, 'content-type': usarMini ? 'image/jpeg' : imagem.tipo } });
}
