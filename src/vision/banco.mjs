/* =========================================================================
   Menu Real Vision: tabelas (Cloudflare D1, SQLite)
   Tudo que é de uma empresa leva `empresa_id`, e toda consulta filtra por ele.
   O esquema é criado sozinho no primeiro uso e tem versão própria: não mexe
   nas tabelas das lojas do MenuReal 3D.
   ========================================================================= */
const VERSAO = 1;
const DATA = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";

const TABELAS = [
  `CREATE TABLE IF NOT EXISTS vision_usuarios (
     id            TEXT PRIMARY KEY,
     email         TEXT NOT NULL UNIQUE,
     nome          TEXT NOT NULL,
     senha_hash    TEXT NOT NULL,
     codigo_hash   TEXT NOT NULL DEFAULT '',            -- código de recuperação de senha
     criado_em     TEXT NOT NULL DEFAULT ${DATA}
   )`,
  `CREATE TABLE IF NOT EXISTS vision_empresas (
     id            TEXT PRIMARY KEY,
     nome          TEXT NOT NULL,
     segmento      TEXT NOT NULL DEFAULT 'outro',
     plano         TEXT NOT NULL DEFAULT 'avaliacao',    -- avaliacao | inicial | profissional | empresa
     plano_ate     TEXT NOT NULL DEFAULT '',             -- ISO: até quando o plano pago vale ('' = sem data)
     suspensa      INTEGER NOT NULL DEFAULT 0,
     extra         INTEGER NOT NULL DEFAULT 0,           -- análises a mais, liberadas pelo dono da plataforma
     boas_vindas   INTEGER NOT NULL DEFAULT 0,           -- 1 = já passou pelas telas de boas-vindas
     numero_relatorio INTEGER NOT NULL DEFAULT 0,        -- último número de relatório usado
     criada_em     TEXT NOT NULL DEFAULT ${DATA}
   )`,
  `CREATE TABLE IF NOT EXISTS vision_membros (
     empresa_id    TEXT NOT NULL REFERENCES vision_empresas (id) ON DELETE CASCADE,
     usuario_id    TEXT NOT NULL REFERENCES vision_usuarios (id) ON DELETE CASCADE,
     papel         TEXT NOT NULL DEFAULT 'membro',       -- dono | admin | membro | leitura
     criado_em     TEXT NOT NULL DEFAULT ${DATA},
     PRIMARY KEY (empresa_id, usuario_id)
   )`,
  'CREATE INDEX IF NOT EXISTS vision_membros_usuario ON vision_membros (usuario_id)',
  `CREATE TABLE IF NOT EXISTS vision_convites (
     id            TEXT PRIMARY KEY,
     empresa_id    TEXT NOT NULL REFERENCES vision_empresas (id) ON DELETE CASCADE,
     email         TEXT NOT NULL,
     papel         TEXT NOT NULL,
     token_hash    TEXT NOT NULL UNIQUE,
     criado_por    TEXT NOT NULL,
     criado_em     TEXT NOT NULL DEFAULT ${DATA},
     expira_em     TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS vision_sessoes (
     id            TEXT PRIMARY KEY,                     -- SHA-256 do token; o token só existe no cookie
     usuario_id    TEXT NOT NULL REFERENCES vision_usuarios (id) ON DELETE CASCADE,
     empresa_id    TEXT NOT NULL DEFAULT '',
     aparelho      TEXT NOT NULL DEFAULT '',             -- ex.: "Chrome no Android"
     criada_em     TEXT NOT NULL DEFAULT ${DATA},
     vista_em      TEXT NOT NULL DEFAULT ${DATA},
     expira_em     TEXT NOT NULL
   )`,
  'CREATE INDEX IF NOT EXISTS vision_sessoes_usuario ON vision_sessoes (usuario_id)',
  `CREATE TABLE IF NOT EXISTS vision_recuperacoes (
     token_hash    TEXT PRIMARY KEY,
     usuario_id    TEXT NOT NULL REFERENCES vision_usuarios (id) ON DELETE CASCADE,
     expira_em     TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS vision_analises (
     id            TEXT PRIMARY KEY,
     empresa_id    TEXT NOT NULL REFERENCES vision_empresas (id) ON DELETE CASCADE,
     usuario_id    TEXT NOT NULL,                        -- quem enviou
     modulo_pedido TEXT NOT NULL,                        -- auto | product | inspect | space | stock
     modulo        TEXT NOT NULL DEFAULT '',             -- o que foi usado de fato
     status        TEXT NOT NULL DEFAULT 'recebida',     -- recebida | processando | concluida | sem_resultado | falhou
     etapa         TEXT NOT NULL DEFAULT '',             -- lendo | escolhendo | analisando | conferindo
     titulo        TEXT NOT NULL DEFAULT '',
     contexto      TEXT NOT NULL DEFAULT '',             -- o que a pessoa escreveu junto com a foto
     pendencias    INTEGER NOT NULL DEFAULT 0,           -- pontos que ainda pedem confirmação humana
     resultado_ia  TEXT NOT NULL DEFAULT '',             -- JSON conferido, como a IA devolveu (nunca muda)
     resultado     TEXT NOT NULL DEFAULT '',             -- JSON atual, com as correções das pessoas
     provedor      TEXT NOT NULL DEFAULT '',
     modelo        TEXT NOT NULL DEFAULT '',
     instrucoes    TEXT NOT NULL DEFAULT '',             -- versão das instruções usadas
     erro_codigo   TEXT NOT NULL DEFAULT '',
     erro          TEXT NOT NULL DEFAULT '',
     tentativas    INTEGER NOT NULL DEFAULT 0,
     comparada_com TEXT NOT NULL DEFAULT '',             -- análise anterior usada como "antes"
     refeita_de    TEXT NOT NULL DEFAULT '',
     criada_em     TEXT NOT NULL DEFAULT ${DATA},
     atualizada_em TEXT NOT NULL DEFAULT ${DATA},
     concluida_em  TEXT NOT NULL DEFAULT ''
   )`,
  'CREATE INDEX IF NOT EXISTS vision_analises_lista ON vision_analises (empresa_id, criada_em DESC)',
  `CREATE TABLE IF NOT EXISTS vision_imagens (
     id            TEXT PRIMARY KEY,
     empresa_id    TEXT NOT NULL REFERENCES vision_empresas (id) ON DELETE CASCADE,
     analise_id    TEXT NOT NULL REFERENCES vision_analises (id) ON DELETE CASCADE,
     tipo          TEXT NOT NULL,
     largura       INTEGER NOT NULL,
     altura        INTEGER NOT NULL,
     bytes         INTEGER NOT NULL,
     chave         TEXT NOT NULL,                        -- onde está o arquivo (privado)
     chave_mini    TEXT NOT NULL DEFAULT '',
     criada_em     TEXT NOT NULL DEFAULT ${DATA}
   )`,
  'CREATE INDEX IF NOT EXISTS vision_imagens_analise ON vision_imagens (analise_id)',
  `CREATE TABLE IF NOT EXISTS vision_correcoes (
     id            TEXT PRIMARY KEY,
     empresa_id    TEXT NOT NULL REFERENCES vision_empresas (id) ON DELETE CASCADE,
     analise_id    TEXT NOT NULL REFERENCES vision_analises (id) ON DELETE CASCADE,
     usuario_id    TEXT NOT NULL,
     item          TEXT NOT NULL,                        -- ex.: o2 (observação 2)
     acao          TEXT NOT NULL,                        -- confirmar | editar | remover | adicionar | responder | desfazer
     antes         TEXT NOT NULL DEFAULT '',             -- JSON
     depois        TEXT NOT NULL DEFAULT '',             -- JSON
     criada_em     TEXT NOT NULL DEFAULT ${DATA}
   )`,
  'CREATE INDEX IF NOT EXISTS vision_correcoes_analise ON vision_correcoes (analise_id, criada_em)',
  `CREATE TABLE IF NOT EXISTS vision_regras (
     id            TEXT PRIMARY KEY,
     empresa_id    TEXT NOT NULL REFERENCES vision_empresas (id) ON DELETE CASCADE,
     modulo        TEXT NOT NULL DEFAULT 'todos',
     texto         TEXT NOT NULL,
     origem        TEXT NOT NULL DEFAULT 'manual',       -- manual | correcao
     ativa         INTEGER NOT NULL DEFAULT 1,
     criada_por    TEXT NOT NULL,
     criada_em     TEXT NOT NULL DEFAULT ${DATA}
   )`,
  'CREATE INDEX IF NOT EXISTS vision_regras_empresa ON vision_regras (empresa_id)',
  `CREATE TABLE IF NOT EXISTS vision_relatorios (
     id            TEXT PRIMARY KEY,
     empresa_id    TEXT NOT NULL REFERENCES vision_empresas (id) ON DELETE CASCADE,
     analise_id    TEXT NOT NULL REFERENCES vision_analises (id) ON DELETE CASCADE,
     numero        INTEGER NOT NULL,
     titulo        TEXT NOT NULL,
     dados         TEXT NOT NULL,                        -- JSON: retrato da análise no momento em que foi gerado
     criado_por    TEXT NOT NULL,
     criado_em     TEXT NOT NULL DEFAULT ${DATA},
     link          TEXT NOT NULL DEFAULT '',             -- segredo do link público ('' = não compartilhado)
     link_ate      TEXT NOT NULL DEFAULT '',
     aberturas     INTEGER NOT NULL DEFAULT 0,
     UNIQUE (empresa_id, numero)
   )`,
  'CREATE INDEX IF NOT EXISTS vision_relatorios_link ON vision_relatorios (link)',
  `CREATE TABLE IF NOT EXISTS vision_consumo (
     id            TEXT PRIMARY KEY,
     empresa_id    TEXT NOT NULL REFERENCES vision_empresas (id) ON DELETE CASCADE,
     analise_id    TEXT NOT NULL,
     mes           TEXT NOT NULL,                        -- AAAA-MM (horário de Brasília)
     conta         INTEGER NOT NULL,                     -- 1 = desconta do limite; 0 = só custo (falha, foto sem leitura)
     modulo        TEXT NOT NULL DEFAULT '',
     provedor      TEXT NOT NULL DEFAULT '',
     modelo        TEXT NOT NULL DEFAULT '',
     tokens_entrada INTEGER NOT NULL DEFAULT 0,
     tokens_saida  INTEGER NOT NULL DEFAULT 0,
     criado_em     TEXT NOT NULL DEFAULT ${DATA}
   )`,
  'CREATE INDEX IF NOT EXISTS vision_consumo_mes ON vision_consumo (empresa_id, mes)',
  `CREATE TABLE IF NOT EXISTS vision_pedidos (
     id            TEXT PRIMARY KEY,
     empresa_id    TEXT NOT NULL REFERENCES vision_empresas (id) ON DELETE CASCADE,
     usuario_id    TEXT NOT NULL,
     plano         TEXT NOT NULL,
     status        TEXT NOT NULL DEFAULT 'aberto',       -- aberto | atendido | cancelado
     criado_em     TEXT NOT NULL DEFAULT ${DATA},
     resolvido_em  TEXT NOT NULL DEFAULT ''
   )`,
  `CREATE TABLE IF NOT EXISTS vision_assinaturas (
     id            TEXT PRIMARY KEY,                     -- identificador no meio de pagamento, ou 'manual_…'
     empresa_id    TEXT NOT NULL REFERENCES vision_empresas (id) ON DELETE CASCADE,
     origem        TEXT NOT NULL,                        -- manual | nome do meio de pagamento
     plano         TEXT NOT NULL,
     ate           TEXT NOT NULL DEFAULT '',
     criado_em     TEXT NOT NULL DEFAULT ${DATA}
   )`,
  `CREATE TABLE IF NOT EXISTS vision_erros (
     id            INTEGER PRIMARY KEY AUTOINCREMENT,
     empresa_id    TEXT NOT NULL DEFAULT '',
     onde          TEXT NOT NULL,
     codigo        TEXT NOT NULL,
     mensagem      TEXT NOT NULL DEFAULT '',
     criado_em     TEXT NOT NULL DEFAULT ${DATA}
   )`
];

let pronto = false;
export async function garantirEsquemaVision(env) {
  if (pronto) return;
  const r = await env.DB.prepare("SELECT valor FROM configuracao WHERE chave = 'vision_esquema'").first();
  if (!r || Number(r.valor) < VERSAO) {
    await env.DB.batch([
      ...TABELAS.map((s) => env.DB.prepare(s)),
      env.DB.prepare("INSERT INTO configuracao (chave, valor) VALUES ('vision_esquema', ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor").bind(String(VERSAO))
    ]);
  }
  pronto = true;
}

/** Registro de erros para o dono da plataforma. Nunca recebe foto, senha, chave nem o texto da análise. */
export async function registrarErro(env, { empresaId = '', onde, codigo, mensagem = '' }) {
  try {
    await env.DB.prepare('INSERT INTO vision_erros (empresa_id, onde, codigo, mensagem) VALUES (?, ?, ?, ?)')
      .bind(empresaId, String(onde).slice(0, 80), String(codigo).slice(0, 40), String(mensagem).slice(0, 500)).run();
  } catch (e) { console.error('vision: não consegui registrar o erro', e); }
}

/** Limpeza diária: sessões e convites vencidos, erros com mais de 90 dias. */
export async function limparVencidos(env) {
  const agora = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM vision_sessoes WHERE expira_em < ?').bind(agora),
    env.DB.prepare('DELETE FROM vision_recuperacoes WHERE expira_em < ?').bind(agora),
    env.DB.prepare('DELETE FROM vision_convites WHERE expira_em < ?').bind(new Date(Date.now() - 30 * 864e5).toISOString()),
    env.DB.prepare('DELETE FROM vision_erros WHERE criado_em < ?').bind(new Date(Date.now() - 90 * 864e5).toISOString())
  ]);
}
