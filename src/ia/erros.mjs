/* =========================================================================
   MenuReal: falhas da IA
   Cada falha tem um código estável, uma mensagem para quem usa (sem detalhe
   interno) e um texto técnico que vai só para o registro do dono.
   ========================================================================= */
const TIPOS = {
  nao_configurada: { m: 'A IA que lê fotos ainda não está ligada. Você pode criar os pontos à mão.', status: 503 },
  chave_invalida: { m: 'A IA que lê fotos está fora do ar por um problema de configuração. Você pode criar os pontos à mão.', status: 503 },
  sem_permissao: { m: 'A IA que lê fotos está fora do ar por um problema de configuração. Você pode criar os pontos à mão.', status: 503 },
  sem_workspace: { m: 'A IA que lê fotos está fora do ar por um problema de configuração. Você pode criar os pontos à mão.', status: 503 },
  modelo_inexistente: { m: 'A IA que lê fotos está fora do ar por um problema de configuração. Você pode criar os pontos à mão.', status: 503 },
  sem_saldo: { m: 'A IA que lê fotos está fora do ar no momento. Você pode criar os pontos à mão.', status: 503 },
  requisicao_recusada: { m: 'A IA não aceitou o pedido. Tente com outra foto.', status: 502 },
  limite_provedor: { m: 'Muitos pedidos ao mesmo tempo. Espere um minuto e tente de novo.', status: 503, repetir: true },
  indisponivel: { m: 'O serviço de IA não respondeu. Tente de novo em alguns minutos.', status: 502, repetir: true },
  tempo_esgotado: { m: 'A IA demorou demais para responder. Tente de novo.', status: 504 },
  imagem_recusada: { m: 'A IA não conseguiu abrir esta foto. Envie outra, em JPG ou PNG.', status: 422 },
  recusada: { m: 'A IA não lê este tipo de foto.', status: 422 },
  resposta_invalida: { m: 'A IA devolveu uma resposta incompleta. Tente de novo.', status: 502, repetir: true }
};
export class ErroIA extends Error {
  constructor(codigo, tecnico = '', uso = null) {
    const t = TIPOS[codigo] || TIPOS.indisponivel;
    super(t.m);
    this.codigo = codigo;
    this.tecnico = String(tecnico).slice(0, 400);
    this.status = t.status;
    this.repetir = Boolean(t.repetir);
    this.uso = uso;                    // tokens gastos mesmo com a falha, quando o provedor informa
  }
}
/** Falhas que só o dono da plataforma resolve. */
export const DE_CONFIGURACAO = ['nao_configurada', 'chave_invalida', 'sem_permissao', 'sem_workspace', 'modelo_inexistente', 'sem_saldo'];
/** O que fazer, para o painel do dono. */
export const COMO_RESOLVER = {
  nao_configurada: 'Cadastre a chave na Cloudflare (Configurações → Variáveis e segredos).',
  chave_invalida: 'A chave está errada, venceu ou foi apagada. Crie outra no site do provedor e troque na Cloudflare.',
  sem_permissao: 'A chave existe, mas não tem permissão para usar a IA. Confira as permissões dela no site do provedor.',
  sem_workspace: 'A chave da Anthropic não está ligada a um workspace. Crie outra escolhendo um workspace no campo “Scope” e troque na Cloudflare. Se ANTHROPIC_WORKSPACE_ID estiver preenchido, apague.',
  modelo_inexistente: 'O modelo escolhido não existe ou não está liberado para a sua conta. Confira IA_MODELO ou deixe em branco.',
  sem_saldo: 'A conta do provedor está sem créditos. Adicione créditos no site do provedor.',
  limite_provedor: 'O provedor limitou os pedidos por minuto. Espere e teste de novo.',
  indisponivel: 'O provedor está fora do ar ou a conexão falhou. Tente mais tarde.',
  tempo_esgotado: 'O provedor demorou demais. Tente de novo.',
  requisicao_recusada: 'O provedor recusou o formato do pedido. Envie a mensagem técnica abaixo para quem cuida do site.',
  resposta_invalida: 'O provedor respondeu fora do formato combinado. Tente de novo; se repetir, troque o modelo.',
  imagem_recusada: 'O provedor não conseguiu abrir a imagem de teste.',
  recusada: 'O provedor não quis responder ao teste.'
};
