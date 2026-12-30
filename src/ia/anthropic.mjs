/* Provedor: Anthropic (Claude), pela Messages API. Documentação: https://platform.claude.com/docs/en/build-with-claude/vision */
import { ErroIA } from './erros.mjs';

export default {
  id: 'anthropic',
  nome: 'Anthropic',
  modeloPadrao: 'claude-sonnet-5-6',
  modeloRapido: 'claude-haiku-5-5',
  configurado: (env) => Boolean((env.ANTHROPIC_API_KEY || '').trim()),
  serveModelo: (m) => /^claude/i.test(m),

  /** A partir da versão 4.7 a foto entra maior sem ser reduzida. Precisamos saber para converter as coordenadas. */
  limitesDaFoto(modelo) {
    const v = /-(\d{1,2})(?:-(\d{1,2}))?(?:-|$)/.exec(modelo);
    const alta = v && (Number(v[1]) > 4 || (Number(v[1]) === 4 && Number(v[2] || 0) >= 7));
    return alta ? { lado: 2576, blocos: 4784, bloco: 28 } : { lado: 1568, blocos: 1568, bloco: 28 };
  },

  async pedir(env, { modelo, sistema, texto, imagens, esquema, maxTokens, esforco, tempo }) {
    const workspace = (env.ANTHROPIC_WORKSPACE_ID || '').trim();
    const corpo = {
      model: modelo,
      max_tokens: maxTokens,
      system: sistema,
      messages: [{ role: 'user', content: [
        ...imagens.map((i) => ({ type: 'image', source: { type: 'base64', media_type: i.tipo, data: i.base64 } })),
        { type: 'text', text: texto }
      ] }],
      output_config: { effort: esforco || 'medium', format: { type: 'json_schema', schema: esquema } }
    };
    const enviar = (comWorkspace = true) => fetch((env.IA_URL_ANTHROPIC || 'https://api.anthropic.com').replace(/\/+$/, '') + '/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY.trim(), 'anthropic-version': '2023-06-01', 'content-type': 'application/json',
        ...(workspace && comWorkspace ? { 'anthropic-workspace-id': workspace } : {}) },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(tempo)
    });
    let r = await enviar();
    // ANTHROPIC_WORKSPACE_ID que não combina com a chave: chave presa a um workspace funciona sem ele
    if (workspace && [400, 401, 403].includes(r.status) && /workspace/i.test((await lerErro(r.clone())).mensagem)) r = await enviar(false);
    if (r.status === 400) {
      const e = await lerErro(r);
      if (!/effort/i.test(e.mensagem)) throw traduzir(400, e);
      delete corpo.output_config.effort;       // modelo antigo que não conhece este ajuste
      r = await enviar();
    }
    if (!r.ok) throw traduzir(r.status, await lerErro(r));

    const d = await r.json();
    const u = d.usage || {};
    const uso = { entrada: (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0), saida: u.output_tokens || 0 };
    if (d.stop_reason === 'refusal') throw new ErroIA('recusada', 'stop_reason refusal', uso);
    if (d.stop_reason !== 'end_turn' && d.stop_reason !== 'stop_sequence') throw new ErroIA('resposta_invalida', 'stop_reason ' + d.stop_reason, uso);
    const json = (d.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
    return { json, uso, modelo: d.model || modelo };
  }
};

async function lerErro(r) {
  const t = await r.text().catch(() => '');
  try { const e = JSON.parse(t).error || {}; return { tipo: String(e.type || ''), mensagem: String(e.message || '') }; } catch { return { tipo: '', mensagem: t.slice(0, 300) }; }
}
function traduzir(status, e) {
  const tec = `Anthropic ${status} ${e.tipo}: ${e.mensagem}`;
  if (status === 401 && !/workspace/i.test(e.mensagem)) return new ErroIA('chave_invalida', tec);
  if (status === 402 || /credit balance|billing/i.test(e.mensagem)) return new ErroIA('sem_saldo', tec);
  if (/workspace/i.test(e.mensagem)) return new ErroIA('sem_workspace', tec);
  if (status === 403) return new ErroIA('sem_permissao', tec);
  if (status === 404) return new ErroIA('modelo_inexistente', tec);
  if (status === 429) return new ErroIA('limite_provedor', tec);
  if (status === 413 || (status === 400 && /image/i.test(e.mensagem) && !/schema/i.test(e.mensagem))) return new ErroIA('imagem_recusada', tec);
  if (status === 400 || status === 422) return new ErroIA('requisicao_recusada', tec);
  return new ErroIA('indisponivel', tec);
}
