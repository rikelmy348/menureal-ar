/* =========================================================================
   MenuReal AR — banco de dados (Cloudflare D1, SQLite)
   Lojas, contas e produtos ficam aqui; arquivos 3D ficam no KV (MODELOS).
   O esquema é criado/atualizado sozinho na primeira requisição.
   ========================================================================= */
import { normalizarFicha } from '../../public/planejado.mjs';
import { normalizarMovel } from '../../public/movel.mjs';
import { erroComStatus } from './comum.mjs';

export const DEMO = '_demo'; // linha da demonstração exibida na página inicial
const VERSAO_ESQUEMA = 12; // 12: experiências interativas (página do produto) e uso da IA · 11: gerações 3D (histórico por loja) · 10: pagamentos da Kiwify · 9: pedidos de demonstração · 8: tipo do plano e uso do 3D por fotos · 7: eventos (números da loja) · 2: lojas.visual · 3: produtos.adicionais · 4: produtos.opcoes · 5: lojas.pedido · 6: plano, teste, código de recuperação, limites

const ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS lojas (
     slug          TEXT PRIMARY KEY,
     nome          TEXT NOT NULL,
     email         TEXT UNIQUE,
     senha_hash    TEXT,
     tipo          TEXT NOT NULL DEFAULT 'alimentos' CHECK (tipo IN ('alimentos', 'produtos')),
     slogan        TEXT NOT NULL DEFAULT '',
     abre          TEXT NOT NULL DEFAULT '08:00',
     fecha         TEXT NOT NULL DEFAULT '18:00',
     dias          TEXT NOT NULL DEFAULT '[1,2,3,4,5,6]',   -- JSON
     whatsapp      TEXT NOT NULL DEFAULT '',
     categorias    TEXT NOT NULL DEFAULT '[]',              -- JSON
     visual        TEXT NOT NULL DEFAULT '{}',              -- JSON: aparência da página
     pedido        TEXT NOT NULL DEFAULT '{}',              -- JSON: entrega, retirada, taxas, pagamento
     plano         TEXT NOT NULL DEFAULT 'ativo',           -- ativo | teste | bloqueado
     plano_tipo    TEXT NOT NULL DEFAULT '',                -- fundador | loja | anual (o que a loja contratou)
     teste_ate     TEXT NOT NULL DEFAULT '',                -- ISO: fim do teste grátis
     codigo_hash   TEXT NOT NULL DEFAULT '',                -- código de recuperação de senha (hash)
     criada_em     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
     atualizada_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
   )`,
  `CREATE TABLE IF NOT EXISTS produtos (
     loja            TEXT NOT NULL REFERENCES lojas (slug) ON DELETE CASCADE,
     id              TEXT NOT NULL,
     posicao         INTEGER NOT NULL,
     nome            TEXT NOT NULL,
     categoria       TEXT NOT NULL,
     preco           REAL NOT NULL DEFAULT 0 CHECK (preco >= 0),
     descricao       TEXT NOT NULL DEFAULT '',
     largura_cm      REAL NOT NULL DEFAULT 5,
     profundidade_cm REAL NOT NULL DEFAULT 5,
     altura_cm       REAL NOT NULL DEFAULT 5,
     modelo          TEXT NOT NULL DEFAULT '',
     ilustrativo     INTEGER NOT NULL DEFAULT 1,
     ingredientes    TEXT NOT NULL DEFAULT '',
     alergenos       TEXT NOT NULL DEFAULT '[]',              -- JSON
     tamanhos        TEXT NOT NULL DEFAULT '[]',              -- JSON
     adicionais      TEXT NOT NULL DEFAULT '[]',              -- JSON: complementos com preço
     opcoes          TEXT NOT NULL DEFAULT '{}',              -- JSON: { esgotado, foto }
     PRIMARY KEY (loja, id)
   )`,
  'CREATE INDEX IF NOT EXISTS produtos_por_loja ON produtos (loja, posicao)',
  `CREATE TABLE IF NOT EXISTS tarefas_3d (
     id        TEXT PRIMARY KEY,
     loja      TEXT NOT NULL DEFAULT '',
     resultado TEXT NOT NULL,
     criada_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
   )`,
  `CREATE TABLE IF NOT EXISTS eventos (
     loja  TEXT NOT NULL,
     dia   TEXT NOT NULL,          -- AAAA-MM-DD (horário de Brasília)
     tipo  TEXT NOT NULL,          -- visita | produto | ar | pedido
     chave TEXT NOT NULL DEFAULT '',
     n     INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (loja, dia, tipo, chave)
   )`,
  `CREATE TABLE IF NOT EXISTS limites (
     chave TEXT PRIMARY KEY,
     n     INTEGER NOT NULL,
     ate   INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS uso_3d (
     loja TEXT NOT NULL,
     mes  TEXT NOT NULL,          -- AAAA-MM (horário de Brasília)
     n    INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (loja, mes)
   )`,
  `CREATE TABLE IF NOT EXISTS contatos (
     id        INTEGER PRIMARY KEY AUTOINCREMENT,
     loja      TEXT NOT NULL,
     whatsapp  TEXT NOT NULL,
     cidade    TEXT NOT NULL DEFAULT '',
     atendido  INTEGER NOT NULL DEFAULT 0,
     criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
   )`,
  `CREATE TABLE IF NOT EXISTS pagamentos (
     id        INTEGER PRIMARY KEY AUTOINCREMENT,
     evento    TEXT NOT NULL DEFAULT '',
     email     TEXT NOT NULL DEFAULT '',
     tipo      TEXT NOT NULL DEFAULT '',
     loja      TEXT NOT NULL DEFAULT '',
     resultado TEXT NOT NULL DEFAULT '',
     pedido    TEXT NOT NULL DEFAULT '',
     criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
   )`,
  `CREATE TABLE IF NOT EXISTS pendentes (
     email     TEXT PRIMARY KEY,
     tipo      TEXT NOT NULL,
     criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
   )`,
  `CREATE TABLE IF NOT EXISTS geracoes (
     id            TEXT PRIMARY KEY,                       -- provedor:metodo:id_no_provedor
     loja          TEXT NOT NULL,
     produto       TEXT NOT NULL DEFAULT '',               -- id do produto no catálogo
     nome          TEXT NOT NULL DEFAULT '',
     metodo        TEXT NOT NULL DEFAULT '',               -- foto_unica | varias_fotos
     provedor      TEXT NOT NULL DEFAULT '',
     fotos         INTEGER NOT NULL DEFAULT 0,
     status        TEXT NOT NULL DEFAULT 'PENDING',        -- PENDING | IN_PROGRESS | SUCCEEDED | FAILED
     url           TEXT NOT NULL DEFAULT '',               -- GLB guardado no armazenamento de arquivos (KV)
     erro          TEXT NOT NULL DEFAULT '',
     criada_em     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
     atualizada_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
   )`,
  'CREATE INDEX IF NOT EXISTS geracoes_por_loja ON geracoes (loja, criada_em)',
  `CREATE TABLE IF NOT EXISTS experiencias (
     codigo        TEXT PRIMARY KEY,                       -- endereço da página: /p/<codigo>
     loja          TEXT NOT NULL REFERENCES lojas (slug) ON DELETE CASCADE,
     produto       TEXT NOT NULL,                          -- id em produtos
     situacao      TEXT NOT NULL DEFAULT 'rascunho',       -- rascunho | publicada | inativa
     rascunho      TEXT NOT NULL DEFAULT '{}',             -- JSON: o que a loja está editando (ver public/assets/exp/conteudo.mjs)
     base          TEXT NOT NULL DEFAULT '{}',             -- JSON: nome, preço, medidas… mudados e ainda não publicados
     publicado     TEXT NOT NULL DEFAULT '',               -- JSON: o que o cliente vê
     leitura       TEXT NOT NULL DEFAULT '',               -- JSON: última leitura das fotos pela IA (se o celular fechar no meio, ela não se perde)
     versao        INTEGER NOT NULL DEFAULT 1,             -- sobe a cada gravação (evita que um aparelho apague o que o outro fez)
     versao_no_ar  INTEGER NOT NULL DEFAULT 0,
     criada_em     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
     atualizada_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
     publicada_em  TEXT NOT NULL DEFAULT '',
     UNIQUE (loja, produto)
   )`,
  `CREATE TABLE IF NOT EXISTS uso_ia (
     loja    TEXT NOT NULL,
     mes     TEXT NOT NULL,          -- AAAA-MM (horário de Brasília)
     n       INTEGER NOT NULL DEFAULT 0,
     entrada INTEGER NOT NULL DEFAULT 0,   -- tokens, para o dono estimar o custo
     saida   INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (loja, mes)
   )`,
  `CREATE TABLE IF NOT EXISTS configuracao (
     chave TEXT PRIMARY KEY,
     valor TEXT NOT NULL
   )`
];

let esquemaPronto = false;
export async function garantirEsquema(env) {
  if (esquemaPronto) return;
  try {
    const r = await env.DB.prepare("SELECT valor FROM configuracao WHERE chave = 'esquema'").first();
    if (r && Number(r.valor) >= VERSAO_ESQUEMA) { esquemaPronto = true; return; }
  } catch { /* tabelas ainda não existem */ }
  await env.DB.batch(ESQUEMA.map((s) => env.DB.prepare(s)));
  // bancos criados na versão 1 não têm a coluna visual
  const { results: colunas } = await env.DB.prepare('PRAGMA table_info(lojas)').all();
  if (!colunas.some((c) => c.name === 'visual')) {
    await env.DB.prepare("ALTER TABLE lojas ADD COLUMN visual TEXT NOT NULL DEFAULT '{}'").run();
  }
  const novasLojas = [['pedido', "'{}'"], ['plano', "'ativo'"], ['teste_ate', "''"], ['codigo_hash', "''"], ['plano_tipo', "''"]];
  for (const [col, padrao] of novasLojas) {
    if (!colunas.some((c) => c.name === col)) await env.DB.prepare(`ALTER TABLE lojas ADD COLUMN ${col} TEXT NOT NULL DEFAULT ${padrao}`).run();
  }
  const { results: colProd } = await env.DB.prepare('PRAGMA table_info(produtos)').all();
  if (!colProd.some((c) => c.name === 'adicionais')) {
    await env.DB.prepare("ALTER TABLE produtos ADD COLUMN adicionais TEXT NOT NULL DEFAULT '[]'").run();
  }
  if (!colProd.some((c) => c.name === 'opcoes')) {
    await env.DB.prepare("ALTER TABLE produtos ADD COLUMN opcoes TEXT NOT NULL DEFAULT '{}'").run();
  }
  await env.DB.batch([
    env.DB.prepare("INSERT INTO configuracao (chave, valor) VALUES ('esquema', ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor").bind(String(VERSAO_ESQUEMA))
  ]);
  esquemaPronto = true;
}

const agora = () => new Date().toISOString();
const lerJson = (t, padrao) => { try { return JSON.parse(t); } catch { return padrao; } };
const texto = (v, max) => String(v == null ? '' : v).slice(0, max);
const dimOk = (d, k) => { const v = Number(d && d[k]); return v > 0 && v < 100000 ? Math.round(v * 100) / 100 : 5; };
const slugBanco = (slug) => slug || DEMO;


function limparAdicionais(lista) {
  const vistos = new Set();
  return (Array.isArray(lista) ? lista : []).filter((a) => a && a.nome).slice(0, 30).map((a, i) => {
    let id = texto(a.id || 'a' + i, 40).replace(/[^\w-]/g, '') || 'a' + i;
    while (vistos.has(id)) id += '2';
    vistos.add(id);
    return { id, nome: texto(a.nome, 40), preco: Math.min(9999, Math.max(0, Math.round((Number(a.preco) || 0) * 100) / 100)),
      esgotado: a.esgotado === true };
  });
}

const reais = (v, max) => Math.min(max, Math.max(0, Math.round((Number(v) || 0) * 100) / 100));
const TIPOS_PIX = ['cpf', 'cnpj', 'telefone', 'email', 'aleatoria'];
/** Como a loja recebe pedidos: entrega, retirada, taxas, pagamento, horário. */
export function limparPedido(v) {
  v = v && typeof v === 'object' ? v : {};
  const bairros = (Array.isArray(v.bairros) ? v.bairros : []).filter((b) => b && b.nome).slice(0, 60)
    .map((b) => ({ nome: texto(b.nome, 50).trim(), taxa: reais(b.taxa, 999) })).filter((b) => b.nome);
  const pix = v.pix && typeof v.pix === 'object' ? v.pix : {};
  return {
    entrega: v.entrega !== false,
    retirada: v.retirada !== false,
    local: v.local === true,
    taxa: reais(v.taxa, 999),
    bairros,
    minimo: reais(v.minimo, 9999),
    tempo: texto(v.tempo, 40),
    endereco: texto(v.endereco, 160),
    pagamento: {
      pix: !(v.pagamento && v.pagamento.pix === false),
      cartao: !(v.pagamento && v.pagamento.cartao === false),
      dinheiro: !(v.pagamento && v.pagamento.dinheiro === false)
    },
    pix: { tipo: TIPOS_PIX.includes(pix.tipo) ? pix.tipo : 'cpf', chave: texto(pix.chave, 77).trim(),
      nome: texto(pix.nome, 25).trim(), cidade: texto(pix.cidade, 15).trim() },
    foraDoHorario: v.foraDoHorario === 'agendar' ? 'agendar' : 'bloquear',
    pausado: v.pausado === true,
    parcelas: limparParcelas(v.parcelas)
  };
}
/** Parcelamento mostrado embaixo do preço: até 24×, com ou sem juros, parcela mínima. */
function limparParcelas(v) {
  v = v && typeof v === 'object' ? v : {};
  return { vezes: Math.max(1, Math.min(24, Math.round(Number(v.vezes) || 1))), semJuros: v.semJuros !== false, minimo: reais(v.minimo, 9999) };
}

/** Foto do produto (para quem ainda não tem o 3D): só imagens da pasta da própria loja. */
/** Galeria do móvel: até 12 fotos (do próprio produto da loja), cada uma com o tipo da foto. */
export const TIPOS_FOTO = ['frente', 'lateral', 'traseira', 'perspectiva', 'detalhe', 'ambiente', 'outra'];
function limparGaleria(lista, slug) {
  return (Array.isArray(lista) ? lista : []).map((f) => ({ url: fotoProduto(f && f.url, slug), tipo: TIPOS_FOTO.includes(f && f.tipo) ? f.tipo : 'outra' }))
    .filter((f) => f.url).slice(0, 12);
}
function fotoProduto(u, slug) {
  u = String(u || '');
  return new RegExp('^api/arquivo/imagens/' + String(slug).replace(/[^a-z0-9_-]/g, '') + '/produto-[\\w.-]+\\.(webp|png|jpg)$').test(u) ? u : '';
}

export const FONTES = ['moderno', 'elegante', 'divertido', 'classico'];
const COR = /^#[0-9a-f]{6}$/i;
/** Aparência da página da loja. Imagens só da pasta da própria loja no KV. */
export function limparVisual(v, slug) {
  v = v && typeof v === 'object' ? v : {};
  const img = (u) => {
    u = String(u || '');
    return new RegExp('^api/arquivo/imagens/' + slugBanco(slug).replace(/[^a-z0-9_-]/g, '') + '/[\\w.-]+\\.(webp|png|jpg)$').test(u) ? u : '';
  };
  return {
    cor: COR.test(v.cor) ? v.cor.toUpperCase() : '',
    destaque: COR.test(v.destaque) ? v.destaque.toUpperCase() : '',
    fonte: FONTES.includes(v.fonte) ? v.fonte : 'moderno',
    logo: img(v.logo),
    capa: img(v.capa),
    og: img(v.og),                                            // imagem de prévia do link (WhatsApp, Instagram)
    ogAss: String(v.ogAss || '').replace(/[^a-z0-9]/g, '').slice(0, 20),
    marca: v.marca !== false,
    cenario: ['logo', 'cor', 'claro'].includes(v.cenario) ? v.cenario : 'logo',   // fundo atrás do 3D
    blocos: limparBlocos(v.blocos, img)                                            // seções montadas pelo lojista
  };
}
function limparBlocos(lista, img) {
  if (!Array.isArray(lista)) return [];
  const txt = (x, n) => String(x == null ? '' : x).replace(/\r/g, '').slice(0, n);
  const vistos = new Set(); let temProdutos = false; const out = [];
  for (const b of lista.slice(0, 24)) {
    if (!b || typeof b !== 'object') continue;
    const id = /^[a-z0-9]{4,12}$/.test(b.id) && !vistos.has(b.id) ? b.id : crypto.randomUUID().replace(/-/g, '').slice(0, 10);
    vistos.add(id);
    if (b.tipo === 'produtos') { if (!temProdutos) { temProdutos = true; out.push({ id: 'produtos', tipo: 'produtos' }); } continue; }
    if (b.tipo === 'banner') out.push({ id, tipo: 'banner', foto: img(b.foto), titulo: txt(b.titulo, 90), texto: txt(b.texto, 500), botao: txt(b.botao, 30), acao: ['whatsapp', 'produtos', ''].includes(b.acao) ? b.acao : 'whatsapp' });
    else if (b.tipo === 'galeria') out.push({ id, tipo: 'galeria', titulo: txt(b.titulo, 90), fotos: (Array.isArray(b.fotos) ? b.fotos : []).map((f) => ({ url: img(f && f.url), legenda: txt(f && f.legenda, 90) })).filter((f) => f.url).slice(0, 12) });
    else if (b.tipo === 'depoimentos') out.push({ id, tipo: 'depoimentos', titulo: txt(b.titulo, 90), itens: (Array.isArray(b.itens) ? b.itens : []).map((d) => ({ texto: txt(d && d.texto, 320), nome: txt(d && d.nome, 60), foto: img(d && d.foto) })).slice(0, 8) });
    else if (b.tipo === 'endereco') out.push({ id, tipo: 'endereco', titulo: txt(b.titulo, 90), endereco: txt(b.endereco, 180), horario: txt(b.horario, 120), telefone: txt(b.telefone, 30), instagram: txt(b.instagram, 40).replace(/[^\w.]/g, ''), facebook: txt(b.facebook, 80).replace(/[^\w.\-/]/g, ''), mapa: b.mapa !== false });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Cardápio / catálogo
// ---------------------------------------------------------------------------
export async function lerCardapio(env, slug) {
  const l = await env.DB.prepare('SELECT * FROM lojas WHERE slug = ?').bind(slugBanco(slug)).first();
  if (!l) return null;
  const [{ results }, { results: exps }] = await env.DB.batch([
    env.DB.prepare('SELECT * FROM produtos WHERE loja = ? ORDER BY posicao').bind(l.slug),
    env.DB.prepare("SELECT produto, codigo FROM experiencias WHERE loja = ? AND situacao = 'publicada'").bind(l.slug)
  ]);
  const pagina = new Map(exps.map((e) => [e.produto, e.codigo]));   // produtos com página interativa no ar: /p/<codigo>
  return {
    padaria: { nome: l.nome, slogan: l.slogan, abre: l.abre, fecha: l.fecha, dias: lerJson(l.dias, []), whatsapp: l.whatsapp, tipo: l.tipo,
      visual: limparVisual(lerJson(l.visual, {}), slug), pedido: limparPedido(lerJson(l.pedido, {})),
      plano: { situacao: situacaoLoja(l), ate: l.plano === 'teste' ? l.teste_ate : '' } },
    categorias: lerJson(l.categorias, []),
    produtos: results.map((p) => ({
      id: p.id, nome: p.nome, categoria: p.categoria, preco: p.preco, descricao: p.descricao,
      dim: { largura: p.largura_cm, profundidade: p.profundidade_cm, altura: p.altura_cm },
      modelo: p.modelo, ilustrativo: Boolean(p.ilustrativo), ingredientes: p.ingredientes,
      alergenos: lerJson(p.alergenos, []), tamanhos: lerJson(p.tamanhos, []), adicionais: lerJson(p.adicionais, []),
      esgotado: Boolean(lerJson(p.opcoes, {}).esgotado),
      oculto: Boolean(lerJson(p.opcoes, {}).oculto),
      foto: String(lerJson(p.opcoes, {}).foto || ''),
      versao: String(lerJson(p.opcoes, {}).versao || ''),
      pontos: limparPontos(lerJson(p.opcoes, {}).pontos),
      pontosDe: String(lerJson(p.opcoes, {}).pontosDe || ''),
      planejado: lerJson(p.opcoes, {}).planejado || null,
      planejadoDe: String(lerJson(p.opcoes, {}).planejadoDe || ''),
      movel: lerJson(p.opcoes, {}).movel || null,
      movelDe: String(lerJson(p.opcoes, {}).movelDe || ''),
      pecas: limparPecas(lerJson(p.opcoes, {}).pecas),
      pecasDe: String(lerJson(p.opcoes, {}).pecasDe || ''),
      precoDe: reais(lerJson(p.opcoes, {}).precoDe, 1000000),
      galeria: lerJson(p.opcoes, {}).galeria || [],
      acabamentos: String(lerJson(p.opcoes, {}).acabamentos || ''),
      pagina: pagina.get(p.id) || ''
    })),
    atualizadoEm: l.atualizada_em
  };
}

/** Pontos de informação no 3D: até 8, cada um com posição e normal (metros) e um texto curto. */
export function limparPontos(lista) {
  const vet = (v) => (Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(Number(n)) && Math.abs(Number(n)) < 50)
    ? v.map((n) => Math.round(Number(n) * 1e4) / 1e4) : null);
  return (Array.isArray(lista) ? lista : []).map((x) => {
    const p = vet(x && x.p), n = vet(x && x.n) || [0, 1, 0], t = texto(x && x.t, 80);
    return p && t ? { p, n, t } : null;
  }).filter(Boolean).slice(0, 8);
}

/** Raio-X: peças do arquivo 3D identificadas pelo marceneiro (nó do GLB → nome, tipo, descrição, material, movimento). */
export const TIPOS_PECA = ['porta', 'gaveta', 'prateleira', 'lateral', 'divisoria', 'fundo', 'tampo', 'estrutura', 'puxador', 'rodape', 'eletro', 'acessorio', 'painel', 'led', 'frente', 'ferragem', 'estofado', 'outra'];
const MOV_PECA = ['', 'porta_esq', 'porta_dir', 'basculante', 'gaveta'];
const EXPLODIR_PECA = ['', 'auto', 'frente', 'tras', 'esquerda', 'direita', 'cima', 'baixo'];
export function limparPecas(lista) {
  const vistos = new Set();
  return (Array.isArray(lista) ? lista : []).map((x) => {
    const no = Math.round(Number(x && x.no));
    const nome = texto(x && x.nome, 60).trim();
    if (!(no >= 0 && no < 5000) || !nome || vistos.has(no)) return null;
    vistos.add(no);
    return {
      no, nomeNo: texto(x.nomeNo, 120), nome,
      tipo: TIPOS_PECA.includes(x.tipo) ? x.tipo : 'outra',
      desc: texto(x.desc, 240), material: texto(x.material, 80),
      destacar: x.destacar !== false,
      mov: MOV_PECA.includes(x.mov) ? x.mov : '',
      explodir: EXPLODIR_PECA.includes(x.explodir) ? x.explodir : ''
    };
  }).filter(Boolean).slice(0, 200);
}

/** Substitui o cardápio inteiro da loja, numa transação (batch). */
export async function salvarCardapio(env, slug, dados, opcoes = {}) {
  const s = slugBanco(slug);
  const p = dados.padaria || {};
  const tipo = p.tipo === 'produtos' ? 'produtos' : 'alimentos';
  const dias = (Array.isArray(p.dias) ? p.dias : []).map(Number).filter((d) => d >= 0 && d <= 6);
  const categorias = (Array.isArray(dados.categorias) ? dados.categorias : ['Salgados', 'Doces', 'Pães', 'Bebidas'])
    .map((c) => texto(c, 40)).filter(Boolean).slice(0, 30);
  const atual = agora();

  if (opcoes.criarSeFaltar) {
    await env.DB.prepare('INSERT INTO lojas (slug, nome) VALUES (?, ?) ON CONFLICT (slug) DO NOTHING').bind(s, texto(p.nome, 60) || 'Loja').run();
  }
  const lojaAtual = await env.DB.prepare('SELECT plano, plano_tipo, teste_ate, atualizada_em FROM lojas WHERE slug = ?').bind(s).first();
  if (!lojaAtual) throw erroComStatus('Estabelecimento não encontrado.', 404);
  const maxProdutos = s === DEMO ? 500 : limiteProdutos(situacaoLoja(lojaAtual), lojaAtual.plano_tipo);
  if ((dados.produtos || []).length > maxProdutos) {
    throw erroComStatus('Seu plano permite até ' + maxProdutos + ' produtos. Remova alguns ou fale com a gente para aumentar o limite.', 403);
  }

  // Produto com página interativa que quem salvou não conhecia (foi criado no painel novo, em outra aba): fica como está.
  const naLista = new Set((dados.produtos || []).map((x) => x && texto(x.id, 80)));
  const manter = [];
  if (lojaAtual.atualizada_em !== dados.atualizadoEm) {
    const { results } = await env.DB.prepare('SELECT p.* FROM produtos p JOIN experiencias e ON e.loja = p.loja AND e.produto = p.id WHERE p.loja = ? ORDER BY p.posicao').bind(s).all();
    manter.push(...results.filter((x) => !naLista.has(x.id)));
  }

  const comandos = [
    env.DB.prepare(`UPDATE lojas SET nome = ?, slogan = ?, abre = ?, fecha = ?, dias = ?, whatsapp = ?, tipo = ?, categorias = ?, visual = ?, pedido = ?, atualizada_em = ?
                    WHERE slug = ?`).bind(
      texto(p.nome, 60) || 'Loja', texto(p.slogan, 160), /^\d{2}:\d{2}$/.test(p.abre) ? p.abre : '08:00',
      /^\d{2}:\d{2}$/.test(p.fecha) ? p.fecha : '18:00', JSON.stringify(dias), String(p.whatsapp || '').replace(/\D/g, '').slice(0, 15),
      tipo, JSON.stringify(categorias), JSON.stringify(limparVisual(p.visual, slug)), JSON.stringify(limparPedido(p.pedido)), atual, s),
    env.DB.prepare('DELETE FROM produtos WHERE loja = ?').bind(s)
  ];
  const inserir = env.DB.prepare(`INSERT INTO produtos (loja, id, posicao, nome, categoria, preco, descricao, largura_cm, profundidade_cm, altura_cm,
      modelo, ilustrativo, ingredientes, alergenos, tamanhos, adicionais, opcoes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const vistos = new Set();
  let pos = 0;
  for (const x of (dados.produtos || []).slice(0, maxProdutos)) {
    if (!x || !x.nome) continue;
    let id = texto(x.id || 'p' + pos, 80);
    while (vistos.has(id)) id += '-2';
    vistos.add(id);
    const tamanhos = (Array.isArray(x.tamanhos) ? x.tamanhos : []).slice(0, 8).map((t) => ({
      id: texto(t.id, 60), nome: texto(t.nome, 30), preco: Math.max(0, Number(t.preco) || 0),
      dim: { largura: dimOk(t.dim, 'largura'), profundidade: dimOk(t.dim, 'profundidade'), altura: dimOk(t.dim, 'altura') }, modelo: texto(t.modelo, 300),
    }));
    comandos.push(inserir.bind(s, id, pos++, texto(x.nome, 60), texto(x.categoria, 40) || categorias[0] || 'Geral',
      Math.min(99999999, Math.max(0, Math.round((Number(x.preco) || 0) * 100) / 100)), texto(x.descricao, 240),
      dimOk(x.dim, 'largura'), dimOk(x.dim, 'profundidade'), dimOk(x.dim, 'altura'), texto(x.modelo, 300), x.ilustrativo === false ? 0 : 1,
      texto(x.ingredientes, 600), JSON.stringify((Array.isArray(x.alergenos) ? x.alergenos : []).map((a) => texto(a, 40)).slice(0, 20)),
      JSON.stringify(tamanhos), JSON.stringify(limparAdicionais(x.adicionais)), JSON.stringify({ esgotado: x.esgotado === true, oculto: x.oculto === true, foto: fotoProduto(x.foto, s), versao: texto(x.versao, 30), pontos: limparPontos(x.pontos), pontosDe: texto(x.pontosDe, 300), precoDe: reais(x.precoDe, 1000000), galeria: limparGaleria(x.galeria, s), acabamentos: texto(x.acabamentos, 400), planejado: x.planejado && typeof x.planejado === 'object' ? normalizarFicha(x.planejado) : null, planejadoDe: texto(x.planejadoDe, 300), movel: x.movel && typeof x.movel === 'object' ? normalizarMovel(x.movel) : null, movelDe: texto(x.movelDe, 300), pecas: limparPecas(x.pecas), pecasDe: texto(x.pecasDe, 300) })));
  }
  for (const x of manter) {
    comandos.push(inserir.bind(s, x.id, pos++, x.nome, x.categoria, x.preco, x.descricao, x.largura_cm, x.profundidade_cm, x.altura_cm, x.modelo, x.ilustrativo, x.ingredientes, x.alergenos, x.tamanhos, x.adicionais, x.opcoes));
  }
  comandos.push(env.DB.prepare('DELETE FROM experiencias WHERE loja = ?1 AND produto NOT IN (SELECT id FROM produtos WHERE loja = ?1)').bind(s));   // produto excluído: a página sai junto
  await env.DB.batch(comandos); // transação: tudo ou nada
  return atual;
}

// ---------------------------------------------------------------------------
// Contas das lojas
// ---------------------------------------------------------------------------
export async function listarLojas(env) {
  const { results } = await env.DB.prepare(`SELECT l.slug, l.nome, l.email, l.tipo, l.whatsapp, l.plano, l.plano_tipo AS planoTipo, l.teste_ate AS testeAte, l.criada_em AS criadoEm,
      (SELECT count(*) FROM produtos p WHERE p.loja = l.slug) AS produtos,
      (SELECT coalesce(sum(u.n), 0) FROM uso_3d u WHERE u.loja = l.slug AND u.mes = ?) AS usados3dMes,
      (SELECT coalesce(sum(u.n), 0) FROM uso_3d u WHERE u.loja = l.slug) AS usados3dTotal
    FROM lojas l WHERE l.slug <> ? ORDER BY l.nome`).bind(mesBrasil(), DEMO).all();
  return results.map((r) => {
    const situacao = situacaoLoja({ plano: r.plano, teste_ate: r.testeAte });
    const lim = limite3d(situacao, r.planoTipo);
    return { ...r, situacao, limite3d: lim.limite, usados3d: lim.porMes ? r.usados3dMes : r.usados3dTotal };
  });
}

// ---------------------------------------------------------------------------
// Planos e limite de 3D por fotos (cada criação gasta créditos pagos da Meshy)
// ---------------------------------------------------------------------------
export const TIPOS_PLANO = {
  fundador: { nome: 'Fundador', preco: 'R$ 49/mês', limite3d: 10, limiteProdutos: 500 },
  loja: { nome: 'Loja', preco: 'R$ 99/mês', limite3d: 10, limiteProdutos: 500 },
  anual: { nome: 'Loja anual', preco: 'R$ 990/ano', limite3d: 10, limiteProdutos: 500 }
};
export const LIMITE_PRODUTOS_TESTE = 500;
/** Quantos produtos a loja pode ter no catálogo (cada plano pode ter o seu limite). */
export function limiteProdutos(situacao, tipo) {
  if (situacao === 'teste' || situacao === 'vencido' || situacao === 'bloqueado') return LIMITE_PRODUTOS_TESTE;
  const t = TIPOS_PLANO[tipo];
  return t ? t.limiteProdutos : TIPOS_PLANO.loja.limiteProdutos;
}
export const LIMITE_3D_TESTE = 2; // no teste grátis: total, não por mês
/** Quantos 3D por fotos a loja pode criar. porMes=false: conta o total (teste grátis). */
export function limite3d(situacao, tipo) {
  if (situacao === 'teste') return { limite: LIMITE_3D_TESTE, porMes: false };
  if (situacao === 'vencido' || situacao === 'bloqueado') return { limite: 0, porMes: true };
  const t = TIPOS_PLANO[tipo];
  return { limite: t ? t.limite3d : TIPOS_PLANO.loja.limite3d, porMes: true };   // lojas antigas sem tipo: limite do plano Loja
}
export function mesBrasil(d = new Date()) {
  return new Date(d.getTime() - 3 * 3600e3).toISOString().slice(0, 7);
}
export async function uso3d(env, slug) {
  const l = await env.DB.prepare('SELECT plano, plano_tipo, teste_ate FROM lojas WHERE slug = ?').bind(slug).first();
  if (!l) throw erroComStatus('Loja não encontrada.', 404);
  const situacao = situacaoLoja(l);
  const lim = limite3d(situacao, l.plano_tipo);
  const r = lim.porMes
    ? await env.DB.prepare('SELECT coalesce(sum(n), 0) AS n FROM uso_3d WHERE loja = ? AND mes = ?').bind(slug, mesBrasil()).first()
    : await env.DB.prepare('SELECT coalesce(sum(n), 0) AS n FROM uso_3d WHERE loja = ?').bind(slug).first();
  const t = TIPOS_PLANO[l.plano_tipo];
  const np = await env.DB.prepare('SELECT count(*) AS n FROM produtos WHERE loja = ?').bind(slug).first();
  return { situacao, tipo: l.plano_tipo || '', nomePlano: situacao === 'teste' ? 'Teste grátis' : t ? t.nome : 'Loja',
    limite: lim.limite, porMes: lim.porMes, usados: Number(r && r.n) || 0,
    produtos: Number(np && np.n) || 0, limiteProdutos: limiteProdutos(situacao, l.plano_tipo) };
}
export async function contar3d(env, slug) {
  await env.DB.prepare('INSERT INTO uso_3d (loja, mes, n) VALUES (?, ?, 1) ON CONFLICT (loja, mes) DO UPDATE SET n = n + 1').bind(slug, mesBrasil()).run();
}
export async function contaPorEmail(env, email) {
  return env.DB.prepare('SELECT slug, nome, email, senha_hash, codigo_hash, plano, teste_ate FROM lojas WHERE email = ?').bind(email).first();
}
export async function contaPorSlug(env, slug) {
  return env.DB.prepare('SELECT slug, nome, email, tipo, senha_hash, codigo_hash, plano, teste_ate FROM lojas WHERE slug = ?').bind(slug).first();
}
export async function lojaExiste(env, slug) {
  if (await env.DB.prepare('SELECT 1 AS ok FROM lojas WHERE slug = ?').bind(slug).first()) return true;
  // endereço de loja excluída fica reservado por 31 dias (o tempo de vida dos logins antigos)
  const ex = await lerConfig(env, 'excluida:' + slug);
  return Boolean(ex && Date.now() - Number(ex) < 31 * 864e5);
}
/** ativo | teste (dentro do prazo) | vencido (teste acabou) | bloqueado */
export function situacaoLoja(l) {
  if (!l) return 'ativo';
  if (l.plano === 'bloqueado') return 'bloqueado';
  if (l.plano === 'teste') return l.teste_ate && l.teste_ate > new Date().toISOString() ? 'teste' : 'vencido';
  return 'ativo';
}
export async function mudarSenha(env, slug, senhaHash) {
  await env.DB.prepare('UPDATE lojas SET senha_hash = ?, atualizada_em = ? WHERE slug = ?').bind(senhaHash, agora(), slug).run();
}
export async function gravarCodigoRecuperacao(env, slug, codigoHash) {
  await env.DB.prepare('UPDATE lojas SET codigo_hash = ? WHERE slug = ?').bind(codigoHash, slug).run();
}
/** plano: 'ativo' | 'bloqueado' | 'teste' (com dias a partir de hoje ou do fim do teste atual) */
export async function mudarPlano(env, slug, plano, dias = 7, tipo = '') {
  const l = await env.DB.prepare('SELECT plano, plano_tipo, teste_ate FROM lojas WHERE slug = ?').bind(slug).first();
  if (!l) throw erroComStatus('Loja não encontrada.', 404);
  let ate = l.teste_ate;
  if (plano === 'teste') {
    const base = Math.max(Date.now(), Date.parse(l.teste_ate || 0) || 0);
    ate = new Date(base + dias * 864e5).toISOString();
  }
  const novoTipo = plano === 'ativo' && TIPOS_PLANO[tipo] ? tipo : l.plano_tipo || '';
  await env.DB.prepare('UPDATE lojas SET plano = ?, plano_tipo = ?, teste_ate = ?, atualizada_em = ? WHERE slug = ?').bind(plano, novoTipo, ate || '', agora(), slug).run();
  return { plano, planoTipo: novoTipo, testeAte: ate, situacao: situacaoLoja({ plano, teste_ate: ate }) };
}
/** Dados curtos para a prévia do link (título, descrição e imagem). */
export async function resumoLoja(env, slug) {
  const l = await env.DB.prepare('SELECT nome, slogan, tipo, visual FROM lojas WHERE slug = ?').bind(slug).first();
  if (!l) return null;
  return { nome: l.nome, slogan: l.slogan, tipo: l.tipo, visual: limparVisual(lerJson(l.visual, {}), slug) };
}
/** Dados públicos de um produto para a prévia do link (?p=id): nome, preço, descrição, medidas e foto. */
export async function resumoProduto(env, slug, id) {
  const p = await env.DB.prepare('SELECT nome, preco, descricao, largura_cm, profundidade_cm, altura_cm, opcoes FROM produtos WHERE loja = ? AND id = ?').bind(slug, id).first();
  if (!p) return null;
  const op = lerJson(p.opcoes, {});
  const g = Array.isArray(op.galeria) ? op.galeria : [];
  const foto = fotoProduto(op.foto, slug) || (g[0] && fotoProduto(g[0].url, slug)) || '';
  return { nome: p.nome, preco: p.preco, descricao: p.descricao, dim: [p.largura_cm, p.profundidade_cm, p.altura_cm], foto };
}
/** Limite de tentativas (cadastro, login, recuperação). true = pode seguir. */
export async function dentroDoLimite(env, chave, max, janelaMs) {
  const t = Date.now();
  const r = await env.DB.prepare('SELECT n, ate FROM limites WHERE chave = ?').bind(chave).first();
  if (!r || r.ate < t) {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO limites (chave, n, ate) VALUES (?, 1, ?) ON CONFLICT (chave) DO UPDATE SET n = 1, ate = excluded.ate').bind(chave, t + janelaMs),
      env.DB.prepare('DELETE FROM limites WHERE ate < ?').bind(t - 864e5)
    ]);
    return true;
  }
  if (r.n >= max) return false;
  await env.DB.prepare('UPDATE limites SET n = n + 1 WHERE chave = ?').bind(chave).run();
  return true;
}
// Categorias iniciais conforme o ramo escolhido no cadastro
export const RAMOS = {
  moveis: { slogan: 'Veja na sua casa antes de comprar', categorias: ['Sofás', 'Poltronas', 'Mesas', 'Cadeiras', 'Camas', 'Estantes'] },
  planejados: { slogan: 'Veja o móvel no seu espaço, no tamanho real', categorias: ['Cozinhas', 'Dormitórios', 'Salas', 'Banheiros', 'Escritório'] },
  decoracao: { slogan: 'Veja na sua casa antes de comprar', categorias: ['Luminárias', 'Tapetes', 'Vasos', 'Quadros', 'Espelhos'] },
  moda: { slogan: 'Gire, aproxime e veja cada detalhe', categorias: ['Calçados', 'Bolsas', 'Roupas', 'Acessórios'] },
  eletronicos: { slogan: 'Veja cada detalhe antes de comprar', categorias: ['Áudio', 'Celulares e acessórios', 'Informática', 'Casa conectada'] },
  cosmeticos: { slogan: 'Veja cada detalhe antes de comprar', categorias: ['Maquiagem', 'Cuidados com a pele', 'Perfumes', 'Cabelos'] },
  esportes: { slogan: 'Veja cada detalhe antes de comprar', categorias: ['Calçados', 'Equipamentos', 'Acessórios', 'Garrafas e squeezes'] },
  acessorios: { slogan: 'Gire, aproxime e veja cada detalhe', categorias: ['Relógios', 'Óculos', 'Joias', 'Bolsas'] },
  outros: { slogan: 'Veja em 3D antes de comprar', categorias: ['Destaques', 'Novidades', 'Promoções'] }
};
/** Cria a loja ou atualiza nome, e-mail e senha de uma existente. */
export async function salvarConta(env, { slug, nome, email, senhaHash, ramo = 'moveis', teste = 0, whatsapp = '', codigoHash = '' }) {
  const existia = await env.DB.prepare('SELECT 1 AS ok FROM lojas WHERE slug = ?').bind(slug).first();
  if (existia) {
    await env.DB.prepare('UPDATE lojas SET nome = ?, email = ?, senha_hash = ?, atualizada_em = ? WHERE slug = ?')
      .bind(nome, email, senhaHash, agora(), slug).run();
  } else {
    const r = RAMOS[ramo] || RAMOS.moveis;
    await env.DB.prepare(`INSERT INTO lojas (slug, nome, email, senha_hash, tipo, slogan, abre, fecha, dias, categorias, plano, teste_ate, whatsapp, codigo_hash)
      VALUES (?, ?, ?, ?, 'produtos', ?, '09:00', '18:00', '[1,2,3,4,5,6]', ?, ?, ?, ?, ?)`).bind(slug, nome, email, senhaHash, r.slogan, JSON.stringify(r.categorias),
      teste > 0 ? 'teste' : 'ativo', teste > 0 ? new Date(Date.now() + teste * 864e5).toISOString() : '',
      String(whatsapp).replace(/\D/g, '').slice(0, 15), codigoHash).run();
  }
  return { atualizado: Boolean(existia) };
}

// ---------------------------------------------------------------------------
// Tarefas de geração 3D e configuração
// ---------------------------------------------------------------------------
export async function tipoLoja(env, slug) {
  const r = await env.DB.prepare('SELECT tipo FROM lojas WHERE slug = ?').bind(slugBanco(slug)).first();
  return r ? r.tipo : 'alimentos';
}
export async function lerTarefa(env, id) {
  const t = await env.DB.prepare('SELECT resultado FROM tarefas_3d WHERE id = ?').bind(id).first();
  return t ? lerJson(t.resultado, null) : null;
}
export async function salvarTarefa(env, id, slug, resultado) {
  await env.DB.prepare('INSERT INTO tarefas_3d (id, loja, resultado) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET resultado = excluded.resultado')
    .bind(id, slug || '', JSON.stringify(resultado)).run();
}
// ---------------------------------------------------------------------------
// Gerações 3D: cada pedido ao provedor fica registrado (histórico, auditoria e custo)
// ---------------------------------------------------------------------------
export async function registrarGeracao(env, g) {
  await env.DB.prepare(`INSERT INTO geracoes (id, loja, produto, nome, metodo, provedor, fotos) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT (id) DO NOTHING`).bind(g.id, g.loja || '', texto(g.produto, 80), texto(g.nome, 80), g.metodo, g.provedor, g.fotos || 0).run();
}
export async function atualizarGeracao(env, id, campos) {
  await env.DB.prepare('UPDATE geracoes SET status = ?, url = coalesce(?, url), erro = ?, atualizada_em = ? WHERE id = ?')
    .bind(campos.status, campos.url || null, texto(campos.erro, 300), agora(), id).run();
}
export async function listarGeracoes(env, slug, limite = 40) {
  const { results } = await env.DB.prepare(`SELECT id, produto, nome, metodo, provedor, fotos, status, url, erro, criada_em AS criadaEm, atualizada_em AS atualizadaEm
      FROM geracoes WHERE loja = ? ORDER BY criada_em DESC LIMIT ?`).bind(slug, limite).all();
  return results;
}
/** Total de gerações por mês e por provedor (painel do dono: controle de custo). */
export async function resumoGeracoes(env) {
  const { results } = await env.DB.prepare(`SELECT substr(criada_em, 1, 7) AS mes, provedor, metodo, count(*) AS n,
      sum(CASE WHEN status = 'SUCCEEDED' THEN 1 ELSE 0 END) AS prontas, sum(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) AS falhas
      FROM geracoes GROUP BY mes, provedor, metodo ORDER BY mes DESC LIMIT 24`).all();
  return results;
}

export async function lerConfig(env, chave) {
  const r = await env.DB.prepare('SELECT valor FROM configuracao WHERE chave = ?').bind(chave).first();
  return r ? lerJson(r.valor, null) : null;
}
export async function gravarConfig(env, chave, valor) {
  await env.DB.prepare('INSERT INTO configuracao (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor')
    .bind(chave, JSON.stringify(valor)).run();
}
export async function bancoOk(env) {
  try { await env.DB.prepare('SELECT 1').first(); return true; } catch (e) { console.error('banco:', e.message); return false; }
}

// ---------------------------------------------------------------------------
// Números da loja: contagens por dia, sem dados pessoais
// ---------------------------------------------------------------------------
export function diaBrasil(ms = Date.now()) { return new Date(ms - 3 * 36e5).toISOString().slice(0, 10); }
export async function registrarEvento(env, slug, tipo, chave = '') {
  await env.DB.prepare('INSERT INTO eventos (loja, dia, tipo, chave, n) VALUES (?, ?, ?, ?, 1) ON CONFLICT (loja, dia, tipo, chave) DO UPDATE SET n = n + 1')
    .bind(slug, diaBrasil(), tipo, chave).run();
}
export async function lerEventos(env, slug, dias = 30) {
  const desde = diaBrasil(Date.now() - (dias - 1) * 864e5);
  const { results } = await env.DB.prepare('SELECT dia, tipo, chave, n FROM eventos WHERE loja = ? AND dia >= ? ORDER BY dia').bind(slug, desde).all();
  return { desde, hoje: diaBrasil(), linhas: results };
}

/** Resumo da semana (últimos 7 dias, sem contar hoje) comparado com a semana anterior. */
export async function resumoSemanal(env, slug) {
  const ate = diaBrasil(Date.now() - 864e5), desde = diaBrasil(Date.now() - 7 * 864e5), antes = diaBrasil(Date.now() - 14 * 864e5);
  const { results } = await env.DB.prepare('SELECT dia, tipo, chave, n FROM eventos WHERE loja = ? AND dia >= ? AND dia <= ?').bind(slug, antes, ate).all();
  const semana = { visita: 0, produto: 0, ar: 0, pedido: 0 }, anterior = { visita: 0, produto: 0, ar: 0, pedido: 0 }, prods = {};
  for (const l of results) {
    const alvo = l.dia >= desde ? semana : anterior;
    alvo[l.tipo] = (alvo[l.tipo] || 0) + l.n;
    if (l.dia >= desde && l.tipo === 'produto') prods[l.chave] = (prods[l.chave] || 0) + l.n;
  }
  const ids = Object.keys(prods).sort((a, b) => prods[b] - prods[a]).slice(0, 3);
  let nomes = {};
  if (ids.length) {
    const r = await env.DB.prepare(`SELECT id, nome FROM produtos WHERE loja = ? AND id IN (${ids.map(() => '?').join(',')})`).bind(slug, ...ids).all();
    nomes = Object.fromEntries(r.results.map((x) => [x.id, x.nome]));
  }
  return { desde, ate, semana, anterior, top: ids.filter((id) => nomes[id]).map((id) => ({ nome: nomes[id], n: prods[id] })) };
}
/** Lojas que recebem o resumo por e-mail: com e-mail, no teste ou ativas, sem ter desligado. */
export async function lojasParaResumo(env) {
  const { results } = await env.DB.prepare(`SELECT l.slug, l.nome, l.email, l.tipo, l.plano, l.teste_ate FROM lojas l
    WHERE l.email IS NOT NULL AND l.email <> '' AND l.slug <> ?
      AND NOT EXISTS (SELECT 1 FROM configuracao c WHERE c.chave = 'resumo-off:' || l.slug)`).bind(DEMO).all();
  return results.filter((l) => ['ativo', 'teste'].includes(situacaoLoja(l)));
}

// ---------------------------------------------------------------------------
// Pedidos de demonstração (lojistas interessados que deixaram o contato)
// ---------------------------------------------------------------------------
export async function salvarContato(env, { loja, whatsapp, cidade }) {
  await env.DB.prepare('INSERT INTO contatos (loja, whatsapp, cidade) VALUES (?, ?, ?)').bind(loja, whatsapp, cidade).run();
}
export async function listarContatos(env) {
  const { results } = await env.DB.prepare('SELECT id, loja, whatsapp, cidade, atendido, criado_em AS criadoEm FROM contatos ORDER BY id DESC LIMIT 200').all();
  return results.map((r) => ({ ...r, atendido: Boolean(r.atendido) }));
}
export async function marcarContato(env, id, atendido) {
  await env.DB.prepare('UPDATE contatos SET atendido = ? WHERE id = ?').bind(atendido ? 1 : 0, id).run();
}
export async function removerContato(env, id) {
  await env.DB.prepare('DELETE FROM contatos WHERE id = ?').bind(id).run();
}

// ---------------------------------------------------------------------------
// Pagamentos (Kiwify): registro para o dono e compras feitas antes de criar a loja
// ---------------------------------------------------------------------------
export async function registrarPagamento(env, p) {
  await env.DB.prepare('INSERT INTO pagamentos (evento, email, tipo, loja, resultado, pedido) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(p.evento || '', p.email || '', p.tipo || '', p.loja || '', p.resultado || '', p.pedido || '').run();
}
export async function listarPagamentos(env) {
  const { results } = await env.DB.prepare('SELECT id, evento, email, tipo, loja, resultado, criado_em AS criadoEm FROM pagamentos ORDER BY id DESC LIMIT 50').all();
  return results;
}
export async function guardarPendente(env, email, tipo) {
  await env.DB.prepare('INSERT INTO pendentes (email, tipo) VALUES (?, ?) ON CONFLICT (email) DO UPDATE SET tipo = excluded.tipo, criado_em = excluded.criado_em').bind(email, tipo).run();
}
/** Loja nova com e-mail que já tinha pago: ativa no plano comprado. */
export async function aplicarPendente(env, email, slug) {
  const p = await env.DB.prepare('SELECT tipo FROM pendentes WHERE email = ?').bind(String(email || '').toLowerCase()).first();
  if (!p) return null;
  await mudarPlano(env, slug, 'ativo', 7, p.tipo);
  await env.DB.prepare('DELETE FROM pendentes WHERE email = ?').bind(String(email).toLowerCase()).run();
  await registrarPagamento(env, { evento: 'loja criada', email, tipo: p.tipo, loja: slug, resultado: 'ativada (pagamento anterior)' });
  return p.tipo;
}
export const CHECKOUT_OK = /^https:\/\/pay\.kiwify\.com\.br\/[A-Za-z0-9_-]{3,40}\/?$/;
export async function lerCheckouts(env) {
  const c = (await lerConfig(env, 'checkouts')) || {};
  const r = {};
  for (const t of ['fundador', 'loja', 'anual']) if (CHECKOUT_OK.test(String(c[t] || ''))) r[t] = c[t];
  return r;
}

// ---------------------------------------------------------------------------
// Excluir loja (só o dono do MenuReal): apaga conta, produtos, números e arquivos
// ---------------------------------------------------------------------------
export async function excluirLoja(env, slug) {
  if (!slug || slug === DEMO) throw erroComStatus('Essa loja não pode ser excluída.', 400);
  const l = await env.DB.prepare('SELECT slug FROM lojas WHERE slug = ?').bind(slug).first();
  if (!l) throw erroComStatus('Loja não encontrada.', 404);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM produtos WHERE loja = ?').bind(slug),
    env.DB.prepare('DELETE FROM tarefas_3d WHERE loja = ?').bind(slug),
    env.DB.prepare('DELETE FROM eventos WHERE loja = ?').bind(slug),
    env.DB.prepare('DELETE FROM uso_3d WHERE loja = ?').bind(slug),
    env.DB.prepare('DELETE FROM geracoes WHERE loja = ?').bind(slug),
    env.DB.prepare('DELETE FROM experiencias WHERE loja = ?').bind(slug),
    env.DB.prepare('DELETE FROM uso_ia WHERE loja = ?').bind(slug),
    env.DB.prepare('DELETE FROM lojas WHERE slug = ?').bind(slug)
  ]);
  await gravarConfig(env, 'excluida:' + slug, Date.now());
  // arquivos 3D e imagens da loja
  let apagados = 0;
  for (const prefixo of ['modelos/' + slug + '/', 'imagens/' + slug + '/']) {
    let cursor;
    do {
      const r = await env.MODELOS.list({ prefix: prefixo, cursor });
      for (const k of r.keys) { await env.MODELOS.delete(k.name); apagados++; }
      cursor = r.list_complete ? null : r.cursor;
    } while (cursor && apagados < 900);
  }
  return { apagados };
}
