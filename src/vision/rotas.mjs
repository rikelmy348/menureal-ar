/* =========================================================================
   Menu Real Vision: rotas da API (/api/vision/...)
   Toda rota passa por aqui: confere a origem do pedido, lê a sessão, chama a
   função e transforma qualquer erro numa resposta clara (e registrada).
   ========================================================================= */
import { garantirEsquema } from '../lib/banco.mjs';
import { garantirEsquemaVision, limparVencidos, registrarErro } from './banco.mjs';
import { ErroVision, exigirMesmaOrigem, responder, responderErro } from './http.mjs';
import { lerSessao } from './sessao.mjs';
import { ErroIA } from './ia/erros.mjs';
import { conferirSozinho, situacaoDaIA, verificacaoDiaria } from './ia/saude.mjs';
import { ORDEM, aplicarPlano, lerPlanos } from './planos.mjs';
import { SETORES } from './setores.mjs';
import { provedorPorNome } from './pagamentos/index.mjs';
import * as contas from './contas.mjs';
import * as equipe from './equipe.mjs';
import * as empresa from './empresa.mjs';
import * as analises from './analises.mjs';
import * as regras from './regras.mjs';
import * as relatorios from './relatorios.mjs';
import * as dono from './dono.mjs';

/** Informações públicas para a página inicial e o cadastro. */
async function estado(req, env, { ctx }) {
  const planos = await lerPlanos(env), ia = await situacaoDaIA(env);
  if (ctx && ctx.waitUntil) ctx.waitUntil(conferirSozinho(env).catch((e) => console.error('vision: teste da IA', e)));
  return responder({ ia: ia === 'ligada', iaSituacao: ia, planos: ORDEM.map((id) => planos[id]), segmentos: Object.entries(SETORES).map(([id, s]) => ({ id, nome: s.nome })), suporte: await empresa.telefoneDoSuporte(env) });
}

/** Aviso do meio de pagamento (webhook). Só existe quando houver um provedor ligado. */
async function avisoDePagamento(req, env, { params }) {
  const p = provedorPorNome(params.nome);
  if (!p || !p.configurado(env)) throw new ErroVision(404, 'nao_encontrado', 'Meio de pagamento não encontrado.');
  const aviso = await p.lerAviso(env, req);
  if (aviso) await aplicarPlano(env, aviso.empresaId, { plano: aviso.plano, ate: aviso.ate, origem: p.id, referencia: aviso.referencia });
  return responder({ ok: true });
}

// [método, caminho, função, opções]   semOrigem: chamado por outro servidor (webhook)
const ROTAS = [
  ['GET', 'estado', estado],
  ['POST', 'contas', contas.criarConta], ['POST', 'entrar', contas.entrar], ['POST', 'sair', contas.sair],
  ['POST', 'recuperar', contas.pedirRecuperacao], ['POST', 'nova-senha', contas.novaSenha],
  ['POST', 'convite', equipe.verConvite], ['POST', 'convite/aceitar', equipe.aceitarConvite],

  ['GET', 'eu', contas.euMesmo], ['PATCH', 'eu', contas.editarEu], ['DELETE', 'eu', contas.apagarEu],
  ['POST', 'eu/senha', contas.trocarSenha], ['POST', 'eu/codigo', contas.novoCodigo],
  ['GET', 'eu/sessoes', contas.listarSessoes], ['DELETE', 'eu/sessoes', contas.encerrarSessoes], ['DELETE', 'eu/sessoes/:id', contas.encerrarSessoes],

  ['POST', 'empresas', empresa.criarEmpresa], ['PATCH', 'empresa', empresa.editarEmpresa], ['DELETE', 'empresa', empresa.apagarEmpresa],
  ['POST', 'empresa/trocar', equipe.trocarEmpresa], ['GET', 'empresa/exportar', empresa.exportar],
  ['GET', 'uso', empresa.verUso], ['POST', 'pedidos', empresa.pedirPlano], ['DELETE', 'pedidos', empresa.cancelarPedido],

  ['GET', 'equipe', equipe.listarEquipe], ['POST', 'equipe/convites', equipe.convidar], ['DELETE', 'equipe/convites/:id', equipe.cancelarConvite],
  ['PATCH', 'equipe/:id', equipe.mudarPapel], ['DELETE', 'equipe/:id', equipe.removerMembro],

  ['GET', 'painel', analises.painel],
  ['GET', 'analises', analises.listarAnalises], ['POST', 'analises', analises.enviarAnalise],
  ['GET', 'analises/:id', analises.verAnalise], ['DELETE', 'analises/:id', analises.apagarAnalise],
  ['GET', 'analises/:id/foto', analises.fotoDaAnalise], ['POST', 'analises/:id/processar', analises.processarAnalise],
  ['GET', 'analises/:id/correcoes', analises.historicoDeCorrecoes], ['POST', 'analises/:id/correcoes', analises.corrigirAnalise],
  ['POST', 'analises/:id/refazer', analises.refazerAnalise],

  ['GET', 'regras', regras.listarRegras], ['POST', 'regras', regras.criarRegra], ['PATCH', 'regras/:id', regras.editarRegra], ['DELETE', 'regras/:id', regras.apagarRegra],

  ['GET', 'relatorios', relatorios.listarRelatorios], ['POST', 'relatorios', relatorios.criarRelatorio],
  ['GET', 'relatorios/:id', relatorios.verRelatorio], ['DELETE', 'relatorios/:id', relatorios.apagarRelatorio],
  ['POST', 'relatorios/:id/link', relatorios.compartilhar], ['DELETE', 'relatorios/:id/link', relatorios.pararDeCompartilhar],
  ['GET', 'publico/:token', relatorios.verPublico], ['GET', 'publico/:token/foto', relatorios.fotoPublica],

  ['GET', 'dono', dono.resumoDoDono], ['POST', 'dono', dono.acaoDoDono], ['POST', 'dono/testar-ia', dono.testarIA],
  ['POST', 'pagamentos/:nome', avisoDePagamento, { semOrigem: true }]
].map(([metodo, caminho, funcao, opcoes = {}]) => ({ metodo, partes: caminho.split('/'), funcao, opcoes, nome: metodo + ' ' + caminho }));

function achar(metodo, partes) {
  let existe = false;
  for (const r of ROTAS) {
    if (r.partes.length !== partes.length) continue;
    const params = {};
    if (!r.partes.every((p, i) => (p[0] === ':' ? Boolean(params[p.slice(1)] = partes[i]) : p === partes[i]))) continue;
    if (r.metodo === metodo) return { rota: r, params };
    existe = true;
  }
  throw existe ? new ErroVision(405, 'metodo', 'Este endereço não aceita esse tipo de pedido.') : new ErroVision(404, 'nao_encontrado', 'Endereço não encontrado.');
}

export async function apiVision(req, env, ctx) {
  let nome = '', empresaId = '';
  try {
    const url = new URL(req.url);
    const partes = decodeURIComponent(url.pathname.slice('/api/vision'.length)).split('/').filter(Boolean);
    const { rota, params } = achar(req.method === 'HEAD' ? 'GET' : req.method, partes);
    nome = rota.nome;
    if (req.method !== 'GET' && req.method !== 'HEAD' && !rota.opcoes.semOrigem) exigirMesmaOrigem(req);
    if (!env.DB || !env.MODELOS) throw new Error('faltam os bindings DB e MODELOS');
    await garantirEsquema(env);
    await garantirEsquemaVision(env);
    const sessao = await lerSessao(env, req);
    empresaId = (sessao && sessao.empresa && sessao.empresa.id) || '';
    return await rota.funcao(req, env, { params, sessao, ctx });
  } catch (e) {
    if (e instanceof ErroVision || e instanceof ErroIA) return responderErro(e);
    if (e instanceof URIError) return responderErro(new ErroVision(400, 'endereco_invalido', 'Endereço inválido.'));
    console.error('vision', nome, e);
    if (env.DB) await registrarErro(env, { empresaId, onde: nome || 'api', codigo: 'erro_interno', mensagem: (e && e.message) || String(e) });
    return responderErro(new ErroVision(500, 'erro_interno', 'Algo deu errado do nosso lado. Já registramos o erro. Tente de novo em instantes.'));
  }
}

/** Serviço diário (cron). */
export async function manutencaoVision(env) {
  await garantirEsquema(env);
  await garantirEsquemaVision(env);
  await limparVencidos(env);
  await empresa.continuarApagando(env);
  await verificacaoDiaria(env);
}
