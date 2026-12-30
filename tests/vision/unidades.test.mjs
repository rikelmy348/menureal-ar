import test from 'node:test';
import assert from 'node:assert/strict';
import { conferirFoto, lerCabecalho, semMetadados } from '../../src/vision/imagens.mjs';
import { conferirAnalise, conferirEscolha, lerCaixa, montarEsquema } from '../../src/vision/ia/esquema.mjs';
import { modeloDe, provedoresAtivos, tamanhoVisto } from '../../src/vision/ia/index.mjs';
import anthropic from '../../src/vision/ia/anthropic.mjs';
import openai from '../../src/vision/ia/openai.mjs';
import { situacao } from '../../src/vision/planos.mjs';
import { ErroVision, responderDevagar } from '../../src/vision/http.mjs';
import { MODULOS, contarPendencias } from '../../public/vision/estatico/js/catalogo.mjs';
import { analiseDeExemplo } from './ia-falsa.mjs';
import { jpeg } from './fotos.mjs';

test('resposta demorada mantém a conexão viva e termina em JSON, com ou sem falha', async () => {
  const depois = (ms, f) => new Promise((ok, nao) => setTimeout(() => { try { ok(f()); } catch (e) { nao(e); } }, ms));
  const certo = await responderDevagar(depois(60, () => ({ analise: { id: 'an_1' } })), 10).text();
  assert.ok(/^ {3,}\{/.test(certo), 'manda espaços enquanto trabalha');
  assert.deepEqual(JSON.parse(certo), { analise: { id: 'an_1' } });
  const falha = JSON.parse(await responderDevagar(depois(5, () => { throw new ErroVision(404, 'nao_encontrada', 'Análise não encontrada.'); }), 10).text());
  assert.deepEqual(falha, { erro: 'Análise não encontrada.', codigo: 'nao_encontrada', status: 404 });
  const calar = console.error; console.error = () => { /* esperado */ };
  const interno = JSON.parse(await responderDevagar(depois(5, () => { throw new Error('SELECT * FROM segredo'); }), 10).text());
  console.error = calar;
  assert.equal(interno.status, 500); assert.ok(!JSON.stringify(interno).includes('segredo'), 'não vaza detalhe interno');
});
test('lê tipo e tamanho de JPEG, PNG e WebP pelos bytes', () => {
  assert.deepEqual(lerCabecalho(jpeg(1600, 1200)), { tipo: 'image/jpeg', largura: 1600, altura: 1200 });
  const png = new Uint8Array(40); png.set([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]); new DataView(png.buffer).setUint32(16, 640); new DataView(png.buffer).setUint32(20, 480);
  assert.deepEqual(lerCabecalho(png), { tipo: 'image/png', largura: 640, altura: 480 });
  const webp = new Uint8Array(40); webp.set(Buffer.from('RIFF')); webp.set(Buffer.from('WEBPVP8X'), 8); webp.set([0x3F, 0x02, 0], 24); webp.set([0xDF, 0x01, 0], 27);
  assert.deepEqual(lerCabecalho(webp), { tipo: 'image/webp', largura: 576, altura: 480 });
  assert.equal(lerCabecalho(new Uint8Array(Buffer.from('<html>isto não é uma foto, é uma página</html>'))), null);
});
test('recusa foto pequena, enorme ou que não é foto', () => {
  assert.throws(() => conferirFoto(jpeg(150, 900)), /pequena demais/);
  assert.throws(() => conferirFoto(jpeg(5000, 900)), /4096/);
  assert.throws(() => conferirFoto(new Uint8Array(Buffer.from('x'.repeat(500)))), /não é uma foto/);
});
test('tira a localização do JPEG e mantém a imagem', () => {
  const com = jpeg(800, 600, { exif: true }), sem = semMetadados(com);
  assert.ok(Buffer.from(com).includes('GPS'));
  assert.ok(!Buffer.from(sem).includes('GPS'));
  assert.deepEqual(lerCabecalho(sem), lerCabecalho(com));
  assert.deepEqual(sem.slice(-150), com.slice(-150));
});

test('tamanho visto pelo modelo bate com os exemplos da documentação', () => {
  const padrao = { lado: 1568, blocos: 1568, bloco: 28 };
  assert.deepEqual(tamanhoVisto(1075, 1520, padrao), [924, 1307]);
  assert.deepEqual(tamanhoVisto(1920, 1080, padrao), [1456, 819]);
  assert.deepEqual(tamanhoVisto(1600, 1600, anthropic.limitesDaFoto('claude-sonnet-5-6')), [1600, 1600]);
  assert.equal(anthropic.limitesDaFoto('claude-haiku-4-5-20251001').lado, 1568);
  assert.equal(anthropic.limitesDaFoto('claude-sonnet-5').lado, 2576);
  assert.deepEqual(tamanhoVisto(1600, 1600, openai.limitesDaFoto()), [1600, 1600]);
});
test('escolhe provedor e modelo pelas variáveis', () => {
  assert.deepEqual(provedoresAtivos({}).length, 0);
  assert.deepEqual(provedoresAtivos({ OPENAI_API_KEY: 'a', ANTHROPIC_API_KEY: 'b' }).map((p) => p.id), ['openai', 'anthropic']);
  assert.deepEqual(provedoresAtivos({ OPENAI_API_KEY: 'a', ANTHROPIC_API_KEY: 'b', VISION_PROVEDOR: 'Anthropic' }).map((p) => p.id), ['anthropic', 'openai']);
  assert.equal(modeloDe({ VISION_MODELO: 'claude-opus-5-6' }, anthropic), 'claude-opus-5-6');
  assert.equal(modeloDe({ VISION_MODELO: 'claude-opus-5-6' }, openai), openai.modeloPadrao);
});

test('caixas viram frações da foto; zeros e traços viram "sem lugar"', () => {
  assert.deepEqual(lerCaixa({ x1: 160, y1: 120, x2: 800, y2: 600 }, [1600, 1200]), [0.1, 0.1, 0.4, 0.4]);
  assert.deepEqual(lerCaixa({ x1: 800, y1: 600, x2: 160, y2: 120 }, [1600, 1200]), [0.1, 0.1, 0.4, 0.4]);
  assert.deepEqual(lerCaixa({ x1: -50, y1: 0, x2: 9000, y2: 600 }, [1600, 1200]), [0, 0, 1, 0.5]);
  assert.equal(lerCaixa({ x1: 0, y1: 0, x2: 0, y2: 0 }, [1600, 1200]), null);
  assert.equal(lerCaixa({ x1: 'a' }, [1600, 1200]), null);
});
test('o esquema segue as regras dos dois provedores', () => {
  const visitar = (s) => {
    if (s.type === 'object') { assert.equal(s.additionalProperties, false); assert.deepEqual(s.required, Object.keys(s.properties)); Object.values(s.properties).forEach(visitar); }
    if (s.type === 'array') visitar(s.items);
    for (const k of ['minimum', 'maximum', 'maxItems', 'minItems', 'oneOf', 'anyOf', 'maxLength', 'nullable']) assert.ok(!(k in s), k);
  };
  for (const m of Object.keys(MODULOS)) { visitar(montarEsquema(m)); visitar(montarEsquema(m, { comparacao: true })); }
});
test('conferência: problema aparente sempre pede confirmação, mesmo com confiança alta', () => {
  const r = conferirAnalise(analiseDeExemplo(), { modulo: 'stock', vista: [1600, 1200] });
  const vazio = r.observacoes.find((o) => o.tipo === 'espaco_vazio');
  assert.equal(vazio.confianca, 'alta');
  assert.equal(vazio.confirmar, true);
  assert.equal(r.observacoes[0].id, 'o1');
  assert.equal(r.observacoes[0].tipo, 'espaco_vazio', 'prioridade alta vem primeiro');
  assert.equal(r.observacoes.find((o) => o.tipo === 'exposicao').caixa, null);
  assert.equal(contarPendencias(r), 3);      // vão, material estimado e pergunta
});
test('conferência: limpa exageros, valores estranhos e maiúsculas trocadas', () => {
  const a = analiseDeExemplo();
  a.elementos = Array.from({ length: 60 }, (_, i) => ({ nome: 'Item ' + i + '\u0007'.repeat(3) + 'x'.repeat(300), detalhe: '', quantidade: -4, confianca: 'ALTA', caixa: null }));
  a.observacoes[1].tipo = 'Espaco_Vazio';
  a.prateleira.ocupacao = 'inventada';
  const r = conferirAnalise(a, { modulo: 'stock', vista: [1600, 1200] });
  assert.equal(r.elementos.length, 20);
  assert.ok(r.elementos[0].nome.length <= 80 && !/[\u0000-\u001f]/.test(r.elementos[0].nome));
  assert.equal(r.elementos[0].quantidade, 0);
  assert.equal(r.elementos[0].confianca, 'alta');
  assert.ok(r.observacoes.some((o) => o.tipo === 'espaco_vazio'));
  assert.equal(r.bloco.campos[0].valor, 'nao_avaliavel');
});
test('conferência: resposta vazia ou sem formato é recusada', () => {
  assert.throws(() => conferirAnalise({}, { modulo: 'stock', vista: [1, 1] }), (e) => e.codigo === 'resposta_invalida');
  assert.throws(() => conferirAnalise({ foto: { analisavel: true }, resumo: 'x' }, { modulo: 'stock', vista: [1, 1] }), (e) => e.codigo === 'resposta_invalida');
  assert.throws(() => conferirEscolha({ modulo: 'medico' }), (e) => e.codigo === 'resposta_invalida');
  assert.equal(conferirAnalise({ foto: { analisavel: false, qualidade: 'ruim', problemas: ['escura'], dica: 'Acenda a luz.' } }, { modulo: 'space', vista: [1, 1] }).foto.dica, 'Acenda a luz.');
});
test('situação do plano', () => {
  const amanha = new Date(Date.now() + 864e5).toISOString(), ontem = new Date(Date.now() - 864e5).toISOString();
  assert.equal(situacao({ plano: 'avaliacao', plano_ate: '' }), 'avaliacao');
  assert.equal(situacao({ plano: 'inicial', plano_ate: amanha }), 'ativo');
  assert.equal(situacao({ plano: 'inicial', plano_ate: ontem }), 'vencido');
  assert.equal(situacao({ plano: 'inicial', plano_ate: amanha, suspensa: 1 }), 'suspenso');
});
test('conferência: a hipótese não repete o "pode ser" que a tela já escreve', () => {
  const a = analiseDeExemplo();
  a.observacoes[1].significado = 'Pode ser umidade constante.';
  assert.equal(conferirAnalise(a, { modulo: 'stock', vista: [1600, 1200] }).observacoes[0].significado, 'Umidade constante.');
});
