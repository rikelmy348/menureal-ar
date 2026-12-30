/* =========================================================================
   Menu Real Vision: regras da empresa
   O que a empresa quer que a IA leve em conta. São textos escritos (ou
   autorizados) por pessoas e entram nas instruções das próximas análises
   daquela empresa. O sistema não aprende sozinho: ele segue esta lista.
   ========================================================================= */
import { ErroVision, lerJson, novoId, responder, texto } from './http.mjs';
import { exigir } from './sessao.mjs';
import { usoDaEmpresa } from './planos.mjs';
import { ehModulo } from './modulos/index.mjs';

const NA_ANALISE = 40;   // quantas entram em cada pedido, das mais novas para as mais antigas

export async function regrasAtivas(env, empresaId, modulo) {
  const { results } = await env.DB.prepare("SELECT texto FROM vision_regras WHERE empresa_id = ? AND ativa = 1 AND modulo IN ('todos', ?) ORDER BY criada_em DESC LIMIT ?")
    .bind(empresaId, modulo, NA_ANALISE).all();
  return results.map((r) => r.texto);
}
export async function listarRegras(req, env, { sessao }) {
  exigir(sessao, 'ver');
  const [{ results }, uso] = await Promise.all([
    env.DB.prepare(`SELECT r.id, r.modulo, r.texto, r.origem, r.ativa, r.criada_em AS criadaEm, u.nome AS autor FROM vision_regras r LEFT JOIN vision_usuarios u ON u.id = r.criada_por
      WHERE r.empresa_id = ? ORDER BY r.criada_em DESC`).bind(sessao.empresa.id).all(),
    usoDaEmpresa(env, sessao.empresa)
  ]);
  return responder({ regras: results.map((r) => ({ ...r, ativa: Boolean(r.ativa), autor: r.autor || 'Usuário removido' })), limite: uso.regras.limite });
}
export async function criarRegra(req, env, { sessao }) {
  exigir(sessao, 'analisar');
  const d = await lerJson(req);
  const t = texto(d.texto, 300);
  if (t.length < 5) throw new ErroVision(400, 'regra_vazia', 'Escreva a regra com pelo menos uma frase curta.', { campo: 'texto' });
  const uso = await usoDaEmpresa(env, sessao.empresa);
  if (uso.regras.usadas >= uso.regras.limite) throw new ErroVision(402, 'limite_regras', 'O plano ' + uso.plano.nome + ' permite até ' + uso.regras.limite + ' regras. Apague uma antiga ou mude de plano.');
  const id = novoId('rg');
  await env.DB.prepare('INSERT INTO vision_regras (id, empresa_id, modulo, texto, origem, criada_por) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, sessao.empresa.id, ehModulo(d.modulo) ? d.modulo : 'todos', t, d.origem === 'correcao' ? 'correcao' : 'manual', sessao.usuario.id).run();
  return responder({ ok: true, id }, 201);
}
export async function editarRegra(req, env, { sessao, params }) {
  exigir(sessao, 'administrar');
  const d = await lerJson(req);
  const atual = await env.DB.prepare('SELECT * FROM vision_regras WHERE id = ? AND empresa_id = ?').bind(params.id, sessao.empresa.id).first();
  if (!atual) throw new ErroVision(404, 'nao_encontrada', 'Regra não encontrada.');
  const t = d.texto === undefined ? atual.texto : texto(d.texto, 300);
  if (t.length < 5) throw new ErroVision(400, 'regra_vazia', 'Escreva a regra com pelo menos uma frase curta.', { campo: 'texto' });
  const modulo = d.modulo === undefined ? atual.modulo : ehModulo(d.modulo) ? d.modulo : 'todos';
  await env.DB.prepare('UPDATE vision_regras SET texto = ?, modulo = ?, ativa = ? WHERE id = ? AND empresa_id = ?')
    .bind(t, modulo, d.ativa === undefined ? atual.ativa : d.ativa ? 1 : 0, params.id, sessao.empresa.id).run();
  return responder({ ok: true });
}
export async function apagarRegra(req, env, { sessao, params }) {
  exigir(sessao, 'administrar');
  await env.DB.prepare('DELETE FROM vision_regras WHERE id = ? AND empresa_id = ?').bind(params.id, sessao.empresa.id).run();
  return responder({ ok: true });
}
