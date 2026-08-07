/**
 * Cliente da API segura (JWT).
 * Base URL vem de window.__ENV__.API_BASE_URL (gerado do .env).
 */
(function (global) {
  const TOKEN_KEY = 'deu-negocio-api-token-v1';

  function baseUrl() {
    const E = global.__ENV__ || {};
    return String(E.API_BASE_URL || '').replace(/\/$/, '');
  }

  function getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function setToken(token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (_) {}
  }

  function isConfigured() {
    return Boolean(baseUrl());
  }

  /** Converte erros de rede do navegador para português. */
  function traduzErroRede(err) {
    const raw = String(err?.message || err || '');
    const low = raw.toLowerCase();
    if (
      low.includes('failed to fetch') ||
      low.includes('networkerror') ||
      low.includes('network request failed') ||
      low.includes('load failed') ||
      low.includes('fetch')
    ) {
      return 'Não foi possível conectar ao servidor. Verifique se o PC está com a API ligada, se o celular está na mesma rede Wi‑Fi e se o firewall liberou a porta 3333.';
    }
    if (low.includes('timeout') || low.includes('timed out')) {
      return 'A conexão demorou demais. Tente novamente.';
    }
    return raw || 'Erro de conexão.';
  }

  async function api(path, { method = 'GET', body, auth = true } = {}) {
    const root = baseUrl();
    if (!root) {
      const err = new Error('Servidor não configurado. Peça para gerar o APK com API_BASE_URL.');
      err.code = 'NO_API';
      throw err;
    }
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth) {
      const t = getToken();
      if (t) headers.Authorization = `Bearer ${t}`;
    }
    try {
      return await fetch(`${root}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      const e = new Error(traduzErroRede(err));
      e.code = 'NETWORK';
      throw e;
    }
  }

  async function register(payload) {
    const res = await api('/api/auth/register', { method: 'POST', body: payload, auth: false });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || `Não foi possível criar a conta (${res.status})`);
    if (data.token) setToken(data.token);
    return data;
  }

  async function login(payload) {
    const res = await api('/api/auth/login', { method: 'POST', body: payload, auth: false });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.erro || `Não foi possível entrar (${res.status})`);
      err.precisaConfirmarEmail = !!data.precisaConfirmarEmail;
      err.email = data.email;
      throw err;
    }
    if (data.token) setToken(data.token);
    return data;
  }

  async function verifyEmail(payload) {
    const res = await api('/api/auth/verify-email', { method: 'POST', body: payload, auth: false });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || 'Código inválido ou expirado');
    if (data.token) setToken(data.token);
    return data;
  }

  async function resendVerification(payload) {
    const res = await api('/api/auth/resend-verification', {
      method: 'POST',
      body: payload,
      auth: false,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || 'Não foi possível reenviar o código');
    return data;
  }

  async function fetchQuota() {
    const res = await api('/api/ia/quota');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || 'Falha ao ler cota de IA');
    return data;
  }

  async function generateImage(prompt, extra = {}) {
    const root = baseUrl();
    if (!root) {
      const err = new Error('Servidor não configurado.');
      err.code = 'NO_API';
      throw err;
    }
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'image/png, application/json',
    };
    const t = getToken();
    if (t) headers.Authorization = `Bearer ${t}`;

    let res;
    try {
      res = await fetch(`${root}/api/ia/generate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt,
          negative_prompt: extra.negative_prompt || '',
          width: extra.width,
          height: extra.height,
        }),
      });
    } catch (err) {
      throw new Error(traduzErroRede(err));
    }

    if (!res.ok) {
      let msg = `Erro ${res.status}`;
      try {
        const data = await res.json();
        msg = data.erro || data.detail || msg;
      } catch (_) {}
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }

    const blob = await res.blob();
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });

    return {
      dataUrl,
      usadas: Number(res.headers.get('X-IA-Usadas') || 0),
      limite: Number(res.headers.get('X-IA-Limite') || 0),
    };
  }

  async function confirmPurchase(recibo) {
    const res = await api('/api/billing/confirm', {
      method: 'POST',
      body: {
        productId: recibo?.productId,
        transactionId: recibo?.transactionId,
        store: recibo?.store,
        appUserId: recibo?.appUserId || undefined,
        recibo,
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || 'Falha ao confirmar compra no servidor');
    return data;
  }

  async function deleteAccount(motivo) {
    const res = await api('/api/auth/me', {
      method: 'DELETE',
      body: { motivo: motivo || 'conta_excluida' },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || 'Falha ao excluir conta no servidor');
    return data;
  }

  /** @deprecated use confirmPurchase */
  async function confirmComboTurbinar(recibo) {
    return confirmPurchase({ ...recibo, productId: recibo?.productId || 'ia_imagens_5' });
  }

  async function sendTicket(payload) {
    const res = await api('/api/tickets', { method: 'POST', body: payload });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || 'Falha ao enviar ticket');
    return data;
  }

  async function myTickets() {
    const res = await api('/api/tickets/me');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || 'Falha ao carregar tickets');
    return data.tickets || [];
  }

  async function fetchAnunciosBloqueados() {
    const res = await api('/api/anuncios/bloqueados');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || 'Falha ao carregar moderação');
    return data.ids || [];
  }

  /** Feed compartilhado (PC + celular) — público */
  async function fetchAnuncios(filtros = {}) {
    const q = new URLSearchParams();
    if (filtros.estado) q.set('estado', filtros.estado);
    if (filtros.cidade) q.set('cidade', filtros.cidade);
    if (filtros.categoria) q.set('categoria', filtros.categoria);
    const qs = q.toString();
    const res = await api(`/api/anuncios${qs ? `?${qs}` : ''}`, { auth: false });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || 'Falha ao carregar anúncios');
    return Array.isArray(data.anuncios) ? data.anuncios : [];
  }

  async function publishAnuncio(anuncio) {
    const res = await api('/api/anuncios', { method: 'POST', body: { anuncio } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || 'Falha ao sincronizar anúncio');
    return data.anuncio || anuncio;
  }

  async function deleteAnuncioRemoto(id) {
    const res = await api(`/api/anuncios/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || 'Falha ao apagar anúncio no servidor');
    return data;
  }

  async function setPerfil(tipo) {
    const res = await api('/api/auth/perfil', { method: 'PATCH', body: { tipo } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || 'Falha ao salvar perfil');
    return data;
  }

  async function sendDenuncia(payload) {
    const res = await api('/api/denuncias', { method: 'POST', body: payload });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || 'Falha ao enviar denúncia');
    return data;
  }

  /** Cliente entrou no anúncio (interesse/WhatsApp) → inicia contador grátis do anunciante */
  async function reportClienteEntrou(anuncioId, anuncianteEmail) {
    const res = await api(`/api/anuncios/${encodeURIComponent(anuncioId)}/cliente-entrou`, {
      method: 'POST',
      body: { anuncianteEmail: anuncianteEmail || undefined },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || `Cliente entrou (${res.status})`);
    return data;
  }

  async function fetchPublicConfig() {
    const res = await api('/api/config', { auth: false });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.erro || `Config (${res.status})`);
    return data.config || {};
  }

  global.DeuNegocioApi = {
    isConfigured,
    getToken,
    setToken,
    register,
    login,
    verifyEmail,
    resendVerification,
    setPerfil,
    fetchQuota,
    generateImage,
    confirmPurchase,
    confirmComboTurbinar,
    deleteAccount,
    sendTicket,
    myTickets,
    fetchAnunciosBloqueados,
    fetchAnuncios,
    publishAnuncio,
    deleteAnuncioRemoto,
    sendDenuncia,
    reportClienteEntrou,
    fetchPublicConfig,
    baseUrl,
    traduzErroRede,
  };
})(typeof window !== 'undefined' ? window : globalThis);
