# MenuReal 3D — arquitetura

Plataforma SaaS em que qualquer loja de produtos físicos transforma fotos em produtos 3D
interativos e publica numa vitrine própria (`menureal.com.br/nome-da-loja`).

## 1. Visão geral

```
Navegador (cliente da loja e lojista)
  public/index.html + app.js + style.css     página inicial, vitrine, visualizador 3D, painel, assistente
  <model-viewer> 4.4.0                       3D (girar, zoom, tela cheia) e realidade aumentada
        │  /api/*
        ▼
Cloudflare Worker (src/worker.mjs)
  src/api/*.mjs                               uma rota por assunto (cardápio, contas, modelo-3d…)
  src/lib/provedores-3d/                      camada de provedores de geração 3D (foto → GLB)
        │                    │                        │
        ▼                    ▼                        ▼
  D1 (SQLite)            KV "MODELOS"            Provedor externo (hoje: Meshy)
  lojas, produtos,       arquivos .glb, fotos    gera o modelo de forma assíncrona
  gerações, uso, planos  (até 25 MB cada)
```

## 2. Contas e separação entre lojas

- Cada loja tem um `slug` (o endereço) e todas as linhas do banco levam esse `slug`.
- Login por e-mail e senha (hash com WebCrypto) gera um token assinado com validade de 30 dias.
  Toda rota que altera dados chama `autorizar(req, env, slug)`: o token precisa ser **da mesma loja**.
- Os arquivos ficam no KV com a chave `modelos/<slug>/…`, então uma loja não sobrescreve a de outra.
- O dono da plataforma usa o código mestre `MENUREAL_CODIGO` (variável secreta na Cloudflare).
- Limites de tentativas (login, cadastro, recuperação) na tabela `limites`.

## 3. Criação de produto 3D (foto → vitrine)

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

## 4. Planos, créditos e limites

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

## 5. Arquivos e desempenho

- GLB e fotos ficam no **KV** (nunca no banco). O banco guarda só o endereço (`api/arquivo/…`).
- Modelos gerados passam por redução no navegador antes de publicar; arquivos enviados acima de 3 MB também.
- Na vitrine, o `<model-viewer>` dos cartões usa `loading="lazy"` e `reveal="auto"`: o 3D só baixa quando o
  cartão aparece na tela. Celulares com pouca memória mostram a foto no cartão.

## 6. O que falta configurar ou fazer (precisa de conta ou de decisão)

| Item | Situação | O que fazer |
|---|---|---|
| Chave do provedor 3D | Usa `MESHY_API_KEY` (já existente) | Conferir na Cloudflare → Workers → menureal-ar → Settings → Variables. |
| API v1 da Meshy | **Deixa de funcionar em 15/03/2027** (aviso na documentação da Meshy) | Atualizar `meshy.mjs` para os endpoints v2 antes dessa data. |
| Fila de processamento no servidor | Hoje o navegador acompanha e finaliza | Para finalizar sem ninguém com o painel aberto: Cloudflare Queues ou Cron chamando a finalização (Queues exige o plano pago de Workers). |
| Arquivos maiores que 25 MB | KV aceita até 25 MB por arquivo | Migrar o armazenamento para o **R2** (ativar na conta Cloudflare e trocar `guardarModelo`/`lerModelo` em `comum.mjs`). |
| Outro provedor de 3D | Estrutura pronta | Criar o arquivo do provedor (seção 3). |
| Pagamentos | Kiwify (conta da responsável legal) | Nada muda; preços e checkout continuam na Kiwify. |

## 7. Modelos da demonstração

Modelos reais com licença aberta (Khronos glTF Sample Assets): tênis (Shopify, CC BY 4.0), rádio e garrafa
(Microsoft, CC0), móveis (Wayfair, CC BY 4.0 / CC0). Créditos em `public/assets/demo/CREDITOS.txt` e
`public/assets/moveis/CREDITOS.txt`. Os preços da demonstração são fictícios.
