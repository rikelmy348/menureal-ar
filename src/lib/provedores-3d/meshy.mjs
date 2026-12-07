/* Provedor de geração 3D: Meshy (https://docs.meshy.ai)
   - foto_unica   → POST /openapi/v1/image-to-3d        (1 foto; a IA estima as partes que a foto não mostra)
   - varias_fotos → POST /openapi/v1/multi-image-to-3d  (2 a 4 fotos de ângulos diferentes; mais fiel)
   Variável: MESHY_API_KEY.
   ATENÇÃO: a Meshy avisa que a API v1 deixa de funcionar em 15/03/2027 (migrar para a v2). */
import { erroComStatus } from '../comum.mjs';

const BASE = 'https://api.meshy.ai/openapi/v1/';
const ROTA = { foto_unica: 'image-to-3d', varias_fotos: 'multi-image-to-3d' };

function chave(env) { return (env.MESHY_API_KEY || '').trim(); }

async function chamar(env, caminho, opcoes = {}) {
  const r = await fetch(BASE + caminho, {
    ...opcoes,
    headers: { authorization: 'Bearer ' + chave(env), 'content-type': 'application/json', ...(opcoes.headers || {}) }
  });
  const texto = await r.text();
  let dados = {};
  try { dados = JSON.parse(texto); } catch { /* resposta não-JSON */ }
  if (!r.ok) {
    console.error('Meshy respondeu', r.status, texto.slice(0, 500));
    throw erroComStatus(r.status === 401 ? 'A chave da Meshy (MESHY_API_KEY) é inválida.'
      : r.status === 402 ? 'Sem créditos na Meshy. Compre créditos de API na conta da Meshy.'
      : r.status === 429 ? 'Muitos pedidos à Meshy agora. Aguarde um minuto e tente de novo.'
      : r.status === 400 ? 'A Meshy recusou as fotos: ' + (dados.message || 'verifique o formato.')
      : 'O serviço de modelos 3D está indisponível no momento.', 502);
  }
  return dados;
}

// opções comuns aos dois métodos
function opcoesGeracao(qualidade) {
  return {
    ai_model: 'latest',
    // "alta": forma com mais detalhe e mais polígonos; "padrao": arquivo menor, carrega mais rápido
    geometry_resolution: qualidade === 'padrao' ? 'standard' : '2k',
    should_texture: true,
    enable_pbr: true,
    texture_resolution: '2k',
    remove_lighting: true,
    image_enhancement: true,
    should_remesh: true,
    topology: 'triangle',
    target_polycount: qualidade === 'padrao' ? 40000 : 100000,
    target_formats: ['glb']
  };
}

export default {
  id: 'meshy',
  nome: 'Meshy',
  metodos: ['foto_unica', 'varias_fotos'],
  configurado: (env) => !!chave(env),
  faltando: 'defina MESHY_API_KEY nas variáveis do Worker na Cloudflare',

  /** imagens: base64 JPEG (sem o prefixo data:). Devolve o id da tarefa no provedor. */
  async criar(env, { metodo, imagens, qualidade }) {
    const corpo = opcoesGeracao(qualidade);
    if (metodo === 'foto_unica') corpo.image_url = 'data:image/jpeg;base64,' + imagens[0];
    else corpo.image_urls = imagens.map((b) => 'data:image/jpeg;base64,' + b);
    const r = await chamar(env, ROTA[metodo], { method: 'POST', body: JSON.stringify(corpo) });
    if (!r.result) throw erroComStatus('A Meshy não devolveu o número da tarefa.', 502);
    return r.result;
  },

  /** Situação da tarefa, no formato comum da plataforma. */
  async consultar(env, { metodo, id }) {
    const t = await chamar(env, ROTA[metodo] + '/' + encodeURIComponent(id));
    if (t.status === 'FAILED' || t.status === 'CANCELED') {
      return { status: 'FAILED', erro: (t.task_error && t.task_error.message) || 'A geração do modelo falhou. Tente com outras fotos.' };
    }
    if (t.status !== 'SUCCEEDED') return { status: t.status === 'PENDING' ? 'PENDING' : 'IN_PROGRESS', progresso: t.progress || 0 };
    const urlGlb = t.model_urls && t.model_urls.glb;
    if (!urlGlb) return { status: 'FAILED', erro: 'A Meshy não devolveu o arquivo GLB.' };
    return { status: 'SUCCEEDED', progresso: 100, urlGlb, miniatura: t.thumbnail_url || '' };
  }
};
