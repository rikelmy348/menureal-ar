/* Provedor: OpenAI, pela Responses API. Documentação: https://developers.openai.com/api/docs/guides/images-vision */
import { ErroIA } from './erros.mjs';

export default {
  id: 'openai',
  nome: 'OpenAI',
  modeloPadrao: 'gpt-5.6-terra',
  modeloRapido: 'gpt-5.6-luna',
  configurado: (env) => Boolean((env.OPENAI_API_KEY || '').trim()),
  serveModelo: (m) => /^(gpt|o\d|chatgpt)/i.test(m),

  /** detail "high": a foto cabe em 2048 px e 2.500 blocos de 32 px. A nossa sai do celular com até 1600 px, então não é reduzida. */
  limitesDaFoto: () => ({ lado: 2048, blocos: 2500, bloco: 32 }),

  async pedir(env, { modelo, sistema, texto, imagens, esquema, maxTokens, esforco, tempo }) {
    const corpo = {
      model: modelo,
      store: false,                                  // não guarda a conversa nem a foto na conta da OpenAI
      instructions: sistema,
      input: [{ role: 'user', content: [
        ...imagens.map((i) => ({ type: 'input_image', image_url: `data:${i.tipo};base64,${i.base64}`, detail: 'high' })),
        { type: 'input_text', text: texto }
      ] }],
      text: { format: { type: 'json_schema', name: 'analise_visual', strict: true, schema: esquema } },
      max_output_tokens: maxTokens
    };
    if (esforco) corpo.reasoning = { effort: esforco };
    const enviar = () => fetch((env.VISION_URL_OPENAI || 'https://api.openai.com').replace(/\/+$/, '') + '/v1/responses', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + env.OPENAI_API_KEY.trim(), 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(tempo)
    });
    let r = await enviar();
    if (r.status === 400 && corpo.reasoning) {
      const e = await lerErro(r);
      if (!/reasoning|effort/i.test(e.mensagem)) throw traduzir(400, e);
      delete corpo.reasoning;                        // modelo que não aceita este ajuste
      r = await enviar();
    }
    if (!r.ok) throw traduzir(r.status, await lerErro(r));

    const d = await r.json();
    const uso = { entrada: (d.usage && d.usage.input_tokens) || 0, saida: (d.usage && d.usage.output_tokens) || 0 };
    if (d.status === 'incomplete') {
      const motivo = (d.incomplete_details && d.incomplete_details.reason) || '';
      throw new ErroIA(motivo === 'content_filter' ? 'recusada' : 'resposta_invalida', 'incomplete: ' + motivo, uso);
    }
    if (d.status !== 'completed') throw new ErroIA('indisponivel', 'status ' + d.status + ' ' + ((d.error && d.error.message) || ''), uso);
    const partes = (d.output || []).filter((o) => o.type === 'message').flatMap((o) => o.content || []);
    if (partes.some((c) => c.type === 'refusal')) throw new ErroIA('recusada', 'refusal', uso);
    return { json: partes.filter((c) => c.type === 'output_text').map((c) => c.text).join(''), uso, modelo: d.model || modelo };
  }
};

async function lerErro(r) {
  const t = await r.text().catch(() => '');
  try { const e = JSON.parse(t).error || {}; return { tipo: String(e.code || e.type || ''), mensagem: String(e.message || '') }; } catch { return { tipo: '', mensagem: t.slice(0, 300) }; }
}
function traduzir(status, e) {
  const tec = `OpenAI ${status} ${e.tipo}: ${e.mensagem}`;
  if (status === 401) return new ErroIA('chave_invalida', tec);
  if (e.tipo === 'insufficient_quota' || status === 402 || /quota|billing/i.test(e.mensagem)) return new ErroIA('sem_saldo', tec);
  if (status === 403) return new ErroIA('sem_permissao', tec);
  if (status === 404 || e.tipo === 'model_not_found') return new ErroIA('modelo_inexistente', tec);
  if (status === 429) return new ErroIA('limite_provedor', tec);
  if (status === 413 || (status === 400 && /image/i.test(e.tipo + ' ' + e.mensagem) && !/schema/i.test(e.mensagem))) return new ErroIA('imagem_recusada', tec);
  if (status === 400 || status === 422) return new ErroIA('requisicao_recusada', tec);
  return new ErroIA('indisponivel', tec);
}
