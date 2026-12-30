# MenuReal — arquitetura

Plataforma SaaS em que qualquer empresa transforma fotos de produtos em páginas interativas
(`menureal.com.br/p/…`), com 3D quando existe, e publica numa vitrine própria (`menureal.com.br/nome-da-loja`).

## 1. Visão geral

```
Navegador
  /p/<codigo>            página interativa do produto      public/assets/exp/
  /painel                painel de produtos e pontos       public/assets/painel/
  /  e  /<loja>          página inicial, vitrine e         public/index.html + app.js + style.css
                         configurações da loja
  <model-viewer> 4.4.0   3D (girar, zoom) e realidade aumentada
        │  /api/*
        ▼
Cloudflare Worker (src/worker.mjs)
  src/experiencias/                           páginas interativas (dados, fotos, IA, página pública)
  src/ia/                                     camada de provedores de IA que leem fotos
  src/api/*.mjs                               uma rota por assunto (cardápio, contas, modelo-3d…)
  src/lib/provedores-3d/                      camada de provedores de geração 3D (foto → GLB)
        │                    │                        │
        ▼                    ▼                        ▼
  D1 (SQLite)            KV "MODELOS"            Provedores externos
  lojas, produtos,       arquivos .glb, fotos    Anthropic ou OpenAI (leitura de fotos)
  experiencias, planos   (até 25 MB cada)        Meshy (3D por fotos)
```

Não há etapa de build: o que está em `public/` é o que o navegador baixa.

## 2. Contas e separação entre lojas

- Cada loja tem um `slug` (o endereço) e todas as linhas do banco levam esse `slug`.
- Login por e-mail e senha (hash com WebCrypto) gera um token assinado com validade de 30 dias.
  Toda rota que altera dados chama `autorizar(req, env, slug)`: o token precisa ser **da mesma loja**.
- Os arquivos ficam no KV com a chave `modelos/<slug>/…`, então uma loja não sobrescreve a de outra.
- O dono da plataforma usa o código mestre `MENUREAL_CODIGO` (variável secreta na Cloudflare).
- Limites de tentativas (login, cadastro, recuperação) na tabela `limites`.

## 3. Página interativa do produto

### Dados
- Tabela `experiencias`: uma linha por produto (`loja` + `produto`), com o `codigo` do link.
- Três versões do conteúdo na mesma linha:
  - `rascunho`: o que a loja está editando. Salva sozinho.
  - `publicado`: o que o cliente vê. Só muda no botão **Publicar**.
  - `base`: nome, preço e disponibilidade alterados no rascunho e ainda não publicados.
- Nome, preço, estoque e 3D continuam na tabela `produtos`. A página sempre mostra os valores atuais da vitrine.
- `versao` impede que duas abas sobrescrevam uma à outra: quem salva com versão antiga recebe aviso e escolhe.
- `situacao`: `rascunho`, `publicada` ou `inativa` (fora do ar, sem perder nada).
- As regras de tamanho e formato estão num arquivo só, `public/assets/exp/conteudo.mjs`, usado no servidor e no painel.

### Fotos
- O painel reduz cada foto em três tamanhos (2048, 1080 e 360 px) antes de enviar. O servidor confere os bytes,
  retira localização e dados da câmera e grava no KV.
- `foto.mjs → analisar()` descobre a cor do fundo e onde está o produto. Fundo liso: a página inteira assume aquela cor
  e a borda da foto some. Fundo comum: a foto aparece como é.
- Fotos que saíram do conteúdo são apagadas do KV na publicação seguinte.
- Posição dos pontos: fração da largura e da altura da foto (0 a 1). Por isso caem no mesmo lugar em qualquer tela.

### IA que lê fotos
- `src/ia/index.mjs → perguntar()` é a única porta. Provedor novo: um arquivo com o mesmo formato, registrado em `PROVEDORES`.
- `src/experiencias/ia.mjs` define o esquema JSON, as instruções e a conferência da resposta: caixa fora da foto, texto
  longo, ponto repetido ou campo desconhecido são recusados ou corrigidos no servidor.
- `semInvencao()` apaga frases com medida, potência, capacidade, preço, norma ou garantia que a loja não informou.
  Esses assuntos voltam como perguntas para a loja responder.
- Todo ponto da IA nasce como `sugestao`. O cliente só vê o que alguém conferiu.
- Falha de chave, crédito ou permissão desliga o botão da IA e avisa; criar pontos à mão continua funcionando.
  O dono testa a chave em **Equipe MenuReal → IA que lê as fotos**.

### Página pública (`/p/<codigo>`)
- `modelo.mjs` monta o HTML no servidor, com os textos de todos os pontos: abre rápido, aparece no Google e funciona sem
  JavaScript. A imagem do link (WhatsApp, Instagram) é feita na publicação.
- `explorador.mjs` conduz a foto com uma câmera (`camera.mjs`): cada ponto é uma parada e a régua leva de uma à outra.
- `tresd.mjs` só baixa o 3D quando a pessoa pede. Sem modelo, o botão 3D não existe.
- Eventos contados sem identificar ninguém: abriu, viu ponto, viu 3D, comprar, consultar, compartilhar.
- `?v=vitrine` é a versão compacta usada na página inicial; `/p/previa` é a mesma página dentro do painel.

### Painel (`/painel`)
- Preact, sem build. `rascunho.mjs` cuida de salvar, desfazer e conflito; `aba-*.mjs` são as telas do editor.
- Convive com o painel da vitrine: os dois podem estar abertos ao mesmo tempo. `app.js → juntarCatalogo()` compara o que
  a pessoa mudou com o que está no servidor antes de salvar.

### Segurança
- Toda rota chama `autorizar()`; uma loja não lê nem altera página, foto ou número de outra (há teste para isso).
- Páginas novas têm política de conteúdo própria (CSP): scripts, fontes, imagens e conexões só do próprio site.
- Textos da loja entram na página sempre escapados; links só `https`; o WhatsApp é montado pelo servidor.

## 4. Criação de produto 3D (foto → vitrine)

1. O lojista toca em **Criar produto 3D** (painel → Visão geral, Produtos ou Modelos 3D).
2. Escolhe o método:
   - **Foto única**: 1 foto; a IA estima as partes que não aparecem (o resultado avisa isso).
   - **Várias fotos**: 2 a 4 fotos de ângulos diferentes; mais fiel.
3. Envia as fotos (reduzidas no navegador para JPEG), informa nome, categoria, preço e a maior medida.
4. `POST /api/modelo-3d` confere o limite do plano, chama o provedor e registra a geração na tabela `geracoes`.
   O produto é criado como **rascunho** (`oculto: true`), que só a loja vê.
5. O navegador acompanha com `GET /api/modelo-3d?tarefa=…` a cada 5 s. Quando fica pronto, o servidor
   baixa o GLB, ajusta a escala real pela maior medida (`escalarGlb`) e guarda no KV.
6. O navegador deixa o arquivo mais leve (`public/otimizar.mjs`: texturas e geometria reduzidas) e envia a versão leve.
7. O lojista confere a prévia 3D e escolhe **Publicar na vitrine** ou **Manter como rascunho**.

Se a janela for fechada no meio, a geração continua no provedor. Ela aparece em
**Painel → Modelos 3D → Criações recentes** com o botão **Acompanhar**.

Nenhuma parte da interface simula a IA: sem provedor configurado, o assistente avisa e não deixa avançar.

### Camada de provedores (`src/lib/provedores-3d/`)

- `index.mjs` define o contrato (`criar`, `consultar`, `metodos`, `configurado`) e escolhe o provedor
  ativo pela variável `PROVEDOR_3D` (padrão `meshy`).
- `meshy.mjs` implementa a Meshy: `image-to-3d` (foto única) e `multi-image-to-3d` (várias fotos).
- A tarefa guardada é `provedor:metodo:id`. Assim cada geração sabe a quem perguntar, mesmo depois de trocar de provedor.
- **Para adicionar outro fornecedor:** crie `outro.mjs` com o mesmo formato, registre em `PROVEDORES`
  e defina `PROVEDOR_3D=outro`. Nenhuma outra parte do site muda.

## 5. Planos, créditos e limites

- Definição em `src/lib/banco.mjs` → `TIPOS_PLANO` (Fundador R$ 49, Loja R$ 99, Anual R$ 990), com:
  - `limite3d`: criações de 3D por fotos por mês (10 em todos; teste grátis: 2 no total);
  - `limiteProdutos`: produtos no catálogo (500 em todos).
  Mudar um número ali muda o limite do plano. O servidor confere nos dois pontos: ao gerar e ao salvar o catálogo.
- Consumo: `uso_3d` (por loja e mês) conta cada criação aceita pelo provedor; `geracoes` guarda o histórico
  (método, fotos, situação). O painel do dono mostra o total por mês e método, para comparar com a fatura do provedor.
- Assinaturas: pagamento pela **Kiwify**. O webhook (`/api/kiwify`, assinado com `KIWIFY_TOKEN`) ativa a loja
  no plano comprado e pausa em cancelamento, atraso, reembolso ou chargeback. **Upgrade ou downgrade** é
  comprar o outro plano na Kiwify (ou o dono mudar no painel): o tipo do plano muda e os limites valem na hora.
  Não existe cobrança feita pelo próprio MenuReal.

## 6. Arquivos e desempenho

- GLB e fotos ficam no **KV** (nunca no banco). O banco guarda só o endereço (`api/arquivo/…`).
- Modelos gerados passam por redução no navegador antes de publicar; arquivos enviados acima de 3 MB também.
- Na vitrine, o `<model-viewer>` dos cartões usa `loading="lazy"` e `reveal="auto"`: o 3D só baixa quando o
  cartão aparece na tela. Celulares com pouca memória mostram a foto no cartão.

## 7. O que falta configurar ou fazer (precisa de conta ou de decisão)

| Item | Situação | O que fazer |
|---|---|---|
| Chave da IA que lê fotos | Usa `ANTHROPIC_API_KEY` ou `OPENAI_API_KEY` | Cadastrar uma chave com créditos e testar em **Equipe MenuReal → IA que lê as fotos** (passo a passo no README, seção 0). |
| Chave do provedor 3D | Usa `MESHY_API_KEY` (já existente) | Conferir na Cloudflare → Workers → menureal-ar → Settings → Variables. |
| API v1 da Meshy | **Deixa de funcionar em 15/03/2027** (aviso na documentação da Meshy) | Atualizar `meshy.mjs` para os endpoints v2 antes dessa data. |
| Fila de processamento no servidor | Hoje o navegador acompanha e finaliza | Para finalizar sem ninguém com o painel aberto: Cloudflare Queues ou Cron chamando a finalização (Queues exige o plano pago de Workers). |
| Arquivos maiores que 25 MB | KV aceita até 25 MB por arquivo | Migrar o armazenamento para o **R2** (ativar na conta Cloudflare e trocar `guardarModelo`/`lerModelo` em `comum.mjs`). |
| Outro provedor de 3D | Estrutura pronta | Criar o arquivo do provedor (seção 4). |
| Pagamentos | Kiwify (conta da responsável legal) | Nada muda; preços e checkout continuam na Kiwify. |

## 8. Modelos da demonstração

Modelos reais com licença aberta (Khronos glTF Sample Assets): tênis (Shopify, CC BY 4.0), rádio e garrafa
(Microsoft, CC0), móveis (Wayfair, CC BY 4.0 / CC0). Créditos em `public/assets/demo/CREDITOS.txt` e
`public/assets/moveis/CREDITOS.txt`. As fotos de `public/assets/exp/demo/` foram geradas a partir desses modelos (créditos na mesma pasta).
Os preços da demonstração são fictícios.
