/* Sobe o site de verdade no computador (wrangler dev, banco e arquivos locais) para os testes. */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const CODIGO_DONO = 'codigo-dos-testes';
const portaLivre = () => new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });

export async function iniciarSite(vars = {}) {
  const porta = await portaLivre(), pasta = mkdtempSync(path.join(os.tmpdir(), 'menureal-testes-'));
  const args = ['wrangler', 'dev', '--local', '--ip', '127.0.0.1', '--port', String(porta), '--inspector-port', String(await portaLivre()), '--persist-to', pasta, '--env-file', '/dev/null'];
  for (const [k, v] of Object.entries({ MENUREAL_CODIGO: CODIGO_DONO, ...vars })) args.push('--var', `${k}:${v}`);
  const p = spawn('npx', args, { cwd: RAIZ, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, detached: true });
  let log = '';
  p.stdout.on('data', (d) => { log += d; }); p.stderr.on('data', (d) => { log += d; });
  const base = 'http://127.0.0.1:' + porta;
  const parar = async () => { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* já saiu */ } await new Promise((r) => setTimeout(r, 200)); rmSync(pasta, { recursive: true, force: true }); };
  for (let i = 0; i < 120; i++) {
    try { const r = await fetch(base + '/api/modelo-3d?metodos=1'); if (r.ok) return { base, parar, log: () => log }; } catch { /* ainda subindo */ }
    if (p.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  await parar();
  throw new Error('O site não subiu:\n' + log.slice(-3000));
}

let ip = 0;
/** Uma loja com conta própria, já logada. */
export class Loja {
  static async criar(base, slug, extra = {}) {
    const r = await fetch(base + '/api/cadastro', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.0.0.' + (++ip) }, body: JSON.stringify({ nome: 'Loja ' + slug, slug, email: slug + '@teste.com', senha: 'segredo-forte', ramo: 'moveis', whatsapp: '11999990000', ...extra }) });
    const d = await r.json();
    if (!d.token) throw new Error('cadastro falhou: ' + r.status + ' ' + JSON.stringify(d));
    return new Loja(base, slug, d.token);
  }
  constructor(base, slug, token) { Object.assign(this, { base, slug, token }); }
  async pedir(metodo, caminho, corpo, { token = this.token, loja = this.slug, cabecalhos = {} } = {}) {
    const h = { ...(token ? { authorization: 'Bearer ' + token } : {}), ...cabecalhos };
    let body;
    if (corpo instanceof FormData || corpo instanceof Uint8Array) body = corpo; else if (corpo !== undefined) { h['content-type'] = 'application/json'; body = JSON.stringify(corpo); }
    const r = await fetch(`${this.base}/api/${caminho}${caminho.includes('?') ? '&' : '?'}loja=${loja}`, { method: metodo, headers: h, body, redirect: 'manual' });
    const t = await r.text(); let dados = t; try { dados = JSON.parse(t); } catch { /* não é JSON */ }
    return { status: dados && dados.status > 399 ? dados.status : r.status, dados, texto: t, cabecalhos: r.headers };
  }
  get(c, o) { return this.pedir('GET', c, undefined, o); }
  post(c, d = {}, o) { return this.pedir('POST', c, d, o); }
  put(c, d, o) { return this.pedir('PUT', c, d, o); }
  apagar(c, o) { return this.pedir('DELETE', c, undefined, o); }
  async foto(codigo, tam = {}) { const f = new FormData(); for (const [k, l, a] of [['g', 1600, 1200], ['m', 1080, 810], ['p', 360, 270]]) f.append(k, new Blob([jpeg(...(tam[k] || [l, a]), tam)]), k + '.jpg'); return this.post(`experiencias/${codigo}/fotos`, f); }
}

/** Foto mínima montada byte a byte (o servidor confere cabeçalho e tamanho, não o desenho). */
export function jpeg(largura = 800, altura = 600, { exif = false } = {}) {
  const seg = (m, dados) => [0xFF, m, (dados.length + 2) >> 8, (dados.length + 2) & 255, ...dados];
  const b = [0xFF, 0xD8, ...seg(0xE0, [0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0])];
  if (exif) b.push(...seg(0xE1, [...Buffer.from('Exif\0\0GPS-LATITUDE-DA-FOTO')]));
  b.push(...seg(0xC0, [8, altura >> 8, altura & 255, largura >> 8, largura & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]));
  b.push(...seg(0xDA, [3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3F, 0]), ...new Array(200).fill(0x55), 0xFF, 0xD9);
  return new Uint8Array(b);
}
