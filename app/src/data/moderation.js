/**
 * Moderação compartilhada (denúncias, bloqueios, anúncios removidos).
 * Persistência: arquivo data/moderation.json (NW.js) + localStorage (fallback/APK).
 */
(function (global) {
  const LS_KEY = 'deu-negocio-moderation-v1';
  const DOCS_KEY = 'deu-negocio-docs-privados-v1';
  const SEAL_KEY = 'dn-docs-local-seal-v1';

  function emptyStore() {
    return {
      denuncias: [],
      bloqueios: [],
      anunciosRemovidos: [],
      tickets_suporte: [],
      historico_usuarios_deletados: [],
    };
  }

  function resolveFilePath() {
    try {
      const fs = require('fs');
      const path = require('path');
      const candidates = [];
      if (typeof __dirname !== 'undefined') {
        candidates.push(path.join(__dirname, '..', '..', 'data', 'moderation.json'));
        candidates.push(path.join(__dirname, '..', '..', '..', 'data', 'moderation.json'));
        candidates.push(path.join(__dirname, '..', 'data', 'moderation.json'));
      }
      if (typeof process !== 'undefined' && process.cwd) {
        candidates.push(path.join(process.cwd(), 'data', 'moderation.json'));
        candidates.push(path.join(process.cwd(), '..', 'data', 'moderation.json'));
        candidates.push(path.join(process.cwd(), '..', '..', 'data', 'moderation.json'));
      }
      candidates.push(
        'F:\\Meus documentos\\Ade\\Nova pasta\\Deu Negocio\\data\\moderation.json'
      );
      for (const c of candidates) {
        try {
          const dir = path.dirname(c);
          if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
          return c;
        } catch (_) {}
      }
    } catch (_) {}
    return null;
  }

  function readFileStore(filePath) {
    try {
      const fs = require('fs');
      if (!filePath || !fs.existsSync(filePath)) return null;
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return {
        denuncias: Array.isArray(raw.denuncias) ? raw.denuncias : [],
        bloqueios: Array.isArray(raw.bloqueios) ? raw.bloqueios : [],
        anunciosRemovidos: Array.isArray(raw.anunciosRemovidos) ? raw.anunciosRemovidos : [],
        tickets_suporte: Array.isArray(raw.tickets_suporte) ? raw.tickets_suporte : [],
        historico_usuarios_deletados: Array.isArray(raw.historico_usuarios_deletados)
          ? raw.historico_usuarios_deletados
          : [],
      };
    } catch (_) {
      return null;
    }
  }

  function writeFileStore(filePath, store) {
    try {
      const fs = require('fs');
      if (!filePath) return false;
      fs.writeFileSync(filePath, JSON.stringify(store, null, 2), 'utf8');
      return true;
    } catch (_) {
      return false;
    }
  }

  function readLsStore() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (!raw || typeof raw !== 'object') return emptyStore();
      return {
        denuncias: Array.isArray(raw.denuncias) ? raw.denuncias : [],
        bloqueios: Array.isArray(raw.bloqueios) ? raw.bloqueios : [],
        anunciosRemovidos: Array.isArray(raw.anunciosRemovidos) ? raw.anunciosRemovidos : [],
        tickets_suporte: Array.isArray(raw.tickets_suporte) ? raw.tickets_suporte : [],
        historico_usuarios_deletados: Array.isArray(raw.historico_usuarios_deletados)
          ? raw.historico_usuarios_deletados
          : [],
      };
    } catch (_) {
      return emptyStore();
    }
  }

  function writeLsStore(store) {
    localStorage.setItem(LS_KEY, JSON.stringify(store));
  }

  function mergeStores(a, b) {
    const byId = (list, key = 'id') => {
      const map = new Map();
      (a[list] || []).forEach((x) => map.set(String(x[key]), x));
      (b[list] || []).forEach((x) => map.set(String(x[key]), x));
      return [...map.values()];
    };
    const removed = new Set([
      ...(a.anunciosRemovidos || []).map(String),
      ...(b.anunciosRemovidos || []).map(String),
    ]);
    return {
      denuncias: byId('denuncias'),
      bloqueios: byId('bloqueios', 'email'),
      anunciosRemovidos: [...removed],
      tickets_suporte: byId('tickets_suporte'),
      historico_usuarios_deletados: byId('historico_usuarios_deletados'),
    };
  }

  function load() {
    const filePath = resolveFilePath();
    const file = readFileStore(filePath) || emptyStore();
    const ls = readLsStore();
    return mergeStores(file, ls);
  }

  function save(store) {
    const next = {
      denuncias: store.denuncias || [],
      bloqueios: store.bloqueios || [],
      anunciosRemovidos: (store.anunciosRemovidos || []).map(String),
      tickets_suporte: store.tickets_suporte || [],
      historico_usuarios_deletados: store.historico_usuarios_deletados || [],
    };
    writeLsStore(next);
    writeFileStore(resolveFilePath(), next);
    return next;
  }

  function normalizeEmail(email) {
    return String(email || '')
      .trim()
      .toLowerCase();
  }

  function onlyDigits(v) {
    return String(v || '').replace(/\D/g, '');
  }

  function seal(plain) {
    const s = String(plain || '');
    let out = '';
    for (let i = 0; i < s.length; i++) {
      out += String.fromCharCode(s.charCodeAt(i) ^ SEAL_KEY.charCodeAt(i % SEAL_KEY.length));
    }
    try {
      return btoa(unescape(encodeURIComponent(out)));
    } catch (_) {
      return btoa(out);
    }
  }

  function unseal(token) {
    try {
      const raw = decodeURIComponent(escape(atob(token)));
      let out = '';
      for (let i = 0; i < raw.length; i++) {
        out += String.fromCharCode(raw.charCodeAt(i) ^ SEAL_KEY.charCodeAt(i % SEAL_KEY.length));
      }
      return out;
    } catch (_) {
      return '';
    }
  }

  function maskCpf(digits) {
    const d = onlyDigits(digits);
    if (d.length !== 11) return '***.***.***-**';
    return `***.***.${d.slice(6, 9)}-${d.slice(9)}`;
  }

  function maskCnpj(digits) {
    const d = onlyDigits(digits);
    if (d.length !== 14) return '**.***.***/****-**';
    return `**.***.***/${d.slice(8, 12)}-${d.slice(12)}`;
  }

  function validarCpf(cpf) {
    const d = onlyDigits(cpf);
    if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
    let sum = 0;
    for (let i = 0; i < 9; i++) sum += Number(d[i]) * (10 - i);
    let rest = (sum * 10) % 11;
    if (rest === 10) rest = 0;
    if (rest !== Number(d[9])) return false;
    sum = 0;
    for (let i = 0; i < 10; i++) sum += Number(d[i]) * (11 - i);
    rest = (sum * 10) % 11;
    if (rest === 10) rest = 0;
    return rest === Number(d[10]);
  }

  function validarCnpj(cnpj) {
    const d = onlyDigits(cnpj);
    if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
    const calc = (base, weights) => {
      let sum = 0;
      for (let i = 0; i < weights.length; i++) sum += Number(base[i]) * weights[i];
      const rest = sum % 11;
      return rest < 2 ? 0 : 11 - rest;
    };
    const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const d1 = calc(d, w1);
    const d2 = calc(d.slice(0, 12) + String(d1), w2);
    return d1 === Number(d[12]) && d2 === Number(d[13]);
  }

  function formatCpf(v) {
    const d = onlyDigits(v).slice(0, 11);
    return d
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  }

  function formatCnpj(v) {
    const d = onlyDigits(v).slice(0, 14);
    return d
      .replace(/^(\d{2})(\d)/, '$1.$2')
      .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1/$2')
      .replace(/(\d{4})(\d)/, '$1-$2');
  }

  function savePrivateDoc(email, payload) {
    const e = normalizeEmail(email);
    if (!e) return;
    let map = {};
    try {
      map = JSON.parse(localStorage.getItem(DOCS_KEY) || '{}') || {};
    } catch (_) {
      map = {};
    }
    const digits = onlyDigits(payload.numero);
    map[e] = {
      tipo: payload.tipo,
      numeroSeal: seal(digits),
      mascara: payload.tipo === 'cnpj' ? maskCnpj(digits) : maskCpf(digits),
      razaoSocial: payload.razaoSocial || null,
      atualizadoEm: new Date().toISOString(),
    };
    localStorage.setItem(DOCS_KEY, JSON.stringify(map));
  }

  function getPrivateDocMeta(email) {
    const e = normalizeEmail(email);
    try {
      const map = JSON.parse(localStorage.getItem(DOCS_KEY) || '{}') || {};
      const row = map[e];
      if (!row) return null;
      return {
        tipo: row.tipo,
        mascara: row.mascara,
        razaoSocial: row.razaoSocial || null,
        atualizadoEm: row.atualizadoEm,
      };
    } catch (_) {
      return null;
    }
  }

  function loadDocsMap() {
    try {
      return JSON.parse(localStorage.getItem(DOCS_KEY) || '{}') || {};
    } catch (_) {
      return {};
    }
  }

  function getPrivateDocDigits(email) {
    const e = normalizeEmail(email);
    const row = loadDocsMap()[e];
    if (!row?.numeroSeal) return null;
    return {
      tipo: row.tipo,
      digits: onlyDigits(unseal(row.numeroSeal)),
    };
  }

  function findEmailByDocumento(digits) {
    const d = onlyDigits(digits);
    if (!d) return null;
    const map = loadDocsMap();
    for (const [email, row] of Object.entries(map)) {
      if (!row?.numeroSeal) continue;
      if (onlyDigits(unseal(row.numeroSeal)) === d) return normalizeEmail(email);
    }
    return null;
  }

  function addHistoricoUsuarioDeletado(entry) {
    const store = load();
    if (!Array.isArray(store.historico_usuarios_deletados)) {
      store.historico_usuarios_deletados = [];
    }
    const item = {
      id: entry.id || `del-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
      email: normalizeEmail(entry.email || ''),
      cpf: onlyDigits(entry.cpf || ''),
      cnpj: onlyDigits(entry.cnpj || ''),
      nome: entry.nome || '',
      whatsapp: onlyDigits(entry.whatsapp || ''),
      motivo: entry.motivo || 'conta_excluida',
      deletadoEm: entry.deletadoEm || new Date().toISOString(),
    };
    store.historico_usuarios_deletados.unshift(item);
    save(store);
    return item;
  }

  function isEmailNoHistorico(email) {
    const e = normalizeEmail(email);
    if (!e) return false;
    const store = load();
    return (store.historico_usuarios_deletados || []).some((h) => normalizeEmail(h.email) === e);
  }

  function isDocumentoNoHistorico(digits) {
    const d = onlyDigits(digits);
    if (!d) return false;
    const store = load();
    return (store.historico_usuarios_deletados || []).some(
      (h) => onlyDigits(h.cpf) === d || onlyDigits(h.cnpj) === d
    );
  }

  function isIdentidadeAntifraude({ email, cpf, cnpj, ignoreEmail }) {
    const e = normalizeEmail(email);
    const ignore = normalizeEmail(ignoreEmail || '');
    const cpfD = onlyDigits(cpf || '');
    const cnpjD = onlyDigits(cnpj || '');

    if (e && isEmailNoHistorico(e)) return true;

    if (cpfD) {
      if (isDocumentoNoHistorico(cpfD)) return true;
      const owner = findEmailByDocumento(cpfD);
      if (owner && owner !== ignore) return true;
    }
    if (cnpjD) {
      if (isDocumentoNoHistorico(cnpjD)) return true;
      const owner = findEmailByDocumento(cnpjD);
      if (owner && owner !== ignore) return true;
    }
    return false;
  }

  function isEmailBlocked(email) {
    const e = normalizeEmail(email);
    if (!e) return false;
    const store = load();
    return (store.bloqueios || []).some(
      (b) => normalizeEmail(b.email) === e && b.status !== 'liberado'
    );
  }

  function isAnuncioRemovido(id) {
    const store = load();
    return (store.anunciosRemovidos || []).map(String).includes(String(id));
  }

  function addDenuncia(denuncia) {
    const store = load();
    const item = {
      id: denuncia.id || `den-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
      anuncioId: denuncia.anuncioId,
      anuncioTitulo: denuncia.anuncioTitulo || '',
      anuncianteEmail: normalizeEmail(denuncia.anuncianteEmail || ''),
      anuncianteNome: denuncia.anuncianteNome || '',
      reporterEmail: normalizeEmail(denuncia.reporterEmail || ''),
      motivo: denuncia.motivo || '',
      detalhe: denuncia.detalhe || '',
      status: 'aberta',
      criadoEm: new Date().toISOString(),
    };
    store.denuncias.unshift(item);
    save(store);
    return item;
  }

  function addTicketSuporte(ticket) {
    const store = load();
    if (!Array.isArray(store.tickets_suporte)) store.tickets_suporte = [];
    const item = {
      id: ticket.id || `tkt-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
      id_usuario: ticket.id_usuario || normalizeEmail(ticket.usuarioEmail || '') || 'anonimo',
      usuarioEmail: normalizeEmail(ticket.usuarioEmail || ''),
      usuarioNome: ticket.usuarioNome || '',
      usuarioTipo: ticket.usuarioTipo || '',
      tipo: ticket.tipo || 'outros',
      mensagem: String(ticket.mensagem || '').trim(),
      status: 'aberta',
      data: ticket.data || new Date().toISOString(),
      criadoEm: ticket.data || new Date().toISOString(),
    };
    store.tickets_suporte.unshift(item);
    save(store);
    return item;
  }

  function setTicketSuporteStatus(id, status) {
    const store = load();
    if (!Array.isArray(store.tickets_suporte)) store.tickets_suporte = [];
    const t = store.tickets_suporte.find((x) => String(x.id) === String(id));
    if (!t) return store;
    t.status = status;
    t.atualizadoEm = new Date().toISOString();
    return save(store);
  }

  function setDenunciaStatus(id, status) {
    const store = load();
    const d = store.denuncias.find((x) => String(x.id) === String(id));
    if (!d) return store;
    d.status = status;
    d.atualizadoEm = new Date().toISOString();
    return save(store);
  }

  function bloquearLogin(email, motivo, origem) {
    const e = normalizeEmail(email);
    if (!e) return load();
    const store = load();
    store.bloqueios = (store.bloqueios || []).filter((b) => normalizeEmail(b.email) !== e);
    store.bloqueios.unshift({
      email: e,
      motivo: motivo || 'Bloqueado pela moderação',
      origem: origem || 'admin',
      status: 'bloqueado',
      em: new Date().toISOString(),
    });
    return save(store);
  }

  function liberarLogin(email) {
    const e = normalizeEmail(email);
    const store = load();
    store.bloqueios = (store.bloqueios || []).filter((b) => normalizeEmail(b.email) !== e);
    return save(store);
  }

  function removerAnuncio(id) {
    const store = load();
    const sid = String(id);
    if (!store.anunciosRemovidos.map(String).includes(sid)) {
      store.anunciosRemovidos.push(sid);
    }
    return save(store);
  }

  async function consultarCnpjApi(cnpj) {
    const digits = onlyDigits(cnpj);
    if (digits.length !== 14 || !validarCnpj(digits)) {
      throw new Error('CNPJ inválido');
    }

    const urls = [
      `https://brasilapi.com.br/api/cnpj/v1/${digits}`,
      `https://publica.cnpj.ws/cnpj/${digits}`,
      `https://www.receitaws.com.br/v1/cnpj/${digits}`,
    ];

    let lastErr = null;
    for (const url of urls) {
      try {
        const res = await fetch(url, { method: 'GET' });
        if (!res.ok) {
          lastErr = new Error('CNPJ não encontrado');
          continue;
        }
        const data = await res.json();
        if (data?.status === 'ERROR' || data?.message === 'CNPJ inválido') {
          lastErr = new Error(data.message || 'CNPJ não encontrado');
          continue;
        }
        return normalizeCnpjPayload(data, digits);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Não foi possível consultar o CNPJ');
  }

  function normalizeCnpjPayload(data, digits) {
    // BrasilAPI
    if (data.razao_social || data.nome_fantasia) {
      const sit = String(data.descricao_situacao_cadastral || data.situacao_cadastral || '').toUpperCase();
      const ativo =
        !sit ||
        sit.includes('ATIVA') ||
        sit === '2' ||
        String(data.situacao_cadastral) === '2';
      return {
        cnpj: digits,
        razaoSocial: data.razao_social || data.nome_fantasia || '',
        nomeFantasia: data.nome_fantasia || data.razao_social || '',
        estado: data.uf || '',
        cidade: data.municipio || '',
        endereco: [data.logradouro, data.numero, data.bairro].filter(Boolean).join(', '),
        situacao: sit || 'ATIVA',
        ativo: !!ativo,
      };
    }
    // CNPJ.ws publica
    if (data.razao_social || data.estabelecimento) {
      const est = data.estabelecimento || {};
      const sit = String(est.situacao_cadastral || data.situacao?.nome || '').toUpperCase();
      const ativo = !sit || sit.includes('ATIVA');
      const cidade = est.cidade?.nome || '';
      const estado = est.estado?.sigla || '';
      return {
        cnpj: digits,
        razaoSocial: data.razao_social || '',
        nomeFantasia: est.nome_fantasia || data.razao_social || '',
        estado,
        cidade,
        endereco: [est.logradouro, est.numero, est.bairro].filter(Boolean).join(', '),
        situacao: sit || 'ATIVA',
        ativo,
      };
    }
    // ReceitaWS
    if (data.nome || data.fantasia) {
      const sit = String(data.situacao || '').toUpperCase();
      const ativo = !sit || sit.includes('ATIVA');
      return {
        cnpj: digits,
        razaoSocial: data.nome || data.fantasia || '',
        nomeFantasia: data.fantasia || data.nome || '',
        estado: data.uf || '',
        cidade: data.municipio || '',
        endereco: [data.logradouro, data.numero, data.bairro].filter(Boolean).join(', '),
        situacao: sit || 'ATIVA',
        ativo,
      };
    }
    throw new Error('CNPJ não encontrado');
  }

  global.DeuNegocioModeration = {
    load,
    save,
    onlyDigits,
    validarCpf,
    validarCnpj,
    formatCpf,
    formatCnpj,
    savePrivateDoc,
    getPrivateDocMeta,
    getPrivateDocDigits,
    findEmailByDocumento,
    addHistoricoUsuarioDeletado,
    isEmailNoHistorico,
    isDocumentoNoHistorico,
    isIdentidadeAntifraude,
    isEmailBlocked,
    isAnuncioRemovido,
    addDenuncia,
    addTicketSuporte,
    setTicketSuporteStatus,
    setDenunciaStatus,
    bloquearLogin,
    liberarLogin,
    removerAnuncio,
    consultarCnpjApi,
    normalizeEmail,
    maskCpf,
    maskCnpj,
    unseal,
  };
})(typeof window !== 'undefined' ? window : globalThis);
