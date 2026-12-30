/* =========================================================================
   Menu Real Vision: planos, limites e uso
   Os limites abaixo são o padrão. O dono da plataforma muda tudo pelo painel
   (fica em configuracao → vision_planos), sem precisar publicar o site de novo.
   ========================================================================= */
import { lerConfig, gravarConfig, mesBrasil } from '../lib/banco.mjs';
import { ErroVision, agora, novoId } from './http.mjs';

export const ORDEM = ['avaliacao', 'inicial', 'profissional', 'empresa'];

/** preco em centavos. analises: por mês (na avaliação, no total). */
export const PADRAO = {
  avaliacao: { nome: 'Avaliação', preco: 0, analises: 10, usuarios: 2, regras: 5 },
  inicial: { nome: 'Inicial', preco: 4900, analises: 40, usuarios: 2, regras: 15 },
  profissional: { nome: 'Profissional', preco: 9900, analises: 120, usuarios: 6, regras: 50 },
  empresa: { nome: 'Empresa', preco: 29900, analises: 400, usuarios: 25, regras: 200 }
};
const EDITAVEIS = { analises: 100000, usuarios: 1000, regras: 1000 };

export async function lerPlanos(env) {
  const salvo = (await lerConfig(env, 'vision_planos')) || {};
  const planos = {};
  for (const id of ORDEM) {
    planos[id] = { id, ...PADRAO[id] };
    for (const c of Object.keys(EDITAVEIS)) {
      const v = salvo[id] && Number(salvo[id][c]);
      if (Number.isInteger(v) && v >= 0 && v <= EDITAVEIS[c]) planos[id][c] = v;
    }
  }
  return planos;
}

export async function gravarLimites(env, dados) {
  const limpo = {};
  for (const id of ORDEM) {
    const d = dados && dados[id];
    if (!d) continue;
    limpo[id] = {};
    for (const [c, max] of Object.entries(EDITAVEIS)) {
      const v = Number(d[c]);
      if (!Number.isInteger(v) || v < 0 || v > max) throw new ErroVision(400, 'limite_invalido', 'Confira os limites do plano ' + PADRAO[id].nome + ': use números inteiros.');
      if (c === 'usuarios' && v < 1) throw new ErroVision(400, 'limite_invalido', 'O plano ' + PADRAO[id].nome + ' precisa de pelo menos 1 usuário.');
      limpo[id][c] = v;
    }
  }
  await gravarConfig(env, 'vision_planos', limpo);
  return lerPlanos(env);
}

/** avaliacao | ativo | vencido | suspenso */
export function situacao(empresa) {
  if (empresa.suspensa) return 'suspenso';
  if (empresa.plano === 'avaliacao') return 'avaliacao';
  if (empresa.plano_ate && empresa.plano_ate < agora()) return 'vencido';
  return 'ativo';
}

/** Primeiro dia do mês seguinte (horário de Brasília), para mostrar quando o limite renova. */
function renovaEm() {
  const [a, m] = mesBrasil().split('-').map(Number);
  return new Date(Date.UTC(m === 12 ? a + 1 : a, m === 12 ? 0 : m, 1, 3)).toISOString();
}

const PROCESSANDO_ATE = 4 * 60e3; // depois disso, uma análise parada não segura mais a vaga

/** Plano, situação, limite e quanto já foi usado. */
export async function usoDaEmpresa(env, empresa) {
  const planos = await lerPlanos(env);
  const plano = planos[empresa.plano] || planos.avaliacao;
  const sit = situacao(empresa);
  const porMes = plano.id !== 'avaliacao';
  const mes = mesBrasil();
  const [consumo, andamento, membros, regras] = (await env.DB.batch([
    porMes
      ? env.DB.prepare('SELECT coalesce(sum(conta), 0) AS n FROM vision_consumo WHERE empresa_id = ? AND mes = ?').bind(empresa.id, mes)
      : env.DB.prepare('SELECT coalesce(sum(conta), 0) AS n FROM vision_consumo WHERE empresa_id = ?').bind(empresa.id),
    env.DB.prepare("SELECT count(*) AS n FROM vision_analises WHERE empresa_id = ? AND status = 'processando' AND atualizada_em > ?")
      .bind(empresa.id, new Date(Date.now() - PROCESSANDO_ATE).toISOString()),
    env.DB.prepare('SELECT count(*) AS n FROM vision_membros WHERE empresa_id = ?').bind(empresa.id),
    env.DB.prepare('SELECT count(*) AS n FROM vision_regras WHERE empresa_id = ?').bind(empresa.id)
  ])).map((r) => Number(r.results[0].n) || 0);
  const bloqueado = sit === 'vencido' || sit === 'suspenso';
  const limite = plano.analises + Math.max(0, Number(empresa.extra) || 0);
  return {
    plano: { id: plano.id, nome: plano.nome, preco: plano.preco },
    situacao: sit,
    ate: empresa.plano_ate || '',
    porMes, mes, renovaEm: porMes ? renovaEm() : '',
    analises: { usadas: consumo, emAndamento: andamento, limite, restantes: bloqueado ? 0 : Math.max(0, limite - consumo - andamento) },
    usuarios: { usados: membros, limite: plano.usuarios },
    regras: { usadas: regras, limite: plano.regras }
  };
}

/** Lança erro se a empresa não puder iniciar mais uma análise. */
export async function exigirVaga(env, empresa) {
  const uso = await usoDaEmpresa(env, empresa);
  if (uso.situacao === 'suspenso') throw new ErroVision(403, 'conta_suspensa', 'O acesso desta empresa está suspenso. Fale com o suporte. O histórico continua disponível.');
  if (uso.situacao === 'vencido') throw new ErroVision(402, 'plano_vencido', 'O plano desta empresa venceu. Renove para fazer novas análises. O histórico continua disponível.');
  if (uso.analises.restantes < 1) {
    throw new ErroVision(402, 'limite_atingido', uso.porMes
      ? 'As ' + uso.analises.limite + ' análises deste mês já foram usadas. O limite renova no dia 1º.'
      : 'As ' + uso.analises.limite + ' análises da avaliação já foram usadas. Escolha um plano para continuar.', { uso });
  }
  return uso;
}

/** Uso por mês e por módulo (tela de utilização). */
export async function historicoDeUso(env, empresaId) {
  const { results } = await env.DB.prepare(`SELECT mes, modulo, sum(conta) AS n FROM vision_consumo WHERE empresa_id = ? AND conta = 1
    GROUP BY mes, modulo ORDER BY mes DESC LIMIT 60`).bind(empresaId).all();
  const meses = [];
  for (const l of results) {
    let m = meses.find((x) => x.mes === l.mes);
    if (!m) { if (meses.length >= 6) break; meses.push(m = { mes: l.mes, total: 0, modulos: {} }); }
    m.modulos[l.modulo] = l.n;
    m.total += l.n;
  }
  return meses;
}

/**
 * Coloca uma empresa num plano. É o único lugar que faz isso: hoje quem chama é o painel do
 * dono (origem 'manual'); amanhã, o webhook do meio de pagamento (ver pagamentos/index.mjs).
 */
export async function aplicarPlano(env, empresaId, { plano, ate = '', origem = 'manual', referencia = '' }) {
  if (!PADRAO[plano]) throw new ErroVision(400, 'plano_invalido', 'Plano desconhecido.');
  if (ate && Number.isNaN(Date.parse(ate))) throw new ErroVision(400, 'data_invalida', 'Data de validade inválida.');
  const r = await env.DB.prepare('UPDATE vision_empresas SET plano = ?, plano_ate = ?, suspensa = 0 WHERE id = ?')
    .bind(plano, plano === 'avaliacao' ? '' : ate, empresaId).run();
  if (!r.meta.changes) throw new ErroVision(404, 'empresa_nao_encontrada', 'Empresa não encontrada.');
  await env.DB.batch([
    env.DB.prepare('INSERT INTO vision_assinaturas (id, empresa_id, origem, plano, ate) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET plano = excluded.plano, ate = excluded.ate')
      .bind(referencia || novoId('manual'), empresaId, origem, plano, ate),
    env.DB.prepare("UPDATE vision_pedidos SET status = 'atendido', resolvido_em = ? WHERE empresa_id = ? AND status = 'aberto'").bind(agora(), empresaId)
  ]);
}
