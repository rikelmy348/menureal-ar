/* =========================================================================
   MenuReal, painel: arquivo 3D (GLB ou glTF)
   Confere, junta os arquivos soltos de um .gltf num arquivo só, deixa mais leve
   e lê as medidas. Só passa arquivo 3D de verdade.
   ========================================================================= */
import { caixaGlb, escreverGlb, lerGlb } from '/glb.mjs';

const texto = (b) => new TextDecoder().decode(b), lerBytes = async (f) => new Uint8Array(await f.arrayBuffer());
const nomeDe = (u) => { try { u = decodeURIComponent(u); } catch { /* nome com % solto */ } return u.split(/[\\/]/).pop().toLowerCase(); };

/** .gltf + .bin + texturas → um .glb */
export async function empacotar(json, arquivos) {
  const por = new Map(arquivos.map((f) => [f.name.toLowerCase(), f])), faltam = [], partes = []; let total = 0;
  const pegar = async (uri) => { if (uri.startsWith('data:')) return new Uint8Array(await (await fetch(uri)).arrayBuffer()); const f = por.get(nomeDe(uri)); if (!f) { faltam.push(nomeDe(uri)); return null; } return lerBytes(f); };
  const guardar = (b) => { const ini = total; partes.push(b); total += b.length; const sobra = (4 - (total % 4)) % 4; if (sobra) { partes.push(new Uint8Array(sobra)); total += sobra; } return ini; };
  json = structuredClone(json); const inicio = [];
  for (const b of json.buffers || []) { const d = b.uri ? await pegar(b.uri) : null; inicio.push(d ? guardar(d) : 0); }
  for (const v of json.bufferViews || []) { v.byteOffset = (v.byteOffset || 0) + inicio[v.buffer || 0]; v.buffer = 0; }
  for (const i of json.images || []) if (i.uri) { const d = await pegar(i.uri); if (!d) continue; json.bufferViews = json.bufferViews || []; json.bufferViews.push({ buffer: 0, byteOffset: guardar(d), byteLength: d.length }); i.bufferView = json.bufferViews.length - 1; i.mimeType = d[0] === 0x89 ? 'image/png' : d[0] === 0xFF ? 'image/jpeg' : 'image/webp'; delete i.uri; }
  if (faltam.length) throw new Error('Faltou escolher ' + (faltam.length === 1 ? 'o arquivo ' : 'os arquivos ') + [...new Set(faltam)].slice(0, 4).join(', ') + '. Selecione o .gltf e os outros arquivos dele de uma vez, ou exporte como .glb.');
  const bin = new Uint8Array(total); let o = 0; for (const p of partes) { bin.set(p, o); o += p.length; }
  json.buffers = [{ byteLength: total }]; return escreverGlb(json, bin);
}
export function medidasDoGlb(json) { const c = caixaGlb(json), v = (k) => Math.round((c.mx[k] - c.mn[k]) * 1000) / 10; return { largura: v(0), profundidade: v(2), altura: v(1) }; }

/** arquivos escolhidos → { glb, medidas, antes, depois } */
export async function prepararModelo(arquivos, dizer = () => {}) {
  if (arquivos.reduce((n, f) => n + f.size, 0) > 80 * 1048576) throw new Error('O arquivo passa de 80 MB. Peça uma versão mais leve a quem fez o 3D.');
  dizer('Conferindo o arquivo'); let glb = null;
  for (const f of arquivos) {
    const m = new Uint8Array(await f.slice(0, 4).arrayBuffer());
    if (m[0] === 0x67 && m[1] === 0x6C && m[2] === 0x54 && m[3] === 0x46) { glb = await lerBytes(f); break; }
    if (m[0] === 0x7B || (m[0] === 0xEF && m[3] === 0x7B) || /\.gltf$/i.test(f.name)) { let j; try { j = JSON.parse(texto(await lerBytes(f)).replace(/^\uFEFF/, '')); } catch { throw new Error('Não consegui ler o .gltf. Exporte como .glb e tente de novo.'); } if (!j.asset) throw new Error('Este arquivo não é um 3D em glTF.'); glb = await empacotar(j, arquivos); break; }
  }
  if (!glb) throw new Error('Escolha um arquivo .glb ou .gltf. Se o 3D está em outro formato (.skp, .obj, .fbx), dá para converter de graça no Blender: Arquivo, Exportar, glTF.');
  let g; try { g = lerGlb(glb); } catch { throw new Error('O arquivo .glb está incompleto ou danificado.'); }
  if (!(g.json.meshes || []).length) throw new Error('O arquivo não tem nenhum objeto 3D dentro.');
  if ((g.json.extensionsRequired || []).includes('KHR_texture_basisu')) throw new Error('As texturas deste 3D estão num formato (KTX2) que muitos celulares não abrem. Exporte com texturas em JPG ou PNG.');
  const antes = glb.length;
  if (antes > 3 * 1048576) { dizer('Deixando o 3D mais leve para o celular'); try { glb = (await (await import('/otimizar.mjs')).otimizarGlb(glb)).glb; } catch (e) { console.warn('otimizar', e); } }
  if (glb.length > 25 * 1048576) throw new Error('Mesmo reduzido, o 3D passa de 25 MB. Peça uma versão mais leve a quem fez.');
  return { glb, medidas: medidasDoGlb(lerGlb(glb).json), antes, depois: glb.length };
}
