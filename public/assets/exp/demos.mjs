/* =========================================================================
   MenuReal: produtos de demonstração
   Usam o mesmo formato e a mesma página dos produtos das lojas. Aparecem sempre
   marcados como demonstração, sem botão de compra.
   ========================================================================= */
import { FOTOS } from './demo/fotos.mjs';

const foto = (id, arquivo, legenda = '') => ({ id, legenda, ...FOTOS[arquivo] });
const ponto = (foto_, id, x, y, area, categoria, titulo, texto, dados = []) => ({ id, foto: foto_, x, y, area, categoria, titulo, texto, dados: dados.map(([nome, valor]) => ({ nome, valor })), situacao: 'publicado' });
const pares = (l) => l.map(([nome, valor]) => ({ nome, valor })), blocos = (l) => l.map(([titulo, texto]) => ({ titulo, texto }));

export const DEMOS = {
  'demo-tenis': {
    ramo: 'Calçados', credito: 'Modelo 3D: Shopify, CC BY 4.0',
    produto: { nome: 'Tênis Maré', categoria: 'Calçados', preco: 349.9, modelo: 'assets/demo/tenis.glb' },
    conteudo: {
      descricao: 'Tênis de malha para o dia inteiro, do trabalho à caminhada.\n\nO cabedal é uma peça única de malha, sem costura na ponta. Por isso não marca o pé e seca rápido depois da lavagem. A entressola é mais alta no calcanhar e afina até a ponta.',
      fotos: [foto('lateral', 'tenis-1', 'De lado'), foto('frente', 'tenis-3', 'De frente'), foto('cima', 'tenis-2', 'De cima')],
      pontos: [
        ponto('lateral', 'alca', 0.187, 0.338, [0.1, 0.13], 'funcao', 'Alça no calcanhar', 'Segure aqui para calçar sem amassar a parte de trás.'),
        ponto('lateral', 'sola', 0.262, 0.683, [0.22, 0.12], 'conforto', 'Entressola alta', 'Mais espuma no calcanhar, onde o passo começa.', [['Altura no calcanhar', '32 mm'], ['Altura na ponta', '22 mm']]),
        ponto('lateral', 'faixas', 0.437, 0.562, [0.2, 0.2], 'acabamento', 'Faixas costuradas', 'Duas faixas em tom escuro, com pesponto aparente. Elas firmam o meio do pé quando o cadarço aperta.'),
        ponto('lateral', 'malha', 0.72, 0.602, [0.2, 0.17], 'material', 'Malha vazada', 'A trama tem furinhos por toda a parte de cima, para o pé respirar.', [['Composição', '100% poliéster']]),
        ponto('frente', 'cadarco', 0.505, 0.412, [0.26, 0.24], 'funcao', 'Cadarço preso no meio', 'Uma tira na lingueta segura o cadarço no centro, e a lingueta não escorrega para o lado.'),
        ponto('frente', 'puxador', 0.447, 0.235, [0.13, 0.16], 'detalhe', 'Alça na lingueta', 'A mesma fita da parte de trás. Também serve para pendurar o tênis para secar.'),
        ponto('cima', 'interior', 0.29, 0.452, [0.26, 0.24], 'conforto', 'Colarinho acolchoado', 'O forro escuro sobe até a borda, sem costura encostando no tornozelo.')
      ],
      destaques: ['Cabedal de uma peça só, sem costura na ponta', 'Alças na frente e atrás para calçar com uma mão', 'Vai na máquina, em água fria'],
      materiais: pares([['Cabedal', 'Malha de poliéster'], ['Entressola', 'EVA'], ['Forro', 'Têxtil']]),
      specs: pares([['Numeração', '34 ao 44'], ['Peso', '238 g (pé 39)'], ['Diferença de altura', '10 mm'], ['Cores', 'Azul, rosa e preto']]),
      extras: blocos([['Troca e devolução', 'Troca grátis em até 30 dias, com o tênis sem uso.'], ['Como lavar', 'Tire o cadarço e lave na máquina em ciclo delicado, com água fria. Seque à sombra.']]),
      disponibilidade: 'disponivel', prazo: 'envio em 1 dia útil'
    }
  },
  'demo-sofa': {
    ramo: 'Móveis', credito: 'Modelo 3D: Wayfair, LLC (Eric Chadwick), CC BY 4.0',
    produto: { nome: 'Sofá Enseada', categoria: 'Sofás', preco: 4290, precoDe: 4890, modelo: 'assets/moveis/sofa-veludo.glb' },
    conteudo: {
      descricao: 'Um sofá em curva, com braço de um lado só.\n\nA curva aproxima quem está sentado nas pontas e deixa a conversa mais fácil. O lado sem braço vira apoio para as pernas.',
      fotos: [foto('inteiro', 'sofa-1', 'Inteiro'), foto('ponta', 'sofa-2', 'A ponta'), foto('perto', 'sofa-3', 'De perto')],
      pontos: [
        ponto('inteiro', 'chaise', 0.19, 0.468, [0.28, 0.22], 'conforto', 'Ponta para esticar', 'O assento fica mais fundo deste lado. Dá para sentar de lado e esticar as pernas.', [['Profundidade aqui', '102 cm']]),
        ponto('inteiro', 'encosto', 0.6, 0.355, [0.36, 0.2], 'estrutura', 'Encosto que sobe', 'Começa baixo na ponta e sobe até o braço, então não fecha a sala.'),
        ponto('inteiro', 'braco', 0.9, 0.47, [0.16, 0.36], 'estrutura', 'Braço de um lado só', 'Apoio firme à direita e entrada livre pela esquerda.'),
        ponto('ponta', 'veludo', 0.42, 0.6, [0.34, 0.24], 'material', 'Veludo', 'Muda de tom conforme a luz e o sentido em que a mão passa.', [['Composição', '100% poliéster'], ['Cor', 'Azul-petróleo']]),
        ponto('ponta', 'borda', 0.27, 0.775, [0.3, 0.2], 'acabamento', 'Borda arredondada', 'O tecido desce do assento até a base sem quina, bom para casa com criança.'),
        ponto('perto', 'pespe', 0.655, 0.62, [0.2, 0.34], 'acabamento', 'Pés de metal', 'Finos e inclinados, com ponteira clara que protege o piso.', [['Altura do vão', '17 cm']])
      ],
      destaques: ['Curva que junta a conversa', 'Vão livre de 17 cm: o robô aspirador passa embaixo', 'Entra em porta de 80 cm, com os pés desmontados'],
      medidas: { largura: 219, profundidade: 102, altura: 79 },
      materiais: pares([['Revestimento', 'Veludo de poliéster'], ['Estrutura', 'Eucalipto de reflorestamento'], ['Pés', 'Aço com pintura preta']]),
      specs: pares([['Lugares', '3'], ['Peso', '58 kg'], ['Suporta', '120 kg por lugar'], ['Montagem', 'Só os pés']]),
      extras: blocos([['Entrega', 'Levamos até a sala e montamos os pés.'], ['Cuidados', 'Aspire com o bico macio. Em caso de respingo, seque com um pano sem esfregar.']]),
      disponibilidade: 'encomenda', prazo: 'pronto em 25 dias'
    }
  },
  'demo-radio': {
    ramo: 'Eletrônicos', credito: 'Modelo 3D: Microsoft, CC0 1.0',
    produto: { nome: 'Rádio Concha', categoria: 'Áudio', preco: 589, modelo: 'assets/demo/radio.glb' },
    conteudo: {
      descricao: 'Rádio portátil com som para os dois lados e visor que dá para ler de longe.',
      fotos: [foto('frente', 'radio-1', 'De frente'), foto('perto', 'radio-3', 'De perto'), foto('cima', 'radio-2', 'De cima')],
      pontos: [
        ponto('frente', 'grelha', 0.215, 0.76, [0.24, 0.3], 'tecnologia', 'Som para os dois lados', 'Uma grelha em cada lateral espalha o som pela sala.', [['Potência', '2 × 10 W']]),
        ponto('frente', 'alca', 0.4, 0.222, [0.42, 0.12], 'funcao', 'Alça inteira', 'Um arco firme, da mesma peça do corpo. Leva o rádio com uma mão.'),
        ponto('frente', 'visor', 0.625, 0.577, [0.26, 0.2], 'tecnologia', 'Visor iluminado', 'Mostra a estação ou a faixa em letras grandes.'),
        ponto('frente', 'antena', 0.665, 0.262, [0.2, 0.3], 'funcao', 'Antena que recolhe', 'Gira na base para achar a melhor posição.', [['Faixa', 'FM 87,5 a 108 MHz']]),
        ponto('perto', 'botoes', 0.52, 0.372, [0.32, 0.26], 'funcao', 'Botões ao alcance', 'Tocar, voltar e avançar ficam em volta do visor.'),
        ponto('perto', 'furos', 0.8, 0.79, [0.3, 0.3], 'acabamento', 'Metal perfurado', 'A grelha é de metal, com furos pequenos que seguram a poeira.'),
        ponto('cima', 'tampa', 0.52, 0.4, [0.5, 0.36], 'funcao', 'Tampa de CD', 'Abre por cima, com um toque na borda da frente.')
      ],
      destaques: ['Toca rádio, CD e Bluetooth', 'Bateria para um dia de praia', 'Letras do visor com 2 cm de altura'],
      medidas: { largura: 31.5, profundidade: 32, altura: 31 },
      materiais: pares([['Corpo', 'ABS'], ['Grelhas', 'Alumínio']]),
      specs: pares([['Potência', '2 × 10 W'], ['Bateria', '12 horas'], ['Conexões', 'Bluetooth, FM, CD e entrada auxiliar'], ['Carga', 'USB-C']]),
      disponibilidade: 'poucas', prazo: ''
    }
  }
};

export function demonstracao(codigo, limparConteudo, versaoPublica) {
  const x = DEMOS[codigo];
  if (!x) return null;
  const c = versaoPublica(limparConteudo(x.conteudo, (u) => (/^assets\/exp\/demo\/[\w-]+\.webp$/.test(u || '') ? u : '')));
  return { ...c, codigo, demo: true, ramo: x.ramo, credito: x.credito,
    produto: { id: codigo, precoDe: 0, esgotado: false, parcelas: null, tamanhos: [], ...x.produto },
    loja: { slug: '', nome: 'Demonstração', tipo: 'produtos', whatsapp: '', logo: '', cor: '', destaque: '', fonte: 'moderno', marca: true } };
}
