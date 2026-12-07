/* =========================================================================
   Camada de provedores de geração 3D (foto → modelo GLB)
   O resto da plataforma só conversa com esta camada. Para trocar de fornecedor
   (ou usar outro ao mesmo tempo), crie um arquivo com o mesmo formato do
   meshy.mjs, registre-o em PROVEDORES e defina PROVEDOR_3D=<id> na Cloudflare.

   Formato de um provedor:
     id, nome            identificação
     metodos             ['foto_unica', 'varias_fotos'] (os que ele suporta)
     configurado(env)    true quando a chave/variável existe
     faltando            o que configurar, para a mensagem de erro
     criar(env, { metodo, imagens, qualidade })  → id da tarefa no provedor
     consultar(env, { metodo, id })              → { status: PENDING | IN_PROGRESS | SUCCEEDED | FAILED,
                                                     progresso, urlGlb, miniatura, erro }
   ========================================================================= */
import { erroComStatus } from '../comum.mjs';
import meshy from './meshy.mjs';

const PROVEDORES = { meshy };

export const METODOS = {
  foto_unica: { nome: 'Foto única', min: 1, max: 1 },
  varias_fotos: { nome: 'Várias fotos', min: 2, max: 4 }
};

export function provedorAtivo(env) {
  const id = String(env.PROVEDOR_3D || 'meshy').trim().toLowerCase();
  const p = PROVEDORES[id];
  if (!p) throw erroComStatus('Provedor 3D desconhecido: ' + id + '.', 500);
  return p;
}

export function exigirConfigurado(p, env) {
  if (!p.configurado(env)) throw erroComStatus('Servidor não configurado: ' + p.faltando + '.', 500);
}

/* A tarefa que a plataforma guarda junta provedor, método e o id do provedor:
   "meshy:foto_unica:018a…". Tarefas antigas (só o id) eram da Meshy com várias fotos. */
export function montarTarefa(provedor, metodo, id) { return provedor + ':' + metodo + ':' + id; }
export function lerTarefaId(texto) {
  const s = String(texto || '');
  if (!/^[\w:.-]{6,140}$/.test(s)) return null;
  const partes = s.split(':');
  if (partes.length === 1) return { provedor: 'meshy', metodo: 'varias_fotos', id: s };
  if (partes.length !== 3 || !PROVEDORES[partes[0]] || !METODOS[partes[1]] || !partes[2]) return null;
  return { provedor: partes[0], metodo: partes[1], id: partes[2] };
}
export function provedorPorId(id) { return PROVEDORES[id] || null; }
