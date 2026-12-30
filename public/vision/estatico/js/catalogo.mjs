/* =========================================================================
   Menu Real Vision: catálogo dos módulos
   Um lugar só para nomes, tipos de observação e campos de cada módulo.
   O servidor usa para montar e conferir a resposta da IA; a tela e o PDF
   usam para mostrar. Para criar um módulo novo: acrescente aqui e em
   src/vision/modulos/ (instruções para a IA).
   ========================================================================= */

/** campos do bloco próprio de cada módulo. forma: linha | texto | lista | opcao | pontos */
export const MODULOS = {
  product: {
    id: 'product', nome: 'Vision Product', curto: 'Product', tema: 'Produto',
    frase: 'Um produto para vender, cadastrar ou conferir.',
    devolve: ['Características visíveis', 'Descrição pronta para o catálogo', 'Possíveis defeitos aparentes'],
    naoFaz: 'Não confirma autenticidade, composição nem funcionamento.',
    tipos: {
      defeito_aparente: { nome: 'Possível defeito', sempreConfirmar: true, atencao: true },
      detalhe: { nome: 'Detalhe do produto' },
      apresentacao: { nome: 'Apresentação da foto' }
    },
    bloco: { chave: 'comercial', titulo: 'Informações comerciais', campos: [
      { chave: 'nome_sugerido', rotulo: 'Nome sugerido', forma: 'linha' },
      { chave: 'categoria', rotulo: 'Categoria', forma: 'linha' },
      { chave: 'descricao_curta', rotulo: 'Descrição curta', forma: 'texto', copiar: true },
      { chave: 'descricao_completa', rotulo: 'Descrição para o catálogo', forma: 'texto', copiar: true },
      { chave: 'pontos_fortes', rotulo: 'Pontos fortes visíveis', forma: 'lista' },
      { chave: 'palavras_chave', rotulo: 'Palavras para busca', forma: 'lista', copiar: true }
    ] }
  },
  inspect: {
    id: 'inspect', nome: 'Vision Inspect', curto: 'Inspect', tema: 'Equipamento ou objeto',
    frase: 'Um equipamento ou objeto para registrar o estado.',
    devolve: ['Anomalias aparentes', 'Registro com data e foto', 'Pontos para inspeção humana'],
    naoFaz: 'Não é laudo nem diagnóstico. Quem conclui é um profissional.',
    tipos: {
      anomalia_aparente: { nome: 'Anomalia aparente', sempreConfirmar: true, atencao: true },
      desgaste_aparente: { nome: 'Desgaste aparente', sempreConfirmar: true, atencao: true },
      item_ausente: { nome: 'Item que parece faltar', sempreConfirmar: true, atencao: true },
      sem_alteracao: { nome: 'Sem alteração visível' },
      identificacao: { nome: 'Identificação' }
    },
    bloco: { chave: 'inspecao', titulo: 'Registro de inspeção', campos: [
      { chave: 'equipamento', rotulo: 'Objeto registrado', forma: 'linha' },
      { chave: 'estado_aparente', rotulo: 'Estado aparente', forma: 'opcao', opcoes: { sem_alteracao: 'Sem alteração visível', atencao: 'Pede atenção', alteracao: 'Alteração aparente', nao_avaliavel: 'Não dá para avaliar pela foto' } },
      { chave: 'partes_visiveis', rotulo: 'Partes que aparecem', forma: 'lista' },
      { chave: 'partes_nao_visiveis', rotulo: 'Partes que não aparecem', forma: 'lista' },
      { chave: 'pontos_para_inspecao', rotulo: 'Pontos para inspeção humana', forma: 'pontos',
        partes: { ponto: 'Ponto', conferir: 'O que conferir', quem: 'Quem confere' } }
    ] }
  },
  space: {
    id: 'space', nome: 'Vision Space', curto: 'Space', tema: 'Ambiente',
    frase: 'Um ambiente: loja, cozinha, escritório, obra, imóvel.',
    devolve: ['Objetos visíveis', 'Observações organizadas', 'Sugestões de melhoria visual'],
    naoFaz: 'Não avalia estrutura, norma de segurança nem instalações.',
    tipos: {
      organizacao: { nome: 'Organização' },
      circulacao: { nome: 'Circulação' },
      conservacao: { nome: 'Conservação aparente', sempreConfirmar: true, atencao: true },
      iluminacao: { nome: 'Iluminação' },
      risco_aparente: { nome: 'Risco aparente', sempreConfirmar: true, atencao: true }
    },
    bloco: { chave: 'ambiente', titulo: 'Ambiente', campos: [
      { chave: 'tipo_de_ambiente', rotulo: 'Tipo de ambiente', forma: 'linha' },
      { chave: 'organizacao', rotulo: 'Organização aparente', forma: 'opcao', opcoes: { organizado: 'Organizado', parcial: 'Parcialmente organizado', desorganizado: 'Desorganizado', nao_avaliavel: 'Não dá para avaliar pela foto' } },
      { chave: 'sugestoes', rotulo: 'Sugestões de melhoria visual', forma: 'pontos',
        partes: { sugestao: 'Sugestão', beneficio: 'Por que ajuda', esforco: 'Esforço' } }
    ] }
  },
  stock: {
    id: 'stock', nome: 'Vision Stock', curto: 'Stock', tema: 'Prateleira ou estoque',
    frase: 'Uma prateleira, gôndola, vitrine ou estoque.',
    devolve: ['Produtos visíveis', 'Possíveis espaços vazios', 'Observações de exposição'],
    naoFaz: 'Não substitui o inventário: conta só o que aparece na foto.',
    tipos: {
      espaco_vazio: { nome: 'Possível espaço vazio', sempreConfirmar: true, atencao: true },
      desalinhamento: { nome: 'Fora do lugar' },
      etiqueta: { nome: 'Etiqueta ou preço', sempreConfirmar: true },
      avaria_aparente: { nome: 'Avaria aparente', sempreConfirmar: true, atencao: true },
      exposicao: { nome: 'Exposição' }
    },
    bloco: { chave: 'prateleira', titulo: 'Prateleira', campos: [
      { chave: 'ocupacao', rotulo: 'Ocupação aparente', forma: 'opcao', opcoes: { cheia: 'Cheia', quase_cheia: 'Quase cheia', metade: 'Pela metade', quase_vazia: 'Quase vazia', nao_avaliavel: 'Não dá para avaliar pela foto' } },
      { chave: 'niveis', rotulo: 'Nível por nível', forma: 'pontos', partes: { nivel: 'Nível', situacao: 'O que aparece' } },
      { chave: 'reposicao', rotulo: 'Para repor ou conferir', forma: 'pontos', partes: { item: 'Item', motivo: 'Motivo' } }
    ] }
  }
};
export const ORDEM_MODULOS = ['product', 'inspect', 'space', 'stock'];

export const CONFIANCA = {
  alta: { nome: 'Visto com clareza', curto: 'clara' },
  media: { nome: 'Visto em parte', curto: 'parcial' },
  baixa: { nome: 'Pouca certeza', curto: 'incerta' }
};
export const PRIORIDADE = { alta: 'Prioridade alta', media: 'Prioridade média', baixa: 'Prioridade baixa' };
export const FONTE = { visivel: 'Visível na foto', texto_na_foto: 'Escrito na foto', estimativa: 'Estimativa' };
export const QUALIDADE = { boa: 'Foto boa', regular: 'Foto regular', ruim: 'Foto ruim' };
export const MUDANCA = { apareceu: 'Apareceu', sumiu: 'Sumiu', mudou: 'Mudou', igual: 'Continua igual' };
export const ESTADO = { ia: '', confirmado: 'Confirmado', corrigido: 'Corrigido', adicionado: 'Acrescentado', removido: 'Removido' };

/** Campo de uma lista de itens que pede confirmação e ainda não teve. */
export const pendente = (i) => Boolean(i.confirmar) && i.estado === 'ia';

/** Quantos pontos ainda dependem de uma pessoa: observações, características, mudanças e perguntas. */
export function contarPendencias(r) {
  if (!r) return 0;
  return [r.observacoes, r.caracteristicas, r.comparacao].reduce((n, l) => n + (l || []).filter(pendente).length, 0) +
    (r.perguntas || []).filter((p) => !p.resposta && p.estado !== 'removido').length;
}
