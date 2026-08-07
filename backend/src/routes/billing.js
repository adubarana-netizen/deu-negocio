/**
 * Billing — compras individuais (IA, cota, impulso, taxa mensal). Sem combo.
 */
const express = require('express');
const { getDb } = require('../db/sqlite');
const { requireUser } = require('../middleware/authUser');
const { applyPurchase } = require('../services/billingApply');
const { verifyPurchaseReceipt } = require('../services/verifyReceipt');

const router = express.Router();

async function handleConfirm(req, res) {
  const transactionId = String(req.body?.transactionId || '').trim();
  const store = String(req.body?.store || '').trim();
  const productId = String(
    req.body?.productId || req.body?.recibo?.productId || 'ia_imagens_5'
  ).trim();

  if (!transactionId) {
    return res.status(400).json({ erro: 'transactionId obrigatório' });
  }

  const appUserId = String(
    req.body?.appUserId || req.user?.email || req.user?.id || ''
  ).trim();

  const check = await verifyPurchaseReceipt({
    store,
    productId,
    transactionId,
    appUserId,
  });
  if (!check.ok) {
    return res.status(403).json({ erro: check.erro || 'Recibo inválido' });
  }

  const db = getDb();
  const result = applyPurchase(db, req.user.id, productId, {
    transactionId,
    store,
    recibo: req.body?.recibo || null,
  });

  if (result.erro) return res.status(400).json({ erro: result.erro });
  if (result.duplicado) return res.status(409).json({ erro: 'Transação já processada' });
  return res.json({ ...result, verified: !!check.verified });
}

router.post('/confirm', requireUser, (req, res) => {
  handleConfirm(req, res).catch((err) => {
    console.error('[billing/confirm]', err);
    res.status(500).json({ erro: 'Erro ao confirmar compra' });
  });
});

/** Compat: antigo combo → só libera IA (+5), sem cota/impulso extras */
router.post('/combo-turbinar/confirm', requireUser, (req, res) => {
  req.body = { ...req.body, productId: 'ia_imagens_5' };
  handleConfirm(req, res).catch((err) => {
    console.error('[billing/combo]', err);
    res.status(500).json({ erro: 'Erro ao confirmar compra' });
  });
});

module.exports = router;
