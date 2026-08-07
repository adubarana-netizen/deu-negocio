/**
 * Pagamentos — legado admin + espelho da taxa IAP no SQLite.
 * Fluxo oficial da taxa R$ 10: Google Play productId `taxa_mensal_10`.
 */
const express = require('express');
const { getDb } = require('../db/sqlite');
const { requireAdmin } = require('../middleware/auth');
const { requireUser } = require('../middleware/authUser');
const { creditarPagamento, obterSaldo, TAXA_MENSAL } = require('../services/saldoAnuncios');
const { mesRef } = require('../services/billingApply');
const config = require('../config');

const router = express.Router();

function isAdminToken(req) {
  const expected = String(config.adminToken || '').trim();
  const token = String(req.headers['x-admin-token'] || '').trim();
  return Boolean(expected && token && token === expected);
}

/** Saldo: só o próprio usuário (JWT) ou admin */
router.get('/saldo/:usuarioId', (req, res, next) => {
  if (isAdminToken(req)) return next();
  return requireUser(req, res, next);
}, (req, res) => {
  const usuarioId = Number(req.params.usuarioId);
  if (!isAdminToken(req) && Number(req.user?.id) !== usuarioId) {
    return res.status(403).json({ erro: 'Sem permissão para ver este saldo' });
  }
  const mem = obterSaldo(usuarioId);
  try {
    const db = getDb();
    const user = db.prepare('SELECT taxa_paga_mes FROM users WHERE id = ?').get(usuarioId);
    const mes = mesRef();
    if (user?.taxa_paga_mes === mes) {
      return res.json({ ...mem, pago: true, fonte: 'iap', taxa_paga_mes: mes });
    }
  } catch (_) {}
  res.json(mem);
});

/** Admin — crédito emergencial (não usar no fluxo normal; IAP é o caminho da loja) */
router.post('/validar', requireAdmin, (req, res) => {
  const { usuarioId, mes } = req.body || {};
  if (!usuarioId) {
    return res.status(400).json({ erro: 'usuarioId é obrigatório' });
  }
  const mesAlvo = mes || mesRef();
  const saldo = creditarPagamento(usuarioId, mesAlvo);
  try {
    const db = getDb();
    db.prepare(
      `UPDATE users SET taxa_paga_mes = ?, atualizado_em = datetime('now') WHERE id = ?`
    ).run(mesAlvo, Number(usuarioId));
  } catch (_) {}
  res.json({
    mensagem: `Crédito emergencial de R$ ${TAXA_MENSAL.toFixed(2)} (suporte). Preferir IAP taxa_mensal_10.`,
    saldo,
    aviso: 'Fluxo oficial: compra na Google Play (taxa_mensal_10).',
  });
});

module.exports = router;
