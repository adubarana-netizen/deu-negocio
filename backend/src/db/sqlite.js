/**
 * SQLite local (node:sqlite) — grátis, sem serviço pago.
 * Dados sensíveis e cotas ficam no servidor, não no APK.
 */
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const config = require('../config');

let db;

function getDb() {
  if (db) return db;
  const file = config.sqlitePath;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      nome TEXT NOT NULL,
      telefone TEXT,
      tipo TEXT NOT NULL CHECK (tipo IN ('cliente', 'anunciante', 'ambos', 'admin')),
      senha_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ativo',
      email_verificado INTEGER NOT NULL DEFAULT 0,
      email_codigo_hash TEXT,
      email_codigo_expira TEXT,
      imagens_geradas_ia_count INTEGER NOT NULL DEFAULT 0,
      imagens_ia_limite INTEGER NOT NULL DEFAULT 3,
      cota_extra_slots INTEGER NOT NULL DEFAULT 0,
      perfil_definido INTEGER NOT NULL DEFAULT 0,
      criado_em TEXT NOT NULL DEFAULT (datetime('now')),
      atualizado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS docs_privados (
      usuario_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      tipo TEXT NOT NULL CHECK (tipo IN ('cpf', 'cnpj')),
      numero_cipher TEXT NOT NULL,
      numero_hash TEXT NOT NULL UNIQUE,
      atualizado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS historico_usuarios_deletados (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      doc_hash TEXT,
      motivo TEXT NOT NULL DEFAULT 'conta_excluida',
      deletado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tickets_suporte (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      usuario_email TEXT,
      usuario_nome TEXT,
      usuario_tipo TEXT,
      tipo TEXT NOT NULL,
      mensagem TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'aberta',
      data TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS historico_turbinadas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      produto TEXT NOT NULL DEFAULT 'combo_turbinar_1real',
      valor REAL NOT NULL DEFAULT 1.0,
      ia_extra INTEGER NOT NULL DEFAULT 5,
      cota_extra INTEGER NOT NULL DEFAULT 1,
      impulso_dias INTEGER NOT NULL DEFAULT 7,
      transaction_id TEXT UNIQUE,
      store TEXT,
      recibo_json TEXT,
      data TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ia_rate_limit (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0,
      window_start INTEGER NOT NULL
    );
  `);
  // Migração leve para DBs já criados
  const cols = db.prepare(`PRAGMA table_info(users)`).all().map((c) => c.name);
  if (!cols.includes('email_verificado')) {
    db.exec(`ALTER TABLE users ADD COLUMN email_verificado INTEGER NOT NULL DEFAULT 0`);
  }
  if (!cols.includes('email_codigo_hash')) {
    db.exec(`ALTER TABLE users ADD COLUMN email_codigo_hash TEXT`);
  }
  if (!cols.includes('email_codigo_expira')) {
    db.exec(`ALTER TABLE users ADD COLUMN email_codigo_expira TEXT`);
  }
  if (!cols.includes('perfil_definido')) {
    db.exec(`ALTER TABLE users ADD COLUMN perfil_definido INTEGER NOT NULL DEFAULT 0`);
    // Contas antigas já tinham tipo escolhido
    db.exec(`UPDATE users SET perfil_definido = 1 WHERE perfil_definido = 0`);
  }
  if (!cols.includes('bloqueado_ate')) {
    db.exec(`ALTER TABLE users ADD COLUMN bloqueado_ate TEXT`);
  }
  if (!cols.includes('bloqueio_motivo')) {
    db.exec(`ALTER TABLE users ADD COLUMN bloqueio_motivo TEXT`);
  }
  if (!cols.includes('taxa_paga_mes')) {
    db.exec(`ALTER TABLE users ADD COLUMN taxa_paga_mes TEXT`);
  }
  if (!cols.includes('gratis_primeiro_cliente_em')) {
    db.exec(`ALTER TABLE users ADD COLUMN gratis_primeiro_cliente_em TEXT`);
  }
  if (!cols.includes('gratis_ate')) {
    db.exec(`ALTER TABLE users ADD COLUMN gratis_ate TEXT`);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS app_config (
      chave TEXT PRIMARY KEY,
      valor TEXT NOT NULL,
      atualizado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const ticketCols = db.prepare(`PRAGMA table_info(tickets_suporte)`).all().map((c) => c.name);
  if (!ticketCols.includes('resposta')) {
    db.exec(`ALTER TABLE tickets_suporte ADD COLUMN resposta TEXT`);
  }
  if (!ticketCols.includes('respondido_em')) {
    db.exec(`ALTER TABLE tickets_suporte ADD COLUMN respondido_em TEXT`);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS denuncias (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      anuncio_id TEXT,
      anuncio_titulo TEXT,
      anunciante_email TEXT,
      anunciante_nome TEXT,
      reporter_email TEXT,
      motivo TEXT,
      detalhe TEXT,
      status TEXT NOT NULL DEFAULT 'aberta',
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS anuncios_bloqueados (
      anuncio_id TEXT PRIMARY KEY,
      motivo TEXT,
      anunciante_email TEXT,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS anuncios (
      id TEXT PRIMARY KEY,
      anunciante_email TEXT NOT NULL,
      anunciante_id INTEGER,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ativo',
      estado TEXT,
      cidade TEXT,
      categoria_id TEXT,
      lat REAL,
      lng REAL,
      criado_em TEXT NOT NULL DEFAULT (datetime('now')),
      atualizado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_anuncios_status ON anuncios(status);
    CREATE INDEX IF NOT EXISTS idx_anuncios_estado ON anuncios(estado);
  `);
  return db;
}

module.exports = { getDb };
