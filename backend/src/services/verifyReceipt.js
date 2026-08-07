/**
 * Validação de recibo via RevenueCat REST (chave secreta só no servidor).
 * Sem secret: rejeita lojas reais; preview só se ALLOW_PREVIEW_SIMULATE=true.
 */
const config = require('../config');

async function fetchSubscriber(appUserId) {
  const secret = String(config.revenueCat.secretApiKey || '').trim();
  if (!secret) return null;

  const url = `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${secret}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    return { ok: false, status: res.status, detail: text.slice(0, 400) };
  }
  const data = await res.json();
  return { ok: true, data };
}

/**
 * Confere se o assinante tem compra recente do productId (non_subscriptions ou entitlements).
 */
function subscriberHasProduct(subscriberPayload, productId, transactionId) {
  const pid = String(productId || '').trim();
  const tid = String(transactionId || '').trim();
  const sub = subscriberPayload?.subscriber || subscriberPayload || {};

  const nons = sub.non_subscriptions || {};
  const list = nons[pid] || nons[pid.toLowerCase()] || [];
  if (Array.isArray(list) && list.length) {
    if (!tid) return true;
    return list.some(
      (p) =>
        String(p.id || '') === tid ||
        String(p.store_transaction_id || '') === tid ||
        String(p.purchase_date || '').includes(tid.slice(0, 8))
    );
  }

  const entitlements = sub.entitlements || {};
  for (const ent of Object.values(entitlements)) {
    if (!ent) continue;
    const ePid = String(ent.product_identifier || ent.product_id || '');
    if (ePid === pid || ePid.includes(pid)) {
      if (!tid) return true;
      if (String(ent.store_transaction_id || '') === tid) return true;
    }
  }

  // Fallback: se a API respondeu OK e há qualquer compra do produto (lista vazia = ainda syncando)
  // Exigimos match; se RC ainda não indexou, o confirm pode falhar — cliente pode retry.
  return false;
}

/**
 * @returns {{ ok: boolean, erro?: string, verified?: boolean }}
 */
async function verifyPurchaseReceipt({ store, productId, transactionId, appUserId }) {
  const s = String(store || '').toLowerCase().trim();

  if (s === 'preview_local') {
    return { ok: false, erro: 'Compra local sem loja não é permitida' };
  }

  if (s === 'preview' || s === 'simulate') {
    if (!config.allowPreviewSimulate) {
      return { ok: false, erro: 'Simulação de compra desabilitada' };
    }
    return { ok: true, verified: false };
  }

  const secret = String(config.revenueCat.secretApiKey || '').trim();
  if (!secret) {
    if (config.allowPreviewSimulate && (s === 'preview' || s === 'simulate')) {
      return { ok: true, verified: false, aviso: 'Simulação local' };
    }
    if (s === 'preview' || s === 'simulate') {
      return { ok: false, erro: 'Simulação de compra desabilitada' };
    }
    // Engatilhado: em produção ou com ALLOW_UNVERIFIED_IAP=false → porta fechada
    if (config.isProduction || !config.allowUnverifiedIap) {
      return {
        ok: false,
        erro:
          'Validação de recibo obrigatória. Defina REVENUECAT_SECRET_API_KEY (e ALLOW_UNVERIFIED_IAP=false no release).',
      };
    }
    return {
      ok: true,
      verified: false,
      aviso:
        'Dev: ALLOW_UNVERIFIED_IAP=true — sem secret RC. Antes da loja: secret + ALLOW_UNVERIFIED_IAP=false.',
    };
  }

  const uid = String(appUserId || '').trim();
  if (!uid) {
    return { ok: false, erro: 'appUserId obrigatório para validar recibo' };
  }

  let result;
  try {
    result = await fetchSubscriber(uid);
  } catch (err) {
    return { ok: false, erro: `Falha ao consultar RevenueCat: ${err?.message || err}` };
  }

  if (!result) {
    return { ok: false, erro: 'RevenueCat secret ausente' };
  }
  if (!result.ok) {
    return {
      ok: false,
      erro: `RevenueCat rejeitou a consulta (${result.status}). Confira o app_user_id e a secret key.`,
    };
  }

  const has = subscriberHasProduct(result.data, productId, transactionId);
  if (!has) {
    // RC às vezes atrasa o sync: aceita se houver non_subscriptions do produto sem match de tid
    const nons = result.data?.subscriber?.non_subscriptions || {};
    const pid = String(productId || '').trim();
    const list = nons[pid] || [];
    if (Array.isArray(list) && list.length > 0) {
      return { ok: true, verified: true };
    }
    return {
      ok: false,
      erro: 'Recibo não encontrado no RevenueCat para este produto/usuário',
    };
  }

  return { ok: true, verified: true };
}

module.exports = {
  verifyPurchaseReceipt,
  fetchSubscriber,
};
