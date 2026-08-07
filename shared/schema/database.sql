-- Deu Negócio — Schema do banco de dados
-- Intermediário de contatos (não é e-commerce)

PRAGMA foreign_keys = ON;

-- Usuários (clientes e anunciantes)
CREATE TABLE IF NOT EXISTS usuarios (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nome          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  telefone      TEXT,
  tipo          TEXT NOT NULL CHECK (tipo IN ('cliente', 'anunciante', 'ambos', 'admin')),
  status        TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'suspenso', 'pendente')),
  regiao        TEXT,
  estado        TEXT,
  cidade        TEXT,
  criado_em     TEXT NOT NULL DEFAULT (datetime('now')),
  atualizado_em TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Assinaturas / cobrança mensal (R$ 10,00)
CREATE TABLE IF NOT EXISTS assinaturas (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id      INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  valor           REAL NOT NULL DEFAULT 10.00,
  mes_referencia  TEXT NOT NULL, -- YYYY-MM
  status_pagamento TEXT NOT NULL DEFAULT 'pendente'
                    CHECK (status_pagamento IN ('pendente', 'pago', 'expirado', 'cancelado')),
  pago_em         TEXT,
  validado_por    INTEGER REFERENCES usuarios(id),
  validado_em     TEXT,
  UNIQUE (usuario_id, mes_referencia)
);

-- Cotas de geração de imagem por IA (Cloudflare Workers AI)
-- 3 grátis; pacotes extras: R$ 1,00 = +5 gerações
CREATE TABLE IF NOT EXISTS ia_imagem_cota (
  usuario_id                INTEGER PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  imagens_geradas_ia_count  INTEGER NOT NULL DEFAULT 0 CHECK (imagens_geradas_ia_count >= 0),
  imagens_ia_limite         INTEGER NOT NULL DEFAULT 3 CHECK (imagens_ia_limite >= 3),
  packs_comprados           INTEGER NOT NULL DEFAULT 0 CHECK (packs_comprados >= 0),
  valor_pago_total          REAL NOT NULL DEFAULT 0,
  atualizado_em             TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Tickets de suporte (sugestões / reclamações do app)
CREATE TABLE IF NOT EXISTS tickets_suporte (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  id_usuario    TEXT NOT NULL,
  usuario_email TEXT,
  usuario_nome  TEXT,
  usuario_tipo  TEXT,
  tipo          TEXT NOT NULL CHECK (tipo IN ('sugestao', 'reclamacao', 'outros')),
  mensagem      TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'aberta'
                CHECK (status IN ('aberta', 'resolvida', 'descartada')),
  data          TEXT NOT NULL DEFAULT (datetime('now')),
  atualizado_em TEXT
);

-- Lista de segurança antifraude (contas excluídas / teste gratuito já usado)
CREATE TABLE IF NOT EXISTS historico_usuarios_deletados (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  email       TEXT NOT NULL,
  cpf         TEXT,
  cnpj        TEXT,
  nome        TEXT,
  whatsapp    TEXT,
  motivo      TEXT NOT NULL DEFAULT 'conta_excluida',
  deletado_em TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_hist_del_email ON historico_usuarios_deletados(email);
CREATE INDEX IF NOT EXISTS idx_hist_del_cpf ON historico_usuarios_deletados(cpf);
CREATE INDEX IF NOT EXISTS idx_hist_del_cnpj ON historico_usuarios_deletados(cnpj);

-- Extrato de compras do Combo Turbinar (IAP RevenueCat / lojas)
CREATE TABLE IF NOT EXISTS historico_turbinadas (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_email   TEXT NOT NULL,
  produto         TEXT NOT NULL DEFAULT 'combo_turbinar_1real',
  valor           REAL NOT NULL DEFAULT 1.0,
  ia_extra        INTEGER NOT NULL DEFAULT 5,
  cota_extra      INTEGER NOT NULL DEFAULT 1,
  impulso_dias    INTEGER NOT NULL DEFAULT 7,
  anuncio_id      TEXT,
  anuncio_titulo  TEXT,
  transaction_id  TEXT,
  store           TEXT,
  recibo_json     TEXT,
  data            TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Controle de saldo de anúncios (cota mensal)
CREATE TABLE IF NOT EXISTS saldo_anuncios (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id      INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  mes_referencia  TEXT NOT NULL, -- YYYY-MM
  cota_total      INTEGER NOT NULL DEFAULT 10,
  usados          INTEGER NOT NULL DEFAULT 0,
  restantes       INTEGER NOT NULL DEFAULT 10,
  assinatura_id   INTEGER REFERENCES assinaturas(id),
  UNIQUE (usuario_id, mes_referencia),
  CHECK (usados >= 0 AND restantes >= 0 AND usados + restantes = cota_total)
);

-- Anúncios
CREATE TABLE IF NOT EXISTS anuncios (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  anunciante_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  titulo        TEXT NOT NULL,
  descricao     TEXT,
  categoria     TEXT NOT NULL
                CHECK (categoria IN (
                  'lojista', 'restaurante', 'servico',
                  'autonomo', 'usado', 'outro'
                )),
  preco_ref     REAL, -- apenas referência; contato é o foco
  regiao        TEXT NOT NULL,
  estado        TEXT NOT NULL,
  cidade        TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pendente'
                CHECK (status IN ('pendente', 'aprovado', 'rejeitado', 'pausado', 'expirado')),
  motivo_mod    TEXT,
  mes_credito   TEXT NOT NULL, -- YYYY-MM — mês que consumiu o crédito
  criado_em     TEXT NOT NULL DEFAULT (datetime('now')),
  atualizado_em TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Interesses (swipes)
CREATE TABLE IF NOT EXISTS interesses (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id    INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  anuncio_id    INTEGER NOT NULL REFERENCES anuncios(id) ON DELETE CASCADE,
  acao          TEXT NOT NULL CHECK (acao IN ('me_interessei', 'nao_me_interessei')),
  criado_em     TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (cliente_id, anuncio_id)
);

-- Contatos liberados após "Me Interessei"
CREATE TABLE IF NOT EXISTS contatos (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  interesse_id  INTEGER NOT NULL UNIQUE REFERENCES interesses(id) ON DELETE CASCADE,
  cliente_id    INTEGER NOT NULL REFERENCES usuarios(id),
  anunciante_id INTEGER NOT NULL REFERENCES usuarios(id),
  anuncio_id    INTEGER NOT NULL REFERENCES anuncios(id),
  liberado_em   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_anuncios_local ON anuncios(regiao, estado, cidade);
CREATE INDEX IF NOT EXISTS idx_anuncios_cat ON anuncios(categoria, status);
CREATE INDEX IF NOT EXISTS idx_saldo_mes ON saldo_anuncios(usuario_id, mes_referencia);
