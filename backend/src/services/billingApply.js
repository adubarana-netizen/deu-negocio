/**
 * Aplica compras IAP no SQLite (confirm API + webhook RevenueCat).
 */
const COTA_MAP = {
  cota_c5: { extra: 5, valor: 10 },
  cota_c10: { extra: 10, valor: 18 },
  cota_c20: { extra: 20, valor: 30 },
  cota_c50: { extra: 50, valor: 45 },
  cota_cilim: { extra: 9999, valor: 50, ilimitado: true },
};

const IMPULSO_MAP = {
  impulso_q1: { valor: 8, limite: 1 },
  impulso_q5: { valor: 18, limite: 5 },
  impulso_q10: { valor: 28, limite: 10 },
  impulso_q20: { valor: 38, limite: 20 },
  impulso_q50: { valor: 45, limite: 50 },
  impulso_todos: { valor: 50, limite: null },
};

const TAXA_PRODUCT_ID = 'taxa_mensal_10';

function mesRef(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function userPayload(user) {
  return {
    id: user.id,
    imagens_ia_limite: user.imagens_ia_limite,
    imagens_geradas_ia_count: user.imagens_geradas_ia_count,
    cota_extra_slots: user.cota_extra_slots,
    taxa_paga_mes: user.taxa_paga_mes || null,
  };
}

function insertHistorico(db, userId, meta) {
  db.prepare(
    `INSERT INTO historico_turbinadas
      (usuario_id, produto, valor, ia_extra, cota_extra, impulso_dias, transaction_id, store, recibo_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    userId,
    meta.produto,
    meta.valor,
    meta.iaExtra || 0,
    meta.cotaExtra || 0,
    meta.impulsoDias || 0,
    meta.transactionId || null,
    meta.store || null,
    JSON.stringify(meta.recibo || {})
  );
}

function applyPurchase(db, userId, productId, meta) {
  const pid = String(productId || '').trim();

  try {
    if (pid === TAXA_PRODUCT_ID || pid === 'taxa_mensal') {
      const mes = mesRef();
      db.prepare(
        `UPDATE users SET taxa_paga_mes = ?, atualizado_em = datetime('now') WHERE id = ?`
      ).run(mes, userId);
      insertHistorico(db, userId, {
        produto: TAXA_PRODUCT_ID,
        valor: 10,
        iaExtra: 0,
        cotaExtra: 10,
        impulsoDias: 0,
        transactionId: meta.transactionId,
        store: meta.store,
        recibo: meta.recibo,
      });
    } else if (pid === 'ia_imagens_5' || pid.includes('ia_imagens')) {
      const iaExtra = 5;
      db.prepare(
        `UPDATE users SET
           imagens_ia_limite = imagens_ia_limite + ?,
           atualizado_em = datetime('now')
         WHERE id = ?`
      ).run(iaExtra, userId);
      insertHistorico(db, userId, {
        produto: 'ia_imagens_5',
        valor: 1,
        iaExtra,
        cotaExtra: 0,
        impulsoDias: 0,
        transactionId: meta.transactionId,
        store: meta.store,
        recibo: meta.recibo,
      });
    } else if (COTA_MAP[pid]) {
      const pack = COTA_MAP[pid];
      if (pack.ilimitado) {
        db.prepare(
          `UPDATE users SET cota_extra_slots = ?, atualizado_em = datetime('now') WHERE id = ?`
        ).run(pack.extra, userId);
      } else {
        db.prepare(
          `UPDATE users SET cota_extra_slots = cota_extra_slots + ?, atualizado_em = datetime('now') WHERE id = ?`
        ).run(pack.extra, userId);
      }
      insertHistorico(db, userId, {
        produto: pid,
        valor: pack.valor,
        iaExtra: 0,
        cotaExtra: pack.extra,
        impulsoDias: 0,
        transactionId: meta.transactionId,
        store: meta.store,
        recibo: meta.recibo,
      });
    } else if (IMPULSO_MAP[pid] || pid.startsWith('impulso_')) {
      const pack = IMPULSO_MAP[pid] || { valor: 0, limite: null };
      insertHistorico(db, userId, {
        produto: pid,
        valor: pack.valor,
        iaExtra: 0,
        cotaExtra: 0,
        impulsoDias: 30,
        transactionId: meta.transactionId,
        store: meta.store,
        recibo: meta.recibo,
      });
    } else {
      return { ok: false, erro: 'Produto desconhecido' };
    }
  } catch (err) {
    if (String(err?.message || '').includes('UNIQUE')) {
      return { ok: false, duplicado: true };
    }
    throw err;
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  return { ok: true, produto: pid, usuario: userPayload(user) };
}

function revokeTaxaMensal(db, userId) {
  db.prepare(
    `UPDATE users SET taxa_paga_mes = NULL, atualizado_em = datetime('now') WHERE id = ?`
  ).run(userId);
}

module.exports = {
  COTA_MAP,
  IMPULSO_MAP,
  TAXA_PRODUCT_ID,
  mesRef,
  userPayload,
  applyPurchase,
  revokeTaxaMensal,
};
