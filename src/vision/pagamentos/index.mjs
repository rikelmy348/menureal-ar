/* =========================================================================
   Menu Real Vision: cobrança
   Ainda não existe meio de pagamento ligado, e nada aqui finge que existe:
   sem provedor, trocar de plano vira um PEDIDO, que o dono da plataforma
   combina com a empresa e libera pelo painel.

   Para ligar um meio de pagamento, crie `pagamentos/<nome>.mjs` exportando:

     export default {
       id: 'nome',
       configurado(env) → boolean                       // as chaves estão nas variáveis?
       async criarAssinatura(env, { empresa, usuario, plano }) → { url }
                                                       // página de pagamento para onde a pessoa vai
       async lerAviso(env, req) → null | { empresaId, plano, ate, referencia }
                                                       // confere a assinatura do webhook e traduz o aviso
     }

   e coloque em PROVEDORES. A rota do webhook já existe (/api/vision/pagamentos/<nome>)
   e chama `aplicarPlano`, o mesmo caminho usado pelo painel do dono.
   ========================================================================= */
const PROVEDORES = {};

export function provedorDePagamento(env) {
  return Object.values(PROVEDORES).find((p) => p.configurado(env)) || null;
}
export function provedorPorNome(nome) {
  return Object.prototype.hasOwnProperty.call(PROVEDORES, nome) ? PROVEDORES[nome] : null;
}
