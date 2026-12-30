/* =========================================================================
   Menu Real Vision: camada de integração com a IA
   O resto do sistema só conhece `perguntar()`. Para acrescentar um provedor,
   crie um arquivo com o mesmo formato (id, nome, modeloPadrao, modeloRapido,
   configurado, serveModelo, limitesDaFoto, pedir) e coloque em PROVEDORES.

   Variáveis (Cloudflare → Configurações → Variáveis e segredos):
     OPENAI_API_KEY ou ANTHROPIC_API_KEY   pelo menos uma
     VISION_PROVEDOR                       openai | anthropic (opcional)
     VISION_MODELO, VISION_MODELO_RAPIDO   (opcionais)
     VISION_ESFORCO                        low | medium | high (opcional)
   ========================================================================= */
import openai from './openai.mjs';
import anthropic from './anthropic.mjs';
import { ErroIA } from './erros.mjs';

const PROVEDORES = [openai, anthropic];

/** Provedores com chave cadastrada, na ordem em que serão tentados. */
export function provedoresAtivos(env) {
  const preferido = (env.VISION_PROVEDOR || '').trim().toLowerCase();
  return PROVEDORES.filter((p) => p.configurado(env)).sort((a, b) => (b.id === preferido) - (a.id === preferido));
}
export function modeloDe(env, provedor, rapido = false) {
  const escolhido = ((rapido ? env.VISION_MODELO_RAPIDO : env.VISION_MODELO) || '').trim();
  return escolhido && provedor.serveModelo(escolhido) ? escolhido : rapido ? provedor.modeloRapido : provedor.modeloPadrao;
}
/** Situação para as telas: nunca revela chave nem mensagem interna. */
export function estadoDaIA(env) {
  const ativos = provedoresAtivos(env);
  return { ligada: ativos.length > 0, provedores: ativos.map((p) => ({ id: p.id, nome: p.nome, modelo: modeloDe(env, p), modeloRapido: modeloDe(env, p, true) })) };
}

/**
 * Tamanho em que o modelo de fato enxerga a foto. As caixas voltam em pixels desse tamanho.
 * Conta de referência da documentação da Anthropic (blocos de 28 px); a OpenAI usa a mesma ideia com 32 px.
 */
export function tamanhoVisto(largura, altura, { lado, blocos, bloco }) {
  const cabe = (l, a) => Math.ceil(l / bloco) * bloco <= lado && Math.ceil(a / bloco) * bloco <= lado && Math.ceil(l / bloco) * Math.ceil(a / bloco) <= blocos;
  if (cabe(largura, altura)) return [largura, altura];
  if (altura > largura) { const [a, l] = tamanhoVisto(altura, largura, { lado, blocos, bloco }); return [l, a]; }
  const par = (v) => { const f = Math.floor(v); return v - f !== 0.5 ? Math.round(v) : f % 2 === 0 ? f : f + 1; };
  const r = largura / altura;
  let lo = 1, hi = largura;
  while (lo + 1 < hi) { const m = Math.floor((lo + hi) / 2); if (cabe(m, Math.max(par(m / r), 1))) lo = m; else hi = m; }
  return [lo, Math.max(par(lo / r), 1)];
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Faz uma pergunta com foto e devolve a resposta já conferida.
 *   montar({ vistas })  → { sistema, texto }     vistas: tamanho em que o modelo vê cada foto
 *   conferir(json, { vistas }) → resultado       lança ErroIA('resposta_invalida') se algo não bate
 * Tenta de novo uma vez em falha passageira e passa para o outro provedor, se houver.
 */
export async function perguntar(env, { imagens, esquema, montar, conferir, rapido = false, maxTokens = 16000, tempo = 110_000, tempoTotal = 170_000 }) {
  const fim = Date.now() + tempoTotal;
  const ativos = provedoresAtivos(env);
  if (!ativos.length) throw new ErroIA('nao_configurada');
  const uso = { entrada: 0, saida: 0 };
  const falhas = [];
  let ultimo;
  for (const p of ativos) {
    const modelo = modeloDe(env, p, rapido);
    const vistas = imagens.map((i) => tamanhoVisto(i.largura, i.altura, p.limitesDaFoto(modelo)));
    for (let tentativa = 1; tentativa <= 2; tentativa++) {
      const resta = Math.min(tempo, fim - Date.now());
      if (ultimo && resta < 10_000) break;          // não vale começar outra tentativa sem tempo de terminar
      try {
        const r = await p.pedir(env, { modelo, ...montar({ vistas }), imagens, esquema, maxTokens, tempo: resta, esforco: (env.VISION_ESFORCO || '').trim() || (rapido ? 'low' : '') });
        uso.entrada += r.uso.entrada; uso.saida += r.uso.saida;
        let dados;
        try { dados = JSON.parse(r.json); } catch { throw new ErroIA('resposta_invalida', p.nome + ': resposta sem JSON'); }
        return { resultado: conferir(dados, { vistas }), uso, provedor: p.id, modelo: r.modelo, falhas };
      } catch (e) {
        ultimo = e instanceof ErroIA ? e
          : e && (e.name === 'TimeoutError' || e.name === 'AbortError') ? new ErroIA('tempo_esgotado', p.nome + ': sem resposta em ' + Math.round(resta / 1000) + ' s')
          : new ErroIA('indisponivel', p.nome + ': ' + ((e && e.message) || e));
        if (ultimo.uso) { uso.entrada += ultimo.uso.entrada; uso.saida += ultimo.uso.saida; }
        falhas.push({ codigo: ultimo.codigo, tecnico: ultimo.tecnico });
        // recusa de conteúdo não muda em outra tentativa nem em outro provedor
        if (ultimo.codigo === 'recusada' || ultimo.codigo === 'imagem_recusada') { ultimo.uso = uso; ultimo.falhas = falhas; throw ultimo; }
        if (!ultimo.repetir) break;
        if (tentativa === 1) await espera(ultimo.codigo === 'resposta_invalida' ? 200 : 2500);
      }
    }
  }
  ultimo.uso = uso;
  ultimo.falhas = falhas;
  throw ultimo;
}
