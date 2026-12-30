/* =========================================================================
   Menu Real Vision: a IA está respondendo?
   Chave recusada, sem crédito ou sem permissão não se resolve tentando de novo:
   nesses casos o site avisa e para de aceitar fotos, em vez de deixar cada
   pessoa enviar a sua para receber um erro. Volta sozinho: com o teste do dono,
   com uma análise que dá certo ou com o teste que o site refaz a cada meia hora.
   ========================================================================= */
import { dentroDoLimite, gravarConfig, lerConfig } from '../../lib/banco.mjs';
import { agora, texto } from '../http.mjs';
import { COMO_RESOLVER, DE_CONFIGURACAO, ErroIA } from './erros.mjs';
import { estadoDaIA, perguntar } from './index.mjs';

const PAUSA = 30 * 60e3;

/** 'ligada' | 'desligada' (sem chave) | 'fora' (a última tentativa falhou por chave, crédito ou permissão) */
export async function situacaoDaIA(env) {
  if (!estadoDaIA(env).ligada) return 'desligada';
  return (await lerConfig(env, 'vision_ia_fora')) ? 'fora' : 'ligada';
}
/** Anota o resultado de uma chamada: código da falha, ou vazio quando deu certo. */
export async function anotarSaude(env, codigo = '') {
  if (DE_CONFIGURACAO.includes(codigo)) await gravarConfig(env, 'vision_ia_fora', { codigo, em: agora() });
  else if (!codigo && (await lerConfig(env, 'vision_ia_fora'))) await gravarConfig(env, 'vision_ia_fora', null);
}

/** Teste real: manda uma imagem pequena (um círculo vermelho) para os dois modelos (o que analisa e o que escolhe o tipo) e confere a resposta. */
export async function testar(env) {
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
    await anotarSaude(env);
    parte = 'O modelo principal funciona, mas o que reconhece o tipo da foto falhou. ';
    const rapido = await pedir(true);
    const viu = String(r.resultado.forma).toLowerCase() === 'circulo' && String(r.resultado.cor).toLowerCase() === 'vermelho';
    teste = { ok: true, viu, provedor: r.provedor, modelo: r.modelo, modeloRapido: rapido.modelo, segundos, em: agora(),
      avisos: [...r.falhas, ...rapido.falhas].map((f) => ({ codigo: f.codigo, mensagem: texto(f.tecnico, 300), resolver: COMO_RESOLVER[f.codigo] || '' })) };
  } catch (e) {
    if (!(e instanceof ErroIA)) throw e;
    if (!parte) await anotarSaude(env, e.codigo);             // se só o modelo rápido falhou, a análise continua (o principal escolhe o tipo)
    teste = { ok: false, codigo: e.codigo, mensagem: texto(e.tecnico, 300) || e.message, resolver: parte + (COMO_RESOLVER[e.codigo] || ''), em: agora() };
  }
  await gravarConfig(env, 'vision_teste_ia', teste);
  return teste;
}

/**
 * Teste por conta própria, em segundo plano, quando alguém abre o site: na primeira vez no ar (para saber
 * se a chave funciona antes que uma pessoa envie foto) e, depois de uma falha, no máximo a cada meia hora.
 */
export async function conferirSozinho(env) {
  if (!estadoDaIA(env).ligada) return;
  const fora = await lerConfig(env, 'vision_ia_fora');
  const precisa = fora ? Date.now() - Date.parse(fora.em) > PAUSA : !(await lerConfig(env, 'vision_teste_ia'));
  if (precisa && (await dentroDoLimite(env, 'vision:teste-sozinho', 1, PAUSA))) await testar(env);
}

/** Uma vez por dia (cron): se ninguém usou a IA nas últimas 24 horas, faz o teste (poucos centavos). */
export async function verificacaoDiaria(env) {
  if (!estadoDaIA(env).ligada) return null;
  const usou = await env.DB.prepare('SELECT 1 AS sim FROM vision_consumo WHERE conta = 1 AND criado_em > ? LIMIT 1').bind(new Date(Date.now() - 864e5).toISOString()).first();
  return usou ? null : testar(env);
}
const CIRCULO = 'iVBORw0KGgoAAAANSUhEUgAAAQAAAAEAAQMAAABmvDolAAAABlBMVEX////WKCi0LpysAAACIUlEQVR42u1YQU7EMAxM0koUCYly40b5SfYn+xN4Wp/AE3rk2AOHCpWaA7uNm4zbRHT3APEpu54d22NHq1ipbNmyZcuWLd2IXlf9L0S05r8hIuo3CNYoCiIiok4EPP0ARv6d4R+OJyKJQNPJ2rUa/Dp4iMfz4U4AHOdqNlJYJGHgsYEM945hgD+r3bGEgCPTHB65PLoNGTTPx67puNTSMVQcXQFAzQElADR4CgzOS4Myl0Mw12lglYzPwNljGRkg/6ImA2VgHw2UgREaYUak3EIzQv90IJR/Wc5KGayTY4zOIQA2nqP0AXVqiMp3VB6g9gFlaogmujwJGFwlHctQCL2auxWbgw49Nq0KgGvSGMrQU6dO9QagCj3VziHq0FPuHGIT0KR06UI5gP8Hfe0cLgkopJt3vnt/o8wM2Hlg0MU4/D0dwL2ga+cAnhTTtXMAL6Nx5xBD6Bl2DjGGnj6NYQo9XRoDeEK2iVcvvHuHRKFaYajjGTphJOMZemGgZsAgjEN8iFHo9gyYhGbGhyChmeylZmGvXIgWtyJh7DvcCgfosdIOMGClHWDEQjrAhIV0AMI68Ze7RToxHVqoEwN0UAYG6KEMDDBAGRjgkwPeAIBglYuNigVVglWRty4yCpWBAR/u+A4Bk0KiFXBl8Ly60PJWWin7qM9QR3/1ZFdTwFu1zb1csZwjq5RSDyplN7hM8ktZpW7Vb/aT2bJly5btf9o36GDSYgNF3kYAAAAASUVORK5CYII=';
