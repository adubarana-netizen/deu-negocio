/**
 * Deu Negócio — painel admin (persistência local + sync API)
 * Taxa: R$ 10,00/mês · Cota: 10 anúncios
 * Começa vazio — sem dados de demonstração.
 */
const STORAGE_KEY = 'deu-negocio-admin-v2';

const TAXA_MENSAL = 10;
const COTA_ANUNCIOS = 10;

const REGIOES = [
  { id: 'norte', label: 'Norte', estados: ['AC', 'AP', 'AM', 'PA', 'RO', 'RR', 'TO'] },
  { id: 'nordeste', label: 'Nordeste', estados: ['AL', 'BA', 'CE', 'MA', 'PB', 'PE', 'PI', 'RN', 'SE'] },
  { id: 'centro-oeste', label: 'Centro-Oeste', estados: ['DF', 'GO', 'MT', 'MS'] },
  { id: 'sudeste', label: 'Sudeste', estados: ['ES', 'MG', 'RJ', 'SP'] },
  { id: 'sul', label: 'Sul', estados: ['PR', 'RS', 'SC'] },
];

const CATEGORIA_LABEL = {
  lojista: 'Lojista',
  restaurante: 'Restaurante',
  servico: 'Prestador de serviço',
  autonomo: 'Autônomo',
  usado: 'Item usado',
  outro: 'Outro',
};

function mesAtual() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function seedData() {
  return {
    usuarios: [],
    assinaturas: [],
    saldos: [],
    anuncios: [],
    nextIds: { usuario: 1, assinatura: 1, saldo: 1, anuncio: 1 },
  };
}

const Store = {
  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return seedData();
      return JSON.parse(raw);
    } catch {
      return seedData();
    }
  },

  save(db) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  },

  reset() {
    const db = seedData();
    this.save(db);
    return db;
  },

  usuario(db, id) {
    return db.usuarios.find((u) => u.id === id);
  },

  labelRegiao(id) {
    return REGIOES.find((r) => r.id === id)?.label || id || '—';
  },

  validarPagamento(db, assinaturaId) {
    const ass = db.assinaturas.find((a) => a.id === assinaturaId);
    if (!ass || ass.status_pagamento === 'pago') return db;

    ass.status_pagamento = 'pago';
    ass.pago_em = new Date().toISOString();
    ass.validado_por = 'admin';
    ass.validado_em = new Date().toISOString();

    let saldo = db.saldos.find(
      (s) => s.usuario_id === ass.usuario_id && s.mes_referencia === ass.mes_referencia
    );

    if (!saldo) {
      saldo = {
        id: db.nextIds.saldo++,
        usuario_id: ass.usuario_id,
        mes_referencia: ass.mes_referencia,
        cota_total: COTA_ANUNCIOS,
        usados: 0,
        restantes: COTA_ANUNCIOS,
        assinatura_id: ass.id,
      };
      db.saldos.push(saldo);
    } else {
      saldo.cota_total = COTA_ANUNCIOS;
      saldo.restantes = Math.max(0, COTA_ANUNCIOS - (saldo.usados || 0));
      saldo.assinatura_id = ass.id;
    }

    const user = this.usuario(db, ass.usuario_id);
    if (user && user.status === 'pendente') user.status = 'ativo';

    this.save(db);
    return db;
  },

  rejeitarPagamento(db, assinaturaId) {
    const ass = db.assinaturas.find((a) => a.id === assinaturaId);
    if (!ass) return db;
    ass.status_pagamento = 'cancelado';
    ass.validado_por = 'admin';
    ass.validado_em = new Date().toISOString();
    this.save(db);
    return db;
  },

  setUsuarioStatus(db, userId, status) {
    const user = this.usuario(db, userId);
    if (!user) return db;
    user.status = status;
    this.save(db);
    return db;
  },

  moderarAnuncio(db, anuncioId, status, motivo = null) {
    const anuncio = db.anuncios.find((a) => a.id === anuncioId);
    if (!anuncio) return db;
    anuncio.status = status;
    anuncio.motivo_mod = motivo;
    anuncio.atualizado_em = new Date().toISOString();
    this.save(db);
    return db;
  },

  excluirAnuncio(db, anuncioId) {
    db.anuncios = db.anuncios.filter((a) => a.id !== anuncioId);
    try {
      window.DeuNegocioModeration?.removerAnuncio?.(anuncioId);
    } catch (_) {}
    this.save(db);
    return db;
  },

  bloquearUsuario(db, userId, motivo) {
    const user = this.usuario(db, userId);
    if (!user) return db;
    user.status = 'bloqueado';
    try {
      window.DeuNegocioModeration?.bloquearLogin?.(user.email, motivo || 'Bloqueado pelo admin', 'admin');
    } catch (_) {}
    this.save(db);
    return db;
  },

  liberarUsuario(db, userId) {
    const user = this.usuario(db, userId);
    if (!user) return db;
    user.status = 'ativo';
    try {
      window.DeuNegocioModeration?.liberarLogin?.(user.email);
    } catch (_) {}
    this.save(db);
    return db;
  },
};

window.DeuNegocioData = {
  TAXA_MENSAL,
  COTA_ANUNCIOS,
  REGIOES,
  CATEGORIA_LABEL,
  mesAtual,
  Store,
};
