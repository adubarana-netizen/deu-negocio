/**
 * Webhook RevenueCat — libera produtos individuais no servidor.
 * Authorization header = REVENUECAT_WEBHOOK_AUTH
 * Eventos de reembolso/cancelamento revogam a taxa mensal.
 */
const express = require('express');
const { getDb } = require('../db/sqlite');
const config = require('../config');
const {
  applyPurchase,
  revokeTaxaMensal,
  TAXA_PRODUCT_ID,
} = require('../services/billingApply');

const router = express.Router();

const REFUND_TYPES = new Set([
  'CANCELLATION',
  'REFUND',
  'EXPIRATION',
  'PRODUCT_CHANGE',
]);

router.post('/revenuecat', (req, res) => {
  const expected = String(config.revenueCatWebhookAuth || '').trim();
  const got = String(req.headers.authorization || '')
    .replace(/^Bearer\s+/i, '')
    .trim();
  if (!expected || got !== expected) {
    return res.status(401).json({ erro: 'Webhook não autorizado' });
  }

  const event = req.body?.event || req.body || {};
  const type = String(event.type || event.event?.type || '').toUpperCase();
  const appUserId = String(
    event.app_user_id || event.appUserId || event.event?.app_user_id || ''
  ).trim();
  const productId = String(
    event.product_id || event.productId || event.event?.product_id || ''
  ).trim();
  const transactionId = String(
    event.transaction_id ||
      event.transactionId ||
      event.id ||
      event.event?.id ||
      `${appUserId}-${Date.now()}`
  );

  const db = getDb();
  let user = null;
  if (/^\d+$/.test(appUserId)) {
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(appUserId));
  }
  if (!user && appUserId.includes('@')) {
    user = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(appUserId);
  }
  if (!user) {
    return res.status(404).json({ erro: 'Usuário não encontrado para app_user_id' });
  }

  const pidLower = productId.toLowerCase();
  const isTaxa =
    pidLower === TAXA_PRODUCT_ID ||
    pidLower === 'taxa_mensal' ||
    pidLower.includes('taxa_mensal');

  if (REFUND_TYPES.has(type) && isTaxa) {
    revokeTaxaMensal(db, user.id);
    return res.json({ ok: true, revoked: 'taxa_mensal', usuarioId: user.id });
  }

  if (REFUND_TYPES.has(type) && !['INITIAL_PURCHASE', 'NON_RENEWING_PURCHASE', 'PRODUCT_CHANGE'].includes(type)) {
    // Outros reembolsos: só registra; cotas/IA já creditadas não são revertidas automaticamente
    return res.json({ ok: true, ignored: true, reason: `evento ${type} sem revogação automática` });
  }

  try {
    const result = applyPurchase(db, user.id, productId || 'unknown', {
      transactionId,
      store: 'revenuecat_webhook',
      recibo: event,
    });
    if (result.erro) {
      return res.json({ ok: true, ignored: true, reason: result.erro });
    }
    if (result.duplicado) {
      return res.json({ ok: true, duplicado: true });
    }
    return res.json({ ok: true, usuarioId: user.id, produto: result.produto });
  } catch (err) {
    if (String(err?.message || '').includes('UNIQUE')) {
      return res.json({ ok: true, duplicado: true });
    }
    return res.status(500).json({ erro: String(err?.message || err) });
  }
});

module.exports = router;
