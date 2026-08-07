/**
 * Serviço de saldo de anúncios
 * Pagamento R$ 10 → 10 créditos no mês
 */
const { COTA_ANUNCIOS_MES, TAXA_MENSAL } = require('../models/business');

/** @type {Map<string, { cota: number, usados: number, pago: boolean }>} */
const memoria = new Map();

function chave(usuarioId, mes) {
  return `${usuarioId}:${mes}`;
}

function mesAtual() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function obterSaldo(usuarioId, mes = mesAtual()) {
  const k = chave(usuarioId, mes);
  if (!memoria.has(k)) {
    memoria.set(k, { cota: COTA_ANUNCIOS_MES, usados: 0, pago: false });
  }
  const s = memoria.get(k);
  return {
    usuarioId,
    mes,
    cotaTotal: s.cota,
    usados: s.usados,
    restantes: s.pago ? Math.max(0, s.cota - s.usados) : 0,
    pago: s.pago,
    taxaMensal: TAXA_MENSAL,
  };
}

function creditarPagamento(usuarioId, mes = mesAtual()) {
  const k = chave(usuarioId, mes);
  const s = memoria.get(k) || { cota: COTA_ANUNCIOS_MES, usados: 0, pago: false };
  s.pago = true;
  s.cota = COTA_ANUNCIOS_MES;
  memoria.set(k, s);
  return obterSaldo(usuarioId, mes);
}

function consumirCredito(usuarioId, mes = mesAtual()) {
  const saldo = obterSaldo(usuarioId, mes);
  if (!saldo.pago) {
    return { ok: false, erro: 'Pagamento da taxa mensal não confirmado (R$ 10,00).' };
  }
  if (saldo.restantes <= 0) {
    return { ok: false, erro: 'Cota mensal de 10 anúncios esgotada.' };
  }
  const k = chave(usuarioId, mes);
  const s = memoria.get(k);
  s.usados += 1;
  memoria.set(k, s);
  return { ok: true, saldo: obterSaldo(usuarioId, mes) };
}

module.exports = {
  mesAtual,
  obterSaldo,
  creditarPagamento,
  consumirCredito,
  COTA_ANUNCIOS_MES,
  TAXA_MENSAL,
};
