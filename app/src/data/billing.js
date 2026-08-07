/**
 * Billing nativo (RevenueCat / Capacitor Purchases)
 * Compras individuais por productId (IA, cota, impulso).
 */
(function (global) {
  const ERR_CANCEL_MSG =
    'Transação não concluída. Nenhuma cobrança foi realizada. Se o problema persistir, verifique o cartão cadastrado na sua conta do celular.';

  function cfg() {
    return global.BILLING_CONFIG || {};
  }

  function isNative() {
    try {
      return !!(
        global.Capacitor &&
        global.Capacitor.isNativePlatform &&
        global.Capacitor.isNativePlatform()
      );
    } catch (_) {
      return false;
    }
  }

  function platform() {
    try {
      return String(global.Capacitor?.getPlatform?.() || 'web').toLowerCase();
    } catch (_) {
      return 'web';
    }
  }

  function apiKeyForPlatform() {
    const c = cfg();
    const p = platform();
    if (p === 'ios') return String(c.apiKeyApple || '').trim();
    if (p === 'android') return String(c.apiKeyGoogle || '').trim();
    return String(c.apiKeyGoogle || c.apiKeyApple || '').trim();
  }

  function getPurchases() {
    const Cap = global.Capacitor;
    if (!Cap?.Plugins?.Purchases) return null;
    return Cap.Plugins.Purchases;
  }

  let configured = false;
  let configurePromise = null;

  async function ensureConfigured(appUserID) {
    if (configured) return true;
    if (configurePromise) return configurePromise;
    configurePromise = (async () => {
      const Purchases = getPurchases();
      const key = apiKeyForPlatform();
      if (!Purchases || !key || !isNative()) return false;
      await Purchases.configure({
        apiKey: key,
        appUserID: appUserID ? String(appUserID) : undefined,
      });
      configured = true;
      return true;
    })();
    try {
      return await configurePromise;
    } finally {
      configurePromise = null;
    }
  }

  function isUserCancel(err) {
    const code = String(err?.code || err?.errorCode || err?.userInfo?.code || '').toUpperCase();
    const msg = String(err?.message || err || '').toLowerCase();
    return (
      code.includes('CANCEL') ||
      code === '1' ||
      msg.includes('cancel') ||
      msg.includes('cancelled') ||
      msg.includes('canceled')
    );
  }

  async function findPackageByProductId(Purchases, productId) {
    const c = cfg();
    const offerings = await Purchases.getOfferings();
    const current =
      (c.offeringId && offerings?.all?.[c.offeringId]) ||
      offerings?.current ||
      null;
    const allPacks = [
      ...(current?.availablePackages || []),
      ...Object.values(offerings?.all || {}).flatMap((o) => o?.availablePackages || []),
    ];
    const id = String(productId || '').trim();
    let pkg =
      allPacks.find((p) => p.identifier === id) ||
      allPacks.find((p) => p.product?.identifier === id) ||
      allPacks.find((p) => String(p.identifier || '').includes(id)) ||
      allPacks.find((p) => String(p.product?.identifier || '').includes(id));
    return pkg || null;
  }

  /**
   * Compra um produto IAP pelo productId (Play / App Store via RevenueCat).
   */
  async function purchaseProductNative(productId, appUserID) {
    const Purchases = getPurchases();
    const key = apiKeyForPlatform();
    const pid = String(productId || '').trim();
    if (!pid) {
      return { ok: false, error: 'Produto não informado' };
    }

    if (!isNative() || !Purchases || !key) {
      if (cfg().allowPreviewSimulate && !isNative()) {
        return {
          ok: true,
          simulated: true,
          receipt: { store: 'preview', productId: pid, transactionId: `preview-${Date.now()}` },
        };
      }
      return {
        ok: false,
        error:
          'Compras nativas indisponíveis. Configure as chaves RevenueCat e rode no app da loja.',
        previewFallback: !isNative(),
      };
    }

    try {
      await ensureConfigured(appUserID);
      if (appUserID) {
        try {
          await Purchases.logIn({ appUserID: String(appUserID) });
        } catch (_) {}
      }

      const aPackage = await findPackageByProductId(Purchases, pid);
      if (!aPackage) {
        return {
          ok: false,
          error: `Produto ${pid} não encontrado no RevenueCat. Cadastre-o na oferta atual.`,
        };
      }

      const result = await Purchases.purchasePackage({ aPackage });
      const customerInfo = result?.customerInfo || result;
      return {
        ok: true,
        receipt: {
          store: platform(),
          productId: aPackage.product?.identifier || aPackage.identifier || pid,
          packageId: aPackage.identifier,
          transactionId:
            customerInfo?.nonSubscriptionTransactions?.[0]?.transactionIdentifier ||
            customerInfo?.originalAppUserId ||
            `rc-${Date.now()}`,
          appUserId: customerInfo?.originalAppUserId || appUserID || null,
          purchasedAt: new Date().toISOString(),
        },
      };
    } catch (err) {
      if (isUserCancel(err)) {
        return { ok: false, cancelled: true, error: ERR_CANCEL_MSG };
      }
      return {
        ok: false,
        cancelled: false,
        error: ERR_CANCEL_MSG,
        detail: String(err?.message || err || ''),
      };
    }
  }

  global.DeuNegocioBilling = {
    cfg,
    isNative,
    ensureConfigured,
    purchaseProductNative,
    /** @deprecated use purchaseProductNative */
    purchaseComboTurbinarNative: (appUserID) =>
      purchaseProductNative(cfg().iaProductId || 'ia_imagens_5', appUserID),
    ERR_CANCEL_MSG,
  };
})(typeof window !== 'undefined' ? window : globalThis);
