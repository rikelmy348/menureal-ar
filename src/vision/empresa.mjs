/* =========================================================================
   Menu Real Vision: empresa (dados, uso, pedidos de plano, exportar, apagar)
   ========================================================================= */
import { lerConfig, gravarConfig } from '../lib/banco.mjs';
import { ErroVision, agora, lerJson, novoId, responder, texto } from './http.mjs';
import { exigir, exigirLogin } from './sessao.mjs';
import { exigirSenha } from './contas.mjs';
import { ORDEM, historicoDeUso, lerPlanos, usoDaEmpresa } from './planos.mjs';
import { limparSegmento } from './setores.mjs';
import { apagarTodas } from './imagens.mjs';
import { provedorDePagamento } from './pagamentos/index.mjs';
import { lerResultado } from './analises.mjs';

export const SUPORTE_PADRAO = '5528999525125';
export async function telefoneDoSuporte(env) { return (await lerConfig(env, 'suporte')) || SUPORTE_PADRAO; }

export async function criarEmpresa(req, env, { sessao }) {
  exigirLogin(sessao);
  const d = await lerJson(req);
  const nome = texto(d.nome, 80);
  if (nome.length < 2) throw new ErroVision(400, 'empresa_invalida', 'Escreva o nome da empresa.', { campo: 'empresa' });
  const tem = await env.DB.prepare("SELECT count(*) AS n FROM vision_membros WHERE usuario_id = ? AND papel = 'dono'").bind(sessao.usuario.id).first();
  if (tem.n >= 3) throw new ErroVision(409, 'muitas_empresas', 'Cada pessoa pode criar até 3 empresas. Fale com o suporte se precisar de mais.');
  const id = novoId('em');
  await env.DB.batch([
    env.DB.prepare('INSERT INTO vision_empresas (id, nome, segmento) VALUES (?, ?, ?)').bind(id, nome, limparSegmento(d.segmento)),
    env.DB.prepare("INSERT INTO vision_membros (empresa_id, usuario_id, papel) VALUES (?, ?, 'dono')").bind(id, sessao.usuario.id),
    env.DB.prepare('UPDATE vision_sessoes SET empresa_id = ? WHERE id = ?').bind(id, sessao.id)
  ]);
  return responder({ ok: true, id }, 201);
}

export async function editarEmpresa(req, env, { sessao }) {
  exigir(sessao, 'administrar');
  const d = await lerJson(req);
  const e = sessao.empresa;
  const nome = d.nome === undefined ? e.nome : texto(d.nome, 80);
  if (nome.length < 2) throw new ErroVision(400, 'empresa_invalida', 'Escreva o nome da empresa.', { campo: 'empresa' });
  await env.DB.prepare('UPDATE vision_empresas SET nome = ?, segmento = ?, boas_vindas = ? WHERE id = ?')
    .bind(nome, d.segmento === undefined ? e.segmento : limparSegmento(d.segmento), d.boasVindas || e.boas_vindas ? 1 : 0, e.id).run();
  return responder({ ok: true });
}

/** Tela de plano e utilização. */
export async function verUso(req, env, { sessao }) {
  exigir(sessao, 'ver');
  const [uso, historico, planos, pedido, suporte] = await Promise.all([
    usoDaEmpresa(env, sessao.empresa), historicoDeUso(env, sessao.empresa.id), lerPlanos(env),
    env.DB.prepare("SELECT id, plano, criado_em AS criadoEm FROM vision_pedidos WHERE empresa_id = ? AND status = 'aberto' ORDER BY criado_em DESC").bind(sessao.empresa.id).first(),
    telefoneDoSuporte(env)
  ]);
  return responder({ uso, historico, planos: ORDEM.map((id) => planos[id]), pedido: pedido || null, suporte, pagamentoOnline: Boolean(provedorDePagamento(env)) });
}

export async function pedirPlano(req, env, { sessao }) {
  exigir(sessao, 'administrar');
  const id = String((await lerJson(req)).plano || '');
  const planos = await lerPlanos(env);
  if (!planos[id] || id === 'avaliacao') throw new ErroVision(400, 'plano_invalido', 'Escolha um plano.');
  const provedor = provedorDePagamento(env);
  if (provedor) return responder({ ok: true, ...(await provedor.criarAssinatura(env, { empresa: sessao.empresa, usuario: sessao.usuario, plano: planos[id] })) });
  await env.DB.batch([
    env.DB.prepare("UPDATE vision_pedidos SET status = 'cancelado', resolvido_em = ? WHERE empresa_id = ? AND status = 'aberto'").bind(agora(), sessao.empresa.id),
    env.DB.prepare('INSERT INTO vision_pedidos (id, empresa_id, usuario_id, plano) VALUES (?, ?, ?, ?)').bind(novoId('pd'), sessao.empresa.id, sessao.usuario.id, id)
  ]);
  return responder({ ok: true, pedido: id }, 201);
}
export async function cancelarPedido(req, env, { sessao }) {
  exigir(sessao, 'administrar');
  await env.DB.prepare("UPDATE vision_pedidos SET status = 'cancelado', resolvido_em = ? WHERE empresa_id = ? AND status = 'aberto'").bind(agora(), sessao.empresa.id).run();
  return responder({ ok: true });
}

/** Cópia de todos os dados da empresa em JSON (sem as fotos, que são baixadas em cada análise). */
export async function exportar(req, env, { sessao }) {
  exigir(sessao, 'administrar');
  const e = sessao.empresa.id;
  const [membros, analises, correcoes, regras, relatorios, consumo] = (await env.DB.batch([
    env.DB.prepare('SELECT u.nome, u.email, m.papel, m.criado_em FROM vision_membros m JOIN vision_usuarios u ON u.id = m.usuario_id WHERE m.empresa_id = ?').bind(e),
    env.DB.prepare('SELECT id, modulo, status, titulo, contexto, resultado_ia, resultado, modelo, instrucoes, criada_em, concluida_em FROM vision_analises WHERE empresa_id = ? ORDER BY criada_em').bind(e),
    env.DB.prepare('SELECT analise_id, item, acao, antes, depois, criada_em FROM vision_correcoes WHERE empresa_id = ? ORDER BY criada_em').bind(e),
    env.DB.prepare('SELECT modulo, texto, origem, ativa, criada_em FROM vision_regras WHERE empresa_id = ?').bind(e),
    env.DB.prepare('SELECT numero, analise_id, titulo, dados, criado_em FROM vision_relatorios WHERE empresa_id = ? ORDER BY numero').bind(e),
    env.DB.prepare('SELECT mes, modulo, sum(conta) AS analises FROM vision_consumo WHERE empresa_id = ? GROUP BY mes, modulo').bind(e)
  ])).map((r) => r.results);
  const corpo = {
    exportadoEm: agora(), empresa: { nome: sessao.empresa.nome, segmento: sessao.empresa.segmento, criadaEm: sessao.empresa.criada_em },
    membros, regras, consumo,
    analises: analises.map((a) => ({ ...a, resultado_ia: lerResultado(a.resultado_ia), resultado: lerResultado(a.resultado) })),
    correcoes: correcoes.map((c) => ({ ...c, antes: lerResultado(c.antes), depois: lerResultado(c.depois) })),
    relatorios: relatorios.map((r) => ({ ...r, dados: lerResultado(r.dados) }))
  };
  return responder(corpo, 200, { 'content-disposition': 'attachment; filename="menu-real-vision-' + agora().slice(0, 10) + '.json"' });
}

/** Apaga a empresa: análises, fotos, relatórios, regras e acessos. As contas das pessoas continuam. */
export async function apagarEmpresa(req, env, { sessao }) {
  exigir(sessao, 'possuir');
  const d = await lerJson(req);
  if (texto(d.nome, 80) !== sessao.empresa.nome) throw new ErroVision(400, 'confirmacao', 'Escreva o nome da empresa exatamente como está cadastrado.', { campo: 'nome' });
  await exigirSenha(env, req, sessao, d.senha, 'senha');
  const e = sessao.empresa.id;
  await env.DB.batch([
    env.DB.prepare("UPDATE vision_sessoes SET empresa_id = '' WHERE empresa_id = ?").bind(e),
    env.DB.prepare('DELETE FROM vision_erros WHERE empresa_id = ?').bind(e),
    env.DB.prepare('DELETE FROM vision_empresas WHERE id = ?').bind(e)            // o resto vai junto (ON DELETE CASCADE)
  ]);
  await gravarConfig(env, 'vision_apagar:' + e, agora());                         // o serviço diário confere se sobrou alguma foto
  await apagarTodas(env, e);
  return responder({ ok: true });
}

/** Serviço diário: termina de apagar as fotos de empresas excluídas. */
export async function continuarApagando(env) {
  const { results } = await env.DB.prepare("SELECT chave, valor FROM configuracao WHERE chave LIKE 'vision\\_apagar:%' ESCAPE '\\' LIMIT 5").all();
  for (const l of results) {
    const terminou = await apagarTodas(env, l.chave.slice('vision_apagar:'.length));
    const antiga = Date.parse(lerResultado(l.valor) || 0) < Date.now() - 2 * 864e5;
    if (terminou && antiga) await env.DB.prepare('DELETE FROM configuracao WHERE chave = ?').bind(l.chave).run();
  }
}

