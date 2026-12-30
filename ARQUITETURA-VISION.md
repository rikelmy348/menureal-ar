# Menu Real Vision: arquitetura

Inteligência visual artificial para empresas. A pessoa envia uma foto, a IA devolve uma análise
estruturada, uma pessoa confere o que ficou em dúvida e o resultado vira relatório.

O MenuReal 3D (catálogo 3D das lojas) continua no mesmo site e é descrito em [ARQUITETURA.md](ARQUITETURA.md).
Os dois produtos dividem a hospedagem e o banco, mas não dividem tabelas, contas nem arquivos.

| Endereço | O que abre |
|---|---|
| `/` | Página inicial: Vision (padrão) ou MenuReal 3D. O dono escolhe no painel, sem publicar de novo |
| `/vision` | Apresentação do Vision |
| `/vision/demonstracao` | Demonstração com quatro resultados prontos. Não usa IA e avisa isso o tempo todo |
| `/vision/criar-conta`, `/vision/entrar`, `/vision/recuperar`, `/vision/convite` | Acesso |
| `/vision/app/...` | Aplicativo da empresa |
| `/vision/r/<segredo>` | Relatório compartilhado por link |
| `/vision/dono` | Painel do dono da plataforma (código `MENUREAL_CODIGO`) |
| `/vision/termos` | Termos e privacidade |
| `/3d`, `/criar`, `/<loja>` | MenuReal 3D. O endereço das lojas não mudou |

## 1. O que foi analisado e o que foi decidido

O projeto sugeria Next.js, TypeScript, Tailwind e Supabase, ou alternativas justificadas. O Vision foi
construído sobre o que o MenuReal já tinha (Cloudflare Workers, D1 e KV) por estes motivos:

- **Já funciona e já publica sozinho.** Trocar a base pediria contas novas em outros serviços, outra
  forma de publicar e uma migração das lojas que estão no ar.
- **Atende o que o projeto pede:** banco relacional com transação, arquivos privados, segredos só no
  servidor, tarefa agendada e publicação pelo GitHub.
- **Custo inicial zero.** O plano gratuito da Cloudflare aguenta o começo. O gasto de verdade é a IA.
- **A tela não precisa de servidor próprio.** É um aplicativo de telas em Preact, sem etapa de
  compilação: o que está no repositório é o que roda no navegador.

O que foi reaproveitado do MenuReal: tabela de limites de tentativas, configuração em banco, hash de
senha, código de recuperação, envio de e-mail (Resend) e o código do dono.

O que o MenuReal tinha e **não** servia: login único por loja sem encerramento de sessão, fotos com
endereço público, chamada de IA presa a um fornecedor e sem conferência da resposta, nenhum registro de
erros e nenhum teste automático. O Vision tem versão própria de cada um desses pontos.

## 2. Pastas

```
src/vision/                 servidor
  rotas.mjs                 lista de rotas da API, origem, sessão, erros
  paginas.mjs               HTML e cabeçalhos de segurança
  banco.mjs                 tabelas vision_* (criadas sozinhas) e limpeza diária
  http.mjs                  respostas, leitura de dados, identificadores
  sessao.mjs                cookie de login, papéis e permissões
  contas.mjs  equipe.mjs    cadastro, login, senha, convites, usuários
  empresa.mjs planos.mjs    dados da empresa, uso, limites, pedidos de plano, exportar, apagar
  analises.mjs imagens.mjs  envio, processamento, correções, fotos privadas
  regras.mjs relatorios.mjs regras da empresa, relatórios e links
  dono.mjs                  painel do dono da plataforma
  setores.mjs               conhecimento por ramo de empresa
  ia/                       camada de IA (seção 4)
  modulos/                  instruções de cada módulo
  pagamentos/               contrato para ligar um meio de pagamento
public/vision/              navegador
  index.html app.html termos.html
  estatico/js/app.mjs       navegação; cada tela fica em estatico/js/telas/
  estatico/js/catalogo.mjs  nomes, tipos e campos dos módulos (usado também pelo servidor)
  estatico/js/resultado.mjs foto marcada, conferência guiada, correções
  estatico/js/pdf.mjs       relatório em PDF, montado no aparelho
  estatico/css/             base.css (cores, letra, peças), inicial.css, app.css
tests/vision/               testes automáticos do Vision
tests/menureal3d.test.mjs   confere que as lojas do MenuReal 3D continuam funcionando ao lado do Vision
```

## 3. Dados

Tudo que é de uma empresa leva `empresa_id`, que vem **sempre da sessão**, nunca do que a tela manda.

| Tabela | Para quê |
|---|---|
| `vision_usuarios`, `vision_empresas`, `vision_membros` | Pessoas, empresas e quem participa de qual, com qual papel |
| `vision_sessoes`, `vision_recuperacoes`, `vision_convites` | Acessos (só o hash do segredo fica no banco) |
| `vision_analises` | Situação, etapa, resultado original da IA (não muda) e resultado atual |
| `vision_imagens` | Onde está cada foto |
| `vision_correcoes` | Quem mudou o quê, de quê para quê e quando |
| `vision_regras` | Regras escritas pela empresa |
| `vision_relatorios` | Retrato numerado da análise e o link, se houver |
| `vision_consumo` | Uma linha por análise: conta no limite, tokens e modelo |
| `vision_pedidos`, `vision_assinaturas` | Pedido de plano e histórico de planos |
| `vision_erros` | Registro de erros (some depois de 90 dias) |

Papéis: **dono** (tudo), **administrador** (tudo, menos apagar a empresa), **equipe** (envia, corrige,
gera relatório) e **só leitura**.

## 4. Inteligência artificial

```
foto → reduzida no aparelho (até 1600 px, sem localização)
     → servidor confere o arquivo e guarda em lugar privado
     → automático? o modelo rápido escolhe o módulo pela miniatura
     → modelo principal recebe foto + instruções do módulo + ramo + regras da empresa
     → resposta em JSON com formato combinado
     → conferência no servidor → banco → tela
```

- **Provedores:** `ia/openai.mjs` (Responses API) e `ia/anthropic.mjs` (Messages API). O resto do sistema só
  chama `perguntar()`. Com as duas chaves cadastradas, um provedor é reserva do outro.
- **Novo provedor:** um arquivo com `id`, `nome`, `modeloPadrao`, `modeloRapido`, `configurado`,
  `serveModelo`, `limitesDaFoto` e `pedir`, mais uma linha em `ia/index.mjs`.
- **Conferência (`ia/esquema.mjs`):** tipos, tamanhos, valores combinados e caixas dentro da foto. Resposta
  fora do formato é repetida uma vez e depois vira falha clara. Regras que não dependem do modelo:
  todo problema aparente e tudo que não está nítido pede confirmação humana.
- **Falhas:** cada uma tem código, mensagem simples para quem usa e motivo técnico só para o dono.
  Falha e foto sem leitura não descontam do limite.
- **IA fora do ar (`ia/saude.mjs`):** chave recusada, conta sem crédito ou modelo não liberado não se resolvem
  tentando de novo. O site avisa, para de aceitar fotos e volta quando o teste do dono ou uma análise dá certo.
  Ele também se testa sozinho: na primeira visita depois de ligar a chave, a cada meia hora enquanto estiver
  fora (chamada recusada não custa nada) e uma vez por dia se ninguém usou (poucos centavos).
- **Versão das instruções:** fica gravada em cada análise (`VERSAO` em `ia/instrucoes.mjs`).
- **Aviso de foto ruim:** luz e nitidez são medidas no próprio aparelho, antes do envio (`foto.mjs`).

### Módulos

`catalogo.mjs` define nomes, tipos de observação e campos. `modulos/index.mjs` define o que a IA deve olhar.
Um módulo novo é uma entrada em cada um: esquema, telas, correções e PDF são montados a partir delas.

## 5. Segurança e privacidade

- Chaves de IA só nas variáveis secretas da Cloudflare. O navegador nunca fala com o provedor.
- Login em cookie `HttpOnly`, `Secure`, `SameSite=Lax`, prefixo `__Host-`. Sessão no banco, encerrável por aparelho.
- Alterações só com `Origin` do próprio site (proteção contra CSRF). Política de conteúdo (CSP) sem script embutido.
- Fotos sem endereço público, sem EXIF, servidas só depois de conferir o acesso. A rota pública das lojas não alcança a pasta `vision/`.
- Limites de tentativas em login, cadastro, recuperação, envio e painel do dono. Até 4 análises ao mesmo tempo por empresa e teto diário de análises da plataforma.
- Relatório compartilhado: segredo de 256 bits, prazo, encerramento na hora, fora dos buscadores e sem a anotação interna.
- Exportar tudo, apagar análise, empresa ou conta pela própria tela. A limpeza diária termina de apagar fotos.
- Senhas com PBKDF2. No plano gratuito da Cloudflare são 20 mil repetições (limite de processamento). No pago, use `SENHA_ITERACOES=100000`: os hashes antigos sobem sozinhos no próximo login.

## 6. Planos e cobrança

Avaliação (10 análises no total), Inicial R$ 49 (40 por mês), Profissional R$ 99 (120) e Empresa R$ 299 (400).
Os limites são editáveis no painel do dono e valem na hora.

**Não há cobrança automática.** Pedir um plano cria um pedido, que o dono combina com a empresa e libera pelo
painel com um prazo em dias. Para ligar um meio de pagamento, siga o contrato em `pagamentos/index.mjs`: a rota
do aviso (webhook) já existe e usa a mesma função `aplicarPlano`.

## 7. Variáveis (Cloudflare → Worker → Configurações → Variáveis e segredos)

| Nome | Obrigatória | Para quê |
|---|---|---|
| `MENUREAL_CODIGO` | sim | Código do dono (já usada pelo MenuReal 3D) |
| `OPENAI_API_KEY` ou `ANTHROPIC_API_KEY` | uma das duas | Análise de fotos. Cadastre como **segredo** |
| `ANTHROPIC_WORKSPACE_ID` | não | Só para chaves da Anthropic que valem em vários workspaces |
| `VISION_PROVEDOR` | não | `openai` ou `anthropic`: qual usar primeiro quando há as duas chaves |
| `VISION_MODELO`, `VISION_MODELO_RAPIDO` | não | Trocar os modelos (padrão: `claude-sonnet-5-6` e `claude-haiku-5-5`, ou `gpt-5.6-terra` e `gpt-5.6-luna`) |
| `VISION_ESFORCO` | não | `low`, `medium` ou `high`: quanto o modelo pensa. Mais alto custa mais |
| `RESEND_API_KEY`, `EMAIL_REMETENTE` | não | Recuperar a senha por e-mail. Sem elas, vale o código de recuperação |
| `SENHA_ITERACOES` | não | Ver seção 5 |
| `VISION_URL_OPENAI`, `VISION_URL_ANTHROPIC` | não | Usar um intermediário (por exemplo, AI Gateway) ou os testes |

Sem chave de IA, o Vision diz que a análise está desligada, não aceita envio e oferece a demonstração.

## 8. Rodar, testar e publicar

```bash
npm ci
printf 'MENUREAL_CODIGO=um-codigo-local\nANTHROPIC_API_KEY=sua-chave\n' > .dev.vars   # não vai para o GitHub
npm run dev        # http://localhost:8787 (banco e arquivos locais)
npm test           # sobe o site com uma IA simulada, só para os testes (cerca de 1 minuto)
```

Publicar: enviar para a branch `main` no GitHub. A Cloudflare monta e publica. As tabelas são criadas no
primeiro acesso.

Depois de publicar: abra `/vision/dono`, toque em **Testar a IA agora** e confira a mensagem.

## 9. O que existe hoje e o que só está preparado

| Tema | Situação |
|---|---|
| Quatro módulos, automático, conferência, correções com registro, relatórios, PDF, link | Funciona |
| Regras da empresa e conhecimento por ramo | Funciona. São textos escritos por pessoas |
| Comparar duas fotos | Funciona (análise → Mais ações → Comparar com uma foto nova) |
| Vários usuários por empresa e várias empresas por usuário | Funciona |
| Aprender com as correções | **Não existe.** As correções ficam registradas e podem virar regra, se a pessoa quiser. O registro permite, no futuro e com autorização, medir acertos e melhorar as instruções |
| Reconhecer padrões entre muitas análises | Não existe. Os dados já são estruturados para isso |
| Cobrança recorrente | Preparada (seção 6) |
| Fotos no R2 | Preparada: ligar um bucket com o nome `VISION_FOTOS` no `wrangler.jsonc` |
| Várias fotos por análise | A camada de IA e o banco aceitam; a tela usa uma (duas na comparação) |

## 10. Limites conhecidos

- **A tela precisa ficar aberta durante a análise.** O pedido à IA vive enquanto a conexão existe (o servidor
  manda um sinal a cada 8 segundos para o celular não desistir), com uns 30 segundos de folga depois que ela
  cai. Se cair, a análise aparece como não concluída e dá para repetir sem perder a foto nem o limite. Para
  processar em segundo plano, o próximo passo é usar Cloudflare Workflows ou Queues.
- **KV gratuito:** 1 GB no total (umas 2.500 fotos, divididas com os arquivos 3D das lojas) e mil gravações por
  dia (cada foto usa duas). Perto disso, ligue o R2 (seção 9).
- **Processamento gratuito:** o plano grátis dá 10 ms de processador por pedido (esperar a IA não conta). Preparar
  uma foto gastou de 4 a 6 ms nos testes. Se aparecer o erro 1102 da Cloudflare, é hora do plano pago do Workers.
- **Código do dono:** é o mesmo do MenuReal 3D. O painel do Vision trava depois de 10 códigos errados, mas as rotas
  antigas do 3D não têm essa trava. Use um código longo (20 letras e números ou mais).
- **Caixas aproximadas:** a posição das marcas vem do modelo e pode variar alguns pixels.
- **Custo:** depende do modelo. O painel do dono estima com os preços públicos de dezembro de 2026.
