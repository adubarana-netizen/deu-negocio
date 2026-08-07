/**
 * Geração de IA com cota no servidor.
 * O client NUNCA chama o Worker diretamente com o segredo.
 */
const express = require('express');
const { getDb } = require('../db/sqlite');
const { requireUser } = require('../middleware/authUser');
const config = require('../config');

const router = express.Router();

function rateLimitOk(key, max = 20, windowMs = 60_000) {
  const db = getDb();
  const now = Date.now();
  const row = db.prepare('SELECT count, window_start FROM ia_rate_limit WHERE key = ?').get(key);
  if (!row || now - row.window_start > windowMs) {
    db.prepare(
      `INSERT INTO ia_rate_limit (key, count, window_start) VALUES (?, 1, ?)
       ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start`
    ).run(key, now);
    return true;
  }
  if (row.count >= max) return false;
  db.prepare('UPDATE ia_rate_limit SET count = count + 1 WHERE key = ?').run(key);
  return true;
}

router.get('/quota', requireUser, (req, res) => {
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ erro: 'Usuário não encontrado' });
  return res.json({
    imagens_geradas_ia_count: user.imagens_geradas_ia_count,
    imagens_ia_limite: user.imagens_ia_limite,
    restantes: Math.max(0, user.imagens_ia_limite - user.imagens_geradas_ia_count),
  });
});

router.post('/generate', requireUser, async (req, res) => {
  const prompt = String(req.body?.prompt || '').trim();
  if (prompt.length < 3) {
    return res.status(400).json({ erro: 'Descreva a imagem com mais detalhes' });
  }
  if (prompt.length > 1200) {
    return res.status(400).json({ erro: 'Descrição muito longa' });
  }

  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'ip');
  if (!rateLimitOk(`u:${req.user.id}`, 15) || !rateLimitOk(`ip:${ip}`, 40)) {
    return res.status(429).json({ erro: 'Muitas solicitações. Aguarde um minuto.' });
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ erro: 'Usuário não encontrado' });

  if (user.imagens_geradas_ia_count >= user.imagens_ia_limite) {
    return res.status(402).json({
      erro: 'Limite de gerações de IA atingido',
      imagens_geradas_ia_count: user.imagens_geradas_ia_count,
      imagens_ia_limite: user.imagens_ia_limite,
    });
  }

  const endpoint = String(config.cloudflare.aiWorkerEndpoint || '').replace(/\/$/, '');
  if (!endpoint) {
    return res.status(503).json({ erro: 'AI_WORKER_ENDPOINT não configurado no .env' });
  }

  let workerRes;
  try {
    workerRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.aiWorkerSecret}`,
      },
      body: JSON.stringify({
        prompt,
        negative_prompt: req.body?.negative_prompt || '',
        width: req.body?.width,
        height: req.body?.height,
      }),
    });
  } catch (err) {
    return res.status(502).json({
      erro: 'Falha ao contatar Worker de IA',
      detail: String(err?.message || err).slice(0, 200),
    });
  }

  if (!workerRes.ok) {
    let msg = `Erro ${workerRes.status} no Worker`;
    try {
      const data = await workerRes.json();
      msg = data.error || data.detail || msg;
    } catch (_) {}
    return res.status(502).json({ erro: msg });
  }

  const type = workerRes.headers.get('content-type') || 'image/png';
  const buf = Buffer.from(await workerRes.arrayBuffer());

  db.prepare(
    `UPDATE users
     SET imagens_geradas_ia_count = imagens_geradas_ia_count + 1,
         atualizado_em = datetime('now')
     WHERE id = ?`
  ).run(user.id);

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);

  res.setHeader('Content-Type', type);
  res.setHeader('X-IA-Usadas', String(updated.imagens_geradas_ia_count));
  res.setHeader('X-IA-Limite', String(updated.imagens_ia_limite));
  return res.send(buf);
});

module.exports = router;
