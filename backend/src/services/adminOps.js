/**
 * Admin — financeiro, config remota, lista negra.
 */
const express = require('express');
const { getDb } = require('../db/sqlite');
const { requireAdmin } = require('../middleware/auth');
const { applyPurchase, mesRef, TAXA_PRODUCT_ID } = require('../services/billingApply');

const router = express.Router();
router.use(requireAdmin);

const DEFAULT_CONFIG = {
  cota_base: '10',
  taxa_mensal_valor: '10',
  max_fundadores_gratis: '20',
  dias_gratis: '30',
  programa_gratis: 'true',
  ia_limite_gratis: '3',
  support_email: 'suporte@deunegocio.app',
  privacy_policy_url: '',
  termos_url: '',
  play_store_url: '',
  mensagem_manutencao: '',
  banner_aviso: '',
  versao_minima_app: '1.0.0',
  allow_guest_swipe: 'true',
  feature_ia: 'true',
  feature_turbinar: 'true',
  feature_codigos_avaliacao: 'true',
  texto_periodo_gratis: 'Período grátis',
};

function sanitizeText(s, max = 2000) {
  return String(s || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, max);
}

function statusFromStore(store, produto) {
  const s = String(store || '').toLowerCase();
  if (s.includes('refund') || s.includes('revog')) return 'reembolsado';
  if (s === 'preview' || s === 'simulate' || s.includes('emergencial') || s.includes('admin')) {
    return 'aprovado';
  }
  if (s.includes('fail') || s.includes('denied')) return 'recusado';
  return 'aprovado';
}

/** Auditoria financeira */
router.get('/financeiro', (req, res) => {
  const db = getDb();
  const mes = mesRef();
  const rows = db
    .prepare(
      `SELECT h.*, u.nome, u.email
       FROM historico_turbinadas h
       LEFT JOIN users u ON u.id = h.usuario_id
       ORDER BY h.id DESC LIMIT 200`
    )
    .all();

  const doMes = rows.filter((r) => String(r.data || '').startsWith(mes));
  const brutoMes = doMes.reduce((acc, r) => acc + Number(r.valor || 0), 0);
  const taxaMes = doMes.filter(
    (r) => String(r.produto || '') === TAXA_PRODUCT_ID || String(r.produto || '').includes('taxa_mensal')
  );
  const microMes = doMes.filter(
    (r) =>
      String(r.produto || '') !== TAXA_PRODUCT_ID && !String(r.produto || '').includes('taxa_mensal')
  );
  const assinaturasAtivas = db
    .prepare(
      `SELECT COUNT(*) AS c FROM users
       WHERE taxa_paga_mes = ? AND tipo IN ('anunciante','ambos')`
    )
    .get(mes);

  const transacoes = rows.map((r) => ({
    id: r.id,
    usuarioId: r.usuario_id,
    nome: r.nome || '—',
    email: r.email || '—',
    produto: r.produto,
    valor: Number(r.valor || 0),
    transactionId: r.transaction_id || '—',
    store: r.store || '—',
    status: statusFromStore(r.store, r.produto),
    data: r.data,
  }));

  res.json({
    ok: true,
    mes,
    metricas: {
      faturamentoBrutoMes: brutoMes,
      assinaturasAtivasBase: Number(assinaturasAtivas?.c || 0),
      arrecadadoTaxaMes: taxaMes.reduce((a, r) => a + Number(r.valor || 0), 0),
      arrecadadoMicroMes: microMes.reduce((a, r) => a + Number(r.valor || 0), 0),
      qtdTaxaMes: taxaMes.length,
      qtdMicroMes: microMes.length,
    },
    transacoes,
  });
});

/**
 * Crédito emergencial de suporte (não substitui IAP da Play).
 * Use só para corrigir falha de sync / atendimento — não como loja alternativa.
 */
router.post('/financeiro/credito-manual', (req, res) => {
  const usuarioId = Number(req.body?.usuarioId);
  const productId = String(req.body?.productId || TAXA_PRODUCT_ID).trim();
  const motivo = sanitizeText(req.body?.motivo || 'credito_suporte', 200);
  if (!usuarioId) return res.status(400).json({ erro: 'usuarioId obrigatório' });

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(usuarioId);
  if (!user) return res.status(404).json({ erro: 'Usuário não encontrado' });

  const result = applyPurchase(db, usuarioId, productId, {
    transactionId: `admin-manual-${usuarioId}-${Date.now()}`,
    store: `admin_emergencial:${motivo}`,
    recibo: { motivo, admin: true },
  });
  if (result.erro) return res.status(400).json({ erro: result.erro });
  if (result.duplicado) return res.status(409).json({ erro: 'Transação duplicada' });

  return res.json({
    ok: true,
    aviso:
      'Crédito emergencial aplicado. Não use como venda fora da Play Billing em apps distribuídos pela Google Play.',
    ...result,
  });
});

/** Config remota (controle remoto do app) */
router.get('/config', (req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT chave, valor, atualizado_em FROM app_config').all();
  const map = { ...DEFAULT_CONFIG };
  rows.forEach((r) => {
    map[r.chave] = r.valor;
  });
  res.json({ ok: true, defaults: DEFAULT_CONFIG, config: map, rows });
});

router.put('/config', (req, res) => {
  const db = getDb();
  const body = req.body?.config || req.body || {};
  const entries = Object.entries(body).filter(([k]) => k && k !== 'config');
  const upsert = db.prepare(
    `INSERT INTO app_config (chave, valor, atualizado_em) VALUES (?, ?, datetime('now'))
     ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor, atualizado_em = datetime('now')`
  );
  const tx = db.transaction((pairs) => {
    for (const [chave, valor] of pairs) {
      if (!Object.prototype.hasOwnProperty.call(DEFAULT_CONFIG, chave) && !String(chave).startsWith('custom_')) {
        // permite só chaves conhecidas + custom_*
        if (!DEFAULT_CONFIG[chave]) continue;
      }
      upsert.run(String(chave).slice(0, 80), sanitizeText(String(valor ?? ''), 4000));
    }
  });
  try {
    tx(entries.filter(([k]) => Object.prototype.hasOwnProperty.call(DEFAULT_CONFIG, k)));
  } catch (err) {
    return res.status(500).json({ erro: String(err?.message || err) });
  }
  const rows = db.prepare('SELECT chave, valor FROM app_config').all();
  const map = { ...DEFAULT_CONFIG };
  rows.forEach((r) => {
    map[r.chave] = r.valor;
  });
  return res.json({ ok: true, config: map });
});

/** Lista negra / contas excluídas */
router.get('/blacklist', (req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, email, doc_hash, motivo, deletado_em
       FROM historico_usuarios_deletados
       ORDER BY id DESC LIMIT 500`
    )
    .all()
    .map((r) => ({
      id: r.id,
      email: r.email,
      // LGPD: não guardamos CPF/CNPJ em claro — só hash antifraude
      docHash: r.doc_hash || null,
      docResumo: r.doc_hash ? `${String(r.doc_hash).slice(0, 10)}…` : '—',
      motivo: r.motivo,
      deletadoEm: r.deletado_em,
    }));
  res.json({ ok: true, itens: rows });
});

router.delete('/blacklist/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM historico_usuarios_deletados WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ erro: 'Registro não encontrado' });
  db.prepare('DELETE FROM historico_usuarios_deletados WHERE id = ?').run(id);
  return res.json({
    ok: true,
    mensagem: 'Reuso liberado: e-mail/doc saíram da trava antifraude.',
    removido: { id, email: row.email },
  });
});

function getPublicConfig() {
  const db = getDb();
  const rows = db.prepare('SELECT chave, valor FROM app_config').all();
  const map = { ...DEFAULT_CONFIG };
  rows.forEach((r) => {
    map[r.chave] = r.valor;
  });
  return map;
}

module.exports = { router, DEFAULT_CONFIG, getPublicConfig };
