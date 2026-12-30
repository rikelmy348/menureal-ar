/* =========================================================================
   Menu Real Vision: conhecimento por setor
   Orientações curtas que entram nas instruções da IA conforme o ramo da
   empresa. São escritas e revisadas por pessoas; a IA não muda este arquivo.
   Para um setor novo, acrescente uma linha aqui.
   ========================================================================= */
export const SETORES = {
  varejo: { nome: 'Loja ou comércio', dicas: {
    product: 'Descreva pensando em quem compra pela internet: material aparente, acabamento, cor e itens incluídos que aparecem na foto.',
    stock: 'Repare em etiquetas de preço ausentes ou viradas e em produtos fora da linha da frente.' } },
  mercado: { nome: 'Mercado ou mercearia', dicas: {
    stock: 'Repare em frentes vazias, produtos deitados, embalagens amassadas e etiquetas de preço. Não afirme validade: só diga se a data está legível.',
    space: 'Repare em corredores obstruídos, caixas no chão e sinalização.' } },
  alimentacao: { nome: 'Restaurante ou alimentação', dicas: {
    space: 'Repare em bancadas, circulação e itens fora do lugar. Não avalie higiene ou segurança alimentar como certa: aponte o que se vê e peça conferência.',
    inspect: 'Em equipamentos de cozinha, repare em vedações, crostas, amassados e cabos aparentes.' } },
  moveis: { nome: 'Móveis e marcenaria', dicas: {
    product: 'Repare em alinhamento de portas e gavetas, veios, bordas, puxadores e riscos. Não afirme o tipo de madeira só pela aparência.',
    inspect: 'Repare em lascas, bordas descoladas, folgas desiguais e ferragens aparentes.' } },
  industria: { nome: 'Indústria e manutenção', dicas: {
    inspect: 'Repare em corrosão, vazamentos aparentes, fixações ausentes, cabos expostos, etiquetas de identificação e proteções. Placas e números de série: transcreva só o que estiver legível.' } },
  assistencia: { nome: 'Assistência técnica', dicas: {
    inspect: 'Registre o estado de entrada do aparelho: riscos, trincas, amassados, peças faltando e etiquetas. Diga o que não aparece na foto.' } },
  veiculos: { nome: 'Veículos e oficinas', dicas: {
    inspect: 'Repare em amassados, riscos, trincas, desalinhamentos, pneus e fluidos aparentes. Não estime valor de reparo.' } },
  imoveis: { nome: 'Imóveis e facilities', dicas: {
    space: 'Repare em infiltrações aparentes, trincas, pintura, pisos, iluminação e circulação. Trinca ou mancha nunca vira diagnóstico: peça avaliação profissional.' } },
  construcao: { nome: 'Construção e reformas', dicas: {
    space: 'Repare em organização do canteiro, materiais espalhados e acabamento. Não conclua sobre estrutura nem sobre norma de segurança.',
    inspect: 'Repare em prumo aparente, falhas de rejunte, trincas e acabamento.' } },
  outro: { nome: 'Outro ramo', dicas: {} }
};
export function limparSegmento(v) { return Object.prototype.hasOwnProperty.call(SETORES, v) ? v : 'outro'; }
export function dicaDoSetor(segmento, modulo) {
  const s = SETORES[segmento];
  return (s && s.dicas[modulo]) || '';
}
