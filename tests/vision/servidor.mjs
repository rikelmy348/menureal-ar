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
  const porta = await portaLivre();
  const pasta = mkdtempSync(path.join(os.tmpdir(), 'vision-testes-'));
  const args = ['wrangler', 'dev', '--local', '--ip', '127.0.0.1', '--port', String(porta), '--inspector-port', String(await portaLivre()), '--persist-to', pasta, '--env-file', '/dev/null'];
  for (const [k, v] of Object.entries({ MENUREAL_CODIGO: CODIGO_DONO, ...vars })) args.push('--var', `${k}:${v}`);
  const p = spawn('npx', args, { cwd: RAIZ, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, detached: true });
  let log = '';
  p.stdout.on('data', (d) => { log += d; }); p.stderr.on('data', (d) => { log += d; });
  const base = 'http://127.0.0.1:' + porta;
  const parar = async () => { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* já saiu */ } await new Promise((r) => setTimeout(r, 200)); rmSync(pasta, { recursive: true, force: true }); };
  for (let i = 0; i < 120; i++) {
    try { const r = await fetch(base + '/api/vision/eu'); if (r.status === 401) return { base, parar, log: () => log }; } catch { /* ainda subindo */ }
    if (p.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  await parar();
  throw new Error('O site não subiu:\n' + log.slice(-3000));
}

/** Uma pessoa usando o site: guarda o cookie como um navegador. */
export class Pessoa {
  constructor(base) { this.base = base; this.cookie = ''; }
  async pedir(metodo, caminho, corpo, opcoes = {}) {
    const h = { origin: this.base, ...(this.cookie ? { cookie: this.cookie } : {}), ...(opcoes.cabecalhos || {}) };
    let body;
    if (corpo instanceof FormData) body = corpo;
    else if (corpo !== undefined) { h['content-type'] = 'application/json'; body = JSON.stringify(corpo); }
    const r = await fetch(this.base + '/api/vision/' + caminho, { method: metodo, headers: h, body, redirect: 'manual' });
    const novo = r.headers.get('set-cookie');
    if (novo && !opcoes.semCookie) this.cookie = /Max-Age=0/.test(novo) ? '' : novo.split(';')[0];
    const tipo = r.headers.get('content-type') || '';
    const dados = /json/.test(tipo) ? await r.json() : new Uint8Array(await r.arrayBuffer());
    return { status: r.status, dados, cabecalhos: r.headers };
  }
  get(c, o) { return this.pedir('GET', c, undefined, o); }
  post(c, d = {}, o) { return this.pedir('POST', c, d, o); }
  patch(c, d) { return this.pedir('PATCH', c, d); }
  apagar(c, d) { return this.pedir('DELETE', c, d); }
}
