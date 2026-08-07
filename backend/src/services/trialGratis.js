/**
 * Período grátis do anunciante:
 * - 30 dias contam desde o cadastro (gratis_ate)
 * - Sem contato de cliente pelo anúncio → não cobra mensalidade
 * - No 1º cliente (interesse/WhatsApp) → pede escolha de plano
 * - Após 30 dias + já teve cliente → exige plano pago
 */
const { getDb } = require('../db/sqlite');

function diasGratisConfig(db) {
  try {
    const row = db.prepare(`SELECT valor FROM app_config WHERE chave = 'dias_gratis'`).get();
    const n = Number(row?.valor);
    if (Number.isFinite(n) && n > 0) return Math.floor(n);
  } catch (_) {}
  return 30;
}

function programaGratisAtivo(db) {
  try {
    const row = db.prepare(`SELECT valor FROM app_config WHERE chave = 'programa_gratis'`).get();
    if (row && String(row.valor).toLowerCase() === 'false') return false;
  } catch (_) {}
  return true;
}

function ensureTrialColumns(db) {
  const cols = db.prepare(`PRAGMA table_info(users)`).all().map((c) => c.name);
  if (!cols.includes('gratis_primeiro_cliente_em')) {
    db.exec(`ALTER TABLE users ADD COLUMN gratis_primeiro_cliente_em TEXT`);
  }
  if (!cols.includes('gratis_ate')) {
    db.exec(`ALTER TABLE users ADD COLUMN gratis_ate TEXT`);
  }
}

function addDaysIso(fromDate, days) {
  const d = new Date(fromDate);
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

/** Garante gratis_ate a partir do cadastro (não reinicia se já existir). */
function ensureGratisAteFromCadastro(db, user) {
  ensureTrialColumns(db);
  if (!user || user.gratis_ate) return user;
  const base = user.criado_em ? new Date(user.criado_em) : new Date();
  const ateIso = addDaysIso(Number.isNaN(base.getTime()) ? new Date() : base, diasGratisConfig(db));
  db.prepare(
    `UPDATE users SET gratis_ate = ?, atualizado_em = datetime('now') WHERE id = ?`
  ).run(ateIso, user.id);
  return db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
}

function trialPublicFields(row) {
  if (!row) return {};
  const teveCliente = !!row.gratis_primeiro_cliente_em;
  return {
    gratis_primeiro_cliente_em: row.gratis_primeiro_cliente_em || null,
    gratis_ate: row.gratis_ate || null,
    gratis_teve_cliente: teveCliente,
    gratis_escolher_plano: teveCliente && !row.taxa_paga_mes,
  };
}

/**
 * Marca 1º cliente. NÃO reinicia os 30 dias (já contam do cadastro).
 */
function marcarPrimeiroCliente(db, { anuncianteId, anuncianteEmail, anuncioId }) {
  ensureTrialColumns(db);
  let user = null;
  if (anuncianteId) {
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(anuncianteId));
  }
  if (!user && anuncianteEmail) {
    user = db
      .prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE')
      .get(String(anuncianteEmail).trim().toLowerCase());
  }
  if (!user && anuncioId) {
    const ad = db.prepare('SELECT anunciante_id, anunciante_email FROM anuncios WHERE id = ?').get(String(anuncioId));
    if (ad?.anunciante_id) {
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(ad.anunciante_id);
    }
    if (!user && ad?.anunciante_email) {
      user = db
        .prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE')
        .get(String(ad.anunciante_email).toLowerCase());
    }
  }
  if (!user) return { ok: false, erro: 'Anunciante não encontrado' };

  user = ensureGratisAteFromCadastro(db, user);

  if (user.taxa_paga_mes) {
    return { ok: true, jaPago: true, usuario: user, ...trialPublicFields(user) };
  }
  if (user.gratis_primeiro_cliente_em) {
    return {
      ok: true,
      jaIniciado: true,
      gratis_primeiro_cliente_em: user.gratis_primeiro_cliente_em,
      gratis_ate: user.gratis_ate,
      escolherPlano: true,
      usuario: user,
      ...trialPublicFields(user),
    };
  }

  const inicioIso = new Date().toISOString();
  db.prepare(
    `UPDATE users SET gratis_primeiro_cliente_em = ?, atualizado_em = datetime('now') WHERE id = ?`
  ).run(inicioIso, user.id);

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  return {
    ok: true,
    iniciado: true,
    escolherPlano: true,
    gratis_primeiro_cliente_em: inicioIso,
    gratis_ate: updated.gratis_ate,
    usuario: updated,
    ...trialPublicFields(updated),
  };
}

function trialStatus(row) {
  if (!row) return { ok: false, label: 'Sem plano', gratis: false };
  const mes = new Date().toISOString().slice(0, 7);
  if (row.taxa_paga_mes === mes) {
    return { ok: true, gratis: false, label: 'Taxa paga', pago: true };
  }
  if (!programaGratisAtivo(getDb()) && !row.gratis_primeiro_cliente_em) {
    return { ok: false, gratis: false, label: 'Pagar taxa mensal' };
  }

  const teveCliente = !!row.gratis_primeiro_cliente_em;
  const ate = row.gratis_ate ? new Date(row.gratis_ate) : null;
  const dentroDos30 = ate && ate.getTime() > Date.now();

  if (!teveCliente) {
    return {
      ok: true,
      gratis: true,
      semCliente: true,
      ate: row.gratis_ate,
      label: dentroDos30 ? 'Período grátis' : 'Grátis (sem clientes — sem cobrança)',
    };
  }

  if (dentroDos30) {
    return {
      ok: true,
      gratis: true,
      escolherPlano: true,
      ate: row.gratis_ate,
      primeiroClienteEm: row.gratis_primeiro_cliente_em,
      label: 'Período grátis — escolha um plano',
    };
  }

  return {
    ok: false,
    gratis: false,
    escolherPlano: true,
    ate: row.gratis_ate,
    primeiroClienteEm: row.gratis_primeiro_cliente_em,
    label: 'Escolha um plano para continuar',
  };
}

module.exports = {
  ensureTrialColumns,
  ensureGratisAteFromCadastro,
  trialPublicFields,
  marcarPrimeiroCliente,
  trialStatus,
  diasGratisConfig,
  programaGratisAtivo,
};
