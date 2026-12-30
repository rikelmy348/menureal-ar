/* =========================================================================
   MenuReal: a IA está respondendo?
   Chave recusada, sem crédito ou sem permissão não se resolve tentando de novo.
   Nesses casos o painel avisa e segue sem a IA (os pontos podem ser criados à
   mão). O site se testa sozinho: na primeira vez no ar e, depois de uma falha,
   no máximo a cada meia hora. Volta quando um teste ou uma leitura dá certo.
   ========================================================================= */
import { dentroDoLimite, gravarConfig, lerConfig } from '../lib/banco.mjs';
import { COMO_RESOLVER, DE_CONFIGURACAO, ErroIA } from './erros.mjs';
import { estadoDaIA, perguntar } from './index.mjs';

const PAUSA = 30 * 60e3;
const agora = () => new Date().toISOString();

/** 'ligada' | 'desligada' (sem chave) | 'fora' (a última tentativa falhou por chave, crédito ou permissão) */
export async function situacaoDaIA(env) {
  if (!estadoDaIA(env).ligada) return 'desligada';
  return (await lerConfig(env, 'ia_fora')) ? 'fora' : 'ligada';
}
/** Anota o resultado de uma chamada: código da falha, ou vazio quando deu certo. */
export async function anotarSaude(env, codigo = '') {
  if (DE_CONFIGURACAO.includes(codigo)) await gravarConfig(env, 'ia_fora', { codigo, em: agora() });
  else if (!codigo && (await lerConfig(env, 'ia_fora'))) await gravarConfig(env, 'ia_fora', null);
}
/** Teste real: manda uma figura pequena (um círculo vermelho) e confere a resposta. */
export async function testar(env) {
  const inicio = Date.now();
  let teste;
  try {
    const r = await perguntar(env, {
      imagens: [{ tipo: 'image/png', largura: 256, altura: 256, base64: CIRCULO }], maxTokens: 3000, tempo: 45_000, tempoTotal: 60_000,
      esquema: { type: 'object', properties: { forma: { type: 'string', enum: ['circulo', 'quadrado', 'triangulo', 'outra'] }, cor: { type: 'string', enum: ['vermelho', 'azul', 'verde', 'outra'] } }, required: ['forma', 'cor'], additionalProperties: false },
      montar: () => ({ sistema: 'Responda só com o que aparece na imagem.', texto: 'Qual é a forma e a cor da figura?' }),
      conferir: (x) => { if (!x || !x.forma) throw new ErroIA('resposta_invalida', 'teste sem resposta'); return x; }
    });
    await anotarSaude(env);
    teste = { ok: true, viu: r.resultado.forma === 'circulo' && r.resultado.cor === 'vermelho', provedor: r.provedor, modelo: r.modelo, segundos: Math.round((Date.now() - inicio) / 100) / 10, em: agora() };
  } catch (e) {
    if (!(e instanceof ErroIA)) throw e;
    await anotarSaude(env, e.codigo);
    teste = { ok: false, codigo: e.codigo, mensagem: String(e.tecnico || e.message).slice(0, 300), resolver: COMO_RESOLVER[e.codigo] || '', em: agora() };
  }
  await gravarConfig(env, 'ia_teste', teste);
  return teste;
}
/** Em segundo plano, quando alguém abre o painel: descobre se a chave funciona antes de a pessoa enviar uma foto. */
export async function conferirSozinho(env) {
  if (!estadoDaIA(env).ligada) return;
  const fora = await lerConfig(env, 'ia_fora');
  const precisa = fora ? Date.now() - Date.parse(fora.em) > PAUSA : !(await lerConfig(env, 'ia_teste'));
  if (precisa && (await dentroDoLimite(env, 'ia:teste-sozinho', 1, PAUSA))) await testar(env);
}
const CIRCULO = 'iVBORw0KGgoAAAANSUhEUgAAAQAAAAEAAQMAAABmvDolAAAABlBMVEX////WKCi0LpysAAACIUlEQVR42u1YQU7EMAxM0koUCYly40b5SfYn+xN4Wp/AE3rk2AOHCpWaA7uNm4zbRHT3APEpu54d22NHq1ipbNmyZcuWLd2IXlf9L0S05r8hIuo3CNYoCiIiok4EPP0ARv6d4R+OJyKJQNPJ2rUa/Dp4iMfz4U4AHOdqNlJYJGHgsYEM945hgD+r3bGEgCPTHB65PLoNGTTPx67puNTSMVQcXQFAzQElADR4CgzOS4Myl0Mw12lglYzPwNljGRkg/6ImA2VgHw2UgREaYUak3EIzQv90IJR/Wc5KGayTY4zOIQA2nqP0AXVqiMp3VB6g9gFlaogmujwJGFwlHctQCL2auxWbgw49Nq0KgGvSGMrQU6dO9QagCj3VziHq0FPuHGIT0KR06UI5gP8Hfe0cLgkopJt3vnt/o8wM2Hlg0MU4/D0dwL2ga+cAnhTTtXMAL6Nx5xBD6Bl2DjGGnj6NYQo9XRoDeEK2iVcvvHuHRKFaYajjGTphJOMZemGgZsAgjEN8iFHo9gyYhGbGhyChmeylZmGvXIgWtyJh7DvcCgfosdIOMGClHWDEQjrAhIV0AMI68Ze7RToxHVqoEwN0UAYG6KEMDDBAGRjgkwPeAIBglYuNigVVglWRty4yCpWBAR/u+A4Bk0KiFXBl8Ly60PJWWin7qM9QR3/1ZFdTwFu1zb1csZwjq5RSDyplN7hM8ktZpW7Vb/aT2bJly5btf9o36GDSYgNF3kYAAAAASUVORK5CYII=';
