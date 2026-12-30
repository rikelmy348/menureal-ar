/* =========================================================================
   MenuReal: conteúdo de uma experiência interativa
   Usado pelo servidor (confere tudo que chega), pelo painel e pela página do
   produto. O formato é um só: o rascunho que a loja edita e a versão publicada.
   ========================================================================= */
export const VERSAO = 1;
export const LIMITES = { fotos: 12, pontos: 24, dados: 8, destaques: 8, materiais: 12, specs: 30, diferenciais: 6, extras: 8 };
export const LADOS = ['largura', 'profundidade', 'altura'];

export const CATEGORIAS = {
  detalhe: 'Detalhe', material: 'Material', acabamento: 'Acabamento', estrutura: 'Estrutura', funcao: 'Função', conforto: 'Conforto',
  tecnologia: 'Tecnologia', medida: 'Medida', conteudo: 'Conteúdo', seguranca: 'Segurança', cuidado: 'Cuidados'
};
/** publicado: o cliente vê · oculto: guardado, só a loja vê · sugestao: a IA sugeriu e ninguém conferiu ainda */
export const SITUACOES_PONTO = ['publicado', 'oculto', 'sugestao'];
export const DISPONIBILIDADES = { '': 'Não informar', disponivel: 'Disponível', poucas: 'Últimas unidades', encomenda: 'Sob encomenda', breve: 'Em breve', esgotado: 'Esgotado' };
export const COMPRAS = { pedido: 'Pelo pedido da vitrine', whatsapp: 'Pelo WhatsApp', link: 'Por um link', nenhum: 'Não mostrar' };
export const MENSAGEM_PADRAO = 'Olá! Vi {produto} no MenuReal e quero saber mais. {link}';

const texto = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\r\n?/g, '\n').trim().slice(0, max);
const linha = (v, max) => texto(v, max * 2).replace(/\s+/g, ' ').slice(0, max);
const lista = (v) => (Array.isArray(v) ? v : []);
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : NaN; };
const fracao = (v) => { const n = num(v); return n >= 0 && n <= 1 ? Math.round(n * 1e4) / 1e4 : null; };
const COR = /^#[0-9a-f]{6}$/i;
const idOk = (v) => typeof v === 'string' && /^[a-z0-9]{4,16}$/.test(v);
const BORRADO = /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/=]{20,1600}$/;

export function novoId() {
  const b = crypto.getRandomValues(new Uint8Array(8));
  return [...b].map((x) => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
}
const pares = (v, max, nMax = 40, vMax = 120) => lista(v).map((x) => ({ nome: linha(x && x.nome, nMax), valor: linha(x && x.valor, vMax) })).filter((x) => x.nome || x.valor).slice(0, max);
const blocos = (v, max, tMax = 60, xMax = 400) => lista(v).map((x) => ({ titulo: linha(x && x.titulo, tMax), texto: texto(x && x.texto, xMax) })).filter((x) => x.titulo || x.texto).slice(0, max);

/** Só aceita arquivos da pasta da própria loja. */
export function arquivoDaLoja(u, loja) {
  u = String(u || '');
  return new RegExp('^api/arquivo/imagens/' + String(loja).replace(/[^a-z0-9_-]/g, '') + '/produto-[\\w.-]+\\.(webp|jpg|png)$').test(u) && !u.includes('..') ? u : '';
}
function limparFoto(f, conferir) {
  if (!f || typeof f !== 'object') return null;
  const g = conferir(f.g), m = conferir(f.m) || g, p = conferir(f.p) || m, l = Math.round(num(f.l)), a = Math.round(num(f.a));
  if (!g || !(l > 0 && l <= 8000) || !(a > 0 && a <= 8000)) return null;
  const s = lista(f.sujeito).map(fracao);
  return {
    id: idOk(f.id) ? f.id : novoId(), g, m, p, l, a,
    cor: COR.test(f.cor) ? f.cor.toUpperCase() : '#EDEDEF',
    lisa: f.lisa === true,                                          // fundo liso: a cor da página continua a foto
    sujeito: s.length === 4 && s.every((x) => x != null) && s[2] > 0.02 && s[3] > 0.02 ? s : null,   // onde o produto está na foto
    borrado: BORRADO.test(f.borrado) ? f.borrado : '',
    legenda: linha(f.legenda, 60)
  };
}
function limparPonto(p, fotos, conferir) {
  if (!p || typeof p !== 'object') return null;
  const x = fracao(p.x), y = fracao(p.y);
  if (x == null || y == null || !fotos.some((f) => f.id === p.foto)) return null;
  const ar = lista(p.area).map(fracao);
  const v3 = (v) => (lista(v).length === 3 && v.every((n) => Number.isFinite(num(n)) && Math.abs(num(n)) < 100) ? v.map((n) => Math.round(num(n) * 1e4) / 1e4) : null);
  const p3 = p.p3 && v3(p.p3.p) ? { p: v3(p.p3.p), n: v3(p.p3.n) || [0, 1, 0] } : null;
  return {
    id: idOk(p.id) ? p.id : novoId(), foto: p.foto, x, y,
    area: ar.length === 2 && ar[0] > 0.01 && ar[1] > 0.01 ? ar : null,          // tamanho da região: define a aproximação da câmera
    titulo: linha(p.titulo, 60), texto: texto(p.texto, 500),
    categoria: CATEGORIAS[p.categoria] ? p.categoria : 'detalhe',
    dados: pares(p.dados, LIMITES.dados, 40, 80),
    imagem: limparFoto(p.imagem, conferir),
    situacao: SITUACOES_PONTO.includes(p.situacao) ? p.situacao : 'publicado',
    origem: p.origem === 'ia' ? 'ia' : 'pessoa',
    p3
  };
}
function limparBotoes(b) {
  b = b && typeof b === 'object' ? b : {};
  const c = b.comprar && typeof b.comprar === 'object' ? b.comprar : {}, z = b.whatsapp && typeof b.whatsapp === 'object' ? b.whatsapp : {};
  return {
    comprar: { acao: COMPRAS[c.acao] ? c.acao : 'whatsapp', link: linkSeguro(c.link), texto: linha(c.texto, 24) },
    consultar: b.consultar !== false,
    whatsapp: { numero: String(z.numero || '').replace(/\D/g, '').slice(0, 15), mensagem: texto(z.mensagem, 300) }
  };
}
/** Link de compra: só https, sem usuário e senha no endereço. */
export function linkSeguro(u) {
  u = String(u || '').trim().slice(0, 500);
  if (!u) return '';
  try { const x = new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u); return x.protocol === 'https:' && !x.username && !x.password && x.hostname.includes('.') ? x.href : ''; } catch { return ''; }
}

/** Medidas em centímetros; 0 quer dizer "não informada" (pode faltar uma: um pôster não tem profundidade). */
export function limparMedidas(m) {
  m = m && typeof m === 'object' ? m : {};
  return Object.fromEntries(LADOS.map((k) => { const n = num(m[k]); return [k, n > 0 && n <= 100000 ? Math.round(n * 100) / 100 : 0]; }));
}
/** O que a IA sugeriu para o produto e a loja ainda não aceitou nem descartou. Nunca vai para a página. */
export function limparSugestoes(s) {
  s = s && typeof s === 'object' ? s : {};
  return {
    descricao: texto(s.descricao, 1500),
    destaques: lista(s.destaques).map((x) => linha(x, 120)).filter(Boolean).slice(0, LIMITES.destaques),
    specs: pares(s.specs, 12, 50, 120), materiais: pares(s.materiais, 8, 50, 120),
    preencher: lista(s.preencher).map((x) => ({ campo: x && x.campo === 'materiais' ? 'materiais' : x && x.campo === 'medidas' ? 'medidas' : 'specs', nome: linha(x && x.nome, 50) })).filter((x) => x.nome).slice(0, 10),
    avisos: lista(s.avisos).map((x) => linha(x, 200)).filter(Boolean).slice(0, 6)
  };
}

/** Confere o rascunho inteiro. `conferir(url)` devolve a url aceita ou vazio. */
export function limparConteudo(d, conferir) {
  d = d && typeof d === 'object' ? d : {};
  const vistos = new Set();
  const unico = (x) => { if (!x) return false; if (vistos.has(x.id)) x.id = novoId(); vistos.add(x.id); return true; };
  const fotos = lista(d.fotos).slice(0, LIMITES.fotos).map((f) => limparFoto(f, conferir)).filter(unico);
  const pontos = lista(d.pontos).slice(0, LIMITES.pontos * 2).map((p) => limparPonto(p, fotos, conferir)).filter(unico).slice(0, LIMITES.pontos);
  const ordem = new Map(fotos.map((f, i) => [f.id, i]));
  pontos.sort((a, b) => ordem.get(a.foto) - ordem.get(b.foto));               // o passeio segue a ordem das fotos
  return {
    v: VERSAO,
    descricao: texto(d.descricao, 1500),
    destaques: lista(d.destaques).map((x) => linha(x, 120)).filter(Boolean).slice(0, LIMITES.destaques),
    materiais: pares(d.materiais, LIMITES.materiais, 50, 120),
    specs: pares(d.specs, LIMITES.specs, 50, 120),
    diferenciais: blocos(d.diferenciais, LIMITES.diferenciais, 60, 300),
    extras: blocos(d.extras, LIMITES.extras, 60, 800),
    disponibilidade: DISPONIBILIDADES[d.disponibilidade] ? d.disponibilidade : '',
    prazo: linha(d.prazo, 80),
    medidas: limparMedidas(d.medidas),
    botoes: limparBotoes(d.botoes),
    og: conferir(d.og),
    fotos, pontos,
    leitura: idOk(d.leitura) ? d.leitura : '',          // última leitura da IA já trazida para o rascunho
    sugestoes: limparSugestoes(d.sugestoes)
  };
}

/** O que o cliente vê: só pontos publicados e completos, sem as anotações internas. */
export function versaoPublica({ leitura, sugestoes, ...c }) {
  return {
    ...c,
    materiais: c.materiais.filter((x) => x.nome && x.valor),
    specs: c.specs.filter((x) => x.nome && x.valor),
    pontos: c.pontos.filter((p) => p.situacao === 'publicado' && p.titulo).map(({ situacao, origem, ...p }) => ({ ...p, dados: p.dados.filter((d) => d.nome && d.valor) }))
  };
}
/** Junta conteúdo, produto e loja no formato que a página lê (no servidor e na prévia do painel). */
export function montarParaCliente(c, base, loja, { codigo, id, tamanhos = [] }) {
  const v = loja.visual || {}, parc = (loja.pedido && loja.pedido.parcelas) || {}, menor = tamanhos.length ? Math.min(...tamanhos.map((t) => t.preco)) : 0;
  return {
    ...c, codigo,
    produto: { id, nome: base.nome, categoria: base.categoria, preco: menor || base.preco, precoDe: base.precoDe, esgotado: base.esgotado, modelo: base.modelo, tamanhos, parcelas: loja.tipo === 'produtos' && parc.vezes > 1 ? parc : null },
    loja: { slug: loja.slug, nome: loja.nome, tipo: loja.tipo, whatsapp: c.botoes.whatsapp.numero || loja.whatsapp || '', logo: v.logo || '', cor: v.cor || '', destaque: v.destaque || '', fonte: v.fonte || 'moderno', marca: v.marca !== false }
  };
}
/** O que falta para publicar. `nivel` "erro" impede; "aviso" só orienta. */
export function conferirPublicacao(c, base, loja) {
  const r = [], por = (nivel, onde, texto_) => r.push({ nivel, onde, texto: texto_ });
  if (!base.nome) por('erro', 'info', 'Escreva o nome do produto.');
  if (!c.fotos.length) por('erro', 'fotos', 'Envie pelo menos uma foto.');
  const sug = c.pontos.filter((p) => p.situacao === 'sugestao').length, visiveis = c.pontos.filter((p) => p.situacao === 'publicado');
  if (sug) por('aviso', 'fotos', sug === 1 ? '1 sugestão da IA ainda não foi conferida. Ela não aparece para o cliente.' : sug + ' sugestões da IA ainda não foram conferidas. Elas não aparecem para o cliente.');
  if (visiveis.some((p) => !p.titulo)) por('erro', 'fotos', 'Há um ponto publicado sem título.');
  if (c.fotos.length && !visiveis.length) por('aviso', 'fotos', 'Nenhum ponto publicado: o cliente verá só as fotos.');
  const zap = c.botoes.whatsapp.numero || loja.whatsapp;
  if (c.botoes.comprar.acao === 'link' && !c.botoes.comprar.link) por('erro', 'botoes', 'O botão Comprar está sem o link de compra.');
  if (!zap && (c.botoes.consultar || c.botoes.comprar.acao === 'whatsapp')) por('aviso', 'botoes', 'Sem número de WhatsApp, os botões de contato não aparecem.');
  if (!base.categoria) por('aviso', 'info', 'Sem categoria: na loja, ele entra em “Geral”.');
  if (!(base.preco > 0)) por('aviso', 'info', 'Sem preço: o cliente verá “Consulte o preço”.');
  return r;
}

/** No cadastro da vitrine, 5 × 5 × 5 cm quer dizer "não informado". */
export const medidasInformadas = (d) => Boolean(d && LADOS.every((k) => d[k] > 0) && !LADOS.every((k) => d[k] === 5));
export const medidasCompletas = (m) => Boolean(m && LADOS.every((k) => m[k] > 0));
export const conteudoVazio = () => limparConteudo({}, () => '');
