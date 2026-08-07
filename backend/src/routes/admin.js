/**
 * Rotas admin: usuários, tickets, bloqueios, anúncios.
 */
const express = require('express');
const { getDb } = require('../db/sqlite');
const config = require('../config');

const router = express.Router();

function requireAdmin(req, res, next) {
  const token = String(req.headers['x-admin-token'] || '').trim();
  if (!config.adminToken || token !== config.adminToken) {
    return res.status(401).json({ erro: 'Admin não autorizado' });
  }
  next();
}

function sanitizeText(s, max = 2000) {
  return String(s || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, max);
}

router.use(requireAdmin);

router.get('/overview', (req, res) => {
  const db = getDb();
  const usuarios = db
    .prepare(
      `SELECT id, email, nome, telefone, tipo, status, perfil_definido,
              imagens_geradas_ia_count, imagens_ia_limite, cota_extra_slots,
              bloqueado_ate, bloqueio_motivo, criado_em
       FROM users ORDER BY id DESC LIMIT 500`
    )
    .all()
    .map((u) => ({
      id: u.id,
      email: u.email,
      nome: u.nome,
      telefone: u.telefone,
      tipo: u.tipo,
      status: u.status,
      perfil_definido: !!u.perfil_definido,
      imagens_geradas_ia_count: u.imagens_geradas_ia_count,
      imagens_ia_limite: u.imagens_ia_limite,
      cota_extra_slots: u.cota_extra_slots,
      bloqueado_ate: u.bloqueado_ate || null,
      bloqueio_motivo: u.bloqueio_motivo || null,
      criado_em: u.criado_em,
    }));

  const tickets = db
    .prepare('SELECT * FROM tickets_suporte ORDER BY id DESC LIMIT 300')
    .all()
    .map((t) => {
      let anunciantePagante = false;
      const uid = t.usuario_id || null;
      let userRow = null;
      if (uid) {
        userRow = db.prepare('SELECT id, tipo, taxa_paga_mes FROM users WHERE id = ?').get(uid);
      }
      if (!userRow && t.usuario_email) {
        userRow = db
          .prepare('SELECT id, tipo, taxa_paga_mes FROM users WHERE email = ? COLLATE NOCASE')
          .get(t.usuario_email);
      }
      if (userRow) {
        if (userRow.taxa_paga_mes) anunciantePagante = true;
        else {
          const n = db
            .prepare('SELECT COUNT(*) AS c FROM historico_turbinadas WHERE usuario_id = ?')
            .get(userRow.id);
          anunciantePagante = Number(n?.c || 0) > 0;
        }
      }
      const tipoPerfil = String(t.usuario_tipo || userRow?.tipo || '').toLowerCase();
      const isAnunciante = tipoPerfil === 'anunciante' || tipoPerfil === 'ambos';
      return {
        id: String(t.id),
        id_usuario: t.usuario_email || String(t.usuario_id || ''),
        usuarioEmail: t.usuario_email,
        usuarioNome: t.usuario_nome,
        usuarioTipo: t.usuario_tipo || userRow?.tipo || null,
        tipo: t.tipo,
        mensagem: t.mensagem,
        status: t.status,
        data: t.data,
        criadoEm: t.data,
        resposta: t.resposta || null,
        respondidoEm: t.respondido_em || null,
        anunciantePagante,
        suporteGrupo: !isAnunciante
          ? 'cliente'
          : anunciantePagante
            ? 'anunciante_pagante'
            : 'anunciante_gratis',
      };
    });

  const denuncias = db
    .prepare('SELECT * FROM denuncias ORDER BY id DESC LIMIT 300')
    .all()
    .map((d) => ({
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
    }));

  const anunciosBloqueados = db
    .prepare('SELECT * FROM anuncios_bloqueados ORDER BY criado_em DESC LIMIT 300')
    .all()
    .map((a) => ({
      anuncioId: a.anuncio_id,
      motivo: a.motivo,
      anuncianteEmail: a.anunciante_email,
      criadoEm: a.criado_em,
    }));

  res.json({
    ok: true,
    usuarios,
    tickets_suporte: tickets,
    denuncias,
    anuncios_bloqueados: anunciosBloqueados,
    geradoEm: new Date().toISOString(),
  });
});

router.patch('/tickets/:id', (req, res) => {
  const status = String(req.body?.status || '').trim();
  const resposta = sanitizeText(req.body?.resposta, 4000);
  if (status && !['aberta', 'resolvida', 'descartada'].includes(status)) {
    return res.status(400).json({ erro: 'Status inválido' });
  }

  const db = getDb();
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM tickets_suporte WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ erro: 'Ticket não encontrado' });

  const nextStatus = status || (resposta ? 'resolvida' : row.status);
  if (resposta) {
    db.prepare(
      `UPDATE tickets_suporte
       SET status = ?, resposta = ?, respondido_em = datetime('now')
       WHERE id = ?`
    ).run(nextStatus, resposta, id);
  } else {
    db.prepare('UPDATE tickets_suporte SET status = ? WHERE id = ?').run(nextStatus, id);
  }

  const updated = db.prepare('SELECT * FROM tickets_suporte WHERE id = ?').get(id);
  return res.json({
    ok: true,
    ticket: {
      id: String(updated.id),
      status: updated.status,
      resposta: updated.resposta,
      respondidoEm: updated.respondido_em,
    },
  });
});

/** Bloquear / liberar usuário do app */
router.patch('/users/:id/block', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ erro: 'Usuário não encontrado' });

  const modo = String(req.body?.modo || '').trim(); // dias | definitivo | liberar
  const motivo = sanitizeText(req.body?.motivo || 'Bloqueado pelo admin', 500);
  const dias = Number(req.body?.dias) || 0;

  if (modo === 'liberar') {
    db.prepare(
      `UPDATE users SET status = 'ativo', bloqueado_ate = NULL, bloqueio_motivo = NULL,
         atualizado_em = datetime('now') WHERE id = ?`
    ).run(id);
  } else if (modo === 'definitivo') {
    db.prepare(
      `UPDATE users SET status = 'bloqueado', bloqueado_ate = NULL, bloqueio_motivo = ?,
         atualizado_em = datetime('now') WHERE id = ?`
    ).run(motivo, id);
  } else if (modo === 'dias') {
    if (dias < 1 || dias > 3650) {
      return res.status(400).json({ erro: 'Informe dias entre 1 e 3650' });
    }
    const ate = new Date();
    ate.setDate(ate.getDate() + dias);
    db.prepare(
      `UPDATE users SET status = 'bloqueado', bloqueado_ate = ?, bloqueio_motivo = ?,
         atualizado_em = datetime('now') WHERE id = ?`
    ).run(ate.toISOString(), motivo, id);
  } else {
    return res.status(400).json({ erro: 'modo inválido (dias|definitivo|liberar)' });
  }

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  return res.json({
    ok: true,
    usuario: {
      id: updated.id,
      email: updated.email,
      status: updated.status,
      bloqueado_ate: updated.bloqueado_ate,
      bloqueio_motivo: updated.bloqueio_motivo,
    },
  });
});

/** Bloquear anúncio (some do feed) */
router.post('/anuncios/bloquear', (req, res) => {
  const anuncioId = String(req.body?.anuncioId || '').trim();
  if (!anuncioId) return res.status(400).json({ erro: 'anuncioId obrigatório' });
  const motivo = sanitizeText(req.body?.motivo || 'Removido pela moderação', 500);
  const anuncianteEmail = sanitizeText(req.body?.anuncianteEmail || '', 200);
  const db = getDb();
  db.prepare(
    `INSERT INTO anuncios_bloqueados (anuncio_id, motivo, anunciante_email)
     VALUES (?, ?, ?)
     ON CONFLICT(anuncio_id) DO UPDATE SET
       motivo = excluded.motivo,
       anunciante_email = excluded.anunciante_email,
       criado_em = datetime('now')`
  ).run(anuncioId, motivo, anuncianteEmail || null);
  return res.json({ ok: true, anuncioId });
});

router.delete('/anuncios/bloquear/:anuncioId', (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM anuncios_bloqueados WHERE anuncio_id = ?').run(
    String(req.params.anuncioId || '')
  );
  return res.json({ ok: true });
});

module.exports = router;
