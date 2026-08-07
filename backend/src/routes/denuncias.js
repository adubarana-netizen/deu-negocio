/**
 * Denúncias do app → painel admin (via API).
 */
const express = require('express');
const { getDb } = require('../db/sqlite');
const { requireUser } = require('../middleware/authUser');
const config = require('../config');

const router = express.Router();

function sanitize(s, max = 2000) {
  return String(s || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, max);
}

router.post('/', requireUser, (req, res) => {
  const motivo = sanitize(req.body?.motivo, 80);
  const detalhe = sanitize(req.body?.detalhe, 2000);
  const anuncioId = sanitize(req.body?.anuncioId || req.body?.anuncio_id, 80);
  if (!motivo) return res.status(400).json({ erro: 'Informe o motivo da denúncia' });

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  const info = db
    .prepare(
      `INSERT INTO denuncias
        (anuncio_id, anuncio_titulo, anunciante_email, anunciante_nome, reporter_email, motivo, detalhe)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      anuncioId || null,
      sanitize(req.body?.anuncioTitulo || req.body?.anuncio_titulo, 200) || null,
      sanitize(req.body?.anuncianteEmail || req.body?.anunciante_email, 200) || null,
      sanitize(req.body?.anuncianteNome || req.body?.anunciante_nome, 200) || null,
      user?.email || req.user.email,
      motivo,
      detalhe || null
    );

  return res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
});

router.get('/', (req, res) => {
  const token = String(req.headers['x-admin-token'] || '').trim();
  if (!config.adminToken || token !== config.adminToken) {
    return res.status(401).json({ erro: 'Admin não autorizado' });
  }
  const db = getDb();
  const rows = db.prepare('SELECT * FROM denuncias ORDER BY id DESC LIMIT 300').all();
  return res.json({
    denuncias: rows.map((d) => ({
      id: String(d.id),
      anuncioId: d.anuncio_id,
      anuncioTitulo: d.anuncio_titulo,
      anuncianteEmail: d.anunciante_email,
      anuncianteNome: d.anunciante_nome,
      reporterEmail: d.reporter_email,
      motivo: d.motivo,
      detalhe: d.detalhe,
      status: d.status,
      criadoEm: d.criado_em,
    })),
  });
});

router.patch('/:id', (req, res) => {
  const token = String(req.headers['x-admin-token'] || '').trim();
  if (!config.adminToken || token !== config.adminToken) {
    return res.status(401).json({ erro: 'Admin não autorizado' });
  }
  const status = String(req.body?.status || '').trim();
  if (!['aberta', 'resolvida', 'descartada'].includes(status)) {
    return res.status(400).json({ erro: 'Status inválido' });
  }
  const db = getDb();
  db.prepare('UPDATE denuncias SET status = ? WHERE id = ?').run(status, Number(req.params.id));
  return res.json({ ok: true });
});

module.exports = router;
