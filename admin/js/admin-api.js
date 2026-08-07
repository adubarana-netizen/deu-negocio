/**
 * Admin ↔ API Deu Negócio
 * Preferência: window.__ADMIN_ENV__ (admin-env.generated.js).
 * Fallback: ler .env da raiz via Node (nem sempre o NW.js consegue).
 */
(function (global) {
  function parseEnvFile(text) {
    const out = {};
    String(text || '')
      .split(/\r?\n/)
      .forEach((line) => {
        const t = line.trim();
        if (!t || t.startsWith('#')) return;
        const i = t.indexOf('=');
        if (i < 0) return;
        out[t.slice(0, i).trim()] = t.slice(i + 1).trim();
      });
    return out;
  }

  function loadEnvFromDisk() {
    let fromFile = {};
    let envPathUsed = '';
    try {
      const fs = require('fs');
      const path = require('path');
      const candidates = [];

      try {
        if (typeof __dirname === 'string') {
          candidates.push(path.join(__dirname, '..', '..', '..', '.env'));
          candidates.push(path.join(__dirname, '..', '..', '.env'));
          candidates.push(path.join(__dirname, '..', '.env'));
        }
      } catch (_) {}

      try {
        const cwd = process.cwd();
        candidates.push(path.join(cwd, '.env'));
        candidates.push(path.join(cwd, '..', '.env'));
        candidates.push(path.join(cwd, '..', '..', '.env'));
      } catch (_) {}

      try {
        const gui = require('nw.gui');
        const appPath = gui.App?.dataPath || '';
        if (appPath) candidates.push(path.join(appPath, '.env'));
        // pasta do app NW (admin/)
        const manifestPath = path.dirname(process.execPath);
        candidates.push(path.join(manifestPath, '..', '..', '..', '.env'));
      } catch (_) {}

      candidates.push('F:\\Meus documentos\\Ade\\Nova pasta\\Deu Negocio\\.env');

      for (const p of candidates) {
        try {
          if (p && fs.existsSync(p)) {
            fromFile = parseEnvFile(fs.readFileSync(p, 'utf8'));
            envPathUsed = p;
            break;
          }
        } catch (_) {}
      }
    } catch (_) {}
    return { fromFile, envPathUsed };
  }

  function loadEnv() {
    const fromWindow = global.__ADMIN_ENV__ || {};
    const { fromFile, envPathUsed } = loadEnvFromDisk();

    const token = String(fromWindow.ADMIN_TOKEN || fromFile.ADMIN_TOKEN || '').trim();
    const localUrl = 'http://127.0.0.1:3333';
    const lanUrl = String(
      fromWindow.API_BASE_URL_LAN || fromFile.API_BASE_URL || localUrl
    ).replace(/\/$/, '');

    return {
      API_BASE_URL: String(fromWindow.API_BASE_URL || localUrl).replace(/\/$/, ''),
      API_BASE_URL_LAN: lanUrl,
      ADMIN_TOKEN: token,
      envPathUsed: fromWindow.ADMIN_TOKEN ? 'admin-env.generated.js' : envPathUsed,
    };
  }

  async function fetchJson(url, options) {
    const res = await fetch(url, options);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.erro || `Falha admin (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async function fetchOverview() {
    const env = loadEnv();
    if (!env.ADMIN_TOKEN) {
      throw new Error(
        'ADMIN_TOKEN ausente. Rode npm run env:generate na pasta Deu Negocio e reabra o Admin.'
      );
    }

    const headers = {
      Accept: 'application/json',
      'x-admin-token': env.ADMIN_TOKEN,
    };

    const bases = [env.API_BASE_URL];
    if (env.API_BASE_URL_LAN && env.API_BASE_URL_LAN !== env.API_BASE_URL) {
      bases.push(env.API_BASE_URL_LAN);
    }

    let lastErr = null;
    for (const base of bases) {
      try {
        return await fetchJson(`${base}/api/admin/overview`, { headers });
      } catch (err) {
        lastErr = err;
        if (err.status === 401 || err.status === 403) throw err;
      }
    }
    throw lastErr || new Error('API offline — confira se o backend está ligado (npm run backend)');
  }

  async function patchTicket(id, status, resposta) {
    const env = loadEnv();
    const body = {};
    if (status) body.status = status;
    if (resposta != null && String(resposta).trim()) body.resposta = String(resposta).trim();
    return fetchJson(`${env.API_BASE_URL}/api/admin/tickets/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': env.ADMIN_TOKEN,
      },
      body: JSON.stringify(body),
    });
  }

  async function blockUser(userId, payload) {
    const env = loadEnv();
    return fetchJson(`${env.API_BASE_URL}/api/admin/users/${userId}/block`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': env.ADMIN_TOKEN,
      },
      body: JSON.stringify(payload || {}),
    });
  }

  async function blockAnuncio(anuncioId, motivo, anuncianteEmail) {
    const env = loadEnv();
    return fetchJson(`${env.API_BASE_URL}/api/admin/anuncios/bloquear`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': env.ADMIN_TOKEN,
      },
      body: JSON.stringify({ anuncioId, motivo, anuncianteEmail }),
    });
  }

  async function unblockAnuncio(anuncioId) {
    const env = loadEnv();
    return fetchJson(
      `${env.API_BASE_URL}/api/admin/anuncios/bloquear/${encodeURIComponent(anuncioId)}`,
      {
        method: 'DELETE',
        headers: { 'x-admin-token': env.ADMIN_TOKEN },
      }
    );
  }

  async function patchDenuncia(id, status) {
    const env = loadEnv();
    return fetchJson(`${env.API_BASE_URL}/api/denuncias/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': env.ADMIN_TOKEN,
      },
      body: JSON.stringify({ status }),
    });
  }

  function adminHeaders(json) {
    const env = loadEnv();
    const h = { Accept: 'application/json', 'x-admin-token': env.ADMIN_TOKEN };
    if (json) h['Content-Type'] = 'application/json';
    return { env, headers: h };
  }

  async function fetchFinanceiro() {
    const { env, headers } = adminHeaders();
    return fetchJson(`${env.API_BASE_URL}/api/admin/financeiro`, { headers });
  }

  async function postCreditoManual(payload) {
    const { env, headers } = adminHeaders(true);
    return fetchJson(`${env.API_BASE_URL}/api/admin/financeiro/credito-manual`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload || {}),
    });
  }

  async function fetchConfig() {
    const { env, headers } = adminHeaders();
    return fetchJson(`${env.API_BASE_URL}/api/admin/config`, { headers });
  }

  async function saveConfig(config) {
    const { env, headers } = adminHeaders(true);
    return fetchJson(`${env.API_BASE_URL}/api/admin/config`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ config }),
    });
  }

  async function fetchBlacklist() {
    const { env, headers } = adminHeaders();
    return fetchJson(`${env.API_BASE_URL}/api/admin/blacklist`, { headers });
  }

  async function liberarBlacklist(id) {
    const { env, headers } = adminHeaders();
    return fetchJson(`${env.API_BASE_URL}/api/admin/blacklist/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers,
    });
  }

  global.DeuNegocioAdminApi = {
    loadEnv,
    fetchOverview,
    patchTicket,
    patchDenuncia,
    blockUser,
    blockAnuncio,
    unblockAnuncio,
    fetchFinanceiro,
    postCreditoManual,
    fetchConfig,
    saveConfig,
    fetchBlacklist,
    liberarBlacklist,
  };
})(typeof window !== 'undefined' ? window : globalThis);
