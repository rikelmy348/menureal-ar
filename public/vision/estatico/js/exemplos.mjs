/* =========================================================================
   Menu Real Vision: exemplos da demonstração e da página inicial
   Imagens ilustrativas criadas em 3D para este site e resultados escritos à
   mão, no mesmo formato de uma análise de verdade. Não passam pela IA.
   As caixas estão em pixels da imagem de 1600 × 1200.
   ========================================================================= */
const L = 1600, A = 1200;
const cx = (x1, y1, x2, y2) => [x1 / L, y1 / A, (x2 - x1) / L, (y2 - y1) / A];
const el = (nome, detalhe, quantidade, caixa, confianca = 'alta') => ({ nome, detalhe, quantidade, caixa, confianca });
const ca = (rotulo, valor, fonte = 'visivel', confianca = 'alta') => ({ rotulo, valor, fonte, confianca });

function montar({ modulo, titulo, resumo, elementos, caracteristicas, observacoes, perguntas, limites, acoes, chave, campos, foto = {} }) {
  const n = (l, letra, f = {}) => l.map((x, i) => ({ ...x, id: letra + (i + 1), estado: 'ia', ...(typeof f === 'function' ? f(x) : f) }));
  return {
    versao: 1, modulo, titulo, resumo, foto: { analisavel: true, qualidade: 'boa', problemas: [], dica: '', ...foto },
    elementos: n(elementos, 'e', (x) => ({ confirmar: x.confianca !== 'alta' })),
    caracteristicas: n(caracteristicas, 'c', (x) => ({ confirmar: x.confianca !== 'alta' || x.fonte === 'estimativa' })),
    observacoes: n(observacoes, 'o'),
    perguntas: n(perguntas, 'p', { resposta: '' }),
    limites, acoes: n(acoes, 'a'),
    bloco: { chave, campos: n(campos, 'b') }
  };
}

export const EXEMPLOS = {
  stock: {
    foto: '/vision/estatico/img/exemplo-stock.jpg', largura: L, altura: A,
    alt: 'Prateleira de mercado com sucos, leite, café, geleia, biscoitos e molho de tomate. Há um espaço vazio no nível do meio.',
    resumoCurto: 'Prateleira quase cheia, com um vão grande no nível do meio.',
    destaque: ['o1', 'o2', 'o3'],
    resultado: montar({
      modulo: 'stock', titulo: 'Prateleira de mercearia',
      resumo: 'Prateleira quase cheia e bem agrupada por produto. No nível do meio há um vão grande entre o café e a geleia, com um pacote de café deitado na beira.',
      elementos: [
        el('Suco de uva', 'Fileira da frente, no nível de cima; as garrafas da ponta aparecem cortadas', 7, cx(0, 62, 383, 330)),
        el('Suco de laranja', 'Fileira da frente, no nível de cima', 5, cx(383, 27, 803, 312)),
        el('Leite integral, 1 litro', 'Caixas alinhadas, no nível de cima', 8, cx(803, 22, 1522, 300)),
        el('Café torrado e moído, 500 g', 'Seis em pé e um deitado, no nível do meio', 7, cx(0, 485, 668, 652)),
        el('Geleia de morango, 250 g', 'Fileira da frente, no nível do meio', 6, cx(1002, 517, 1560, 703)),
        el('Biscoito de chocolate', 'Nível de baixo', 3, cx(122, 735, 460, 962)),
        el('Biscoito de aveia', 'Nível de baixo; mais uma caixa aparece na prateleira da esquerda', 3, cx(446, 757, 860, 1005)),
        el('Molho de tomate, 340 g', 'Latas em duas camadas; as de trás não dão para contar', 12, cx(852, 768, 1415, 1075), 'media')
      ],
      caracteristicas: [
        ca('Níveis visíveis', '3'),
        ca('Preços legíveis', 'De R$ 3,99 (molho) a R$ 18,90 (café), em 8 etiquetas', 'texto_na_foto'),
        ca('Exposição', 'Produtos agrupados por tipo, com a frente virada para o cliente'),
        ca('Material da prateleira', 'Parece metal pintado de branco', 'estimativa', 'media')
      ],
      observacoes: [
        { tipo: 'espaco_vazio', titulo: 'Vão entre o café e a geleia', visto: 'No nível do meio há um trecho sem produto, com largura de uns três pacotes de café.', significado: 'Falta de reposição, ou um espaço deixado de propósito.', prioridade: 'alta', confianca: 'alta', confirmar: true, caixa: cx(674, 410, 1000, 692) },
        { tipo: 'desalinhamento', titulo: 'Pacote de café deitado', visto: 'O último pacote da fileira está tombado de lado, na beira do vão.', significado: '', prioridade: 'media', confianca: 'alta', confirmar: false, caixa: cx(508, 545, 670, 654) },
        { tipo: 'etiqueta', titulo: 'Etiqueta da geleia torta', visto: 'A etiqueta de R$ 12,40 está inclinada no trilho, mas dá para ler.', significado: '', prioridade: 'baixa', confianca: 'alta', confirmar: true, caixa: cx(1230, 700, 1336, 752) },
        { tipo: 'exposicao', titulo: 'Pilha de molho incompleta', visto: 'A segunda camada de latas tem cinco unidades, contra sete na de baixo.', significado: 'Só o consumo do dia.', prioridade: 'baixa', confianca: 'media', confirmar: true, caixa: cx(1160, 845, 1416, 1076) }
      ],
      perguntas: [{ pergunta: 'O vão do nível do meio foi deixado de propósito?', motivo: 'Se foi, ele sai da lista de reposição.' }],
      limites: ['Quantas unidades existem atrás da primeira fileira.', 'Validade: nenhuma data aparece na foto.', 'Marcas: as embalagens não mostram o nome do fabricante.'],
      acoes: [
        { acao: 'Repor o vão do nível do meio', motivo: 'É o maior espaço sem produto da foto.', prioridade: 'alta' },
        { acao: 'Levantar o pacote de café deitado', motivo: 'Ele está na beira e pode cair.', prioridade: 'media' },
        { acao: 'Endireitar a etiqueta da geleia', motivo: 'Facilita a leitura do preço.', prioridade: 'baixa' }
      ],
      chave: 'prateleira', campos: [
        { chave: 'ocupacao', valor: 'quase_cheia' },
        { chave: 'niveis', itens: [{ nivel: 'De cima', situacao: 'Cheio: suco de uva, suco de laranja e leite' }, { nivel: 'Do meio', situacao: 'Café à esquerda, vão no centro e geleia à direita' }, { nivel: 'De baixo', situacao: 'Biscoitos cheios; molho com a pilha mais baixa à direita' }] },
        { chave: 'reposicao', itens: [{ item: 'Café 500 g', motivo: 'A fileira termina antes do vão' }, { item: 'Geleia de morango', motivo: 'Há espaço livre à esquerda dela' }] }
      ]
    })
  },

  inspect: {
    foto: '/vision/estatico/img/exemplo-inspect.jpg', largura: L, altura: A,
    alt: 'Bomba de água com motor azul sobre base de aço. Há ferrugem na entrada do cano e uma mancha molhada no chão.',
    resumoCurto: 'Conjunto de motor e bomba com ferrugem na entrada do cano e piso molhado embaixo.',
    destaque: ['o1', 'o2', 'o3'],
    resultado: montar({
      modulo: 'inspect', titulo: "Bomba d'água com motor",
      resumo: 'Conjunto de motor elétrico e bomba montado sobre base de aço. Há ferrugem na entrada do cano, piso molhado embaixo da bomba e um furo sem parafuso no flange de cima. Os três pontos pedem inspeção no local.',
      elementos: [
        el('Motor elétrico azul', 'Corpo com aletas, caixa de ligação em cima', 1, cx(350, 408, 815, 800)),
        el('Bomba', 'Corpo verde-azulado, com dois flanges', 1, cx(785, 440, 1100, 818)),
        el('Registro com volante vermelho', 'No cano vertical, acima da bomba', 1, cx(806, 0, 1000, 148)),
        el('Cano de entrada', 'Sai para a direita', 1, cx(1060, 640, 1600, 845)),
        el('Base de aço', 'Perfis cinza apoiados no piso', 1, cx(350, 700, 1300, 1050)),
        el('Cabo preto', 'Sai da caixa de ligação e segue pelo chão', 1, cx(0, 466, 572, 790))
      ],
      caracteristicas: [
        ca('Placa do motor', '"MOTOR TRIFÁSICO"; o restante está [ilegível]', 'texto_na_foto', 'media'),
        ca('Cor do motor', 'Azul'),
        ca('Piso', 'Parece concreto', 'estimativa', 'media')
      ],
      observacoes: [
        { tipo: 'anomalia_aparente', titulo: 'Ferrugem na entrada do cano', visto: 'O flange e o começo do cano da direita têm uma camada alaranjada, com partes da pintura soltas.', significado: 'Corrosão, talvez por umidade constante neste ponto.', prioridade: 'alta', confianca: 'alta', confirmar: true, caixa: cx(996, 594, 1278, 768) },
        { tipo: 'anomalia_aparente', titulo: 'Piso molhado embaixo da bomba', visto: 'Há uma mancha escura e brilhante no chão, logo abaixo da bomba e da base.', significado: 'Vazamento na vedação ou no flange, ou água de limpeza.', prioridade: 'alta', confianca: 'alta', confirmar: true, caixa: cx(664, 892, 1138, 1174) },
        { tipo: 'item_ausente', titulo: 'Furo sem parafuso no flange de cima', visto: 'Um dos furos da frente do flange claro está vazio; os outros têm parafuso.', significado: 'Parafuso que caiu ou não foi recolocado.', prioridade: 'alta', confianca: 'alta', confirmar: true, caixa: cx(886, 402, 980, 458) },
        { tipo: 'desgaste_aparente', titulo: 'Placa do motor manchada', visto: 'A parte de baixo da placa tem manchas que cobrem os números.', significado: '', prioridade: 'baixa', confianca: 'media', confirmar: true, caixa: cx(480, 584, 570, 670) },
        { tipo: 'sem_alteracao', titulo: 'Motor sem alteração visível', visto: 'Aletas, caixa de ligação e pés aparecem inteiros e com a pintura uniforme.', significado: '', prioridade: 'baixa', confianca: 'alta', confirmar: false, caixa: cx(350, 408, 815, 800) }
      ],
      perguntas: [{ pergunta: 'O piso foi lavado hoje?', motivo: 'Ajuda a separar vazamento de água de limpeza.' }, { pergunta: 'A bomba estava ligada na hora da foto?', motivo: 'Muda a urgência da mancha no piso.' }],
      limites: ['Se a bomba está funcionando e com qual pressão.', 'A parte de trás do motor e a vedação interna.', 'Potência e número de série: a placa não está legível.'],
      acoes: [
        { acao: 'Chamar um mecânico para olhar o flange de entrada', motivo: 'Há ferrugem com pintura solta perto da junta.', prioridade: 'alta' },
        { acao: 'Secar o piso e fotografar de novo depois', motivo: 'Mostra se a água volta.', prioridade: 'alta' },
        { acao: 'Conferir o parafuso do flange de cima', motivo: 'Um dos furos aparece vazio.', prioridade: 'alta' }
      ],
      chave: 'inspecao', campos: [
        { chave: 'equipamento', valor: "Conjunto de motor elétrico e bomba d'água" },
        { chave: 'estado_aparente', valor: 'alteracao' },
        { chave: 'partes_visiveis', itens: ['Motor', 'Caixa de ligação', 'Corpo da bomba', 'Flanges', 'Registro', 'Base'] },
        { chave: 'partes_nao_visiveis', itens: ['Traseira do motor', 'Vedação interna', 'Quadro elétrico'] },
        { chave: 'pontos_para_inspecao', itens: [{ ponto: 'Flange de entrada', conferir: 'Profundidade da ferrugem e aperto dos parafusos', quem: 'Mecânico de manutenção' }, { ponto: 'Vedação da bomba', conferir: 'Gotejamento com a bomba ligada', quem: 'Mecânico de manutenção' }, { ponto: 'Cabo no chão', conferir: 'Isolação, por estar perto da água', quem: 'Eletricista' }] }
      ]
    })
  },

  space: {
    foto: '/vision/estatico/img/exemplo-space.jpg', largura: L, altura: A,
    alt: 'Sala de espera com sofá azul, poltrona laranja e mesa de centro. Há caixas de papelão, um fio no chão e uma mancha na parede.',
    resumoCurto: 'Sala de espera clara, com caixas e um fio no caminho e uma mancha na parede.',
    destaque: ['o1', 'o2', 'o3'],
    resultado: montar({
      modulo: 'space', titulo: 'Sala de espera',
      resumo: 'Ambiente claro, com sofá, poltrona e mesa de centro bem posicionados. Do lado direito, três caixas e um fio solto ocupam a passagem, e a parede tem uma mancha perto do rodapé.',
      elementos: [
        el('Sofá azul', 'Curvo, encostado na parede do fundo', 1, cx(520, 542, 985, 790)),
        el('Poltrona laranja', 'Perto da janela', 1, cx(124, 506, 474, 832)),
        el('Mesa de centro', 'Com dois vasos de flores e papéis em cima', 1, cx(382, 588, 736, 892)),
        el('Caixas de papelão', 'Duas empilhadas e uma no chão, todas fechadas', 3, cx(970, 653, 1384, 1196)),
        el('Quadros', 'Na parede do fundo', 2, cx(676, 198, 978, 408)),
        el('Luminária de pé', 'Apagada, com a base atrás das caixas', 1, cx(1038, 286, 1152, 664)),
        el('Janela', 'À esquerda, com luz natural', 1, cx(0, 88, 274, 530))
      ],
      caracteristicas: [ca('Piso', 'Tábuas com aparência de madeira', 'estimativa', 'media'), ca('Luz', 'Natural, vinda da esquerda'), ca('Paredes', 'Claras, em tom de creme')],
      observacoes: [
        { tipo: 'circulacao', titulo: 'Caixas no meio da passagem', visto: 'Três caixas de papelão ocupam o piso do lado direito, na frente da luminária.', significado: '', prioridade: 'alta', confianca: 'alta', confirmar: false, caixa: cx(970, 653, 1384, 1196) },
        { tipo: 'risco_aparente', titulo: 'Fio solto no chão', visto: 'Um fio preto atravessa o piso, do canto direito até a frente da sala.', significado: 'Causa de tropeço para quem passa.', prioridade: 'alta', confianca: 'alta', confirmar: true, caixa: cx(528, 838, 1598, 1198) },
        { tipo: 'conservacao', titulo: 'Mancha na parede, perto do rodapé', visto: 'Há uma mancha amarelada de borda irregular no canto direito da parede do fundo.', significado: 'Umidade ou infiltração. Só uma avaliação no local confirma.', prioridade: 'media', confianca: 'alta', confirmar: true, caixa: cx(1212, 508, 1598, 796) },
        { tipo: 'organizacao', titulo: 'Quadro torto', visto: 'O quadro da direita está inclinado em relação ao outro.', significado: '', prioridade: 'baixa', confianca: 'alta', confirmar: false, caixa: cx(822, 198, 978, 408) }
      ],
      perguntas: [{ pergunta: 'As caixas ficam aqui ou são de uma entrega de hoje?', motivo: 'Se ficam, vale separar um lugar para elas.' }],
      limites: ['Se há infiltração na parede.', 'Se o fio está ligado na tomada.', 'As medidas da sala.'],
      acoes: [
        { acao: 'Tirar as caixas da passagem', motivo: 'Libera a circulação até o sofá.', prioridade: 'alta' },
        { acao: 'Prender o fio na parede ou no rodapé', motivo: 'Ele cruza o caminho das pessoas.', prioridade: 'alta' },
        { acao: 'Chamar um profissional para ver a mancha', motivo: 'A foto não mostra a causa.', prioridade: 'media' }
      ],
      chave: 'ambiente', campos: [
        { chave: 'tipo_de_ambiente', valor: 'Sala de espera ou recepção' },
        { chave: 'organizacao', valor: 'parcial' },
        { chave: 'sugestoes', itens: [{ sugestao: 'Acender a luminária no canto', beneficio: 'O lado direito está mais escuro que o da janela', esforco: 'Baixo' }, { sugestao: 'Alinhar os dois quadros', beneficio: 'Deixa a parede principal mais cuidada', esforco: 'Baixo' }, { sugestao: 'Pôr um aparador onde estão as caixas', beneficio: 'O canto ganha uso e a passagem fica livre', esforco: 'Médio' }] }
      ]
    })
  },

  product: {
    foto: '/vision/estatico/img/exemplo-product.jpg', largura: L, altura: A,
    alt: 'Tênis azul de cadarço preto e solado branco sobre uma mesa de madeira. Há uma marca escura na ponta do solado.',
    resumoCurto: 'Tênis esportivo azul com solado branco. Há uma marca escura na ponta do solado.',
    destaque: ['o1', 'o2', 'o3'],
    resultado: montar({
      modulo: 'product', titulo: 'Tênis esportivo azul',
      resumo: 'Tênis de cano baixo, azul, com cadarço preto e solado branco. O solado traz a palavra "FOAM" em relevo e tem uma marca escura perto da ponta, que vale conferir antes de anunciar.',
      elementos: [
        el('Cabedal azul', 'Tecido com textura de trama', 1, cx(358, 326, 1334, 872)),
        el('Solado branco', 'Inteiriço, com textura granulada', 1, cx(334, 620, 1346, 944)),
        el('Cadarço preto', 'Passado em quatro ilhoses deste lado', 1, cx(630, 424, 966, 668)),
        el('Alças de tecido', 'Uma no calcanhar e uma na lingueta', 2, cx(394, 264, 736, 428)),
        el('Aplicações azul-escuras', 'Duas, costuradas na lateral', 2, cx(594, 578, 854, 802))
      ],
      caracteristicas: [
        ca('Cor', 'Azul, com detalhes em azul-escuro e preto'),
        ca('Texto no solado', 'FOAM', 'texto_na_foto'),
        ca('Fechamento', 'Cadarço'),
        ca('Material do cabedal', 'Parece malha ou tecido trançado', 'estimativa', 'media'),
        ca('Material das aplicações', 'Parece sintético brilhante', 'estimativa', 'media')
      ],
      observacoes: [
        { tipo: 'defeito_aparente', titulo: 'Marca escura na ponta do solado', visto: 'Há uma marca escura e irregular no lado branco do solado, perto do bico.', significado: 'Sujeira ou sinal de uso.', prioridade: 'alta', confianca: 'media', confirmar: true, caixa: cx(1114, 836, 1294, 914) },
        { tipo: 'detalhe', titulo: 'Palavra em relevo no solado', visto: 'Perto do calcanhar aparece "FOAM" em relevo, na cor do próprio solado.', significado: '', prioridade: 'media', confianca: 'alta', confirmar: false, caixa: cx(392, 722, 588, 802) },
        { tipo: 'apresentacao', titulo: 'Fundo com outros objetos', visto: 'Atrás do tênis aparecem uma caixa de papelão e um vaso, desfocados.', significado: 'Distração no anúncio. Um fundo liso destaca mais o produto.', prioridade: 'baixa', confianca: 'alta', confirmar: false, caixa: cx(118, 158, 712, 448) }
      ],
      perguntas: [{ pergunta: 'O tênis é novo?', motivo: 'Muda a leitura da marca no solado e o texto do anúncio.' }, { pergunta: 'Quais tamanhos estão disponíveis?', motivo: 'A numeração não aparece na foto.' }],
      limites: ['Numeração e marca do fabricante.', 'O outro pé, a parte de baixo e o interior.', 'Composição exata dos materiais.'],
      acoes: [
        { acao: 'Limpar o solado e fotografar de novo', motivo: 'Mostra se a marca sai.', prioridade: 'alta' },
        { acao: 'Fotografar o par e a sola', motivo: 'São as dúvidas mais comuns de quem compra.', prioridade: 'media' }
      ],
      chave: 'comercial', campos: [
        { chave: 'nome_sugerido', valor: 'Tênis esportivo azul com solado branco' },
        { chave: 'categoria', valor: 'Calçados, tênis' },
        { chave: 'descricao_curta', valor: 'Tênis azul de cano baixo, com cadarço preto e solado branco.' },
        { chave: 'descricao_completa', valor: 'Tênis de cano baixo na cor azul, com textura de trama no cabedal e duas aplicações em azul-escuro na lateral. Fecha com cadarço preto e tem alças de tecido no calcanhar e na lingueta, que ajudam a calçar. O solado é branco e inteiriço.' },
        { chave: 'pontos_fortes', itens: ['Alças para calçar', 'Solado inteiriço', 'Detalhes na lateral'] },
        { chave: 'palavras_chave', itens: ['tênis azul', 'tênis esportivo', 'solado branco', 'cadarço preto'] }
      ]
    })
  }
};
