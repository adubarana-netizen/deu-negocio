/**
 * RevenueCat / IAP — produtos individuais (sem combo).
 * Chaves vêm de window.__ENV__.
 * Cadastre na Play Console / RevenueCat os productIds abaixo.
 */
(function () {
  const E = window.__ENV__ || {};
  window.BILLING_CONFIG = {
    /** Pacote de imagens IA (único produto R$ 1) */
    iaProductId: 'ia_imagens_5',
    iaExtra: 5,
    iaValorReais: 1,
    /** Taxa mensal R$ 10 — libera cota base de 10 anúncios (Play Billing) */
    taxaMensalProductId: 'taxa_mensal_10',
    taxaMensalValorReais: 10,
    offeringId: null,
    apiKeyGoogle: String(E.REVENUECAT_API_KEY_GOOGLE || '').trim(),
    apiKeyApple: String(E.REVENUECAT_API_KEY_APPLE || '').trim(),
    /** Só true se ALLOW_PREVIEW_SIMULATE=true no .env (nunca em build de loja) */
    allowPreviewSimulate: String(E.ALLOW_PREVIEW_SIMULATE || '') === 'true',
    privacyPolicyUrl: String(E.PRIVACY_POLICY_URL || '').trim(),
    supportEmail: String(E.SUPPORT_EMAIL || 'suporte@deunegocio.app').trim(),
  };
})();
