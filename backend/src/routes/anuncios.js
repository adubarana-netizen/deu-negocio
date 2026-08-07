const express = require('express');
const { getDb } = require('../db/sqlite');
const { requireUser } = require('../middleware/authUser');

const router = express.Router();

function rowToAnuncio(row) {
  if (!row) return null;
  let payload = {};
  try {
    payload = JSON.parse(row.payload_json || '{}') || {};
  } catch {
    payload = {};
  }
  return {
    ...payload,
    id: row.id || payload.id,
    status: row.status || payload.status || 'ativo',
    estado: row.estado || payload.estado || null,
    cidade: row.cidade || payload.cidade || null,
    categoriaId: row.categoria_id || payload.categoriaId || null,
    lat: row.lat != null ? row.lat : payload.lat ?? null,
    lng: row.lng != null ? row.lng : payload.lng ?? null,
    anuncianteEmail: row.anunciante_email || payload.anuncianteEmail || null,
    atualizadoEm: row.atualizado_em || payload.atualizadoEm || null,
    criadoEm: row.criado_em || payload.criadoEm || null,
  };
}

function ensureAnunciosTable(db) {
  db.exec(`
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
}

/** IDs de anúncios removidos pela moderação (feed do app) */
router.get('/bloqueados', requireUser, (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT anuncio_id FROM anuncios_bloqueados').all();
  return res.json({ ids: rows.map((r) => String(r.anuncio_id)) });
});

/** Feed público — celular e PC leem a mesma lista do SQLite do backend */
router.get('/', (req, res) => {
  const db = getDb();
  ensureAnunciosTable(db);
  const { estado, cidade, categoria } = req.query || {};

  let rows = db
    .prepare(
      `SELECT a.* FROM anuncios a
       WHERE a.status = 'ativo'
         AND NOT EXISTS (
           SELECT 1 FROM anuncios_bloqueados b WHERE b.anuncio_id = a.id
         )
       ORDER BY a.atualizado_em DESC
       LIMIT 500`
    )
    .all();

  let anuncios = rows.map(rowToAnuncio).filter(Boolean);
  // Feed público: não vazar e-mail do anunciante (contato = WhatsApp/links)
  anuncios = anuncios.map((a) => {
    const copy = { ...a };
    delete copy.anuncianteEmail;
    delete copy.anunciante_email;
    delete copy.email;
    return copy;
  });
  if (estado) {
    anuncios = anuncios.filter((a) => String(a.estado || '') === String(estado));
  }
  if (cidade) {
    const c = String(cidade).toLowerCase();
    anuncios = anuncios.filter((a) => String(a.cidade || '').toLowerCase().includes(c));
  }
  if (categoria) {
    anuncios = anuncios.filter((a) => String(a.categoriaId || '') === String(categoria));
  }

  return res.json({
    filtros: { estado, cidade, categoria },
    anuncios,
  });
});

/** Publica / atualiza anúncio (mesma API para APK e NW.js) */
router.post('/', requireUser, (req, res) => {
  const db = getDb();
  ensureAnunciosTable(db);
  const body = req.body || {};
  const anuncio = body.anuncio || body;
  if (!anuncio || typeof anuncio !== 'object') {
    return res.status(400).json({ erro: 'Envie o objeto anuncio.' });
  }
  const id = String(anuncio.id || Date.now());
  const status = anuncio.status || 'ativo';
  const email = String(req.user.email || '').toLowerCase();

  const existing = db.prepare('SELECT * FROM anuncios WHERE id = ?').get(id);
  if (existing) {
    const owner = String(existing.anunciante_email || '').toLowerCase();
    if (owner && owner !== email) {
      return res.status(403).json({ erro: 'Sem permissão para alterar este anúncio' });
    }
  }

  const payload = {
    ...anuncio,
    id,
    status,
    anuncianteEmail: email,
  };
  // Não expor e-mail no feed público (WhatsApp já basta para contato)
  delete payload.anunciante_email;
  const payloadJson = JSON.stringify(payload);

  db.prepare(
    `INSERT INTO anuncios (
      id, anunciante_email, anunciante_id, payload_json, status,
      estado, cidade, categoria_id, lat, lng, criado_em, atualizado_em
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')), datetime('now'))
    ON CONFLICT(id) DO UPDATE SET
      payload_json = excluded.payload_json,
      status = excluded.status,
      estado = excluded.estado,
      cidade = excluded.cidade,
      categoria_id = excluded.categoria_id,
      lat = excluded.lat,
      lng = excluded.lng,
      atualizado_em = datetime('now')
    WHERE anuncios.anunciante_email = excluded.anunciante_email
       OR anuncios.anunciante_email IS NULL
       OR anuncios.anunciante_email = ''`
  ).run(
    id,
    email,
    req.user.id || null,
    payloadJson,
    status,
    payload.estado || null,
    payload.cidade || null,
    payload.categoriaId || null,
    payload.lat ?? null,
    payload.lng ?? null,
    payload.criadoEm || null
  );

  return res.status(201).json({
    mensagem: 'Anúncio sincronizado.',
    anuncio: payload,
  });
});

/**
 * Cliente demonstrou interesse real (Me Interessei / WhatsApp).
 * Dispara o contador de 30 dias do período grátis do anunciante (1ª vez).
 */
router.post('/:id/cliente-entrou', requireUser, (req, res) => {
  const { marcarPrimeiroCliente, trialPublicFields, ensureTrialColumns } = require('../services/trialGratis');
  const db = getDb();
  ensureAnunciosTable(db);
  ensureTrialColumns(db);
  const id = String(req.params.id || '');
  if (!id) return res.status(400).json({ erro: 'anuncioId obrigatório' });

  const ad = db.prepare('SELECT * FROM anuncios WHERE id = ?').get(id);
  if (!ad) {
    // Anúncio só local (preview) — tenta pelo e-mail do body
    const email = String(req.body?.anuncianteEmail || '').trim().toLowerCase();
    if (!email) {
      return res.status(404).json({ erro: 'Anúncio não encontrado no servidor' });
    }
    const result = marcarPrimeiroCliente(db, { anuncianteEmail: email, anuncioId: id });
    if (!result.ok) return res.status(404).json({ erro: result.erro });
    return res.json({
      ok: true,
      iniciado: !!result.iniciado,
      jaIniciado: !!result.jaIniciado,
      gratis_primeiro_cliente_em: result.gratis_primeiro_cliente_em || null,
      gratis_ate: result.gratis_ate || null,
      anunciante: result.usuario ? trialPublicFields(result.usuario) : null,
    });
  }

  const result = marcarPrimeiroCliente(db, {
    anuncianteId: ad.anunciante_id,
    anuncianteEmail: ad.anunciante_email,
    anuncioId: id,
  });
  if (!result.ok) return res.status(404).json({ erro: result.erro });
  return res.json({
    ok: true,
    iniciado: !!result.iniciado,
    jaIniciado: !!result.jaIniciado,
    gratis_primeiro_cliente_em: result.gratis_primeiro_cliente_em || null,
    gratis_ate: result.gratis_ate || null,
    anunciante: result.usuario ? trialPublicFields(result.usuario) : null,
  });
});

router.delete('/:id', requireUser, (req, res) => {
  const db = getDb();
  ensureAnunciosTable(db);
  const id = String(req.params.id || '');
  const row = db.prepare('SELECT * FROM anuncios WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ erro: 'Anúncio não encontrado' });
  if (String(row.anunciante_email || '').toLowerCase() !== String(req.user.email || '').toLowerCase()) {
    return res.status(403).json({ erro: 'Sem permissão' });
  }
  db.prepare('DELETE FROM anuncios WHERE id = ?').run(id);
  return res.json({ ok: true });
});

module.exports = router;
