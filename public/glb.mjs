/* =========================================================================
   MenuReal AR — arquivos GLB (glTF 2.0 binário) sem dependências
   Usado pelo site (montar o açaí na tela) e pelo servidor (combo e montagem
   para a câmera). Unidades em metros, Y para cima.
   ========================================================================= */

export function lerGlb(buf) {
  if (!(buf instanceof Uint8Array)) buf = new Uint8Array(buf);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('Arquivo não é GLB.');
  let off = 12, json = null, bin = null;
  while (off < buf.byteLength) {
    const len = dv.getUint32(off, true);
    const tipo = dv.getUint32(off + 4, true);
    const dados = buf.subarray(off + 8, off + 8 + len);
    if (tipo === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(dados));
    else if (tipo === 0x004e4942) bin = dados;
    off += 8 + len;
  }
  if (!json) throw new Error('GLB sem JSON.');
  return { json, bin };
}

/**
 * Raio-X: peças que já vêm identificadas no próprio arquivo (extras.menureal em cada nó:
 * { nome, tipo, desc, material, mov, explodir }). Mesma ordem de partes que o Raio-X usa.
 */
export function pecasDoGlb(json) {
  const nos = json.nodes || [], malhas = json.meshes || [];
  const cena = (json.scenes || [])[json.scene || 0];
  const out = []; let i = 0;
  const visitar = (k, prof) => {
    const n = nos[k]; if (!n || prof > 64) return;
    const ex = n.extras && n.extras.menureal;
    if (n.mesh !== undefined && malhas[n.mesh]) {
      const prims = (malhas[n.mesh].primitives || []).length;
      for (let p = 0; p < prims; p++) { if (ex && typeof ex === 'object' && ex.nome) out.push(Object.assign({}, ex, { no: i, nomeNo: '' })); i++; }
    }
    (n.children || []).forEach((c) => visitar(c, prof + 1));
  };
  ((cena && cena.nodes) || []).forEach((k) => visitar(k, 0));
  return out;
}

/** .gltf de arquivo único (dados embutidos em base64) → .glb. Lança 'externo' se depender de outros arquivos. */
export function gltfParaGlb(texto) {
  const j = JSON.parse(texto);
  if (!j.asset || !Array.isArray(j.meshes)) throw new Error('gltf-invalido');
  const b64 = (uri) => { if (!/^data:[^,]*;base64,/.test(uri || '')) throw new Error('externo'); const s = atob(uri.slice(uri.indexOf(',') + 1)); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  const bufs = (j.buffers || []).map((b) => b64(b.uri));
  const pedacos = []; let tam = 0;
  const por = (bytes) => { tam = (tam + 3) & ~3; const o = tam; pedacos.push([o, bytes]); tam += bytes.length; return o; };
  const inicio = bufs.map((b) => por(b));
  for (const v of j.bufferViews || []) { v.byteOffset = (v.byteOffset || 0) + inicio[v.buffer || 0]; v.buffer = 0; }
  for (const im of j.images || []) {
    if (!im.uri) continue;
    const mime = (im.uri.match(/^data:([^;,]+)/) || [])[1] || im.mimeType || 'image/png';
    const bytes = b64(im.uri);
    j.bufferViews = j.bufferViews || [];
    j.bufferViews.push({ buffer: 0, byteOffset: por(bytes), byteLength: bytes.length });
    im.bufferView = j.bufferViews.length - 1; im.mimeType = mime; delete im.uri;
  }
  const bin = new Uint8Array((tam + 3) & ~3);
  for (const [o, b] of pedacos) bin.set(b, o);
  j.buffers = [{ byteLength: bin.length }];
  return escreverGlb(j, bin);
}

export function escreverGlb(json, bin) {
  const js = new TextEncoder().encode(JSON.stringify(json));
  const padJs = (4 - (js.length % 4)) % 4;
  const binLen = bin ? bin.length + ((4 - (bin.length % 4)) % 4) : 0;
  const total = 12 + 8 + js.length + padJs + (bin ? 8 + binLen : 0);
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, js.length + padJs, true); dv.setUint32(16, 0x4e4f534a, true);
  out.set(js, 20);
  out.fill(0x20, 20 + js.length, 20 + js.length + padJs);
  if (bin) {
    const o = 20 + js.length + padJs;
    dv.setUint32(o, binLen, true); dv.setUint32(o + 4, 0x004e4942, true);
    out.set(bin, o + 8);
  }
  return out;
}

// matrizes 4x4 em ordem coluna (como no glTF)
function mul(a, b) {
  const r = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) for (let k = 0; k < 4; k++) r[c * 4 + l] += a[k * 4 + l] * b[c * 4 + k];
  return r;
}
function matrizNo(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale || [1, 1, 1];
  const [tx, ty, tz] = n.translation || [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx, (2 * (x * y + z * w)) * sx, (2 * (x * z - y * w)) * sx, 0,
    (2 * (x * y - z * w)) * sy, (1 - 2 * (x * x + z * z)) * sy, (2 * (y * z + x * w)) * sy, 0,
    (2 * (x * z + y * w)) * sz, (2 * (y * z - x * w)) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1
  ];
}
function aplicar(m, p) {
  return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
}

/** Caixa delimitadora da cena (metros), com as transformações dos nós. */
export function caixaGlb(json) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  const cena = (json.scenes || [])[json.scene || 0] || { nodes: [] };
  const id = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  (function visitar(nos, pai) {
    (nos || []).forEach((i) => {
      const n = json.nodes[i];
      const m = mul(pai, matrizNo(n));
      if (n.mesh != null) {
        json.meshes[n.mesh].primitives.forEach((p) => {
          const a = json.accessors[p.attributes.POSITION];
          if (!a || !a.min || !a.max) return;
          // posições comprimidas (KHR_mesh_quantization): min/max vêm em inteiros; normaliza para -1…1
          const d = a.normalized ? ({ 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 })[a.componentType] || 1 : 1;
          const norm = (v) => (a.normalized ? Math.max(v / d, -1) : v);
          const amin = a.min.map(norm), amax = a.max.map(norm);
          for (let c = 0; c < 8; c++) {
            const v = aplicar(m, [c & 1 ? amax[0] : amin[0], c & 2 ? amax[1] : amin[1], c & 4 ? amax[2] : amin[2]]);
            for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]); }
          }
        });
      }
      visitar(n.children, m);
    });
  })(cena.nodes, id);
  if (!isFinite(mn[0])) throw new Error('Modelo sem geometria.');
  return { mn, mx };
}

function remapTexturas(obj, off) {
  if (!obj || typeof obj !== 'object') return;
  for (const k of Object.keys(obj)) {
    const v = obj[k];
    if (v && typeof v === 'object') {
      if (/texture$/i.test(k) && typeof v.index === 'number') v.index += off;
      remapTexturas(v, off);
    }
  }
}

/**
 * Junta vários GLB numa cena só. itens: [{ buf, no: { name, translation, rotation, scale } }].
 * Cada item vira um nó com a transformação dada, pai dos nós da cena original.
 * Devolve { json, partes, binTotal, nos } para quem quiser acrescentar dados (animação).
 */
export function combinar(itens, gerador = 'MenuReal AR') {
  const saida = { asset: { version: '2.0', generator: gerador }, scene: 0, scenes: [{ nodes: [] }],
    nodes: [], meshes: [], materials: [], textures: [], images: [], samplers: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }] };
  const usados = new Set(), exigidos = new Set();
  const partes = [];
  const nos = [];
  let binTotal = 0;
  itens.forEach((item) => {
    const { json, bin } = item.glb || lerGlb(item.buf);
    const off = { bv: saida.bufferViews.length, acc: saida.accessors.length, img: saida.images.length, smp: saida.samplers.length,
      tex: saida.textures.length, mat: saida.materials.length, mesh: saida.meshes.length, node: saida.nodes.length };
    const binOff = binTotal;
    if (bin) { partes.push(bin); binTotal += bin.length; const pad = (4 - (binTotal % 4)) % 4; if (pad) { partes.push(new Uint8Array(pad)); binTotal += pad; } }
    (json.bufferViews || []).forEach((v) => saida.bufferViews.push({ ...v, buffer: 0, byteOffset: (v.byteOffset || 0) + binOff }));
    (json.accessors || []).forEach((a) => {
      const n = { ...a };
      if (n.bufferView != null) n.bufferView += off.bv;
      if (n.sparse) { n.sparse = JSON.parse(JSON.stringify(n.sparse)); n.sparse.indices.bufferView += off.bv; n.sparse.values.bufferView += off.bv; }
      saida.accessors.push(n);
    });
    (json.images || []).forEach((im) => saida.images.push(im.bufferView != null ? { ...im, bufferView: im.bufferView + off.bv } : { ...im }));
    (json.samplers || []).forEach((s) => saida.samplers.push({ ...s }));
    (json.textures || []).forEach((t) => {
      const n = JSON.parse(JSON.stringify(t));
      if (n.source != null) n.source += off.img;
      if (n.sampler != null) n.sampler += off.smp;
      if (n.extensions) for (const e of Object.values(n.extensions)) if (e && typeof e.source === 'number') e.source += off.img;
      saida.textures.push(n);
    });
    (json.materials || []).forEach((m) => { const n = JSON.parse(JSON.stringify(m)); remapTexturas(n, off.tex); saida.materials.push(n); });
    (json.meshes || []).forEach((m) => {
      const n = JSON.parse(JSON.stringify(m));
      n.primitives.forEach((p) => {
        for (const k of Object.keys(p.attributes)) p.attributes[k] += off.acc;
        if (p.indices != null) p.indices += off.acc;
        if (p.material != null) p.material += off.mat;
        (p.targets || []).forEach((t) => { for (const k of Object.keys(t)) t[k] += off.acc; });
        if (p.extensions) { delete p.extensions.KHR_draco_mesh_compression; delete p.extensions.KHR_materials_variants; }   // variantes de cor ficam na cor padrão
      });
      saida.meshes.push(n);
    });
    (json.nodes || []).forEach((nd) => {
      const n = { ...nd };
      delete n.camera; delete n.skin;
      if (n.extensions) { n.extensions = { ...n.extensions }; delete n.extensions.KHR_lights_punctual; if (!Object.keys(n.extensions).length) delete n.extensions; }   // luzes do arquivo não vêm junto
      if (n.mesh != null) n.mesh += off.mesh;
      if (n.children) n.children = n.children.map((c2) => c2 + off.node);
      saida.nodes.push(n);
    });
    const cena = (json.scenes || [])[json.scene || 0] || { nodes: [] };
    saida.nodes.push(Object.assign({}, item.no || {}, { children: cena.nodes.map((k) => k + off.node) }));
    saida.scenes[0].nodes.push(saida.nodes.length - 1);
    nos.push(saida.nodes.length - 1);
    (json.extensionsUsed || []).filter((e) => e !== 'KHR_materials_variants' && e !== 'KHR_lights_punctual').forEach((e) => usados.add(e));
    (json.extensionsRequired || []).forEach((e) => exigidos.add(e));
  });
  if (usados.has('KHR_draco_mesh_compression')) throw new Error('Modelo comprimido com Draco não pode ser combinado.');
  if (usados.size) saida.extensionsUsed = [...usados];
  if (exigidos.size) saida.extensionsRequired = [...exigidos];
  return { json: saida, partes, binTotal, nos };
}

/** Acrescenta dados ao bloco binário (alinhado a 4 bytes) e devolve o índice do bufferView. */
function anexar(c, bytes) {
  const pad = (4 - (c.binTotal % 4)) % 4;
  if (pad) { c.partes.push(new Uint8Array(pad)); c.binTotal += pad; }
  c.json.bufferViews.push({ buffer: 0, byteOffset: c.binTotal, byteLength: bytes.byteLength });
  c.partes.push(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  c.binTotal += bytes.byteLength;
  return c.json.bufferViews.length - 1;
}

export function finalizar(c) {
  const s = c.json;
  for (const k of ['meshes', 'materials', 'textures', 'images', 'samplers']) if (s[k] && !s[k].length) delete s[k];
  const bin = new Uint8Array(c.binTotal);
  let p = 0; for (const parte of c.partes) { bin.set(parte, p); p += parte.length; }
  s.buffers[0].byteLength = c.binTotal;
  return escreverGlb(s, bin);
}

/** Combo na mesa: itens lado a lado, apoiados em y = 0, com uma folga entre eles.
 *  posicoes (opcional, "montar ambiente"): [{ x, z, r }] em metros e graus (giro em torno do eixo vertical),
 *  com x/z = centro do item visto de cima. */
export function juntarGlbs(lista, folgaM = 0.02, posicoes = null) {
  const glbs = lista.map((buf) => lerGlb(buf));
  const caixas = glbs.map((g) => caixaGlb(g.json));
  if (posicoes) {
    const itens = glbs.map((glb, i) => {
      const c = caixas[i], ps = posicoes[i] || { x: 0, z: 0, r: 0 };
      const cx = (c.mn[0] + c.mx[0]) / 2, cz = (c.mn[2] + c.mx[2]) / 2, a = (ps.r || 0) * Math.PI / 180;
      const co = Math.cos(a), si = Math.sin(a);
      // posição final = R·(p − centro) + alvo  →  translation = alvo − R·centro
      const no = { name: 'item_' + (i + 1), translation: [ps.x - (co * cx + si * cz), -c.mn[1], ps.z - (-si * cx + co * cz)] };
      if (a) no.rotation = [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
      return { glb, no };
    });
    return finalizar(combinar(itens, 'MenuReal AR ambiente'));
  }
  const total = caixas.reduce((s, c) => s + (c.mx[0] - c.mn[0]), 0) + folgaM * (lista.length - 1);
  let x = -total / 2;
  const itens = glbs.map((glb, i) => {
    const c = caixas[i];
    const cx = (c.mn[0] + c.mx[0]) / 2, cz = (c.mn[2] + c.mx[2]) / 2, larg = c.mx[0] - c.mn[0];
    const no = { name: 'item_' + (i + 1), translation: [x + larg / 2 - cx, -c.mn[1], -cz] };
    x += larg + folgaM;
    return { glb, no };
  });
  return finalizar(combinar(itens, 'MenuReal AR combo'));
}

/* -------------------------------------------------------------------------
   Formas simples com foto (lata, balde, caixa, colchão…): geometria exata
   nas medidas cadastradas e a foto do produto aplicada como rótulo.
   op = { forma: 'cilindro' | 'caixa', medidasM: [largura, altura, profundidade],
          imagem: Uint8Array (JPEG), cor: [r,g,b] 0..1, bordasMetal: bool, repetir: 1 | 2 }
   ------------------------------------------------------------------------- */
export function gerarForma(op) {
  const [L, A, P] = op.medidasM;
  const partes = []; // { pos, nor, uv, idx, mat }
  const MAT_ROTULO = 0, MAT_COR = 1, MAT_METAL = 2, MAT_VERSO = 3, MAT_TAMPA = 4;
  const temVerso = !!op.imagemVerso;

  function cilindro(r, y0, y1, mat, u0, u1, seg) {
    const pos = [], nor = [], uv = [], idx = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, ang = t * Math.PI * 2;
      // t = 0 fica na frente (+Z); o centro da foto fica de frente para o cliente
      const x = Math.sin(ang), z = Math.cos(ang);
      const u = u0 + (u1 - u0) * ((t + 0.5 / (op.repetir || 1)) % 1 || 0);
      pos.push(x * r, y0, z * r, x * r, y1, z * r);
      nor.push(x, 0, z, x, 0, z);
      uv.push(u, 1, u, 0);
    }
    for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    partes.push({ pos, nor, uv, idx, mat });
  }
  function rotuloCilindro(r, y0, y1, seg) {
    // costura sem "salto": cada repetição tem seus próprios vértices.
    // Com foto do verso: metade da volta é a frente, a outra metade é o verso.
    if (temVerso) {
      for (let k = 0; k < 2; k++) {
        const pos = [], nor = [], uv = [], idx = [], n = Math.ceil(seg / 2);
        for (let i = 0; i <= n; i++) {
          const ang = (k + i / n) * Math.PI - Math.PI / 2;
          const x = Math.sin(ang), z = Math.cos(ang), u = i / n;
          pos.push(x * r, y0, z * r, x * r, y1, z * r); nor.push(x, 0, z, x, 0, z); uv.push(u, 1, u, 0);
        }
        for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
        partes.push({ pos, nor, uv, idx, mat: k ? MAT_VERSO : MAT_ROTULO });
      }
      return;
    }
    const rep = op.repetir || 1, pos = [], nor = [], uv = [], idx = [];
    for (let k = 0; k < rep; k++) {
      const base = pos.length / 3;
      const n = Math.ceil(seg / rep);
      for (let i = 0; i <= n; i++) {
        const t = (k + i / n) / rep, ang = t * Math.PI * 2 - Math.PI / rep; // centro da 1ª cópia na frente
        const x = Math.sin(ang), z = Math.cos(ang), u = i / n;
        pos.push(x * r, y0, z * r, x * r, y1, z * r);
        nor.push(x, 0, z, x, 0, z);
        uv.push(u, 1, u, 0);
      }
      for (let i = 0; i < n; i++) { const a = base + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    partes.push({ pos, nor, uv, idx, mat: MAT_ROTULO });
  }
  function disco(r, y, cima, mat, seg) {
    const pos = [0, y, 0], nor = [0, cima ? 1 : -1, 0], uv = [0.5, 0.5], idx = [];
    for (let i = 0; i <= seg; i++) {
      const ang = (i / seg) * Math.PI * 2, x = Math.sin(ang), z = Math.cos(ang);
      pos.push(x * r, y, z * r); nor.push(0, cima ? 1 : -1, 0); uv.push(0.5 + x / 2, 0.5 - z / 2);
    }
    for (let i = 1; i <= seg; i++) cima ? idx.push(0, i, i + 1) : idx.push(0, i + 1, i);
    partes.push({ pos, nor, uv, idx, mat });
  }
  function anel(r0, r1, y, mat, seg) { // coroa plana virada para cima
    const pos = [], nor = [], uv = [], idx = [];
    for (let i = 0; i <= seg; i++) {
      const ang = (i / seg) * Math.PI * 2, x = Math.sin(ang), z = Math.cos(ang);
      pos.push(x * r0, y, z * r0, x * r1, y, z * r1); nor.push(0, 1, 0, 0, 1, 0); uv.push(0, 0, 1, 1);
    }
    for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    partes.push({ pos, nor, uv, idx, mat });
  }
  function torno(perfil, mat, seg) { // perfil: [[raio, y], …] de baixo para cima
    const pos = [], nor = [], uv = [], idx = [], m = perfil.length;
    for (let i = 0; i <= seg; i++) {
      const ang = (i / seg) * Math.PI * 2, sx = Math.sin(ang), cz = Math.cos(ang);
      for (let j = 0; j < m; j++) {
        const [rr, y] = perfil[j];
        const a = perfil[Math.max(0, j - 1)], b = perfil[Math.min(m - 1, j + 1)];
        let dr = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dr, dy) || 1; dr /= l; dy /= l;
        const nr = dy, ny = -dr;                                   // normal do perfil, para fora
        pos.push(sx * rr, y, cz * rr); nor.push(sx * nr, ny, cz * nr); uv.push(i / seg, j / (m - 1));
      }
    }
    for (let i = 0; i < seg; i++) for (let j = 0; j < m - 1; j++) {
      const a = i * m + j, b = (i + 1) * m + j;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    partes.push({ pos, nor, uv, idx, mat });
  }
  function face(c, ux, uy, n, mat, comFoto) { // retângulo: centro c, meias-arestas ux, uy, normal n
    const pos = [], nor = [], uv = [];
    const cantos = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    cantos.forEach(([a, b]) => {
      pos.push(c[0] + ux[0] * a + uy[0] * b, c[1] + ux[1] * a + uy[1] * b, c[2] + ux[2] * a + uy[2] * b);
      nor.push(...n);
      uv.push(comFoto ? (a + 1) / 2 : 0, comFoto ? (1 - b) / 2 : 0);
    });
    partes.push({ pos, nor, uv, idx: [0, 1, 2, 0, 2, 3], mat });
  }

  if (op.forma === 'contorno') {
    // Revolução do contorno medido na foto. perfil: [[raio, y], …] em metros, de baixo para cima.
    // Faixas: tampa (y ≥ tampaY), rótulo (y0..y1, foto) e corpo. O rótulo é a foto "desprojetada":
    // na frente, o ponto de ângulo θ aparece na foto em x = eixo + sen(θ)·raio, então u = ½ + sen(θ)·raio/(2·rmax).
    const seg = 96, rot = op.rotulo, tY = op.tampaY == null ? Infinity : op.tampaY;
    const cortes = [tY]; if (rot) cortes.push(rot.y0, rot.y1);
    const pts = [];
    const base = op.perfil.slice().sort((a, b) => a[1] - b[1]);
    for (let i = 0; i < base.length; i++) {
      pts.push(base[i]);
      if (i < base.length - 1) {
        const [ra, ya] = base[i], [rb, yb] = base[i + 1];
        cortes.filter((c) => c > ya + 1e-6 && c < yb - 1e-6).sort((a, b) => a - b)
          .forEach((c) => pts.push([ra + (rb - ra) * (c - ya) / (yb - ya), c]));
      }
    }
    const regiao = (ym) => (ym >= tY ? 'tampa' : rot && ym > rot.y0 && ym < rot.y1 ? 'rotulo' : 'corpo');
    // agrupa segmentos seguidos da mesma região em faixas
    const faixas = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const g = regiao((pts[i][1] + pts[i + 1][1]) / 2), ult = faixas[faixas.length - 1];
      if (ult && ult.g === g) ult.p.push(pts[i + 1]); else faixas.push({ g, p: [pts[i], pts[i + 1]] });
    }
    function faixa(perfil, mat, a0, a1, uvRot) {
      const m = perfil.length, n = Math.max(2, Math.round(seg * (a1 - a0) / (Math.PI * 2)));
      const pos = [], nor = [], uv = [], idx = [];
      for (let i = 0; i <= n; i++) {
        const ang = a0 + (a1 - a0) * i / n, sx = Math.sin(ang), cz = Math.cos(ang);
        for (let j = 0; j < m; j++) {
          const [rr, y] = perfil[j];
          const a = perfil[Math.max(0, j - 1)], b = perfil[Math.min(m - 1, j + 1)];
          let dr = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dr, dy) || 1; dr /= l; dy /= l;
          pos.push(sx * rr, y, cz * rr); nor.push(sx * dy, -dr, cz * dy);
          if (uvRot) {
            const lado = cz >= 0 ? sx : -sx;                     // de trás, o texto não fica espelhado
            uv.push(Math.min(1, Math.max(0, 0.5 + lado * rr / (2 * rot.rmax))), Math.min(1, Math.max(0, (rot.y1 - y) / (rot.y1 - rot.y0))));
          } else uv.push(i / n, j / (m - 1));
        }
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = (i + 1) * m + j; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      partes.push({ pos, nor, uv, idx, mat });
    }
    const PI = Math.PI;
    faixas.forEach((f) => {
      if (f.g === 'tampa') faixa(f.p, MAT_TAMPA, 0, 2 * PI);
      else if (f.g === 'corpo') faixa(f.p, MAT_COR, 0, 2 * PI);
      else {
        faixa(f.p, MAT_ROTULO, -PI / 2, PI / 2, true);                       // frente: a foto
        if (op.daVolta) faixa(f.p, MAT_ROTULO, PI / 2, 3 * PI / 2, true);    // trás: a mesma foto
        else faixa(f.p, MAT_COR, PI / 2, 3 * PI / 2);
      }
    });
    const b0 = pts[0], bN = pts[pts.length - 1];
    if (b0[0] > 1e-4) disco(b0[0], b0[1], false, b0[1] >= tY ? MAT_TAMPA : MAT_COR, seg);
    if (bN[0] > 1e-4) disco(bN[0], bN[1], true, bN[1] >= tY ? MAT_TAMPA : MAT_COR, seg);
  } else if (op.forma === 'frasco') {
    // frasco/garrafa: corpo com o rótulo, ombro curvo, gargalo e tampa
    const r = L / 2, seg = 72;
    const hT = A * 0.17, hG = A * 0.05, hO = A * 0.13, hC = A - hT - hG - hO;
    const rG = r * 0.4, rT = r * 0.47;
    const y0 = Math.min(A * 0.04, 0.01), y1 = hC - Math.min(A * 0.03, 0.008);
    disco(r * 0.96, 0, false, MAT_COR, seg);
    torno([[r * 0.96, 0], [r, 0.004 * A], [r, y0]], MAT_COR, seg);
    rotuloCilindro(r, y0, y1, seg);
    const ombro = [[r, y1], [r, hC]];
    for (let k = 1; k <= 10; k++) { const t = k / 10; ombro.push([rG + (r - rG) * Math.cos(t * Math.PI / 2), hC + hO * Math.sin(t * Math.PI / 2)]); }
    ombro.push([rG, hC + hO + hG]);
    torno(ombro, MAT_COR, seg);
    torno([[rT, hC + hO + hG], [rT, A - 0.004 * A], [rT * 0.96, A]], MAT_TAMPA, seg);
    disco(rT, hC + hO + hG, false, MAT_TAMPA, seg);
    disco(rT * 0.96, A, true, MAT_TAMPA, seg);
  } else if (op.forma === 'pote') {
    // pote: corpo com rótulo e tampa um pouco mais larga
    const r = L / 2, seg = 72, hT = Math.min(A * 0.22, 0.04), rT = r * 1.03;
    disco(r, 0, false, MAT_COR, seg);
    rotuloCilindro(r, 0, A - hT, seg);
    torno([[rT, A - hT], [rT, A - 0.003], [rT * 0.97, A]], MAT_TAMPA, seg);
    disco(rT, A - hT, false, MAT_TAMPA, seg);
    disco(rT * 0.97, A, true, MAT_TAMPA, seg);
  } else if (op.forma === 'cilindro') {
    const r = L / 2, seg = 72;
    if (op.bordasMetal) {
      const b = Math.min(A * 0.05, 0.02), aba = Math.min(r * 0.06, 0.008);
      cilindro(r, 0, b, MAT_METAL, 0, 0, seg);
      rotuloCilindro(r * 0.995, b, A - b, seg);
      cilindro(r, A - b, A, MAT_METAL, 0, 0, seg);
      anel(r - aba, r, A, MAT_METAL, seg);
      cilindro(r - aba, A - aba * 0.8, A, MAT_METAL, 0, 0, seg); // borda interna da tampa (metal é dupla face)
      disco(r - aba, A - aba * 0.8, true, MAT_METAL, seg);
      disco(r, 0, false, MAT_METAL, seg);
    } else {
      rotuloCilindro(r, 0, A, seg);
      disco(r, A, true, MAT_COR, seg);
      disco(r, 0, false, MAT_COR, seg);
    }
  } else {
    const x = L / 2, y = A / 2, z = P / 2;
    face([0, y, z], [x, 0, 0], [0, y, 0], [0, 0, 1], MAT_ROTULO, true);     // frente: foto
    face([0, y, -z], [-x, 0, 0], [0, y, 0], [0, 0, -1], temVerso ? MAT_VERSO : MAT_COR, temVerso);     // trás: foto do verso, se houver
    face([x, y, 0], [0, 0, -z], [0, y, 0], [1, 0, 0], MAT_COR, false);       // direita
    face([-x, y, 0], [0, 0, z], [0, y, 0], [-1, 0, 0], MAT_COR, false);      // esquerda
    face([0, A, 0], [x, 0, 0], [0, 0, -z], [0, 1, 0], MAT_COR, false);       // topo
    face([0, 0, 0], [x, 0, 0], [0, 0, z], [0, -1, 0], MAT_COR, false);       // base
  }

  // junta por material
  const porMat = new Map();
  partes.forEach((p) => {
    const g = porMat.get(p.mat) || { pos: [], nor: [], uv: [], idx: [] };
    const base = g.pos.length / 3;
    g.pos.push(...p.pos); g.nor.push(...p.nor); g.uv.push(...p.uv); g.idx.push(...p.idx.map((i) => i + base));
    porMat.set(p.mat, g);
  });

  const blocos = []; let tam = 0;
  const json = { asset: { version: '2.0', generator: 'MenuReal forma' }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ name: 'produto', mesh: 0 }], meshes: [{ primitives: [] }], materials: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }] };
  function vista(bytes, alvo) {
    const pad = (4 - (tam % 4)) % 4; if (pad) { blocos.push(new Uint8Array(pad)); tam += pad; }
    const v = { buffer: 0, byteOffset: tam, byteLength: bytes.byteLength }; if (alvo) v.target = alvo;
    json.bufferViews.push(v); blocos.push(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)); tam += bytes.byteLength;
    return json.bufferViews.length - 1;
  }
  function acessor(arr, tipo, comMinMax) {
    const f = new Float32Array(arr), n = tipo === 'VEC3' ? 3 : 2;
    const a = { bufferView: vista(f, 34962), componentType: 5126, count: f.length / n, type: tipo };
    if (comMinMax) {
      const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < f.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], f[i + k]); mx[k] = Math.max(mx[k], f[i + k]); }
      a.min = mn; a.max = mx;
    }
    json.accessors.push(a); return json.accessors.length - 1;
  }
  const temFoto = !!op.imagem && porMat.has(MAT_ROTULO);
  if (temFoto) {
    json.images = [{ bufferView: vista(op.imagem), mimeType: 'image/jpeg' }];
    json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }];
    json.textures = [{ source: 0, sampler: 0 }];
    if (temVerso && porMat.has(MAT_VERSO)) { json.images.push({ bufferView: vista(op.imagemVerso), mimeType: 'image/jpeg' }); json.textures.push({ source: 1, sampler: 0 }); }
  }
  const cor = op.cor || [0.8, 0.8, 0.8];
  const defMat = {
    [MAT_ROTULO]: { name: 'rotulo', doubleSided: !!op.transparente, pbrMetallicRoughness: Object.assign({ metallicFactor: 0, roughnessFactor: 0.5 }, temFoto ? { baseColorTexture: { index: 0 } } : { baseColorFactor: [...cor, 1] }) },
    [MAT_COR]: op.transparente
      ? { name: 'corpo', alphaMode: 'BLEND', doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [...cor, 0.28], metallicFactor: 0, roughnessFactor: 0.08 } }
      : { name: 'cor', pbrMetallicRoughness: { baseColorFactor: [...cor, 1], metallicFactor: 0, roughnessFactor: 0.6 } },
    [MAT_METAL]: { name: 'metal', doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [0.8, 0.81, 0.83, 1], metallicFactor: 1, roughnessFactor: 0.32 } },
    [MAT_VERSO]: { name: 'verso', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.5, baseColorTexture: { index: 1 } } },
    [MAT_TAMPA]: { name: 'tampa', pbrMetallicRoughness: { baseColorFactor: [...(op.corTampa || [0.05, 0.05, 0.05]), 1], metallicFactor: op.tampaMetal ? 1 : 0, roughnessFactor: op.tampaMetal ? 0.3 : 0.45 } }
  };
  for (const [mat, g] of porMat) {
    json.materials.push(defMat[mat]);
    const idx = new Uint32Array(g.idx);
    json.accessors.push({ bufferView: vista(idx, 34963), componentType: 5125, count: idx.length, type: 'SCALAR' });
    const iIdx = json.accessors.length - 1;
    json.meshes[0].primitives.push({
      attributes: { POSITION: acessor(g.pos, 'VEC3', true), NORMAL: acessor(g.nor, 'VEC3'), TEXCOORD_0: acessor(g.uv, 'VEC2') },
      indices: iIdx, material: json.materials.length - 1
    });
  }
  const bin = new Uint8Array(tam); let p = 0; for (const b of blocos) { bin.set(b, p); p += b.length; }
  json.buffers[0].byteLength = tam;
  return escreverGlb(json, bin);
}

/** Cor escolhida pelo cliente (KHR_materials_variants) vira a cor padrão do arquivo.
 *  Usado para a câmera do Android (Scene Viewer), que sempre abre a cor padrão. Só mexe no JSON. */
export function escolherVariante(buf, nome) {
  const { json, bin } = lerGlb(buf);
  const lista = (json.extensions && json.extensions.KHR_materials_variants && json.extensions.KHR_materials_variants.variants) || [];
  const vi = lista.findIndex((v) => v && v.name === nome);
  if (vi < 0) return null;
  for (const m of json.meshes || []) for (const p of m.primitives || []) {
    const maps = p.extensions && p.extensions.KHR_materials_variants && p.extensions.KHR_materials_variants.mappings;
    const alvo = (maps || []).find((x) => (x.variants || []).includes(vi));
    if (alvo) p.material = alvo.material;
  }
  return escreverGlb(json, bin);
}
