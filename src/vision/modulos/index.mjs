/* =========================================================================
   Menu Real Vision: instruções de cada módulo para a IA
   Os nomes, tipos e campos ficam em public/vision/estatico/js/catalogo.mjs.
   ========================================================================= */
import { MODULOS, ORDEM_MODULOS } from '../../../public/vision/estatico/js/catalogo.mjs';

export const INSTRUCOES_DO_MODULO = {
  product: `Objetivo: ajudar a empresa a cadastrar e vender o produto com informação correta.
- "elementos": o produto e as partes que importam (ex.: alça, sola, tampa, rótulo).
- "caracteristicas": tipo, cor, material aparente, acabamento, formato, itens incluídos, textos do rótulo. Material pela aparência é "estimativa" ("parece couro").
- "observacoes": possíveis defeitos aparentes (risco, mancha, costura solta, amassado) e detalhes que mudam a venda. Brilho, sombra ou reflexo não é defeito: na dúvida, confiança baixa.
- "comercial": texto pronto para o catálogo, usando só o que se vê ou está escrito na foto. Nada de "alta qualidade", "o melhor", medidas, garantia ou material não confirmado. "descricao_curta" tem uma frase; "descricao_completa", de 2 a 4 frases.`,
  inspect: `Objetivo: registrar o estado aparente de um equipamento ou objeto e apontar o que uma pessoa precisa inspecionar.
- "elementos": o objeto e as partes visíveis.
- "observacoes": o que parece diferente do esperado (trinca, corrosão, vazamento, deformação, peça solta ou ausente, cabo exposto), sempre como aparência. Se uma parte importante está nítida e sem alteração visível, registre com o tipo "sem_alteracao".
- "caracteristicas": identificação legível (marca, modelo, número de série, etiquetas), cor, tipo.
- "inspecao.pontos_para_inspecao": pontos concretos para um humano conferir no local. "conferir" diz o que olhar ou medir; "quem" diz o tipo de profissional.
- "inspecao.estado_aparente": use "sem_alteracao" só se as partes principais aparecem nítidas; caso contrário, "nao_avaliavel" ou "atencao".
- Nunca escreva que o equipamento está seguro, aprovado, condenado ou apto para uso.`,
  space: `Objetivo: dar uma leitura organizada de um ambiente e sugerir melhorias visuais.
- "elementos": móveis, equipamentos e objetos visíveis que importam para o uso do lugar.
- "caracteristicas": tipo de piso, cores, fontes de luz, pontos de entrada, no que for visível.
- "observacoes": organização, circulação, conservação aparente, iluminação e riscos aparentes (fio solto no caminho, objeto obstruindo passagem). Trinca, mancha ou umidade é só aparência: peça avaliação profissional.
- "ambiente.sugestoes": melhorias visuais que a própria equipe consegue fazer ou orçar. "esforco" é "baixo", "médio" ou "alto".`,
  stock: `Objetivo: ler uma prateleira, gôndola, vitrine ou estoque.
- "elementos": cada grupo de produto visível (um item por tipo de produto, não por unidade). "quantidade" é o número de unidades visíveis na frente. A caixa envolve o grupo.
- "observacoes": possíveis espaços vazios (com a caixa no vão), itens fora do lugar, etiquetas de preço ausentes, viradas ou ilegíveis, embalagens com avaria aparente. Um vão pode ser proposital: por isso é "possível".
- "caracteristicas": tipo de prateleira, número de níveis visíveis, forma de exposição.
- "prateleira.niveis": de cima para baixo, só os níveis que aparecem.
- "prateleira.reposicao": o que parece precisar de reposição ou conferência.
- Não some com estoque interno: você só vê a frente.`
};

export const ESCOLHA_DO_MODULO = `Escolha o tipo de análise mais útil para a foto de uma empresa:
${ORDEM_MODULOS.map((id) => `- ${id}: ${MODULOS[id].tema.toLowerCase()}. ${MODULOS[id].frase}`).join('\n')}
Um produto isolado, mesmo com defeito, é "product". Máquina, aparelho, veículo, instalação ou peça em uso é "inspect". Vários produtos expostos ou guardados é "stock". O lugar como um todo é "space".
"motivo" tem uma frase curta que diz o que aparece na foto, sem identificar pessoas.`;

export { MODULOS, ORDEM_MODULOS };
export const ehModulo = (v) => ORDEM_MODULOS.includes(v);
