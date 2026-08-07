const express = require('express');
const { getDb } = require('../db/sqlite');
const { requireUser } = require('../middleware/authUser');
const config = require('../config');

const router = express.Router();

function sanitizeText(s, max = 2000) {
  return String(s || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, max);
}

function mapTicket(t) {
  return {
    id: String(t.id),
    tipo: t.tipo,
    mensagem: t.mensagem,
    status: t.status,
    data: t.data,
    criadoEm: t.data,
    resposta: t.resposta || null,
    respondidoEm: t.respondido_em || null,
    usuarioEmail: t.usuario_email,
    usuarioNome: t.usuario_nome,
    usuarioTipo: t.usuario_tipo,
    id_usuario: t.usuario_email || String(t.usuario_id || ''),
  };
}

router.post('/', requireUser, (req, res) => {
  const tipo = sanitizeText(req.body?.tipo, 40);
  const mensagem = sanitizeText(req.body?.mensagem, 2000);
  if (!['sugestao', 'reclamacao', 'outros'].includes(tipo)) {
    return res.status(400).json({ erro: 'Tipo de ticket inválido' });
  }
  if (mensagem.length < 5) {
    return res.status(400).json({ erro: 'Mensagem muito curta' });
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  const info = db
    .prepare(
      `INSERT INTO tickets_suporte
        (usuario_id, usuario_email, usuario_nome, usuario_tipo, tipo, mensagem)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      user?.id || null,
      user?.email || req.user.email,
      sanitizeText(user?.nome || '', 120),
      user?.tipo || req.user.tipo,
      tipo,
      mensagem
    );

  return res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
});

/** Usuário logado: meus tickets + respostas do suporte */
router.get('/me', requireUser, (req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM tickets_suporte
       WHERE usuario_id = ? OR lower(usuario_email) = lower(?)
       ORDER BY id DESC LIMIT 50`
    )
    .all(req.user.id, req.user.email || '');
  return res.json({ tickets: rows.map(mapTicket) });
});

/** Admin: listar tickets (ADMIN_TOKEN) */
router.get('/', (req, res) => {
  const token = String(req.headers['x-admin-token'] || '').trim();
  if (!config.adminToken || token !== config.adminToken) {
    return res.status(401).json({ erro: 'Admin não autorizado' });
  }
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM tickets_suporte ORDER BY id DESC LIMIT 200')
    .all();
  return res.json({ tickets: rows.map(mapTicket) });
});

module.exports = router;
