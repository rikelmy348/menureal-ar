/* =========================================================================
   Menu Real Vision: painel do dono da plataforma (código MENUREAL_CODIGO)
   Empresas, planos, custo de IA, teste da conexão, erros e página inicial.
   O dono vê números e situação das empresas; as fotos e os resultados delas não.
   ========================================================================= */
import { ipDe } from '../lib/comum.mjs';
import { dentroDoLimite, gravarConfig, lerConfig, mesBrasil, passouDoLimite } from '../lib/banco.mjs';
import { emailConfigurado } from '../lib/resumo.mjs';
import { ErroVision, agora, lerJson, responder, sha256, texto } from './http.mjs';
import { ORDEM, aplicarPlano, gravarLimites, lerPlanos, situacao } from './planos.mjs';
import { estadoDaIA, perguntar } from './ia/index.mjs';
import { COMO_RESOLVER, ErroIA } from './ia/erros.mjs';
import { TETO_DIA } from './analises.mjs';
import { registrarErro } from './banco.mjs';
import { provedorDePagamento } from './pagamentos/index.mjs';
import { lembrarInicial } from './paginas.mjs';

/** US$ por milhão de tokens [entrada, saída]. Referência das páginas de preço em dez/2026: serve só para estimar. */
const PRECOS = {
  'claude-opus-5': [4, 20], 'claude-sonnet-5': [2, 10], 'claude-haiku-5': [0.1, 0.5],
  'gpt-6.3-astra': [8, 40], 'gpt-6-astra': [10, 50], 'gpt-6-sol': [2, 10], 'gpt-6-luna': [0.1, 0.5],
  'gpt-5.6-sol': [5, 30], 'gpt-5.6-terra': [2, 12], 'gpt-5.6-luna': [0.2, 1.2], 'gpt-5.5': [5, 30], 'gpt-5.4-mini': [0.75, 4.5], 'gpt-5.4-nano': [0.2, 1.25]
};
function custo(modelo, entrada, saida) {
  const p = Object.keys(PRECOS).sort((a, b) => b.length - a.length).find((k) => modelo.startsWith(k));
  return p ? (entrada * PRECOS[p][0] + saida * PRECOS[p][1]) / 1e6 : null;
}

export async function exigirDono(req, env) {
  if (!env.MENUREAL_CODIGO) throw new ErroVision(503, 'sem_codigo', 'O código do dono ainda não está cadastrado na Cloudflare (MENUREAL_CODIGO).');
  const dado = req.headers.get('x-menureal-codigo') || '', chave = 'vision:dono:' + ipDe(req);
  // o bloqueio vem antes da conferência: depois de 10 erros, nem o código certo passa até a espera acabar
  if (await passouDoLimite(env, chave, 10)) throw new ErroVision(429, 'muitas_tentativas', 'Muitas tentativas. Espere 15 minutos.', { esperar: 900 });
  if (dado && (await sha256('dono:' + dado)) === (await sha256('dono:' + env.MENUREAL_CODIGO))) return;
  await dentroDoLimite(env, chave, 10, 9e5);
  throw new ErroVision(401, 'codigo_incorreto', 'Código incorreto.');
}

export async function resumoDoDono(req, env) {
  await exigirDono(req, env);
  const mes = mesBrasil();
  const [empresas, pedidos, erros, gasto] = (await env.DB.batch([
    env.DB.prepare(`SELECT e.*, (SELECT count(*) FROM vision_membros m WHERE m.empresa_id = e.id) AS usuarios,
        (SELECT u.email FROM vision_membros m JOIN vision_usuarios u ON u.id = m.usuario_id WHERE m.empresa_id = e.id AND m.papel = 'dono' ORDER BY m.criado_em LIMIT 1) AS email,
        (SELECT coalesce(sum(conta), 0) FROM vision_consumo c WHERE c.empresa_id = e.id AND c.mes = ?1) AS no_mes,
        (SELECT coalesce(sum(conta), 0) FROM vision_consumo c WHERE c.empresa_id = e.id) AS no_total
      FROM vision_empresas e ORDER BY e.criada_em DESC LIMIT 300`).bind(mes),
    env.DB.prepare(`SELECT p.id, p.plano, p.criado_em AS criadoEm, e.id AS empresaId, e.nome AS empresa, u.nome AS pessoa, u.email FROM vision_pedidos p JOIN vision_empresas e ON e.id = p.empresa_id
      LEFT JOIN vision_usuarios u ON u.id = p.usuario_id WHERE p.status = 'aberto' ORDER BY p.criado_em`),
    env.DB.prepare(`SELECT r.onde, r.codigo, r.mensagem, r.criado_em AS em, e.nome AS empresa FROM vision_erros r LEFT JOIN vision_empresas e ON e.id = r.empresa_id ORDER BY r.id DESC LIMIT 60`),
    env.DB.prepare('SELECT mes, modelo, sum(conta) AS analises, count(*) AS chamadas, sum(tokens_entrada) AS entrada, sum(tokens_saida) AS saida FROM vision_consumo GROUP BY mes, modelo ORDER BY mes DESC LIMIT 40')
  ])).map((r) => r.results);
  const planos = await lerPlanos(env);
  return responder({
    ia: { ...estadoDaIA(env), ultimoTeste: await lerConfig(env, 'vision_teste_ia') },
    email: emailConfigurado(env), pagamento: Boolean(provedorDePagamento(env)),
    paginaInicial: (await lerConfig(env, 'pagina_inicial')) === '3d' ? '3d' : 'vision',
    tetoDia: Number(await lerConfig(env, 'vision_teto_dia')) || TETO_DIA,
    planos: ORDEM.map((id) => planos[id]),
    empresas: empresas.map((e) => ({ id: e.id, nome: e.nome, segmento: e.segmento, email: e.email || '', plano: e.plano, ate: e.plano_ate, situacao: situacao(e), extra: e.extra, usuarios: e.usuarios, noMes: e.no_mes, noTotal: e.no_total, criadaEm: e.criada_em })),
    pedidos, erros: erros.map((e) => ({ ...e, resolver: COMO_RESOLVER[e.codigo] || '' })),
    gasto: gasto.map((g) => ({ mes: g.mes, modelo: g.modelo || 'sem resposta', analises: g.analises, chamadas: g.chamadas, entrada: g.entrada, saida: g.saida, custo: custo(g.modelo || '', g.entrada, g.saida) }))
  });
}

export async function acaoDoDono(req, env) {
  await exigirDono(req, env);
  const d = await lerJson(req);
  if (d.acao === 'plano') {
    let ate = '';
    if (d.plano !== 'avaliacao' && d.dias) {
      const dias = Number(d.dias);
      if (!Number.isInteger(dias) || dias < 1 || dias > 800) throw new ErroVision(400, 'dias_invalidos', 'Use de 1 a 800 dias.');
      // renovar antes de vencer soma os dias que faltavam
      const e = await env.DB.prepare('SELECT plano, plano_ate FROM vision_empresas WHERE id = ?').bind(String(d.empresa)).first();
      const base = e && e.plano === d.plano && e.plano_ate > agora() ? Date.parse(e.plano_ate) : Date.now();
      ate = new Date(base + dias * 864e5).toISOString();
    }
    await aplicarPlano(env, String(d.empresa), { plano: String(d.plano), ate });
    return responder({ ok: true, ate });
  }
  if (d.acao === 'suspender' || d.acao === 'reativar') {
    await env.DB.prepare('UPDATE vision_empresas SET suspensa = ? WHERE id = ?').bind(d.acao === 'suspender' ? 1 : 0, String(d.empresa)).run();
    return responder({ ok: true });
  }
  if (d.acao === 'extra') {
    const n = Number(d.extra);
    if (!Number.isInteger(n) || n < 0 || n > 100000) throw new ErroVision(400, 'extra_invalido', 'Use um número inteiro a partir de 0.');
    await env.DB.prepare('UPDATE vision_empresas SET extra = ? WHERE id = ?').bind(n, String(d.empresa)).run();
    return responder({ ok: true });
  }
  if (d.acao === 'recusar_pedido') {
    await env.DB.prepare("UPDATE vision_pedidos SET status = 'cancelado', resolvido_em = ? WHERE id = ?").bind(agora(), String(d.pedido)).run();
    return responder({ ok: true });
  }
  if (d.acao === 'limites') return responder({ ok: true, planos: Object.values(await gravarLimites(env, d.planos)) });
  if (d.acao === 'teto') {
    const n = Number(d.teto);
    if (!Number.isInteger(n) || n < 1 || n > 100000) throw new ErroVision(400, 'teto_invalido', 'Use um número inteiro a partir de 1.');
    await gravarConfig(env, 'vision_teto_dia', n);
    return responder({ ok: true });
  }
  if (d.acao === 'pagina_inicial') {
    if (!['vision', '3d'].includes(d.pagina)) throw new ErroVision(400, 'pagina_invalida', 'Escolha a página inicial.');
    await gravarConfig(env, 'pagina_inicial', d.pagina);
    lembrarInicial(d.pagina);
    return responder({ ok: true });
  }
  if (d.acao === 'limpar_erros') {
    await env.DB.prepare('DELETE FROM vision_erros').run();
    return responder({ ok: true });
  }
  throw new ErroVision(400, 'acao_invalida', 'Ação desconhecida.');
}

/** Teste real: manda uma imagem pequena (um círculo vermelho) para os dois modelos (o que analisa e o que escolhe o tipo) e confere a resposta. */
export async function testarIA(req, env) {
  await exigirDono(req, env);
  if (!(await dentroDoLimite(env, 'vision:teste-ia', 20, 36e5))) throw new ErroVision(429, 'muitos_testes', 'Muitos testes nesta hora. Espere um pouco.', { esperar: 600 });
  const inicio = Date.now();
  let teste, parte = '';
  const pedir = (rapido) => perguntar(env, {
    imagens: [{ tipo: 'image/png', largura: 256, altura: 256, base64: CIRCULO }], rapido, maxTokens: 4000, tempo: 45_000, tempoTotal: 60_000,
    esquema: { type: 'object', properties: { forma: { type: 'string', enum: ['circulo', 'quadrado', 'triangulo', 'outra'] }, cor: { type: 'string', enum: ['vermelho', 'azul', 'verde', 'outra'] } }, required: ['forma', 'cor'], additionalProperties: false },
    montar: () => ({ sistema: 'Responda só com o que aparece na imagem.', texto: 'Qual é a forma e a cor da figura?' }),
    conferir: (x) => { if (!x || !x.forma) throw new ErroIA('resposta_invalida', 'teste sem resposta'); return x; }
  });
  try {
    const r = await pedir(false);
    const segundos = Math.round((Date.now() - inicio) / 100) / 10;
    parte = 'O modelo principal funciona, mas o que reconhece o tipo da foto falhou. ';
    const rapido = await pedir(true);
    const viu = String(r.resultado.forma).toLowerCase() === 'circulo' && String(r.resultado.cor).toLowerCase() === 'vermelho';
    teste = { ok: true, viu, provedor: r.provedor, modelo: r.modelo, modeloRapido: rapido.modelo, segundos, em: agora(),
      avisos: [...r.falhas, ...rapido.falhas].map((f) => ({ codigo: f.codigo, mensagem: texto(f.tecnico, 300), resolver: COMO_RESOLVER[f.codigo] || '' })) };
  } catch (e) {
    if (!(e instanceof ErroIA)) throw e;
    await registrarErro(env, { onde: 'teste da IA', codigo: e.codigo, mensagem: e.tecnico });
    teste = { ok: false, codigo: e.codigo, mensagem: texto(e.tecnico, 300) || e.message, resolver: parte + (COMO_RESOLVER[e.codigo] || ''), em: agora() };
  }
  await gravarConfig(env, 'vision_teste_ia', teste);
  return responder({ teste });
}
const CIRCULO = 'iVBORw0KGgoAAAANSUhEUgAAAQAAAAEAAQMAAABmvDolAAAABlBMVEX////WKCi0LpysAAACIUlEQVR42u1YQU7EMAxM0koUCYly40b5SfYn+xN4Wp/AE3rk2AOHCpWaA7uNm4zbRHT3APEpu54d22NHq1ipbNmyZcuWLd2IXlf9L0S05r8hIuo3CNYoCiIiok4EPP0ARv6d4R+OJyKJQNPJ2rUa/Dp4iMfz4U4AHOdqNlJYJGHgsYEM945hgD+r3bGEgCPTHB65PLoNGTTPx67puNTSMVQcXQFAzQElADR4CgzOS4Myl0Mw12lglYzPwNljGRkg/6ImA2VgHw2UgREaYUak3EIzQv90IJR/Wc5KGayTY4zOIQA2nqP0AXVqiMp3VB6g9gFlaogmujwJGFwlHctQCL2auxWbgw49Nq0KgGvSGMrQU6dO9QagCj3VziHq0FPuHGIT0KR06UI5gP8Hfe0cLgkopJt3vnt/o8wM2Hlg0MU4/D0dwL2ga+cAnhTTtXMAL6Nx5xBD6Bl2DjGGnj6NYQo9XRoDeEK2iVcvvHuHRKFaYajjGTphJOMZemGgZsAgjEN8iFHo9gyYhGbGhyChmeylZmGvXIgWtyJh7DvcCgfosdIOMGClHWDEQjrAhIV0AMI68Ze7RToxHVqoEwN0UAYG6KEMDDBAGRjgkwPeAIBglYuNigVVglWRty4yCpWBAR/u+A4Bk0KiFXBl8Ly60PJWWin7qM9QR3/1ZFdTwFu1zb1csZwjq5RSDyplN7hM8ktZpW7Vb/aT2bJly5btf9o36GDSYgNF3kYAAAAASUVORK5CYII=';
