/* Regras do conteúdo, da IA e da câmera, sem subir o site. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { arquivoDaLoja, conferirPublicacao, limparConteudo, linkSeguro, medidasInformadas, novoId, versaoPublica } from '../public/assets/exp/conteudo.mjs';
import { acoes, corpo, desenhoMedidas, dividirDescricao, linkWhatsApp, pagina, paradas, parcelas, semFechar, tema, contraste } from '../public/assets/exp/modelo.mjs';
import { DEMOS, demonstracao } from '../public/assets/exp/demos.mjs';
import { caminho, deCasa, enquadrar, naFoto, naTela, noPonto } from '../public/assets/exp/camera.mjs';
import { conferirLeitura, semInvencao } from '../src/experiencias/ia.mjs';
import { resumir } from '../src/experiencias/banco.mjs';
import { lerCabecalho, semMetadados } from '../src/experiencias/fotos.mjs';
import { jpeg } from './apoio/servidor.mjs';
import { leituraDeExemplo } from './apoio/ia-falsa.mjs';

const U = 'api/arquivo/imagens/loja-a/produto-x-1.webp';
const foto = (id = 'foto1', extra = {}) => ({ id, g: U, m: U, p: U, l: 1600, a: 1200, cor: '#e9e5dd', ...extra });
const limpar = (d) => limparConteudo(d, (u) => arquivoDaLoja(u, 'loja-a'));

test('só entram arquivos da pasta da própria loja', () => {
  assert.equal(arquivoDaLoja(U, 'loja-a'), U);
  for (const ruim of ['api/arquivo/imagens/loja-b/produto-x.webp', 'https://site.com/x.webp', 'api/arquivo/imagens/loja-a/../loja-b/produto-x.webp', 'api/arquivo/imagens/loja-a/logo-1.webp', 'javascript:alert(1)', "api/arquivo/imagens/loja-a/produto-x.webp')"]) assert.equal(arquivoDaLoja(ruim, 'loja-a'), '');
  assert.equal(limpar({ fotos: [foto('foto1', { g: 'https://x.com/a.webp' })] }).fotos.length, 0);
});
test('ponto precisa de foto existente e de posição dentro dela', () => {
  const c = limpar({ fotos: [foto()], pontos: [{ foto: 'foto1', x: 0.5, y: 0.5, titulo: 'Ok' }, { foto: 'outra', x: 0.5, y: 0.5 }, { foto: 'foto1', x: 1.2, y: 0.5 }, { foto: 'foto1', x: 'a', y: 0 }, null] });
  assert.equal(c.pontos.length, 1);
  assert.equal(c.pontos[0].situacao, 'publicado'); assert.match(c.pontos[0].id, /^[a-z0-9]{8}$/);
});
test('limites, ids repetidos, cores e textos', () => {
  const c = limpar({ fotos: Array.from({ length: 20 }, (_, i) => foto('foto' + i)), pontos: Array.from({ length: 60 }, (_, i) => ({ id: 'igual1', foto: 'foto0', x: 0.1, y: 0.1, titulo: 'a' + i })), descricao: 'a\u0000b' + 'x'.repeat(3000), specs: [{ nome: ' Cor \n', valor: 'Azul' }, {}], destaques: ['', ' ok '] });
  assert.equal(c.fotos.length, 12); assert.equal(c.pontos.length, 24);
  assert.equal(new Set(c.pontos.map((p) => p.id)).size, 24);
  assert.equal(c.descricao.length, 1500); assert.ok(!c.descricao.includes('\u0000'));
  assert.deepEqual(c.specs, [{ nome: 'Cor', valor: 'Azul' }]); assert.deepEqual(c.destaques, ['ok']);
  assert.equal(limpar({ fotos: [foto('foto1', { cor: 'red;}</style>' })] }).fotos[0].cor, '#EDEDEF');
  assert.equal(limpar({ fotos: [foto('foto1', { borrado: 'data:image/svg+xml;base64,AAAA' })] }).fotos[0].borrado, '');
});
test('os pontos seguem a ordem das fotos', () => {
  const c = limpar({ fotos: [foto('um22'), foto('dois')], pontos: [{ foto: 'dois', x: 0, y: 0, titulo: 'b' }, { foto: 'um22', x: 0, y: 0, titulo: 'a' }] });
  assert.deepEqual(c.pontos.map((p) => p.titulo), ['a', 'b']);
});
test('a versão pública não leva sugestões, pontos ocultos nem campos vazios', () => {
  const p = (titulo, situacao) => ({ foto: 'foto1', x: 0.5, y: 0.5, titulo, situacao, origem: 'ia' });
  const v = versaoPublica(limpar({ fotos: [foto()], pontos: [p('Um', 'publicado'), p('Dois', 'sugestao'), p('Três', 'oculto'), p('', 'publicado')], specs: [{ nome: 'Peso', valor: '' }, { nome: 'Cor', valor: 'Azul' }], sugestoes: { descricao: 'segredo da ia' }, leitura: 'abcd1234' }));
  assert.deepEqual(v.pontos.map((x) => x.titulo), ['Um']);
  assert.ok(!('situacao' in v.pontos[0]) && !('origem' in v.pontos[0]) && !('sugestoes' in v) && !('leitura' in v));
  assert.deepEqual(v.specs, [{ nome: 'Cor', valor: 'Azul' }]);
  assert.ok(!JSON.stringify(v).includes('segredo'));
});
test('link de compra só https', () => {
  assert.equal(linkSeguro('loja.com/x'), 'https://loja.com/x'); assert.equal(linkSeguro('https://a.com.br/p?a=1'), 'https://a.com.br/p?a=1');
  for (const r of ['javascript:alert(1)', 'http://a.com', 'https://u:p@a.com', 'data:text/html,x', 'https://localhost', '']) assert.equal(linkSeguro(r), '', r);
});
test('o que impede e o que só avisa na publicação', () => {
  const n = (c, b = { nome: 'X', preco: 10 }, l = { whatsapp: '5511999990000' }) => conferirPublicacao(limpar(c), b, l);
  assert.ok(n({}).some((x) => x.nivel === 'erro' && x.onde === 'fotos'));
  assert.ok(n({ fotos: [foto()] }, { nome: '', preco: 1 }).some((x) => x.nivel === 'erro' && x.onde === 'info'));
  const ok = n({ fotos: [foto()], pontos: [{ foto: 'foto1', x: 0.5, y: 0.5, titulo: 'A' }] });
  assert.equal(ok.filter((x) => x.nivel === 'erro').length, 0);
  assert.ok(n({ fotos: [foto()], botoes: { comprar: { acao: 'link', link: 'http://x.com' } } }).some((x) => x.onde === 'botoes' && x.nivel === 'erro'));
});
test('5 × 5 × 5 quer dizer medida não informada', () => {
  assert.equal(medidasInformadas({ largura: 5, profundidade: 5, altura: 5 }), false);
  assert.equal(medidasInformadas({ largura: 5, profundidade: 5, altura: 6 }), true);
  assert.equal(novoId().length, 8);
});

// --- IA ---------------------------------------------------------------------
const VISTA = { vistas: [[1000, 800]], ids: ['foto1'], info: { specs: [], materiais: [], medidas: {} } };
test('a leitura da IA vira pontos no lugar certo, como sugestão', () => {
  const r = conferirLeitura(leituraDeExemplo(), VISTA);
  assert.deepEqual(r.pontos.map((p) => p.titulo), ['Encosto ripado', 'Assento', 'Pés inclinados']);      // da esquerda para a direita
  assert.ok(r.pontos.every((p) => p.situacao === 'sugestao' && p.origem === 'ia' && p.foto === 'foto1'));
  assert.deepEqual([r.pontos[0].x, r.pontos[0].y, r.pontos[0].area], [0.2, 0.225, [0.2, 0.2]]);
});
test('a IA não consegue inventar medida, peso, norma nem garantia', () => {
  const r = conferirLeitura(leituraDeExemplo(), VISTA);
  assert.equal(r.sugestoes.descricao, 'Cadeira com encosto ripado e pés inclinados.');
  assert.deepEqual(r.sugestoes.destaques, ['Encosto ripado', 'Pés inclinados']);
  assert.deepEqual(r.sugestoes.specs, [{ nome: 'Cor', valor: 'Natural' }]);
  assert.deepEqual(r.sugestoes.preencher.map((x) => x.nome), ['Altura do assento', 'Tipo de madeira', 'Peso suportado']);
  assert.equal(semInvencao('Motor de 1200 W. Tampa com trava.', ''), 'Tampa com trava.');
  assert.equal(semInvencao('Motor de 1200 W. Tampa com trava.', 'Potência 1200W'), 'Motor de 1200 W. Tampa com trava.');
  assert.equal(semInvencao('Certificado pelo Inmetro. Alça lateral.', ''), 'Alça lateral.');
  assert.equal(semInvencao('Tem 3 portas e 2 gavetas.', ''), 'Tem 3 portas e 2 gavetas.');
  assert.equal(semInvencao('Custa R$ 1.200,00. Cor preta.', ''), 'Cor preta.');
});
test('número escrito no produto vale', () => {
  const l = leituraDeExemplo(); l.pontos[0].texto = 'Frasco de 500 ml.'; l.pontos[0].texto_lido_na_foto = 'Suco 500ML';
  assert.equal(conferirLeitura(l, VISTA).pontos.find((p) => p.titulo === 'Encosto ripado').texto, 'Frasco de 500 ml.');
});
test('pontos ruins da IA não entram', () => {
  const l = leituraDeExemplo(), base = l.pontos[0];
  l.pontos = [base, { ...base, titulo: 'Repetido em cima' }, { ...base, foto: 9, titulo: 'Foto que não existe' }, { ...base, titulo: 'Incerto', certeza: 'baixa', x1: 700, x2: 800, alvo_x: 750 }, { ...base, titulo: 'Sem número', x1: 'a' },
    { ...base, titulo: 'Marcador fora da caixa', x1: 700, x2: 800, y1: 600, y2: 700, alvo_x: 20, alvo_y: 20 }];
  const r = conferirLeitura(l, VISTA);
  assert.deepEqual(r.pontos.map((p) => p.titulo), ['Encosto ripado', 'Marcador fora da caixa']);
  assert.deepEqual([r.pontos[1].x, r.pontos[1].y], [0.75, 0.8125]);
  assert.equal(conferirLeitura(leituraDeExemplo(), { ...VISTA, existentes: [{ foto: 'foto1', x: 0.2, y: 0.225, titulo: 'Já tinha' }] }).pontos.length, 2);
  assert.throws(() => conferirLeitura({ pontos: 'x' }, VISTA)); assert.throws(() => conferirLeitura({ ...leituraDeExemplo(), pontos: [], descricao: '' }, VISTA));
});
test('fotos de produtos diferentes geram aviso', () => {
  assert.match(conferirLeitura(leituraDeExemplo({ mesmo_produto: false }), { ...VISTA, vistas: [[1000, 800], [1000, 800]], ids: ['foto1', 'foto2'] }).sugestoes.avisos[0], /produtos diferentes/);
});

// --- página -----------------------------------------------------------------
const loja = { slug: 'loja-a', nome: 'Loja <A>', tipo: 'produtos', whatsapp: '5511999990000', logo: '', cor: '', destaque: '', fonte: 'moderno', marca: true };
const dados = (c = {}, produto = {}) => ({ ...versaoPublica(limpar({ fotos: [foto()], botoes: { comprar: { acao: 'pedido' } }, ...c })), codigo: 'x-ab12', produto: { id: 'p1', nome: 'Mesa "<b>"', categoria: '', preco: 100, precoDe: 0, esgotado: false, modelo: '', parcelas: null, tamanhos: [], ...produto }, loja });
test('nada que a loja escreve vira código na página', () => {
  const mau = '</script><img src=x onerror=alert(1)>';
  const h = pagina(dados({ descricao: mau, pontos: [{ foto: 'foto1', x: 0.5, y: 0.5, titulo: mau, texto: mau, dados: [{ nome: mau, valor: mau }] }], specs: [{ nome: mau, valor: mau }], extras: [{ titulo: mau, texto: mau }], destaques: [mau] }, { nome: mau }), { origem: 'https://m.com', caminho: '/p/x-ab12' });
  assert.ok(!/<img src=x/i.test(h)); assert.ok(!/<\/script><img/i.test(h));
  assert.equal((h.match(/<script/g) || []).length, 3);                        // json-ld, dados e módulo
  assert.ok(!semFechar({ a: '</script>' }).includes('</'));
});
test('os botões só aparecem quando funcionam', () => {
  const link = 'https://m.com/p/x';
  assert.equal(acoes(dados(), link).comprar, '/loja-a?p=p1&comprar=1');
  assert.equal(acoes(dados({}, { esgotado: true }), link).comprar, '');
  assert.equal(acoes(dados({ botoes: { comprar: { acao: 'nenhum' } } }), link).comprar, '');
  assert.equal(acoes(dados({ botoes: { comprar: { acao: 'link', link: 'https://loja.com/a' } } }), link).comprar, 'https://loja.com/a');
  assert.match(decodeURIComponent(acoes(dados({ botoes: { comprar: { acao: 'whatsapp' } } }), link).comprar), /wa\.me\/5511999990000\?text=Olá! Quero comprar Mesa/);
  const sem = { ...dados(), loja: { ...loja, whatsapp: '' } }, a = acoes(sem, link);
  assert.deepEqual([a.comprar, a.whatsapp, a.consultar], ['', '', false]);
  assert.ok(!/class="acoes"|data-consultar|WhatsApp/.test(corpo(sem, { link })));
  assert.match(decodeURIComponent(acoes(dados({ botoes: { whatsapp: { numero: '21988887777', mensagem: 'Oi, {produto} {preco} {link}' } } }), link).whatsapp), /Oi, Mesa "<b>" R\$ 100,00 https:\/\/m\.com\/p\/x/);
  assert.equal(linkWhatsApp('123', 'x'), ''); assert.match(linkWhatsApp('11999990000', 'x'), /wa\.me\/5511999990000/);
});
test('3D só aparece com arquivo 3D', () => {
  assert.ok(!/data-ver="3d"|class="tresd"/.test(corpo(dados(), { link: '' })));
  assert.match(corpo(dados({}, { modelo: 'api/arquivo/modelos/loja-a/x.glb' }), { link: '' }), /data-ver="3d"/);
});
test('preço, parcelas, descrição e medidas', () => {
  assert.match(corpo(dados({}, { preco: 0 }), { link: '' }), /Consulte o preço/);
  assert.equal(parcelas({ preco: 100, parcelas: { vezes: 10, semJuros: true, minimo: 30 } }).replace(/\u00a0/g, ' '), 'ou 3x de R$ 33,34 sem juros');
  assert.equal(parcelas({ preco: 20, parcelas: { vezes: 10, minimo: 30 } }), '');
  assert.deepEqual(dividirDescricao('Curta.\n\nResto do texto.'), ['Curta.', 'Resto do texto.']);
  const [ini, resto] = dividirDescricao('Frase um bem comprida para passar do limite. '.repeat(6).trim()); assert.ok(ini.length <= 200 && ini.endsWith('.') && resto.startsWith('Frase'));
  assert.match(desenhoMedidas({ largura: 210, profundidade: 85, altura: 80 }), /210 cm[\s\S]*pessoa de 1,70 m/i);
  assert.equal(desenhoMedidas({ largura: 210, profundidade: 0, altura: 0 }), '');
  assert.ok(!/NaN|undefined|Infinity/.test(desenhoMedidas({ largura: 0.4, profundidade: 0, altura: 200 }) + desenhoMedidas({ largura: 0, profundidade: 3, altura: 3 })));
  assert.ok(resumir('Uma frase. Outra frase bem maior que passa do limite pedido aqui.', 40).length <= 40);
});
test('o texto sempre lê bem sobre a cor da foto', () => {
  for (const cor of ['#FFFFFF', '#E9E5DD', '#D97757', '#7F7F7F', '#2B6CB0', '#18191B', '#000000', '#FFE600', '#6B1E2E']) for (const lisa of [true, false]) {
    const t = tema({ fotos: [{ cor, lisa }], loja }).vars;
    assert.ok(contraste(t['--tinta'], t['--folha']) >= 7, cor + ' texto'); assert.ok(contraste(t['--tinta-2'], t['--folha']) >= 4.5, cor + ' texto secundário ' + contraste(t['--tinta-2'], t['--folha'])); assert.ok(contraste(t['--sobre-acao'], t['--acao']) >= 4.5, cor + ' botão'); assert.ok(contraste(t['--sobre-fita'], t['--fita-2']) >= 4.5, cor + ' régua');
  }
});
test('as demonstrações estão completas e marcadas como demonstração', () => {
  for (const c of Object.keys(DEMOS)) {
    const d = demonstracao(c, limparConteudo, versaoPublica), h = corpo(d, { link: 'https://m.com/p/' + c });
    assert.equal(d.pontos.length, DEMOS[c].conteudo.pontos.length, c); assert.equal(paradas(d).length, d.fotos.length + d.pontos.length);
    assert.match(h, /Demonstração/); assert.match(h, /são de demonstração/); assert.ok(!/data-ev="comprar"|wa\.me/.test(h));
  }
});

// --- câmera -----------------------------------------------------------------
test('a câmera chega exatamente no ponto e volta para o lugar', () => {
  const f = { l: 1800, a: 1500, lisa: true, sujeito: [0.1, 0.2, 0.8, 0.6] }, u = { x: 16, y: 64, w: 358, h: 400 }, casa = deCasa(f, u), p = noPonto(f, { x: 0.3, y: 0.5, area: [0.15, 0.12] }, u, 3);
  assert.ok(p.s > casa.s * 1.2); assert.ok(Math.abs(naTela(p, f, u, 0.3, 0.5)[0] - (16 + 179)) < 0.01);
  const c = caminho(casa, p, f, u); for (const [t, q] of [[0, casa], [1, p]]) { const r = c.em(t); for (const k of ['x', 'y', 's']) assert.ok(Math.abs(r[k] - q[k]) < 1e-6 * Math.max(1, q[k]), t + k); }
  const [x, y] = naFoto(p, f, u, ...naTela(p, f, u, 0.42, 0.17)); assert.ok(Math.abs(x - 0.42) < 1e-9 && Math.abs(y - 0.17) < 1e-9);
});
test('foto sem fundo liso nunca descobre a borda quando cobre a área', () => {
  const f = { l: 1600, a: 1000, lisa: false, sujeito: null }, u = { x: 0, y: 0, w: 390, h: 480 };
  for (const [x, y] of [[0, 0], [1, 1], [0.5, 0], [1, 0.2]]) { const c = noPonto(f, { x, y, area: [0.05, 0.05] }, u, 2), [ex, ey] = naTela(c, f, u, 0, 0), [dx, dy] = naTela(c, f, u, 1, 1); assert.ok(ex <= 0.01 && ey <= 0.01 && dx >= 389.99 && dy >= 479.99); }
});

/** Celular na capa, celular explorando, computador na capa e computador com a coluna aberta. */
const TELAS = [{ x: 12, y: 64, w: 366, h: 366, v: { x: 0, y: 0, w: 390, h: 508 } }, { x: 12, y: 190, w: 366, h: 180, v: { x: 0, y: 126, w: 390, h: 260 } }, { x: 558, y: 82, w: 762, h: 586, v: { x: 0, y: 0, w: 1360, h: 708 } }, { x: 24, y: 82, w: 836, h: 586, v: { x: 0, y: 0, w: 884, h: 708 } }];
const cantos = (c, f, u) => [...naTela(c, f, u, 0, 0), ...naTela(c, f, u, 1, 1)];
test('foto comum de qualquer formato: de perto cobre o palco; inteira, não corta nenhum ponto', () => {
  for (const [l, a] of [[1600, 1000], [900, 1600], [1200, 1200], [1080, 2340], [2400, 700]]) for (const u of TELAS) {
    const pontos = [{ x: 0.02, y: 0.03 }, { x: 0.97, y: 0.5 }, { x: 0.5, y: 0.98, area: [0.08, 0.05] }], f = { l, a, lisa: false, sujeito: null }, v = u.v; f.casa = enquadrar(f, pontos);
    const [ex, ey, dx, dy] = cantos(deCasa(f, u), f, u), perto = 0.01, onde = `${l}x${a} em ${v.w}x${v.h}`;
    assert.ok((ex <= v.x + perto && dx >= v.x + v.w - perto) || (ex >= v.x - perto && dx <= v.x + v.w + perto), 'corte de um lado só: ' + onde);
    assert.ok((ey <= v.y + perto && dy >= v.y + v.h - perto) || (ey >= v.y - perto && dy <= v.y + v.h + perto), 'corte em cima ou embaixo: ' + onde);
    for (const p of pontos) {
      const [x, y] = naTela(deCasa(f, u), f, u, p.x, p.y); assert.ok(x >= v.x && x <= v.x + v.w && y >= v.y && y <= v.y + v.h, 'ponto fora da vista inteira: ' + onde);
      const c = cantos(noPonto(f, p, u, 2), f, u); assert.ok(c[0] <= v.x + perto && c[1] <= v.y + perto && c[2] >= v.x + v.w - perto && c[3] >= v.y + v.h - perto, 'fundo à mostra de perto: ' + onde);
    }
  }
});
test('produto cortado pela borda da foto fica preso nela; faixa comprida fica no meio', () => {
  const cortada = { l: 1600, a: 1600, lisa: true, sujeito: [0.06, 0.25, 0.94, 0.75] }, faixa = { l: 1536, a: 340, lisa: true, sujeito: [0.068, 0.028, 0.914, 0.972] };
  for (const u of TELAS) {
    const v = u.v, [, , dx, dy] = cantos(deCasa(cortada, u), cortada, u); assert.ok(dx >= v.x + v.w - 0.01 && dy >= v.y + v.h - 0.01, 'a borda cortada apareceu');
    const [, ey, , fy] = cantos(deCasa(faixa, u), faixa, u), meio = (ey + fy) / 2; assert.ok(Math.abs(meio - (u.y + u.h / 2)) < u.h * 0.06, 'a faixa saiu do meio');
  }
});

// --- arquivos ---------------------------------------------------------------
test('foto: tipo pelos bytes e sem a localização do celular', () => {
  assert.deepEqual(lerCabecalho(jpeg(800, 600)), { tipo: 'image/jpeg', largura: 800, altura: 600 });
  assert.equal(lerCabecalho(new TextEncoder().encode('<svg onload=alert(1)>'.padEnd(64))), null);
  const b = jpeg(800, 600, { exif: true }), limpa = semMetadados(b);
  assert.ok(Buffer.from(b).includes('GPS-LATITUDE')); assert.ok(!Buffer.from(limpa).includes('GPS-LATITUDE')); assert.equal(lerCabecalho(limpa).largura, 800);
});

// --- chave da IA ------------------------------------------------------------
test('chave da Anthropic: workspace que falta é explicado; workspace errado não derruba a IA', async () => {
  const { iniciarIAFalsa } = await import('./apoio/ia-falsa.mjs'), { perguntar } = await import('../src/ia/index.mjs'), { COMO_RESOLVER, DE_CONFIGURACAO } = await import('../src/ia/erros.mjs'), ia = await iniciarIAFalsa();
  try {
    const env = { ANTHROPIC_API_KEY: 'x', IA_URL_ANTHROPIC: ia.url }, pedir = (mais) => perguntar({ ...env, ...mais }, { imagens: [], esquema: { type: 'object', properties: { forma: {} } }, montar: () => ({ sistema: '', texto: 'oi' }), conferir: (x) => x });
    ia.estado.modo = 'chave_sem_workspace';
    await assert.rejects(pedir({}), (e) => e.codigo === 'sem_workspace' && DE_CONFIGURACAO.includes(e.codigo) && /Scope/.test(COMO_RESOLVER[e.codigo]));
    assert.equal((await pedir({ ANTHROPIC_WORKSPACE_ID: 'wrkspc_1' })).resultado.forma, 'circulo');
    ia.estado.modo = 'workspace_errado'; ia.estado.pedidos.length = 0;
    assert.equal((await pedir({ ANTHROPIC_WORKSPACE_ID: 'wrkspc_antigo' })).resultado.forma, 'circulo'); assert.equal(ia.estado.pedidos.length, 2);
  } finally { await ia.parar(); }
});
