/* POST /api/modelo-3d?loja=slug  { imagens:[base64 JPEG], metodo:'foto_unica'|'varias_fotos', produto, nome, qualidade } → { tarefa }
   POST /api/modelo-3d?loja=slug  { acao:'reescalar', url, dim, produto }  → { url, medidasCm }
   GET  /api/modelo-3d?loja=slug&tarefa=ID&produto=nome&largura=&profundidade=&altura=
        acompanha; quando pronto, ajusta a escala, guarda no armazenamento de arquivos (KV) e devolve { url }
   GET  /api/modelo-3d?loja=slug&uso=1       → uso do plano (3D por fotos e produtos)
   GET  /api/modelo-3d?loja=slug&geracoes=1  → histórico das gerações da loja
   GET  /api/modelo-3d?metodos=1             → métodos disponíveis no provedor ativo (público)
   A geração em si fica com um provedor externo (src/lib/provedores-3d): esta rota não sabe qual é.
   Autorização: conta da loja (token) ou código mestre.
   Limite: cada plano tem um número de criações por mês (no teste grátis, um total). O dono do
   MenuReal (código mestre) cria sem gastar a cota da loja. */
import { json, autorizar, ehMestre, lerSlug, escalarGlb, lerModelo, guardarModelo, erroComStatus } from '../lib/comum.mjs';
import { lerTarefa, salvarTarefa, tipoLoja, uso3d, contar3d, registrarGeracao, atualizarGeracao, listarGeracoes } from '../lib/banco.mjs';
import { METODOS, provedorAtivo, exigirConfigurado, montarTarefa, lerTarefaId, provedorPorId } from '../lib/provedores-3d/index.mjs';

const LIMITE_GLB = 24_000_000; // KV aceita até 25 MiB por arquivo

const pasta = (slug) => 'modelos/' + (slug ? slug + '/' : '');
const nomeArq = (s) => String(s || 'produto').replace(/[^\w-]/g, '').slice(0, 60) || 'produto';
function lerDim(d) {
  const r = { largura: Number(d && d.largura), profundidade: Number(d && d.profundidade), altura: Number(d && d.altura) };
  return r.largura > 0 && r.profundidade > 0 && r.altura > 0 && Math.max(r.largura, r.profundidade, r.altura) <= 1000 ? r : null;
}

export default async function modelo3d(req, env) {
  const u = new URL(req.url);
  if (req.method === 'GET' && u.searchParams.get('metodos')) {
    const p = provedorAtivo(env);
    return json({ provedor: p.nome, configurado: p.configurado(env), metodos: p.metodos.map((m) => ({ id: m, ...METODOS[m] })) });
  }
  const slug = lerSlug(req);
  await autorizar(req, env, slug);

  if (req.method === 'POST') {
    let corpo;
    try { corpo = await req.json(); } catch { return json({ erro: 'Requisição inválida.' }, 400); }

    // Ajustar o tamanho de um modelo existente (não gasta créditos)
    if (corpo && corpo.acao === 'reescalar') {
      const dim = lerDim(corpo.dim);
      if (!dim) return json({ erro: 'Medidas inválidas.' }, 400);
      let atual = null;
      try { atual = await lerModelo(env, corpo.url); } catch (e) { console.error('reescalar: falha ao ler', corpo.url, e); }
      if (!atual) return json({ erro: 'Modelo 3D não encontrado. Gere o 3D do produto primeiro.' }, 404);
      const { glb, medidasCm } = escalarGlb(atual, dim, { comida: (await tipoLoja(env, slug)) !== 'produtos' });
      const chave = pasta(slug) + nomeArq(corpo.produto) + '-' + Date.now().toString(36) + '.glb';
      return json({ url: await guardarModelo(env, chave, glb, { dim }), medidasCm });
    }

    const prov = provedorAtivo(env);
    exigirConfigurado(prov, env);
    const imagens = Array.isArray(corpo && corpo.imagens) ? corpo.imagens.filter((x) => typeof x === 'string' && x) : [];
    // sem método: comportamento antigo (1 a 4 fotos pelo endpoint de várias fotos)
    const metodo = METODOS[corpo.metodo] ? corpo.metodo : 'varias_fotos';
    const regra = corpo.metodo ? METODOS[metodo] : { min: 1, max: 4 };
    if (!prov.metodos.includes(metodo)) return json({ erro: 'O provedor ' + prov.nome + ' não oferece o método “' + METODOS[metodo].nome + '”.' }, 400);
    if (imagens.length < regra.min || imagens.length > regra.max) {
      return json({ erro: regra.min === regra.max ? 'Envie ' + regra.min + ' foto.' : 'Envie de ' + regra.min + ' a ' + regra.max + ' fotos.' }, 400);
    }
    if (imagens.some((x) => x.length > 4_000_000)) return json({ erro: 'Foto grande demais.' }, 413);
    const mestre = ehMestre(req, env);
    if (!mestre) {
      const u3 = await uso3d(env, slug);
      if (u3.usados >= u3.limite) {
        return json({ erro: u3.limite === 0 ? 'Seu plano não está ativo. Escolha um plano no Início do painel para criar 3D por fotos.'
          : u3.porMes ? 'Você já usou as ' + u3.limite + ' criações de 3D por fotos do plano ' + u3.nomePlano + ' neste mês. O limite renova no dia 1º. Você ainda pode enviar o arquivo 3D ou montar com forma + foto.'
          : 'Você já usou as ' + u3.limite + ' criações de 3D por fotos do teste grátis. Escolha um plano para criar mais. Você ainda pode enviar o arquivo 3D ou montar com forma + foto.', limite: true, uso: u3 }, 403);
      }
    }
    const idProv = await prov.criar(env, { metodo, imagens, qualidade: corpo.qualidade });
    const tarefa = montarTarefa(prov.id, metodo, idProv);
    if (!mestre) await contar3d(env, slug);   // conta só depois que o provedor aceitou o pedido
    try {
      await registrarGeracao(env, { id: tarefa, loja: slug, produto: corpo.produto, nome: corpo.nome, metodo, provedor: prov.id, fotos: imagens.length });
    } catch (e) { console.error('registrarGeracao', e); }
    return json({ tarefa, metodo });
  }

  if (req.method === 'GET' && u.searchParams.get('uso')) return json(await uso3d(env, slug));
  if (req.method === 'GET' && u.searchParams.get('geracoes')) return json({ geracoes: await listarGeracoes(env, slug) });

  if (req.method === 'GET') {
    const tarefa = u.searchParams.get('tarefa') || '';
    const t = lerTarefaId(tarefa);
    const dim = lerDim({ largura: u.searchParams.get('largura'), profundidade: u.searchParams.get('profundidade'), altura: u.searchParams.get('altura') });
    if (!t) return json({ erro: 'Tarefa inválida.' }, 400);
    if (!dim) return json({ erro: 'Medidas inválidas.' }, 400);

    const pronto = await lerTarefa(env, tarefa);
    if (pronto) return json({ status: 'SUCCEEDED', progresso: 100, ...pronto });

    const prov = provedorPorId(t.provedor);
    exigirConfigurado(prov, env);
    const st = await prov.consultar(env, t);
    const falhou = async (erro) => { try { await atualizarGeracao(env, tarefa, { status: 'FAILED', erro }); } catch { /* histórico é opcional */ } return json({ status: 'FAILED', erro }); };
    if (st.status === 'FAILED') return falhou(st.erro);
    if (st.status !== 'SUCCEEDED') return json({ status: st.status, progresso: st.progresso || 0 });

    const r = await fetch(st.urlGlb);
    if (!r.ok) return falhou('Não foi possível baixar o modelo gerado.');
    const { glb, medidasCm } = escalarGlb(new Uint8Array(await r.arrayBuffer()), dim, { comida: (await tipoLoja(env, slug)) !== 'produtos' });
    if (glb.length > LIMITE_GLB) return falhou('O modelo gerado ficou pesado demais (' + (glb.length / 1e6).toFixed(1) + ' MB).');

    const chave = pasta(slug) + nomeArq(u.searchParams.get('produto')) + '-' + Date.now().toString(36) + '.glb';
    const url = await guardarModelo(env, chave, glb, { tarefa, dim });
    const resultado = { url, miniatura: st.miniatura || '', medidasCm, tamanhoMb: +(glb.length / 1e6).toFixed(1), metodo: t.metodo };
    await salvarTarefa(env, tarefa, slug, resultado);
    try { await atualizarGeracao(env, tarefa, { status: 'SUCCEEDED', url }); } catch { /* histórico é opcional */ }
    return json({ status: 'SUCCEEDED', progresso: 100, ...resultado });
  }

  return json({ erro: 'Use POST ou GET.' }, 405);
}
