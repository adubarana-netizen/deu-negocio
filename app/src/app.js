/**
 * Deu Negócio — fluxo mobile
 * Login → Cliente|Anunciante → negócio → anúncio → Meus Anúncios
 */
(function () {
  const STORAGE_KEY = 'deu-negocio-user-v1'; // legado (sessão antiga)
  const ACCOUNTS_KEY = 'deu-negocio-accounts-v1';
  const SESSION_KEY = 'deu-negocio-session-v1';
  const SESSION_PERSIST_KEY = 'deu-negocio-session-persist-v1';
  const GUEST_KEY = 'deu-negocio-guest-v1';
  const GUEST_EMAIL = '__guest__@deu.local';
  const FREE_COUNT_KEY = 'deu-negocio-free-count'; // legado
  const CODIGOS_KEY = 'deu-negocio-codigos-v1';
  const COTA_MES = window.COTA_BASE || 10;
  const COTA_PACOTES = window.COTA_PACOTES || [];
  const PRECO_POR_TIPO = window.PRECO_POR_TIPO || {};
  const DIAS_GRATIS = 30;
  const INTERESSE_DIAS = window.INTERESSE_DIAS || 7;
  const IMPULSO_TETO = window.IMPULSO_TETO_MES || 50;
  const IMPULSO_PACOTES = window.IMPULSO_PACOTES || [];
  const IMPULSO_DIAS = window.IMPULSO_DIAS_PACOTE || 30;
  const Mod = window.DeuNegocioModeration || null;

  const TIPOS_NEGOCIO = window.CATEGORIAS || [
    { id: 'restaurante', label: 'Restaurante', desc: 'Comida', temSubtipo: false },
    { id: 'loja', label: 'Loja', desc: 'Comércio', temSubtipo: true },
    { id: 'autonomo', label: 'Autônomo', desc: 'Profissional', temSubtipo: true },
    { id: 'servico', label: 'Serviço', desc: 'Serviços', temSubtipo: true },
    { id: 'usado', label: 'Usados', desc: 'Usados', temSubtipo: false },
    { id: 'eventos', label: 'Eventos', desc: 'Eventos', temSubtipo: true },
    { id: 'empresas', label: 'Empresas', desc: 'Vagas', temSubtipo: true },
    { id: 'outro', label: 'Outro', desc: 'Outro', temSubtipo: false },
  ];
  const SUBTIPOS = window.SUBTIPOS || {};

  const ESTADOS = [
    'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG',
    'PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'
  ];

  /** @type {any} */
  let state = {
    usuario: null,
    origemAuth: null,
    imagemDataUrl: null,
    criandoDePainel: false,
    editandoId: null,
    impulsoAnuncioId: null,
    codigoPendente: null,
    notaAvaliacao: 0,
    cnpjVerificado: null,
    cnpjConsultaEmAndamento: false,
    /** GPS do cliente para ordenar feed por proximidade */
    clienteGeo: null,
    anunciosBloqueadosIds: [],
    /** Anúncio aguardando WhatsApp após cadastro/login do visitante */
    pendingWhatsApp: null,
  };

  let fila = [];
  let idx = 0;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add('hidden'), 1800);
  }

  function showScreen(name) {
    $$('.screen').forEach((s) => s.classList.remove('active'));
    const el = $(`#screen-${name}`);
    if (el) el.classList.add('active');
    updateSupportFab(name);
  }

  function updateSupportFab(screenName) {
    const fab = $('#btn-fab-suporte');
    if (!fab) return;
    const mainScreens = new Set([
      'feed',
      'meus-anuncios',
      'estatisticas',
      'interesses',
      'favoritos',
      'codigos',
    ]);
    const name = screenName || $$('.screen.active')[0]?.id?.replace(/^screen-/, '') || '';
    const show = !!state.usuario && !isGuest(state.usuario) && mainScreens.has(name);
    fab.classList.toggle('hidden', !show);
  }

  function ticketTipoLabelApp(tipo) {
    if (tipo === 'sugestao') return 'Sugestão';
    if (tipo === 'reclamacao') return 'Reclamação/Bug';
    return 'Outros';
  }

  async function carregarHistoricoSuporte() {
    const box = $('#suporte-historico');
    if (!box) return;
    box.innerHTML = '<p class="text-xs text-ink-500">Carregando suas mensagens…</p>';
    const Api = window.DeuNegocioApi;
    try {
      if (!Api?.isConfigured?.() || !Api.getToken()) {
        box.innerHTML = '<p class="text-xs text-ink-500">Entre na conta com a API ligada para ver respostas do suporte.</p>';
        return;
      }
      const tickets = await Api.myTickets();
      if (!tickets.length) {
        box.innerHTML = '<p class="text-xs text-ink-500">Nenhum ticket ainda. Envie a primeira mensagem abaixo.</p>';
        return;
      }
      box.innerHTML = tickets
        .map((t) => {
          const quando = t.data || t.criadoEm
            ? new Date(t.data || t.criadoEm).toLocaleString('pt-BR')
            : '';
          const resp = t.resposta
            ? `<div class="suporte-resposta"><strong>Resposta do suporte:</strong><p>${escapeHtml(t.resposta)}</p>${
                t.respondidoEm
                  ? `<span class="text-xs text-ink-400">${escapeHtml(new Date(t.respondidoEm).toLocaleString('pt-BR'))}</span>`
                  : ''
              }</div>`
            : `<p class="text-xs text-amber-700 mt-2">Aguardando resposta…</p>`;
          return `<article class="suporte-item">
            <p class="text-xs font-semibold text-brand-700">${escapeHtml(ticketTipoLabelApp(t.tipo))} · ${escapeHtml(t.status || '')}</p>
            <p class="text-sm mt-1 whitespace-pre-wrap">${escapeHtml(t.mensagem || '')}</p>
            <p class="text-xs text-ink-400 mt-1">${escapeHtml(quando)}</p>
            ${resp}
          </article>`;
        })
        .join('');
    } catch (err) {
      box.innerHTML = `<p class="text-xs text-red-600">${escapeHtml(err?.message || 'Falha ao carregar')}</p>`;
    }
  }

  function abrirModalSuporte() {
    if (!state.usuario || isGuest()) {
      openAuthGate('Para falar com o suporte, crie uma conta ou entre.');
      return;
    }
    $('#suporte-tipo').value = '';
    $('#suporte-mensagem').value = '';
    $('#suporte-erro')?.classList.add('hidden');
    $('#modal-suporte')?.classList.remove('hidden');
    void carregarHistoricoSuporte();
  }

  function fecharModalSuporte() {
    $('#modal-suporte')?.classList.add('hidden');
  }

  async function enviarTicketSuporte() {
    const erro = $('#suporte-erro');
    const tipo = $('#suporte-tipo')?.value || '';
    const mensagem = ($('#suporte-mensagem')?.value || '').trim();
    if (!tipo) {
      if (erro) {
        erro.textContent = 'Selecione o tipo de mensagem.';
        erro.classList.remove('hidden');
      }
      return;
    }
    if (mensagem.length < 8) {
      if (erro) {
        erro.textContent = 'Escreva sua mensagem com mais detalhes (mín. 8 caracteres).';
        erro.classList.remove('hidden');
      }
      return;
    }

    const u = state.usuario;
    const Api = window.DeuNegocioApi;
    try {
      if (Api?.isConfigured?.() && Api.getToken()) {
        await Api.sendTicket({ tipo, mensagem });
      } else if (Mod?.addTicketSuporte) {
        Mod.addTicketSuporte({
          id_usuario: u.email || u.id || 'anonimo',
          usuarioEmail: u.email || '',
          usuarioNome: u.nome || '',
          usuarioTipo: u.tipo || '',
          tipo,
          mensagem,
          data: new Date().toISOString(),
        });
      } else {
        throw new Error('Não foi possível enviar agora. Tente novamente.');
      }
      $('#suporte-tipo').value = '';
      $('#suporte-mensagem').value = '';
      toast('Ticket enviado ao suporte');
      await carregarHistoricoSuporte();
    } catch (err) {
      if (erro) {
        erro.textContent = err?.message || 'Não foi possível enviar agora.';
        erro.classList.remove('hidden');
      }
    }
  }

  function isNativeApp() {
    try {
      return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    } catch (_) {
      return false;
    }
  }

  function normalizeEmail(email) {
    return String(email || '').trim().toLowerCase();
  }

  function hashSenha(senha) {
    const str = 'deu-negocio|v1|' + String(senha || '');
    let h = 5381;
    for (let i = 0; i < str.length; i++) {
      h = (h * 33) ^ str.charCodeAt(i);
    }
    return 'h' + (h >>> 0).toString(16);
  }

  function userDataKey(email) {
    return `deu-negocio-profile:${normalizeEmail(email)}`;
  }

  function loadAccounts() {
    try {
      const raw = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch {
      return {};
    }
  }

  function saveAccounts(map) {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(map || {}));
  }

  function getSessionEmail() {
    try {
      return normalizeEmail(
        localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY) || ''
      );
    } catch {
      return '';
    }
  }

  function shouldPersistSession() {
    try {
      return localStorage.getItem(SESSION_PERSIST_KEY) !== '0';
    } catch {
      return true;
    }
  }

  function setPersistSession(on) {
    try {
      localStorage.setItem(SESSION_PERSIST_KEY, on ? '1' : '0');
    } catch (_) {}
  }

  function applyManterLogadoFromUi(preferCadastro) {
    const cad = $('#cad-manter-logado');
    const login = $('#login-manter-logado');
    const el = preferCadastro ? cad || login : login || cad;
    if (el) setPersistSession(!!el.checked);
  }

  function setSessionEmail(email) {
    const e = normalizeEmail(email);
    try {
      if (e) {
        if (shouldPersistSession()) {
          localStorage.setItem(SESSION_KEY, e);
          sessionStorage.removeItem(SESSION_KEY);
        } else {
          sessionStorage.setItem(SESSION_KEY, e);
          localStorage.removeItem(SESSION_KEY);
        }
      } else {
        localStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(SESSION_KEY);
      }
    } catch (_) {}
  }

  function loadUserByEmail(email) {
    const e = normalizeEmail(email);
    if (!e) return null;
    try {
      return JSON.parse(localStorage.getItem(userDataKey(e)) || 'null');
    } catch {
      return null;
    }
  }

  function saveUser() {
    if (!state.usuario) return;
    if (isGuest(state.usuario)) {
      ensureClienteData(state.usuario);
      localStorage.setItem(GUEST_KEY, JSON.stringify(state.usuario));
      return;
    }
    if (!state.usuario?.email) return;
    const email = normalizeEmail(state.usuario.email);
    state.usuario.email = email;
    localStorage.setItem(userDataKey(email), JSON.stringify(state.usuario));
    setSessionEmail(email);
    // espelho legado (compat)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.usuario));
  }

  function loadUser() {
    const session = getSessionEmail();
    if (session && session !== GUEST_EMAIL) {
      const bySession = loadUserByEmail(session);
      if (bySession && !isGuest(bySession)) return bySession;
    }
    try {
      const legacy = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (legacy && !isGuest(legacy) && legacy.email) return legacy;
    } catch {
      /* ignore */
    }
    return null;
  }

  function isGuest(user = state.usuario) {
    if (!user) return false;
    return !!(user.isGuest || normalizeEmail(user.email) === GUEST_EMAIL);
  }

  function createGuestUser() {
    return {
      nome: 'Visitante',
      email: GUEST_EMAIL,
      isGuest: true,
      origem: 'guest',
      tipo: 'cliente',
      negocio: null,
      anuncio: null,
      anuncios: [],
      interesses: [],
      favoritos: [],
      codigos: [],
      criadoEm: new Date().toISOString(),
    };
  }

  function loadGuestUser() {
    try {
      const g = JSON.parse(localStorage.getItem(GUEST_KEY) || 'null');
      if (g && (g.isGuest || normalizeEmail(g.email) === GUEST_EMAIL)) {
        g.isGuest = true;
        g.email = GUEST_EMAIL;
        g.tipo = 'cliente';
        ensureClienteData(g);
        return g;
      }
    } catch {
      /* ignore */
    }
    return null;
  }

  function enterAsGuest() {
    setSessionEmail('');
    state.usuario = loadGuestUser() || createGuestUser();
    ensureClienteData(state.usuario);
    saveUser();
    goFeed();
  }

  function claimGuestData(user) {
    if (!user || isGuest(user)) return;
    const guest = loadGuestUser();
    if (!guest) return;
    ensureClienteData(user);
    ensureClienteData(guest);
    const ids = (arr) => new Set((arr || []).map((x) => String(x.id)));
    const favIds = ids(user.favoritos);
    (guest.favoritos || []).forEach((f) => {
      if (!favIds.has(String(f.id))) user.favoritos.push(f);
    });
    const intIds = ids(user.interesses);
    (guest.interesses || []).forEach((i) => {
      if (!intIds.has(String(i.id))) user.interesses.push(i);
    });
    localStorage.removeItem(GUEST_KEY);
  }

  function openAuthGate(motivo) {
    const el = $('#auth-gate-msg');
    if (el) {
      el.textContent =
        motivo ||
        'Para falar no WhatsApp, crie uma conta ou entre com e-mail.';
    }
    $('#modal-auth-gate')?.classList.remove('hidden');
  }

  function closeAuthGate() {
    $('#modal-auth-gate')?.classList.add('hidden');
  }

  function requireAccountForWhatsApp(anuncio) {
    if (!isGuest()) return true;
    state.pendingWhatsApp = anuncio || null;
    openAuthGate(
      'Para enviar mensagem no WhatsApp, crie uma conta ou entre. É rápido — e você já volta ao contato.'
    );
    return false;
  }

  function flushPendingWhatsApp() {
    if (isGuest() || !state.pendingWhatsApp) return;
    const pending = state.pendingWhatsApp;
    state.pendingWhatsApp = null;
    setTimeout(() => abrirWhatsAppAnuncio(pending), 350);
  }

  function registerAccount({ nome, email, senha }) {
    const e = normalizeEmail(email);
    const antifraudMsg =
      'Este E-mail, CPF ou CNPJ já está vinculado a uma conta ativa ou já utilizou o período de testes gratuito. Para reativar seu acesso, utilize a Recuperação de Senha ou contrate um plano.';
    const accounts = loadAccounts();
    if (accounts[e] || Mod?.isEmailNoHistorico?.(e) || Mod?.isIdentidadeAntifraude?.({ email: e })) {
      return { ok: false, erro: antifraudMsg };
    }
    accounts[e] = {
      email: e,
      nome: String(nome || '').trim(),
      senhaHash: hashSenha(senha),
      criadoEm: new Date().toISOString(),
    };
    saveAccounts(accounts);
    return { ok: true };
  }

  function validarNomeCompleto(nome) {
    const n = String(nome || '')
      .trim()
      .replace(/\s+/g, ' ');
    if (!n) return false;
    // Pelo menos Nome + Sobrenome; cada parte ≥ 2 letras; bloqueia abreviações (J., A, etc.)
    const parts = n.split(' ');
    if (parts.length < 2) return false;
    const wordRe = /^[A-Za-zÀ-ÿ]{2,}(?:['’-]?[A-Za-zÀ-ÿ]{2,})*$/;
    for (const p of parts) {
      if (/^[A-Za-zÀ-ÿ]\.?$/.test(p)) return false;
      if (!wordRe.test(p)) return false;
    }
    return true;
  }

  function normalizeNomeKey(nome) {
    return String(nome || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ');
  }

  function onlyPhoneDigits(v) {
    return String(v || '').replace(/\D/g, '');
  }

  function findAccountByRecovery({ canal, contato, docTipo, documento, nomeCompleto }) {
    const nomeKey = normalizeNomeKey(nomeCompleto);
    const docDigits = (Mod?.onlyDigits || onlyPhoneDigits)(documento);
    if (!nomeKey || !docDigits || !contato) return null;

    const accounts = loadAccounts();
    const emails = Object.keys(accounts);
    for (const email of emails) {
      const acc = accounts[email];
      const profile = loadUserByEmail(email) || {};
      const nomeAcc = normalizeNomeKey(profile.nome || acc.nome || '');
      if (nomeAcc !== nomeKey) continue;

      const doc = Mod?.getPrivateDocDigits?.(email);
      if (!doc?.digits || doc.digits !== docDigits) continue;
      if (docTipo && doc.tipo && doc.tipo !== docTipo) continue;

      if (canal === 'whatsapp') {
        const wa = onlyPhoneDigits(profile.negocio?.whatsapp || '');
        const want = onlyPhoneDigits(contato);
        if (!wa || !want || wa !== want) continue;
      } else {
        const want = normalizeEmail(contato);
        const emailNeg = normalizeEmail(profile.negocio?.email || '');
        if (normalizeEmail(email) !== want && emailNeg !== want) continue;
      }
      return { email: normalizeEmail(email), account: acc, profile };
    }
    return null;
  }

  function redefinirSenhaConta(email, novaSenha) {
    const e = normalizeEmail(email);
    const accounts = loadAccounts();
    if (!accounts[e]) return { ok: false, erro: 'Conta não encontrada.' };
    if (String(novaSenha || '').length < 6) {
      return { ok: false, erro: 'A nova senha precisa ter no mínimo 6 caracteres.' };
    }
    accounts[e].senhaHash = hashSenha(novaSenha);
    accounts[e].senhaRedefinidaEm = new Date().toISOString();
    saveAccounts(accounts);
    return { ok: true };
  }

  function arquivarContaNoHistorico(usuario, motivo) {
    if (!Mod?.addHistoricoUsuarioDeletado || !usuario?.email) return;
    const doc = Mod.getPrivateDocDigits?.(usuario.email);
    Mod.addHistoricoUsuarioDeletado({
      email: usuario.email,
      nome: usuario.nome || '',
      whatsapp: usuario.negocio?.whatsapp || '',
      cpf: doc?.tipo === 'cpf' ? doc.digits : '',
      cnpj: doc?.tipo === 'cnpj' ? doc.digits : '',
      motivo: motivo || 'conta_excluida',
    });
  }

  function loginAccount(email, senha) {
    const e = normalizeEmail(email);
    if (Mod?.isEmailBlocked?.(e)) {
      return { ok: false, erro: 'Esta conta foi bloqueada pela moderação.' };
    }
    const accounts = loadAccounts();
    let acc = accounts[e];

    // migração: conta criada no fluxo antigo sem registro
    if (!acc) {
      const legacy = loadUserByEmail(e) || (() => {
        try {
          const u = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
          return u && normalizeEmail(u.email) === e ? u : null;
        } catch {
          return null;
        }
      })();
      if (legacy && senha.length >= 6) {
        accounts[e] = {
          email: e,
          nome: legacy.nome || e.split('@')[0],
          senhaHash: hashSenha(senha),
          criadoEm: legacy.criadoEm || new Date().toISOString(),
        };
        saveAccounts(accounts);
        acc = accounts[e];
      }
    }

    if (!acc) {
      return { ok: false, erro: 'Conta não encontrada. Crie um login primeiro.' };
    }
    if (acc.senhaHash !== hashSenha(senha)) {
      return { ok: false, erro: 'E-mail ou senha incorretos.' };
    }
    return { ok: true, account: acc };
  }

  function enterWithProfile(usuario) {
    if (Mod?.isEmailBlocked?.(usuario?.email)) {
      setSessionEmail('');
      state.usuario = null;
      showScreen('login');
      toast('Conta bloqueada pela moderação');
      return;
    }
    claimGuestData(usuario);
    state.usuario = usuario;
    ensureAnunciosArray(state.usuario);
    ensureIaFields(state.usuario);
    setSessionEmail(usuario.email);
    saveUser();

    if (!usuario.tipo) {
      if (state.pendingWhatsApp) {
        usuario.tipo = 'cliente';
        saveUser();
        goFeed();
        flushPendingWhatsApp();
        return;
      }
      return showScreen('tipo');
    }
    if (usuario.tipo === 'anunciante' && !usuario.negocio?.whatsapp) {
      return showScreen('negocio-tipo');
    }
    if (usuario.tipo === 'anunciante' && !hasDocumentoPrivado(usuario)) {
      showScreen('negocio-dados');
      return;
    }
    if (usuario.tipo === 'anunciante' && !(usuario.anuncios?.length || usuario.anuncio)) {
      return abrirCriarAnuncio(false);
    }
    if (usuario.tipo === 'anunciante') {
      goMeusAnuncios();
      flushPendingWhatsApp();
      return;
    }
    goFeed();
    flushPendingWhatsApp();
  }

  function hasDocumentoPrivado(user) {
    if (user?.negocio?.docTipo && user?.negocio?.docMascara) return true;
    return !!Mod?.getPrivateDocMeta?.(user?.email);
  }

  function ensureAnunciosArray(user) {
    if (!user) return;
    if (!Array.isArray(user.anuncios)) {
      user.anuncios = user.anuncio ? [user.anuncio] : [];
    }
    user.anuncios = user.anuncios.map((a) => {
      const hasStats = a.stats && typeof a.stats.views === 'number';
      const base = hasStats
        ? a.stats
        : {
            views: randDemo(12, 80),
            interesses: randDemo(2, 18),
            rejeicoes: randDemo(3, 25),
            contatos: randDemo(1, 10),
            clicksInstagram: randDemo(0, 8),
            clicksTiktok: randDemo(0, 6),
            clicksShopee: randDemo(0, 4),
            clicksMercadoLivre: randDemo(0, 4),
            clicksWhatsapp: randDemo(1, 12),
            clicksMaps: randDemo(0, 7),
          };
      return {
        ...a,
        status: a.status || 'ativo',
        stats: ensureStats(base),
      };
    });
  }

  function ensureStats(stats) {
    return {
      views: 0,
      interesses: 0,
      rejeicoes: 0,
      contatos: 0,
      clicksInstagram: 0,
      clicksTiktok: 0,
      clicksShopee: 0,
      clicksMercadoLivre: 0,
      clicksWhatsapp: 0,
      clicksMaps: 0,
      ...(stats || {}),
    };
  }

  function randDemo(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function diasGratisAtuais() {
    const n = Number(window.__REMOTE_CONFIG__?.dias_gratis);
    if (Number.isFinite(n) && n > 0) return Math.floor(n);
    return DIAS_GRATIS;
  }

  function programaGratisLigado() {
    // Sempre automático — anunciante não precisa ligar/desligar nada.
    // Só desliga se no admin a config remota estiver explicitamente "false".
    const v = window.__REMOTE_CONFIG__?.programa_gratis;
    if (v == null || v === '') return true;
    return String(v).toLowerCase() !== 'false';
  }

  function getFreeCount() {
    return Number(localStorage.getItem(FREE_COUNT_KEY) || '0');
  }

  /**
   * 10 anúncios grátis.
   * 30 dias contam do cadastro.
   * Sem cliente no anúncio → não cobra.
   * No 1º cliente → pergunta qual plano escolher.
   */
  function claimPeriodoGratis(user) {
    if (!user || user.plano) return;
    if (!programaGratisLigado()) {
      user.plano = { tipo: 'pago', cota: COTA_MES, pago: false };
      return;
    }
    const base = user.criadoEm ? new Date(user.criadoEm) : new Date();
    const ate = new Date(Number.isNaN(base.getTime()) ? Date.now() : base.getTime());
    ate.setDate(ate.getDate() + diasGratisAtuais());
    user.plano = {
      tipo: 'periodo_gratis',
      cota: COTA_MES,
      primeiroClienteEm: null,
      gratisAte: ate.toISOString(),
      pendenteEscolhaPlano: false,
      escolhaPlanoAdiada: false,
    };
  }

  /** @deprecated alias */
  function claimFundadorGratis(user) {
    claimPeriodoGratis(user);
  }

  function syncTaxaDoServidor(user) {
    if (!user) return;
    const mes = mesRef();
    if (user.taxa_paga_mes === mes) {
      user.plano = {
        tipo: 'pago',
        cota: COTA_MES,
        pago: true,
        mes,
        via: 'iap',
      };
      return;
    }
    if (user.plano?.pago && user.plano?.mes && user.plano.mes !== mes) {
      user.plano = { tipo: 'pago', cota: COTA_MES, pago: false, mes };
    }
  }

  function syncTrialDoServidor(user, serverUser) {
    if (!user || !serverUser) return;
    if (serverUser.taxa_paga_mes) {
      user.taxa_paga_mes = serverUser.taxa_paga_mes;
      syncTaxaDoServidor(user);
      return;
    }
    if (user.plano?.tipo === 'pago' && user.plano?.pago) return;

    const inicio = serverUser.gratis_primeiro_cliente_em || null;
    let ate = serverUser.gratis_ate || null;
    if (!ate) {
      const base = user.criadoEm ? new Date(user.criadoEm) : new Date();
      const d = new Date(Number.isNaN(base.getTime()) ? Date.now() : base.getTime());
      d.setDate(d.getDate() + diasGratisAtuais());
      ate = d.toISOString();
    }
    user.plano = {
      tipo: 'periodo_gratis',
      cota: COTA_MES,
      primeiroClienteEm: inicio,
      gratisAte: ate,
      pendenteEscolhaPlano: !!inicio,
      escolhaPlanoAdiada: user.plano?.escolhaPlanoAdiada || false,
    };
  }

  /** Marca 1º cliente sem reiniciar os 30 dias do cadastro. */
  function aplicarPrimeiroClienteNoPlano(plano) {
    if (!plano) return false;
    if (plano.tipo === 'pago' && plano.pago) return false;
    if (plano.primeiroClienteEm) return false;
    const now = new Date();
    if (!plano.gratisAte) {
      const ate = new Date(now);
      ate.setDate(ate.getDate() + diasGratisAtuais());
      plano.gratisAte = ate.toISOString();
    }
    plano.tipo = 'periodo_gratis';
    plano.cota = COTA_MES;
    plano.primeiroClienteEm = now.toISOString();
    plano.pendenteEscolhaPlano = true;
    plano.escolhaPlanoAdiada = false;
    return true;
  }

  function abrirModalEscolherPlano(force) {
    const u = state.usuario;
    if (!u || u.tipo !== 'anunciante') return;
    const plano = planoAtivo(u);
    if (!plano.escolherPlano && !force) return;
    if (u.plano?.tipo === 'pago' && u.plano?.pago) return;
    const modal = $('#modal-escolher-plano');
    if (!modal) return;
    const ateTxt = plano.ate
      ? new Date(plano.ate).toLocaleDateString('pt-BR')
      : '—';
    const info = $('#plano-escolha-info');
    if (info) {
      info.textContent = plano.ok
        ? `Um cliente entrou no seu anúncio. Seu período grátis segue até ${ateTxt}. Escolha o plano para continuar depois:`
        : `Seu período de 30 dias acabou e você já recebeu cliente. Escolha um plano para continuar anunciando:`;
    }
    const btnDepois = $('#btn-plano-depois');
    if (btnDepois) {
      btnDepois.classList.toggle('hidden', !plano.ok);
    }
    modal.classList.remove('hidden');
  }

  function fecharModalEscolherPlano() {
    $('#modal-escolher-plano')?.classList.add('hidden');
  }

  function maybePromptEscolherPlano() {
    const u = state.usuario;
    if (!u || u.tipo !== 'anunciante') return;
    if (!u.plano?.primeiroClienteEm || u.plano?.pago) return;
    if (u.plano.escolhaPlanoAdiada && planoAtivo(u).ok) return;
    if (u.plano.pendenteEscolhaPlano || !planoAtivo(u).ok) {
      abrirModalEscolherPlano(true);
    }
  }

  function marcarPrimeiroClienteLocal(ad) {
    if (!ad?.id) return;
    const emailAdv = normalizeEmail(ad.anuncianteEmail || ad.email || '');
    let marcouAtual = false;
    const tryUser = (u) => {
      if (!u?.plano) return false;
      if (!aplicarPrimeiroClienteNoPlano(u.plano)) return false;
      return true;
    };

    if (state.usuario?.tipo === 'anunciante') {
      const mine = (state.usuario.anuncios || []).some((x) => String(x.id) === String(ad.id));
      if (mine && tryUser(state.usuario)) {
        saveUser();
        marcouAtual = true;
      }
    }

    const accounts = loadAccounts();
    Object.keys(accounts).forEach((email) => {
      if (emailAdv && normalizeEmail(email) !== emailAdv) return;
      if (!emailAdv) {
        const uCheck = loadUserByEmail(email);
        const mine = uCheck?.anuncios?.some((x) => String(x.id) === String(ad.id));
        if (!mine) return;
      }
      const u = loadUserByEmail(email);
      if (!tryUser(u)) return;
      localStorage.setItem(userDataKey(email), JSON.stringify(u));
      if (normalizeEmail(state.usuario?.email) === normalizeEmail(email)) {
        state.usuario = u;
        saveUser();
        marcouAtual = true;
      }
    });

    if (marcouAtual) {
      abrirModalEscolherPlano(true);
    }

    void (async () => {
      try {
        const Api = window.DeuNegocioApi;
        if (!Api?.isConfigured?.() || !Api.getToken?.() || !Api.reportClienteEntrou) return;
        const r = await Api.reportClienteEntrou(ad.id, emailAdv || undefined);
        if (r?.escolherPlano || r?.iniciado || r?.gratis_primeiro_cliente_em) {
          const mineEmail = normalizeEmail(state.usuario?.email);
          if (state.usuario?.tipo === 'anunciante' && emailAdv && mineEmail === emailAdv) {
            syncTrialDoServidor(state.usuario, {
              ...r.anunciante,
              gratis_primeiro_cliente_em: r.gratis_primeiro_cliente_em,
              gratis_ate: r.gratis_ate,
            });
            state.usuario.plano.pendenteEscolhaPlano = true;
            saveUser();
            abrirModalEscolherPlano(true);
          }
        }
      } catch (_) {}
    })();
  }

  function planoAtivo(user) {
    // Normaliza legado fundador → período grátis com data do cadastro
    if (user?.plano?.tipo === 'fundador_gratis') {
      const ate =
        user.plano.gratisAte ||
        (() => {
          const base = user.criadoEm ? new Date(user.criadoEm) : new Date();
          const d = new Date(Number.isNaN(base.getTime()) ? Date.now() : base.getTime());
          d.setDate(d.getDate() + diasGratisAtuais());
          return d.toISOString();
        })();
      user.plano = {
        tipo: 'periodo_gratis',
        cota: COTA_MES,
        primeiroClienteEm: user.plano.primeiroClienteEm || null,
        gratisAte: ate,
        pendenteEscolhaPlano: !!user.plano.primeiroClienteEm,
        escolhaPlanoAdiada: !!user.plano.escolhaPlanoAdiada,
      };
    }

    // Planos criados no modelo anterior (sem gratisAte) — conta do cadastro
    if (
      user?.plano?.tipo === 'periodo_gratis' &&
      !user.plano.gratisAte &&
      !user.plano.primeiroClienteEm
    ) {
      const base = user.criadoEm ? new Date(user.criadoEm) : new Date();
      const d = new Date(Number.isNaN(base.getTime()) ? Date.now() : base.getTime());
      d.setDate(d.getDate() + diasGratisAtuais());
      user.plano.gratisAte = d.toISOString();
      user.plano.aguardandoCliente = undefined;
    }

    syncTaxaDoServidor(user);
    const p = user?.plano;
    if (!p) return { ok: false, label: 'Sem plano', gratis: false };

    if (p.tipo === 'periodo_gratis') {
      const teveCliente = !!p.primeiroClienteEm;
      const dentroDos30 = p.gratisAte ? new Date(p.gratisAte) > new Date() : true;

      if (!teveCliente) {
        return {
          ok: true,
          gratis: true,
          semCliente: true,
          escolherPlano: false,
          ate: p.gratisAte,
          label: dentroDos30
            ? 'Período grátis'
            : 'Grátis (sem clientes — sem cobrança)',
        };
      }

      if (dentroDos30) {
        return {
          ok: true,
          gratis: true,
          escolherPlano: true,
          ate: p.gratisAte,
          primeiroClienteEm: p.primeiroClienteEm,
          label: 'Período grátis — escolha um plano',
        };
      }

      return {
        ok: false,
        gratis: false,
        escolherPlano: true,
        ate: p.gratisAte,
        primeiroClienteEm: p.primeiroClienteEm,
        label: 'Escolha um plano para continuar',
      };
    }

    const mesOk = !p.mes || p.mes === mesRef();
    if (p.pago && mesOk) return { ok: true, gratis: false, label: 'Taxa R$ 10 paga (Play)' };
    return { ok: false, gratis: false, escolherPlano: true, label: 'Pagar R$ 10 na Play' };
  }

  function slotsUsados(user) {
    ensureAnunciosArray(user);
    return (user.anuncios || []).length;
  }

  function getCotaExtra(user) {
    if (!user?.cotaExtra || user.cotaExtra.mes !== mesRef()) return null;
    return user.cotaExtra;
  }

  /** Cota total do mês (10 base + extras) ou Infinity se ilimitado */
  function getCotaTotal(user) {
    const extra = getCotaExtra(user);
    if (extra?.ilimitado) return Infinity;
    return COTA_MES + (extra?.slots || 0);
  }

  function cotaLabel(user) {
    const total = getCotaTotal(user);
    return total === Infinity ? '∞' : String(total);
  }

  function aplicarLabelsPreco() {
    const tipoId = state.usuario?.negocio?.tipoId || 'outro';
    const cfg = PRECO_POR_TIPO[tipoId] || PRECO_POR_TIPO.outro || {
      label: 'Preço / valor (R$)',
      placeholder: 'Ex.: 49,90',
      hint: 'Valor de referência para o cliente.',
    };
    $('#label-preco').textContent = cfg.label;
    $('#hint-preco').textContent = cfg.hint;
    $('#anuncio-preco').placeholder = cfg.placeholder;
  }

  function aplicarCamposExtrasAnuncio() {
    const tipoId = state.usuario?.negocio?.tipoId || '';
    const temSub = !!(SUBTIPOS[tipoId] || []).length;
    const blocoSub = $('#bloco-subtipo-anuncio');
    const blocoVaga = $('#bloco-vaga');
    const blocoEvento = $('#bloco-evento');

    if (temSub) {
      blocoSub.classList.remove('hidden');
      const lista = SUBTIPOS[tipoId] || [];
      const atual = state.usuario?.negocio?.subtipo || '';
      $('#label-subtipo-anuncio').textContent =
        tipoId === 'empresas' ? 'Tipo de vaga' : tipoId === 'eventos' ? 'Tipo de evento' : 'Especialidade';
      $('#anuncio-subtipo').innerHTML =
        '<option value="">Selecione</option>' +
        lista.map((s) => `<option value="${s}" ${s === atual ? 'selected' : ''}>${s}</option>`).join('');
    } else {
      blocoSub.classList.add('hidden');
    }

    if (tipoId === 'empresas') {
      blocoVaga.classList.remove('hidden');
      blocoEvento.classList.add('hidden');
      $('#anuncio-titulo').placeholder = 'Ex.: Vaga para vendedor interno';
    } else if (tipoId === 'eventos') {
      blocoEvento.classList.remove('hidden');
      blocoVaga.classList.add('hidden');
      $('#anuncio-titulo').placeholder = 'Ex.: Show sertanejo na praça';
    } else {
      blocoVaga.classList.add('hidden');
      blocoEvento.classList.add('hidden');
      $('#anuncio-titulo').placeholder = 'Ex.: Almoço executivo';
    }
  }

  function goFeed() {
    const u = state.usuario;
    ensureClienteData(u);
    const firstName = isGuest(u)
      ? 'você'
      : u?.nome
        ? u.nome.split(' ')[0]
        : 'você';
    const ola = $('#feed-ola');
    if (ola) ola.textContent = firstName;
    updateFeedAvatar();
    const voltar = $('#btn-voltar-painel');
    if (u?.tipo === 'anunciante') voltar.classList.remove('hidden');
    else voltar.classList.add('hidden');
    const entrarFeed = $('#btn-feed-entrar');
    if (entrarFeed) entrarFeed.classList.toggle('hidden', !isGuest(u));
    $$('.client-nav').forEach((n) => {
      n.style.display = '';
    });
    popularFiltrosFeed();
    ensureClienteGeo(false);
    void (async () => {
      await syncAnunciosBloqueados();
      filtrar();
    })();
    showScreen('feed');
    setClientNavActive('feed');
    if (!isGuest(u)) maybeStartTour('cliente');
  }

  function avatarInitial(user) {
    const name = user?.nome ? String(user.nome).trim() : '';
    return (name.charAt(0) || 'D').toUpperCase();
  }

  function updateFeedAvatar() {
    const u = state.usuario;
    const letter = avatarInitial(u);
    const letterEl = $('#feed-avatar-letter');
    const imgEl = $('#feed-avatar-img');
    const btn = $('#btn-feed-avatar');
    if (letterEl) letterEl.textContent = letter;
    if (!imgEl || !btn) return;
    if (u?.fotoPerfil) {
      imgEl.src = u.fotoPerfil;
      imgEl.classList.remove('hidden');
      btn.classList.add('has-photo');
    } else {
      imgEl.removeAttribute('src');
      imgEl.classList.add('hidden');
      btn.classList.remove('has-photo');
    }
  }

  function openPerfilModal() {
    const u = state.usuario;
    if (!u) return;
    const guest = isGuest(u);
    const letter = avatarInitial(u);
    const nomeLabel = $('#perfil-nome-label');
    if (nomeLabel) {
      nomeLabel.textContent = guest
        ? 'Visitante — cadastre-se para contatar no WhatsApp'
        : u.nome || u.email || 'Conta';
    }
    const previewLetter = $('#perfil-preview-letter');
    const previewImg = $('#perfil-preview-img');
    const preview = $('#perfil-preview');
    const btnRemover = $('#btn-perfil-remover');
    if (previewLetter) previewLetter.textContent = guest ? 'V' : letter;
    if (!guest && u.fotoPerfil && previewImg && preview) {
      previewImg.src = u.fotoPerfil;
      previewImg.classList.remove('hidden');
      preview.classList.add('has-photo');
      if (btnRemover) btnRemover.classList.remove('hidden');
    } else if (previewImg && preview) {
      previewImg.removeAttribute('src');
      previewImg.classList.add('hidden');
      preview.classList.remove('has-photo');
      if (btnRemover) btnRemover.classList.add('hidden');
    }
    $('#perfil-guest-actions')?.classList.toggle('hidden', !guest);
    $('#perfil-account-actions')?.classList.toggle('hidden', guest);
    $('#btn-perfil-foto')?.classList.toggle('hidden', guest);
    $('#btn-perfil-tutorial')?.classList.toggle('hidden', guest);
    $('#btn-perfil-sair')?.classList.toggle('hidden', guest);
    $('#btn-perfil-excluir')?.classList.toggle('hidden', guest);
    $('#modal-perfil')?.classList.remove('hidden');
  }

  function closePerfilModal() {
    $('#modal-perfil')?.classList.add('hidden');
  }

  function compressImageFile(file, maxSize = 320, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Falha ao ler a imagem'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Imagem inválida'));
        img.onload = () => {
          const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function salvarFotoPerfil(file) {
    if (!state.usuario || !file) return;
    try {
      const dataUrl = await compressImageFile(file);
      state.usuario.fotoPerfil = dataUrl;
      saveUser();
      updateFeedAvatar();
      openPerfilModal();
      toast('Foto de perfil atualizada');
    } catch {
      toast('Não foi possível usar esta imagem');
    }
  }

  function removerFotoPerfil() {
    if (!state.usuario) return;
    delete state.usuario.fotoPerfil;
    saveUser();
    updateFeedAvatar();
    openPerfilModal();
    toast('Foto removida');
  }

  function ensureClienteData(user) {
    if (!user) return;
    if (!Array.isArray(user.interesses)) user.interesses = [];
    if (!Array.isArray(user.favoritos)) user.favoritos = [];
    if (!Array.isArray(user.codigos)) user.codigos = [];
    // limpa interesses expirados
    const agora = Date.now();
    user.interesses = user.interesses.filter((i) => new Date(i.expiraEm).getTime() > agora);
  }

  function loadCodigosGlobais() {
    try {
      return JSON.parse(localStorage.getItem(CODIGOS_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function saveCodigosGlobais(list) {
    localStorage.setItem(CODIGOS_KEY, JSON.stringify(list));
  }

  function mesRef() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function gastoImpulsoMes(user) {
    if (!user.impulsoMes || user.impulsoMes.mes !== mesRef()) {
      user.impulsoMes = { mes: mesRef(), total: 0 };
    }
    return user.impulsoMes.total || 0;
  }

  function restanteImpulso(user) {
    return Math.max(0, IMPULSO_TETO - gastoImpulsoMes(user));
  }

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function isBoosted(a) {
    if (!a?.impulso?.ativo) return false;
    const ate = a.impulso.ate || a.impulso.expiraEm;
    if (ate && new Date(ate) <= new Date()) return false;
    return true;
  }

  function getPacoteImpulsoAtivo(user) {
    if (!user?.pacoteImpulso) return null;
    const p = user.pacoteImpulso;
    if (!p.ate || new Date(p.ate) <= new Date()) return null;
    if (!Array.isArray(p.anunciosIds)) p.anunciosIds = [];
    return p;
  }

  function slotsImpulsoInfo(user) {
    const p = getPacoteImpulsoAtivo(user);
    if (!p) return { ativo: false, usados: 0, limite: 0, ilimitado: false, texto: 'Sem pacote' };
    const ilimitado = p.limite === null;
    const usados = (p.anunciosIds || []).length;
    return {
      ativo: true,
      usados,
      limite: p.limite,
      ilimitado,
      ate: p.ate,
      texto: ilimitado
        ? `Todos · até ${new Date(p.ate).toLocaleDateString('pt-BR')}`
        : `${usados}/${p.limite} vagas · até ${new Date(p.ate).toLocaleDateString('pt-BR')}`,
    };
  }

  /** Impulsionados primeiro; com GPS, mais próximos primeiro dentro de cada grupo */
  function haversineKm(lat1, lng1, lat2, lng2) {
    const toRad = (d) => (d * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function parseCoordsFromMapsUrl(url) {
    const s = String(url || '');
    let m = s.match(/[?&]q=(-?\d+\.?\d*),\s*(-?\d+\.?\d*)/);
    if (m) return { lat: Number(m[1]), lng: Number(m[2]) };
    m = s.match(/@(-?\d+\.?\d*),(-?\d+\.?\d*)/);
    if (m) return { lat: Number(m[1]), lng: Number(m[2]) };
    m = s.match(/maps\?q=(-?\d+\.?\d*),(-?\d+\.?\d*)/);
    if (m) return { lat: Number(m[1]), lng: Number(m[2]) };
    return null;
  }

  function adCoords(a) {
    if (!a) return null;
    const lat = Number(a.lat);
    const lng = Number(a.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    return parseCoordsFromMapsUrl(a.mapsUrl);
  }

  function distanciaKmAnuncio(a) {
    const geo = state.clienteGeo;
    if (!geo || geo.lat == null || geo.lng == null) return null;
    const c = adCoords(a);
    if (!c) return null;
    return haversineKm(geo.lat, geo.lng, c.lat, c.lng);
  }

  function ordenarFila(lista) {
    const boost = lista.filter(isBoosted);
    const normal = lista.filter((a) => !isBoosted(a));
    const geoOk = !!(state.clienteGeo && state.clienteGeo.lat != null);

    const byDist = (arr) => {
      if (!geoOk) return shuffle(arr);
      return [...arr].sort((a, b) => {
        const da = distanciaKmAnuncio(a);
        const db = distanciaKmAnuncio(b);
        if (da == null && db == null) return 0;
        if (da == null) return 1;
        if (db == null) return -1;
        return da - db;
      });
    };

    return [...byDist(boost), ...byDist(normal)];
  }

  function ensureClienteGeo(thenFiltrar) {
    if (state.clienteGeo?.status === 'ok') {
      if (thenFiltrar) filtrar();
      return;
    }
    if (state.clienteGeo?.status === 'denied' || state.clienteGeo?.status === 'unavailable') {
      return;
    }
    state.clienteGeo = { status: 'pending' };
    void (async () => {
      try {
        const pos = await obterPosicaoGps({
          enableHighAccuracy: false,
          timeout: 12000,
          maximumAge: 120000,
        });
        state.clienteGeo = {
          status: 'ok',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          em: Date.now(),
        };
        if (thenFiltrar !== false) filtrar();
      } catch (err) {
        state.clienteGeo = {
          status: err?.code === 1 ? 'denied' : 'unavailable',
        };
      }
    })();
  }

  /**
   * GPS nativo (Capacitor) com pedido de permissão; fallback WebView.
   */
  async function obterPosicaoGps(opts = {}) {
    const enableHighAccuracy = opts.enableHighAccuracy !== false;
    const timeout = opts.timeout ?? 15000;
    const maximumAge = opts.maximumAge ?? 0;
    const Cap = window.Capacitor;
    const Geo = Cap?.Plugins?.Geolocation;
    if (Geo && typeof Geo.getCurrentPosition === 'function') {
      try {
        if (typeof Geo.requestPermissions === 'function') {
          const perm = await Geo.requestPermissions();
          const loc = perm?.location || perm?.coarseLocation;
          if (loc === 'denied') {
            const err = new Error('Permissão de localização negada');
            err.code = 1;
            throw err;
          }
        }
        const pos = await Geo.getCurrentPosition({
          enableHighAccuracy,
          timeout,
          maximumAge,
        });
        return {
          coords: {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          },
        };
      } catch (err) {
        const msg = String(err?.message || err || '').toLowerCase();
        if (
          err?.code === 1 ||
          msg.includes('denied') ||
          msg.includes('permission') ||
          msg.includes('negad')
        ) {
          const e = new Error('Permissão de localização negada');
          e.code = 1;
          throw e;
        }
        // cai no fallback web
      }
    }
    if (!navigator.geolocation) {
      const err = new Error('GPS indisponível');
      err.code = 2;
      throw err;
    }
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy,
        timeout,
        maximumAge,
      });
    });
  }

  function setClientNavActive(name) {
    $$('[data-client-nav]').forEach((b) => {
      b.classList.toggle('active', b.dataset.clientNav === name);
    });
  }

  function goClientScreen(name) {
    if (name === 'feed') return goFeed();
    if (name === 'interesses') {
      renderInteresses();
      showScreen('interesses');
    } else if (name === 'favoritos') {
      renderFavoritos();
      showScreen('favoritos');
    } else if (name === 'codigos') {
      renderCodigosCliente();
      showScreen('codigos');
    }
    setClientNavActive(name);
  }

  function capitalizeNome(str) {
    const s = String(str || '').trim();
    if (!s) return '';
    return s
      .toLowerCase()
      .replace(/(^|[\s\-(/])\S/g, (ch) => ch.toUpperCase());
  }

  function goMeusAnuncios() {
    const u = state.usuario;
    ensureAnunciosArray(u);
    $('#painel-ola').textContent = capitalizeNome(u?.negocio?.nome) || 'Meus anúncios';
    renderPainel();
    showScreen('meus-anuncios');
    setAnuncianteNavActive('meus-anuncios');
    maybeStartTour('anunciante');
    // Reenvia anúncios locais ao servidor (celular ↔ PC)
    void (async () => {
      const Api = window.DeuNegocioApi;
      if (!Api?.isConfigured?.() || !Api.getToken?.() || !Api.publishAnuncio) return;
      for (const a of u?.anuncios || []) {
        try {
          await Api.publishAnuncio(a);
          if (!window.DEMO_ANUNCIOS.find((d) => String(d.id) === String(a.id))) {
            window.DEMO_ANUNCIOS = [a, ...window.DEMO_ANUNCIOS];
          }
        } catch (_) {}
      }
    })();
  }

  function goEstatisticas() {
    ensureAnunciosArray(state.usuario);
    renderEstatisticas();
    showScreen('estatisticas');
    setAnuncianteNavActive('estatisticas');
  }

  function setAnuncianteNavActive(name) {
    $$('.anunciante-nav .nav-item').forEach((b) => {
      b.classList.toggle('active', b.dataset.nav === name);
    });
  }

  /* ---------- Login / Google ---------- */
  function openGoogleModal() {
    $('#modal-google').classList.remove('hidden');
  }

  function closeGoogleModal() {
    $('#modal-google').classList.add('hidden');
  }

  function afterAuth(nome, email, origem, opts = {}) {
    state.origemAuth = origem;
    const e = normalizeEmail(email);
    if (Mod?.isEmailBlocked?.(e)) {
      showScreen('login');
      toast('Conta bloqueada pela moderação');
      return;
    }
    const forceTipo = opts.forceEscolherTipo === true;
    const existing = loadUserByEmail(e);
    if (existing && !forceTipo && existing.tipo) {
      existing.nome = nome || existing.nome;
      existing.origem = origem || existing.origem;
      enterWithProfile(existing);
      return;
    }
    state.usuario = {
      nome: String(nome || '').trim() || e.split('@')[0],
      email: e,
      origem,
      tipo: null,
      negocio: null,
      anuncio: null,
      anuncios: [],
      saldo: { cota: COTA_MES, usados: 0, pago: true },
      imagens_geradas_ia_count: 0,
      imagens_ia_limite: (window.AI_IMAGE_CONFIG && window.AI_IMAGE_CONFIG.freeLimit) || 3,
      ia_packs_comprados: 0,
      criadoEm: new Date().toISOString(),
    };
    claimGuestData(state.usuario);
    setSessionEmail(e);
    saveUser();
    if (state.pendingWhatsApp) {
      state.usuario.tipo = 'cliente';
      ensureClienteData(state.usuario);
      saveUser();
      toast('Conta pronta — abrindo WhatsApp');
      goFeed();
      flushPendingWhatsApp();
      return;
    }
    showScreen('tipo');
  }

  /* ---------- Tipo perfil ---------- */
  function setTipo(tipo) {
    state.usuario.tipo = tipo;
    const Api = window.DeuNegocioApi;
    if (Api?.isConfigured?.() && Api.getToken() && Api.setPerfil) {
      void Api.setPerfil(tipo).catch(() => {});
    }
    if (tipo === 'cliente') {
      ensureClienteData(state.usuario);
      saveUser();
      toast('Perfil Cliente');
      goFeed();
      return;
    }
    claimFundadorGratis(state.usuario);
    saveUser();
    showScreen('negocio-tipo');
  }

  /* ---------- Tipos negócio ---------- */
  function renderTiposNegocio() {
    $('#lista-tipos').innerHTML = TIPOS_NEGOCIO.map(
      (t) => `
      <button type="button" class="choice-item" data-negocio="${t.id}">
        <strong>${t.label}</strong>
        <span>${t.desc}</span>
      </button>`
    ).join('');
  }

  function renderSubtipos(tipoId, filtroBusca) {
    const lista = SUBTIPOS[tipoId] || [];
    const q = (filtroBusca || '').toLowerCase().trim();
    const filtrada = q ? lista.filter((s) => s.toLowerCase().includes(q)) : lista;
    $('#lista-subtipos').innerHTML =
      filtrada
        .map(
          (s) => `
      <button type="button" class="choice-item" data-subtipo="${escapeHtml(s)}">
        <strong>${escapeHtml(s)}</strong>
      </button>`
        )
        .join('') || '<p class="hint">Nenhum item encontrado.</p>';
  }

  function setTipoNegocio(id) {
    const t = TIPOS_NEGOCIO.find((x) => x.id === id);
    state.usuario.negocio = {
      ...(state.usuario.negocio || {}),
      tipoId: id,
      tipoLabel: t?.label || id,
      subtipo: null,
    };
    if (state.usuario.email && !$('#neg-email').value) {
      $('#neg-email').value = state.usuario.email;
    }

    if (id === 'empresas') {
      $('#neg-nome').placeholder = 'Ex.: Empresa XYZ Ltda';
      $('#titulo-dados-negocio').textContent = 'Dados da empresa';
    } else if (id === 'eventos') {
      $('#neg-nome').placeholder = 'Ex.: Produtora / organizador';
      $('#titulo-dados-negocio').textContent = 'Dados do organizador';
    } else {
      $('#neg-nome').placeholder = 'Ex.: Café da Esquina';
      $('#titulo-dados-negocio').textContent = 'Dados e contato';
    }

    if (t?.temSubtipo) {
      $('#titulo-subtipo').textContent =
        id === 'loja'
          ? 'Tipo de loja'
          : id === 'autonomo'
            ? 'Sua função'
            : id === 'eventos'
              ? 'Tipo de evento'
              : id === 'empresas'
                ? 'Tipo de vaga'
                : id === 'servico'
                  ? 'Tipo de serviço'
                  : 'Especialidade';
      $('#hint-subtipo').textContent = 'Toque na opção ou busque na lista.';
      $('#busca-subtipo').value = '';
      renderSubtipos(id, '');
      $('#back-dados-negocio').dataset.back = 'negocio-subtipo';
      showScreen('negocio-subtipo');
      return;
    }

    $('#back-dados-negocio').dataset.back = 'negocio-tipo';
    showScreen('negocio-dados');
    // Pede GPS assim que entra na tela de endereço (Android mostra o diálogo)
    if (!state.usuario?.negocio?.lat) {
      setTimeout(() => usarMinhaLocalizacao(), 400);
    }
  }

  function setSubtipoNegocio(subtipo) {
    state.usuario.negocio = {
      ...(state.usuario.negocio || {}),
      subtipo,
    };
    showScreen('negocio-dados');
    if (!state.usuario?.negocio?.lat) {
      setTimeout(() => usarMinhaLocalizacao(), 400);
    }
  }

  /* ---------- Estado / Cidade ---------- */
  function popularEstados() {
    $('#neg-estado').innerHTML =
      '<option value="">UF</option>' +
      ESTADOS.map((e) => `<option value="${e}">${e}</option>`).join('');
    syncCidadesNegocio();
  }

  function syncCidadesNegocio(selected) {
    const uf = $('#neg-estado').value;
    const sel = $('#neg-cidade');
    const mapa = window.CIDADES_POR_UF || {};
    const cidades = [...(mapa[uf] || [])];
    if (selected && !cidades.includes(selected)) cidades.unshift(selected);

    if (!uf) {
      sel.disabled = true;
      sel.innerHTML = '<option value="">Selecione o estado</option>';
      return;
    }

    sel.disabled = false;
    sel.innerHTML =
      '<option value="">Selecione a cidade</option>' +
      cidades.map((c) => `<option value="${c}">${c}</option>`).join('');

    if (selected && cidades.includes(selected)) {
      sel.value = selected;
    }
  }

  function montarQueryLocal(endereco, cidade, estado) {
    return [endereco, cidade, estado, 'Brasil'].filter(Boolean).join(', ');
  }

  function mapsUrlDeTexto(texto) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(texto)}`;
  }

  function mapsUrlDeCoords(lat, lng) {
    return `https://www.google.com/maps?q=${lat},${lng}`;
  }

  function openExternal(url) {
    if (typeof nw !== 'undefined' && nw.Shell) nw.Shell.openExternal(url);
    else window.open(url, '_blank');
  }

  function normalizeHttpUrl(v) {
    const s = String(v || '').trim();
    if (!s) return null;
    if (/^https?:\/\//i.test(s)) return s;
    return `https://${s.replace(/^\/+/, '')}`;
  }

  function instagramUrl(v) {
    const s = String(v || '').trim();
    if (!s) return null;
    if (/^https?:\/\//i.test(s)) return s;
    return `https://instagram.com/${s.replace(/^@/, '')}`;
  }

  function tiktokUrl(v) {
    const s = String(v || '').trim();
    if (!s) return null;
    if (/^https?:\/\//i.test(s)) return s;
    return `https://www.tiktok.com/@${s.replace(/^@/, '')}`;
  }

  function linkButtonsHtml(item, prefix) {
    const parts = [];
    if (item.instagram) {
      parts.push(
        `<button type="button" data-${prefix}-link="instagram" data-${prefix}-id="${item.id}" class="fav-btn fav-btn-ig">Instagram</button>`
      );
    }
    if (item.tiktok) {
      parts.push(
        `<button type="button" data-${prefix}-link="tiktok" data-${prefix}-id="${item.id}" class="fav-btn fav-btn-tt">TikTok</button>`
      );
    }
    if (item.shopee) {
      parts.push(
        `<button type="button" data-${prefix}-link="shopee" data-${prefix}-id="${item.id}" class="fav-btn fav-btn-shopee">Shopee</button>`
      );
    }
    if (item.mercadoLivre) {
      parts.push(
        `<button type="button" data-${prefix}-link="mercadolivre" data-${prefix}-id="${item.id}" class="fav-btn fav-btn-ml">Mercado Livre</button>`
      );
    }
    if (!parts.length) return '';
    return `<div class="fav-card-links">${parts.join('')}</div>`;
  }

  const LINK_STAT_FIELD = {
    instagram: 'clicksInstagram',
    tiktok: 'clicksTiktok',
    shopee: 'clicksShopee',
    mercadolivre: 'clicksMercadoLivre',
    whatsapp: 'clicksWhatsapp',
    maps: 'clicksMaps',
  };

  function urlDoLink(item, tipo) {
    if (tipo === 'instagram') return instagramUrl(item.instagram);
    if (tipo === 'tiktok') return tiktokUrl(item.tiktok);
    if (tipo === 'shopee') return normalizeHttpUrl(item.shopee);
    if (tipo === 'mercadolivre') return normalizeHttpUrl(item.mercadoLivre);
    return null;
  }

  function bumpLinkClick(adId, tipo) {
    const field = LINK_STAT_FIELD[tipo];
    if (!field || adId == null) return;
    const bump = (a) => {
      if (!a) return false;
      a.stats = ensureStats(a.stats);
      a.stats[field] = (a.stats[field] || 0) + 1;
      return true;
    };

    const demo = (window.DEMO_ANUNCIOS || []).find((x) => String(x.id) === String(adId));
    bump(demo);

    let savedCurrent = false;
    if (state.usuario?.anuncios) {
      const mine = state.usuario.anuncios.find((x) => String(x.id) === String(adId));
      if (bump(mine)) {
        saveUser();
        savedCurrent = true;
      }
    }

    const accounts = loadAccounts();
    Object.keys(accounts).forEach((email) => {
      if (savedCurrent && normalizeEmail(email) === normalizeEmail(state.usuario?.email)) return;
      const u = loadUserByEmail(email);
      if (!u?.anuncios) return;
      const a = u.anuncios.find((x) => String(x.id) === String(adId));
      if (!bump(a)) return;
      localStorage.setItem(userDataKey(email), JSON.stringify(u));
    });
  }

  function abrirLinkAnuncio(item, tipo) {
    const url = urlDoLink(item, tipo);
    if (!url) {
      toast('Link não informado');
      return;
    }
    bumpLinkClick(item.id, tipo);
    // Conta como “cliente entrou” (interesse via loja/rede)
    marcarPrimeiroClienteLocal(item);
    const finalUrl =
      tipo === 'shopee' || tipo === 'mercadolivre' || tipo === 'instagram' || tipo === 'tiktok'
        ? withDeuNegocioRef(url, item.id, tipo)
        : url;
    openExternal(finalUrl);
  }

  function salvarDadosNegocio() {
    const ModApi = Mod;
    const docTipo =
      document.querySelector('input[name="neg-doc-tipo"]:checked')?.value || 'cnpj';
    const nome = $('#neg-nome').value.trim();
    const whatsapp = $('#neg-whatsapp').value.trim();
    const email = $('#neg-email').value.trim();
    const instagram = $('#neg-insta').value.trim();
    const tiktok = $('#neg-tiktok').value.trim();
    const estado = $('#neg-estado').value;
    const cidade = $('#neg-cidade').value;
    const endereco = $('#neg-endereco').value.trim();
    let maps = $('#neg-maps').value.trim();
    const erro = $('#neg-erro');

    if (!ModApi) {
      erro.textContent = 'Módulo de segurança indisponível. Recarregue o app.';
      erro.classList.remove('hidden');
      return false;
    }

    if (docTipo === 'cnpj') {
      const cnpj = ModApi.onlyDigits($('#neg-cnpj')?.value || '');
      if (!ModApi.validarCnpj(cnpj)) {
        erro.textContent = 'Informe um CNPJ válido.';
        erro.classList.remove('hidden');
        return false;
      }
      if (!state.cnpjVerificado || state.cnpjVerificado.cnpj !== cnpj) {
        erro.textContent = 'Aguarde a consulta do CNPJ na Receita Federal.';
        erro.classList.remove('hidden');
        return false;
      }
      if (!state.cnpjVerificado.ativo) {
        erro.textContent = 'CNPJ inapto ou irregular. Não é possível continuar.';
        erro.classList.remove('hidden');
        return false;
      }
    } else {
      const cpf = ModApi.onlyDigits($('#neg-cpf')?.value || '');
      if (!ModApi.validarCpf(cpf)) {
        erro.textContent = 'Por favor, insira um CPF válido.';
        erro.classList.remove('hidden');
        return false;
      }
    }

    if (!nome || !whatsapp || !estado || !cidade) {
      erro.textContent = 'Preencha nome, WhatsApp, estado e cidade.';
      erro.classList.remove('hidden');
      return false;
    }
    if (!endereco && !maps) {
      erro.textContent = 'Informe o endereço ou cole um link do Maps.';
      erro.classList.remove('hidden');
      return false;
    }
    if (!maps && endereco) {
      maps = mapsUrlDeTexto(montarQueryLocal(endereco, cidade, estado));
      $('#neg-maps').value = maps;
    }
    erro.classList.add('hidden');

    const digits =
      docTipo === 'cnpj'
        ? ModApi.onlyDigits($('#neg-cnpj').value)
        : ModApi.onlyDigits($('#neg-cpf').value);

    if (
      ModApi.isIdentidadeAntifraude?.({
        email: state.usuario.email,
        cpf: docTipo === 'cpf' ? digits : '',
        cnpj: docTipo === 'cnpj' ? digits : '',
        ignoreEmail: state.usuario.email,
      })
    ) {
      erro.textContent =
        'Este E-mail, CPF ou CNPJ já está vinculado a uma conta ativa ou já utilizou o período de testes gratuito. Para reativar seu acesso, utilize a Recuperação de Senha ou contrate um plano.';
      erro.classList.remove('hidden');
      return false;
    }

    // Documento sensível: só metadados no perfil; número selado em tabela privada
    ModApi.savePrivateDoc(state.usuario.email, {
      tipo: docTipo,
      numero: digits,
      razaoSocial: docTipo === 'cnpj' ? state.cnpjVerificado?.razaoSocial || nome : null,
    });

    state.usuario.negocio = {
      ...state.usuario.negocio,
      nome,
      whatsapp,
      email,
      instagram,
      tiktok,
      shopee: ($('#neg-shopee')?.value || '').trim() || null,
      mercadoLivre: ($('#neg-mercadolivre')?.value || '').trim() || null,
      estado,
      cidade,
      endereco: endereco || null,
      mapsUrl: maps,
      lat: state.usuario.negocio?.lat ?? null,
      lng: state.usuario.negocio?.lng ?? null,
      docTipo,
      docMascara: docTipo === 'cnpj' ? ModApi.maskCnpj(digits) : ModApi.maskCpf(digits),
      docVerificadoEm: new Date().toISOString(),
      // Nunca guardar CPF/CNPJ em claro no perfil público
    };
    saveUser();
    return true;
  }

  function setDocTipoUI(tipo) {
    const isCnpj = tipo === 'cnpj';
    $('#bloco-cnpj')?.classList.toggle('hidden', !isCnpj);
    $('#bloco-cpf')?.classList.toggle('hidden', isCnpj);
    unlockCamposOficiais();
    state.cnpjVerificado = null;
    const st = $('#cnpj-status');
    if (st) {
      st.textContent = 'Digite os 14 dígitos — buscamos na Receita Federal automaticamente.';
      st.classList.remove('is-ok', 'is-err');
    }
  }

  function lockCamposOficiais(lock) {
    ['#neg-nome', '#neg-estado', '#neg-cidade'].forEach((sel) => {
      const el = $(sel);
      if (!el) return;
      el.disabled = !!lock;
      el.classList.toggle('is-locked', !!lock);
    });
  }

  function unlockCamposOficiais() {
    lockCamposOficiais(false);
  }

  function limparFormularioNegocioDoc() {
    $('#neg-nome').value = '';
    $('#neg-endereco').value = '';
    $('#neg-maps').value = '';
    if ($('#neg-estado')) $('#neg-estado').value = '';
    if ($('#neg-cidade')) {
      $('#neg-cidade').innerHTML = '<option value="">Selecione o estado</option>';
      $('#neg-cidade').disabled = true;
    }
    unlockCamposOficiais();
    state.cnpjVerificado = null;
  }

  async function onCnpjInput() {
    if (!Mod) return;
    const input = $('#neg-cnpj');
    const st = $('#cnpj-status');
    if (!input || !st) return;
    input.value = Mod.formatCnpj(input.value);
    const digits = Mod.onlyDigits(input.value);
    if (digits.length < 14) {
      st.textContent = 'Digite os 14 dígitos — buscamos na Receita Federal automaticamente.';
      st.classList.remove('is-ok', 'is-err');
      if (state.cnpjVerificado) {
        state.cnpjVerificado = null;
        unlockCamposOficiais();
      }
      return;
    }
    if (!Mod.validarCnpj(digits)) {
      st.textContent = 'CNPJ matematicamente inválido.';
      st.classList.add('is-err');
      st.classList.remove('is-ok');
      limparFormularioNegocioDoc();
      return;
    }
    if (state.cnpjConsultaEmAndamento) return;
    if (state.cnpjVerificado?.cnpj === digits) return;

    state.cnpjConsultaEmAndamento = true;
    st.textContent = 'Consultando Receita Federal…';
    st.classList.remove('is-ok', 'is-err');
    try {
      const data = await Mod.consultarCnpjApi(digits);
      if (!data.ativo) {
        st.textContent = `CNPJ ${data.situacao || 'inapto'}. Cadastro bloqueado.`;
        st.classList.add('is-err');
        limparFormularioNegocioDoc();
        $('#neg-cnpj').value = Mod.formatCnpj(digits);
        toast('CNPJ inapto ou irregular');
        return;
      }
      state.cnpjVerificado = data;
      const nomeOficial = data.nomeFantasia || data.razaoSocial;
      $('#neg-nome').value = nomeOficial || '';
      if (data.estado && ESTADOS.includes(data.estado)) {
        $('#neg-estado').value = data.estado;
        syncCidadesNegocio(data.cidade || '');
      }
      if (data.endereco) $('#neg-endereco').value = data.endereco;
      if (data.cidade && data.estado) {
        $('#neg-maps').value = mapsUrlDeTexto(
          montarQueryLocal(data.endereco, data.cidade, data.estado)
        );
      }
      lockCamposOficiais(true);
      st.textContent = 'CNPJ verificado. Dados oficiais preenchidos e protegidos.';
      st.classList.add('is-ok');
      st.classList.remove('is-err');
      toast('CNPJ validado');
    } catch (err) {
      st.textContent = err?.message || 'CNPJ não encontrado. Tente novamente.';
      st.classList.add('is-err');
      limparFormularioNegocioDoc();
      $('#neg-cnpj').value = Mod.formatCnpj(digits);
      toast('CNPJ não encontrado ou indisponível');
    } finally {
      state.cnpjConsultaEmAndamento = false;
    }
  }

  function usarMinhaLocalizacao() {
    const status = $('#gps-status');
    status.classList.remove('hidden');
    status.textContent = 'Pedindo permissão e buscando GPS…';
    void (async () => {
      try {
        const pos = await obterPosicaoGps({
          enableHighAccuracy: true,
          timeout: 20000,
        });
        const { latitude: lat, longitude: lng } = pos.coords;
        const url = mapsUrlDeCoords(lat, lng);
        $('#neg-maps').value = url;
        if (!$('#neg-endereco').value.trim()) {
          $('#neg-endereco').value = `Localização GPS (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
        }
        if (state.usuario?.negocio) {
          state.usuario.negocio.lat = lat;
          state.usuario.negocio.lng = lng;
        } else if (state.usuario) {
          state.usuario.negocio = { ...(state.usuario.negocio || {}), lat, lng };
        }
        status.textContent = 'Localização capturada. Pode continuar.';
        toast('Localização definida pelo GPS');
      } catch (err) {
        status.textContent =
          err?.code === 1
            ? 'Permissão de localização negada. Ative em Configurações do app ou digite o endereço.'
            : 'Não foi possível obter o GPS. Digite o endereço.';
      }
    })();
  }

  /* ---------- Anúncio ---------- */
  function aplicarPreviewImagem(src) {
    state.imagemDataUrl = src || null;
    const img = $('#anuncio-preview');
    if (src) {
      img.src = src;
      img.classList.remove('hidden');
      $('#anuncio-placeholder').classList.add('hidden');
    } else {
      img.removeAttribute('src');
      img.classList.add('hidden');
      $('#anuncio-placeholder').classList.remove('hidden');
    }
  }

  function aiCfg() {
    return window.AI_IMAGE_CONFIG || {
      endpoint: '',
      freeLimit: 3,
      packPrice: 1,
      packExtra: 5,
      useDemoFallback: true,
    };
  }

  function ensureIaFields(u) {
    if (!u) return;
    const cfg = aiCfg();
    const free = Number(cfg.freeLimit) || 3;
    if (typeof u.imagens_geradas_ia_count !== 'number' || u.imagens_geradas_ia_count < 0) {
      u.imagens_geradas_ia_count = 0;
    }
    if (typeof u.imagens_ia_limite !== 'number' || u.imagens_ia_limite < free) {
      u.imagens_ia_limite = Math.max(free, Number(u.imagens_ia_limite) || free);
    }
    if (typeof u.ia_packs_comprados !== 'number') u.ia_packs_comprados = 0;
  }

  function iaRestantes(u) {
    ensureIaFields(u);
    return Math.max(0, u.imagens_ia_limite - u.imagens_geradas_ia_count);
  }

  function podeGerarIa(u) {
    return iaRestantes(u) > 0;
  }

  function updateIaUi() {
    const u = state.usuario;
    if (!u) return;
    ensureIaFields(u);
    const rest = iaRestantes(u);
    const el = $('#ia-restante');
    if (el) {
      el.textContent =
        rest > 0
          ? `Gerações restantes: ${rest} de ${u.imagens_ia_limite}`
          : 'Limite atingido — R$ 1,00 libera +5 imagens IA';
    }
    const btn = $('#btn-gerar-ia');
    if (btn && !btn.dataset.loading) btn.disabled = false;
  }

  function setIaLoading(on) {
    $('#ia-loading')?.classList.toggle('hidden', !on);
    const btn = $('#btn-gerar-ia');
    if (btn) {
      btn.disabled = !!on;
      if (on) btn.dataset.loading = '1';
      else delete btn.dataset.loading;
    }
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Falha ao ler imagem'));
      reader.readAsDataURL(blob);
    });
  }

  async function gerarImagemDemoLocal(prompt) {
    const w = 768;
    const h = 768;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0f766e');
    g.addColorStop(0.45, '#059669');
    g.addColorStop(1, '#1a1d20');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      ctx.fillStyle = `rgba(255,255,255,${0.04 + (i % 5) * 0.01})`;
      ctx.arc((i * 97) % w, (i * 131) % h, 40 + (i % 7) * 18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = 'bold 36px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Deu Negócio · IA', 48, 90);
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    const words = String(prompt || '').trim().slice(0, 180).split(/\s+/);
    let line = '';
    let y = 160;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > w - 96) {
        ctx.fillText(line, 48, y);
        line = word;
        y += 34;
        if (y > h - 80) break;
      } else line = test;
    }
    if (line && y <= h - 80) ctx.fillText(line, 48, y);
    ctx.font = '500 16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillText('Preview local — configure o Worker Cloudflare para IA real', 48, h - 40);
    return canvas.toDataURL('image/jpeg', 0.88);
  }

  function buildCommercialAiPrompt(userInput) {
    const cfg = aiCfg();
    const fixedSuffix =
      cfg.promptFixedSuffix ||
      ', professional food photography, served on a table, placed on a rustic wooden table, restaurant background, highly detailed, photorealistic, studio dramatic lighting, depth of field, 8k resolution, commercial shot';
    const noClause = cfg.promptNoClause || '--no floating objects';
    const baseNegative =
      cfg.negativePrompt ||
      'floating objects, objects floating in the air, levitating, suspended in midair, flying product, food floating, no table, empty void, white void, cutout, isolated object without surface, blurry, low quality, watermark, text overlay, deformed, ugly, cartoon, anime, illustration, 3d render';

    let userText = String(userInput || '').trim();
    userText = userText.replace(/\s*--no\s+[\w\s,.-]+$/i, '').trim();
    const markers = [
      'professional food photography',
      'professional commercial photography',
      'served on a table',
      'placed on a rustic wooden table',
    ];
    for (const marker of markers) {
      const idx = userText.toLowerCase().indexOf(marker.toLowerCase());
      if (idx > 0) {
        userText = userText.slice(0, idx).replace(/[,\s]+$/g, '').trim();
        break;
      }
    }

    // Prompt final invisível (estrutura pedida + ancoragem de mesa/fundo)
    const assembled = `${userText}${fixedSuffix} ${noClause}`;
    const prompt = assembled.replace(/\s*--no\s+[\w\s,.-]+$/i, '').trim();
    const noMatch = assembled.match(/--no\s+(.+)$/i);
    const noTerms = noMatch ? noMatch[1].trim() : 'floating objects';
    const negative_prompt = [baseNegative, noTerms]
      .join(', ')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((term, i, arr) => arr.findIndex((t) => t.toLowerCase() === term.toLowerCase()) === i)
      .join(', ');

    return { assembled, prompt, negative_prompt };
  }

  async function chamarCloudflareIa(prompt) {
    const cfg = aiCfg();
    const width = Number(cfg.width) === 512 ? 512 : 1024;
    const height = Number(cfg.height) === 512 ? 512 : 1024;
    const engineered = buildCommercialAiPrompt(prompt);
    const Api = window.DeuNegocioApi;

    // Caminho seguro: backend valida JWT + cota e chama o Worker com segredo
    if (Api?.isConfigured?.()) {
      if (!Api.getToken()) {
        throw new Error('Faça login novamente para gerar imagens com IA (sessão da API).');
      }
      const result = await Api.generateImage(engineered.assembled, {
        negative_prompt: engineered.negative_prompt,
        width,
        height,
      });
      if (state.usuario) {
        if (result.usadas) state.usuario.imagens_geradas_ia_count = result.usadas;
        if (result.limite) state.usuario.imagens_ia_limite = result.limite;
      }
      return result.dataUrl;
    }

    if (cfg.useDemoFallback) {
      await new Promise((r) => setTimeout(r, 900));
      return gerarImagemDemoLocal(engineered.assembled);
    }

    throw new Error(
      'Configure API_BASE_URL no .env, rode npm run env:generate e inicie o backend (npm run backend).'
    );
  }

  function abrirModalIaPack(motivoLimite) {
    const u = state.usuario;
    ensureIaFields(u);
    const msg = $('#ia-pack-msg');
    if (msg) {
      msg.textContent = motivoLimite
        ? 'Você atingiu o limite de imagens com IA. Por R$ 1,00 você libera +5 gerações — pagamento oficial pela loja do celular.'
        : 'Pacote de imagens com IA: R$ 1,00 libera +5 gerações via Google Play / App Store.';
    }
    const st = $('#ia-pack-status');
    if (st) {
      st.textContent = `Usadas: ${u.imagens_geradas_ia_count} · Limite atual: ${u.imagens_ia_limite}`;
    }
    $('#ia-pack-erro')?.classList.add('hidden');
    $('#modal-ia-pack')?.classList.remove('hidden');
  }

  function setBillingLoading(on, msg) {
    const el = $('#billing-loading');
    const text = $('#billing-loading-text');
    if (text && msg) text.textContent = msg;
    el?.classList.toggle('hidden', !on);
  }

  function alertTransacaoNaoConcluida() {
    const msg =
      window.DeuNegocioBilling?.ERR_CANCEL_MSG ||
      'Transação não concluída. Nenhuma cobrança foi realizada. Se o problema persistir, verifique o cartão cadastrado na sua conta do celular.';
    alert(msg);
  }

  async function pagarNaLoja({ productId, valor, label }) {
    const u = state.usuario;
    if (!u || u.tipo !== 'anunciante') {
      toast('Disponível apenas para anunciantes');
      return { ok: false };
    }
    const Billing = window.DeuNegocioBilling;
    const Api = window.DeuNegocioApi;
    const pid = String(productId || '').trim();
    if (!pid) return { ok: false };

    setBillingLoading(true, `Abrindo pagamento: ${label || pid}...`);
    try {
      let receipt = null;

      if (Billing?.isNative?.()) {
        const result = await Billing.purchaseProductNative(pid, u.email);
        if (!result?.ok) {
          alertTransacaoNaoConcluida();
          return { ok: false };
        }
        receipt = {
          ...result.receipt,
          appUserId: u.email || String(u.id || ''),
        };
      } else if ((window.BILLING_CONFIG || {}).allowPreviewSimulate) {
        setBillingLoading(false);
        const ok = confirm(
          `Preview: simular compra de "${label || pid}" (${money(valor || 0)})?\n\nNo celular abre a Google Play / App Store.`
        );
        if (!ok) {
          alertTransacaoNaoConcluida();
          return { ok: false };
        }
        setBillingLoading(true, 'Confirmando no servidor...');
        receipt = {
          store: 'preview',
          productId: pid,
          transactionId: `preview-${Date.now()}`,
          purchasedAt: new Date().toISOString(),
          appUserId: u.email || String(u.id || ''),
        };
      } else {
        setBillingLoading(false);
        toast(
          'Compras só pela Google Play no app instalado. No PC use ALLOW_PREVIEW_SIMULATE=true só para testes.'
        );
        return { ok: false };
      }

      let server = null;
      if (Api?.isConfigured?.() && Api.getToken()) {
        setBillingLoading(true, 'Validando recibo no servidor...');
        server = await Api.confirmPurchase(receipt);
        if (server?.usuario) {
          if (typeof server.usuario.imagens_ia_limite === 'number') {
            u.imagens_ia_limite = server.usuario.imagens_ia_limite;
          }
          if (typeof server.usuario.imagens_geradas_ia_count === 'number') {
            u.imagens_geradas_ia_count = server.usuario.imagens_geradas_ia_count;
          }
          if (server.usuario.taxa_paga_mes) {
            u.taxa_paga_mes = server.usuario.taxa_paga_mes;
            syncTaxaDoServidor(u);
          }
          if (typeof server.usuario.cota_extra_slots === 'number') {
            u.cota_extra_slots = server.usuario.cota_extra_slots;
          }
        }
      } else if (!(window.BILLING_CONFIG || {}).allowPreviewSimulate) {
        toast('É preciso estar logado na API para confirmar a compra.');
        return { ok: false };
      }

      return { ok: true, receipt, server };
    } catch (err) {
      const msg = String(err?.message || '');
      if (msg) toast(msg);
      else alertTransacaoNaoConcluida();
      return { ok: false };
    } finally {
      setBillingLoading(false);
    }
  }

  async function pagarTaxaMensal() {
    const cfg = window.BILLING_CONFIG || {};
    const productId = cfg.taxaMensalProductId || 'taxa_mensal_10';
    const valor = Number(cfg.taxaMensalValorReais) || 10;
    const paid = await pagarNaLoja({
      productId,
      valor,
      label: 'Taxa mensal (10 anúncios)',
    });
    if (!paid?.ok) return false;
    const u = state.usuario;
    u.plano = {
      tipo: 'pago',
      cota: COTA_MES,
      pago: true,
      mes: mesRef(),
      via: 'iap',
    };
    if (paid.server?.usuario?.taxa_paga_mes) {
      u.taxa_paga_mes = paid.server.usuario.taxa_paga_mes;
    } else {
      u.taxa_paga_mes = mesRef();
    }
    saveUser();
    renderPainel();
    toast('Taxa R$ 10 confirmada — cota de 10 anúncios liberada');
    return true;
  }

  async function comprarPacoteIa() {
    const cfg = window.BILLING_CONFIG || {};
    const productId = cfg.iaProductId || 'ia_imagens_5';
    const extra = Number(cfg.iaExtra) || 5;
    const valor = Number(cfg.iaValorReais) || 1;
    const paid = await pagarNaLoja({
      productId,
      valor,
      label: `+${extra} imagens IA`,
    });
    if (!paid.ok) return;

    const u = state.usuario;
    ensureIaFields(u);
    if (!paid.server?.usuario) {
      u.imagens_ia_limite = (u.imagens_ia_limite || 3) + extra;
    }
    if (!Array.isArray(u.historico_compras)) u.historico_compras = [];
    u.historico_compras.unshift({
      produto: productId,
      valor,
      iaExtra: extra,
      data: new Date().toISOString(),
      recibo: paid.receipt,
    });
    saveUser();
    $('#modal-ia-pack')?.classList.add('hidden');
    try { updateIaUi(); } catch (_) {}
    toast(`+${extra} imagens com IA liberadas!`);
  }

  async function gerarImagemComIa() {
    const u = state.usuario;
    const erro = $('#ia-erro');
    if (!u) return;
    ensureIaFields(u);
    erro?.classList.add('hidden');

    if (!podeGerarIa(u)) {
      abrirModalIaPack(true);
      toast('Limite de IA atingido');
      return;
    }

    const prompt = ($('#ia-prompt')?.value || '').trim();
    if (prompt.length < 8) {
      if (erro) {
        erro.textContent = 'Descreva a imagem com mais detalhes (mín. 8 caracteres).';
        erro.classList.remove('hidden');
      }
      return;
    }

    setIaLoading(true);
    try {
      const usedApi = !!(window.DeuNegocioApi?.isConfigured?.() && window.DeuNegocioApi.getToken());
      const dataUrl = await chamarCloudflareIa(prompt);
      aplicarPreviewImagem(dataUrl);
      $('#anuncio-imagem').value = '';
      // Contador já incrementado no servidor quando a API está ativa
      if (!usedApi) {
        u.imagens_geradas_ia_count += 1;
      }
      saveUser();
      updateIaUi();
      toast('Imagem gerada pela IA');
    } catch (err) {
      if (erro) {
        erro.textContent = err?.message || 'Não foi possível gerar a imagem.';
        erro.classList.remove('hidden');
      }
      toast('Falha ao gerar imagem');
    } finally {
      setIaLoading(false);
    }
  }

  function listaIlustrativasParaTipo(tipoId) {
    const mapa = window.IMAGENS_ILUSTRATIVAS || {};
    const daCategoria = mapa[tipoId] || [];
    if (daCategoria.length) return daCategoria;
    return window.IMAGENS_ILUSTRATIVAS_GERAL || mapa.outro || [];
  }

  function abrirModalIlustrativas() {
    const tipoId = state.usuario?.negocio?.tipoId || 'outro';
    const tipoLabel = state.usuario?.negocio?.tipoLabel || 'seu negócio';
    const lista = listaIlustrativasParaTipo(tipoId);
    state._ilustLista = lista;
    $('#ilustrativas-hint').textContent =
      `Sugestões para ${tipoLabel}. Toque para usar no anúncio.`;
    $('#grade-ilustrativas').innerHTML = lista
      .map(
        (item, i) => `
      <button type="button" class="ilust-item" data-ilust-idx="${i}">
        <img src="${escapeHtml(item.url)}" alt="${escapeHtml(item.label)}" loading="lazy" />
        <span>${escapeHtml(item.label)}</span>
      </button>`
      )
      .join('');
    $('#modal-ilustrativas').classList.remove('hidden');
  }

  function escolherIlustrativaPorIdx(idx) {
    const item = (state._ilustLista || [])[idx];
    if (!item?.url) return;
    aplicarPreviewImagem(item.url);
    $('#anuncio-imagem').value = '';
    $('#modal-ilustrativas').classList.add('hidden');
    toast('Imagem ilustrativa selecionada');
  }

  function escolherIlustrativa(url) {
    if (!url) return;
    aplicarPreviewImagem(url);
    $('#anuncio-imagem').value = '';
    $('#modal-ilustrativas').classList.add('hidden');
    toast('Imagem ilustrativa selecionada');
  }

  function resetFormAnuncio() {
    state.imagemDataUrl = null;
    state.editandoId = null;
    $('#anuncio-titulo').value = '';
    $('#anuncio-desc').value = '';
    $('#anuncio-preco').value = '';
    $('#anuncio-sob-consulta').checked = false;
    $('#anuncio-preco').disabled = false;
    $('#anuncio-imagem').value = '';
    preencherLinksAnuncioForm(state.usuario?.negocio || {});
    aplicarPreviewImagem(null);
    $('#anuncio-erro').classList.add('hidden');
    $('#titulo-criar-anuncio').textContent = 'Criar anúncio';
    $('#hint-criar-anuncio').textContent = 'Publique com foto, preço e descrição.';
    $('#btn-publicar').textContent = 'Publicar anúncio';
  }

  function preencherLinksAnuncioForm(src) {
    if ($('#anuncio-insta')) $('#anuncio-insta').value = src.instagram || '';
    if ($('#anuncio-tiktok')) $('#anuncio-tiktok').value = src.tiktok || '';
    if ($('#anuncio-shopee')) $('#anuncio-shopee').value = src.shopee || '';
    if ($('#anuncio-mercadolivre')) $('#anuncio-mercadolivre').value = src.mercadoLivre || '';
  }

  function lerLinksAnuncioForm() {
    return {
      instagram: ($('#anuncio-insta')?.value || '').trim() || null,
      tiktok: ($('#anuncio-tiktok')?.value || '').trim() || null,
      shopee: ($('#anuncio-shopee')?.value || '').trim() || null,
      mercadoLivre: ($('#anuncio-mercadolivre')?.value || '').trim() || null,
    };
  }

  function abrirCriarAnuncio(fromPainel) {
    const u = state.usuario;
    ensureAnunciosArray(u);
    const cota = getCotaTotal(u);
    if (slotsUsados(u) >= cota) {
      toast('Cota cheia. Liberar mais anúncios ou apague um.');
      goMeusAnuncios();
      abrirModalCota();
      return;
    }
    const plano = planoAtivo(u);
    if (!plano.ok) {
      toast(plano.label + ' — precise de cota ativa.');
      goMeusAnuncios();
      return;
    }

    state.criandoDePainel = !!fromPainel;
    state.editandoId = null;
    const backBtn = $('#screen-criar-anuncio .btn-back');
    backBtn.dataset.back = fromPainel ? 'meus-anuncios' : 'negocio-dados';
    resetFormAnuncio();
    aplicarLabelsPreco();
    aplicarCamposExtrasAnuncio();
    if ($('#ia-prompt')) $('#ia-prompt').value = '';
    $('#ia-erro')?.classList.add('hidden');
    updateIaUi();
    showScreen('criar-anuncio');
  }

  function abrirEditarAnuncio(id) {
    ensureAnunciosArray(state.usuario);
    const a = state.usuario.anuncios.find((x) => String(x.id) === String(id));
    if (!a) return;

    state.criandoDePainel = true;
    state.editandoId = a.id;
    aplicarPreviewImagem(a.imagem || null);

    $('#screen-criar-anuncio .btn-back').dataset.back = 'meus-anuncios';
    $('#titulo-criar-anuncio').textContent = 'Editar anúncio';
    $('#hint-criar-anuncio').textContent = 'Altere foto, título ou descrição e salve.';
    $('#btn-publicar').textContent = 'Salvar alterações';
    $('#anuncio-titulo').value = a.titulo || '';
    $('#anuncio-desc').value = a.descricao || '';
    const sobConsulta = a.preco_ref == null || a.sobConsulta;
    $('#anuncio-sob-consulta').checked = !!sobConsulta;
    $('#anuncio-preco').value = sobConsulta || a.preco_ref == null ? '' : a.preco_ref;
    $('#anuncio-preco').disabled = !!sobConsulta;
    $('#anuncio-erro').classList.add('hidden');
    aplicarLabelsPreco();
    aplicarCamposExtrasAnuncio();

    if ($('#anuncio-cargo')) $('#anuncio-cargo').value = a.cargo || '';
    if ($('#anuncio-beneficios')) $('#anuncio-beneficios').value = a.beneficios || '';
    if ($('#anuncio-data-evento')) $('#anuncio-data-evento').value = a.dataEvento || '';
    if ($('#anuncio-local-evento')) $('#anuncio-local-evento').value = a.localEvento || '';
    if ($('#anuncio-subtipo') && a.subtipo) $('#anuncio-subtipo').value = a.subtipo;
    preencherLinksAnuncioForm({
      instagram: a.instagram || state.usuario?.negocio?.instagram,
      tiktok: a.tiktok || state.usuario?.negocio?.tiktok,
      shopee: a.shopee || state.usuario?.negocio?.shopee,
      mercadoLivre: a.mercadoLivre || state.usuario?.negocio?.mercadoLivre,
    });

    if ($('#ia-prompt')) $('#ia-prompt').value = '';
    $('#ia-erro')?.classList.add('hidden');
    updateIaUi();
    showScreen('criar-anuncio');
  }

  function publicarAnuncio() {
    const titulo = $('#anuncio-titulo').value.trim();
    const descricao = $('#anuncio-desc').value.trim();
    const sobConsulta = $('#anuncio-sob-consulta').checked;
    const precoRaw = $('#anuncio-preco').value;
    const preco = sobConsulta ? null : precoRaw === '' ? null : Number(precoRaw);
    const erro = $('#anuncio-erro');
    ensureAnunciosArray(state.usuario);

    if (state.editandoId) {
      if (!state.imagemDataUrl) {
        erro.textContent = 'Escolha uma imagem para o anúncio.';
        erro.classList.remove('hidden');
        return;
      }
      if (!descricao) {
        erro.textContent = 'Escreva a descrição do produto ou serviço.';
        erro.classList.remove('hidden');
        return;
      }
      if (!sobConsulta && (preco == null || Number.isNaN(preco) || preco < 0)) {
        erro.textContent = 'Informe o preço ou marque “Sob consulta”.';
        erro.classList.remove('hidden');
        return;
      }
      const a = state.usuario.anuncios.find((x) => String(x.id) === String(state.editandoId));
      if (!a) return;
      a.titulo = titulo || a.titulo;
      a.descricao = descricao;
      a.imagem = state.imagemDataUrl;
      a.preco_ref = sobConsulta ? null : preco;
      a.sobConsulta = !!sobConsulta;
      a.subtipo = ($('#anuncio-subtipo')?.value || a.subtipo || '').trim() || null;
      a.cargo = $('#anuncio-cargo')?.value?.trim() || a.cargo || null;
      a.beneficios = $('#anuncio-beneficios')?.value?.trim() || a.beneficios || null;
      a.dataEvento = $('#anuncio-data-evento')?.value || a.dataEvento || null;
      a.localEvento = $('#anuncio-local-evento')?.value?.trim() || a.localEvento || null;
      const links = lerLinksAnuncioForm();
      a.instagram = links.instagram;
      a.tiktok = links.tiktok;
      a.shopee = links.shopee;
      a.mercadoLivre = links.mercadoLivre;
      a.atualizadoEm = new Date().toISOString();
      state.usuario.anuncio = a;
      saveUser();
      const di = window.DEMO_ANUNCIOS.findIndex((d) => String(d.id) === String(a.id));
      if (di >= 0) window.DEMO_ANUNCIOS[di] = { ...window.DEMO_ANUNCIOS[di], ...a };
      else window.DEMO_ANUNCIOS = [a, ...window.DEMO_ANUNCIOS];
      void sincronizarAnuncioServidor(a).then((ok) => {
        toast(ok ? 'Anúncio atualizado e sincronizado!' : 'Anúncio atualizado neste aparelho');
      });
      state.editandoId = null;
      goMeusAnuncios();
      return;
    }

    const plano = planoAtivo(state.usuario);
    if (!plano.ok) {
      erro.textContent = 'Sem cota ativa. Pague R$ 10 ou use o período grátis.';
      erro.classList.remove('hidden');
      return;
    }
    const cota = getCotaTotal(state.usuario);
    if (slotsUsados(state.usuario) >= cota) {
      erro.textContent = 'Cota cheia. Liberar mais anúncios ou apague um.';
      erro.classList.remove('hidden');
      return;
    }
    if (!state.imagemDataUrl) {
      erro.textContent = 'Escolha uma imagem para o anúncio.';
      erro.classList.remove('hidden');
      return;
    }
    if (!descricao) {
      erro.textContent = 'Escreva a descrição do produto ou serviço.';
      erro.classList.remove('hidden');
      return;
    }
    if (!sobConsulta && (preco == null || Number.isNaN(preco) || preco < 0)) {
      erro.textContent = 'Informe o preço ou marque “Sob consulta”.';
      erro.classList.remove('hidden');
      return;
    }
    erro.classList.add('hidden');

    const neg = state.usuario.negocio;
    const subtipoSel = ($('#anuncio-subtipo')?.value || neg.subtipo || '').trim();
    const links = lerLinksAnuncioForm();
    const anuncio = {
      id: Date.now(),
      titulo: titulo || neg.nome,
      negocioNome: neg.nome,
      descricao,
      imagem: state.imagemDataUrl,
      categoria: neg.tipoLabel,
      categoriaId: neg.tipoId,
      subtipo: subtipoSel || null,
      cargo: $('#anuncio-cargo')?.value?.trim() || null,
      beneficios: $('#anuncio-beneficios')?.value?.trim() || null,
      dataEvento: $('#anuncio-data-evento')?.value || null,
      localEvento: $('#anuncio-local-evento')?.value?.trim() || null,
      estado: neg.estado,
      cidade: neg.cidade,
      whatsapp: neg.whatsapp,
      mapsUrl: neg.mapsUrl,
      lat: neg.lat ?? null,
      lng: neg.lng ?? null,
      endereco: neg.endereco || null,
      instagram: links.instagram || neg.instagram || null,
      tiktok: links.tiktok || neg.tiktok || null,
      shopee: links.shopee || neg.shopee || null,
      mercadoLivre: links.mercadoLivre || neg.mercadoLivre || null,
      preco_ref: sobConsulta ? null : preco,
      sobConsulta: !!sobConsulta,
      regiao: regiaoDoEstado(neg.estado),
      status: 'ativo',
      stats: ensureStats({}),
      criadoEm: new Date().toISOString(),
    };

    state.usuario.anuncios.unshift(anuncio);
    state.usuario.anuncio = anuncio;
    state.usuario.saldo = {
      cota: getCotaTotal(state.usuario),
      usados: state.usuario.anuncios.length,
      pago: true,
    };
    saveUser();
    window.DEMO_ANUNCIOS = [anuncio, ...window.DEMO_ANUNCIOS];
    void sincronizarAnuncioServidor(anuncio).then((ok) => {
      toast(ok ? 'Anúncio publicado e visível no PC/celular!' : 'Anúncio publicado neste aparelho');
    });
    goMeusAnuncios();
  }

  function regiaoDoEstado(uf) {
    const r = (window.REGIOES || []).find((x) => x.estados.includes(uf));
    return r?.id || '';
  }

  /* ---------- Painel Meus Anúncios ---------- */
  function somarStatsAnuncios(ads) {
    let totI = 0;
    let totR = 0;
    let totV = 0;
    let totC = 0;
    let totIg = 0;
    let totTt = 0;
    let totSh = 0;
    let totMl = 0;
    let totWa = 0;
    let totMaps = 0;
    ads.forEach((a) => {
      const st = ensureStats(a.stats);
      totI += st.interesses || 0;
      totR += st.rejeicoes || 0;
      totV += st.views || 0;
      totC += st.contatos || 0;
      totIg += st.clicksInstagram || 0;
      totTt += st.clicksTiktok || 0;
      totSh += st.clicksShopee || 0;
      totMl += st.clicksMercadoLivre || 0;
      totWa += st.clicksWhatsapp || 0;
      totMaps += st.clicksMaps || 0;
    });
    const decisoes = totI + totR;
    const taxa = decisoes ? Math.round((totI / decisoes) * 100) : 0;
    return { totI, totR, totV, totC, totIg, totTt, totSh, totMl, totWa, totMaps, taxa };
  }

  function renderEstatisticas() {
    const u = state.usuario;
    ensureAnunciosArray(u);
    const ads = u.anuncios || [];
    const s = somarStatsAnuncios(ads);

    const set = (id, val) => {
      const el = $(id);
      if (el) el.textContent = String(val);
    };
    set('#kpi-interesses', s.totI);
    set('#kpi-rejeicoes', s.totR);
    set('#kpi-views', s.totV);
    set('#kpi-contatos', s.totC);
    set('#kpi-taxa', `${s.taxa}%`);
    set('#kpi-ig', s.totIg);
    set('#kpi-tt', s.totTt);
    set('#kpi-shopee', s.totSh);
    set('#kpi-ml', s.totMl);
    set('#kpi-wa', s.totWa);
    set('#kpi-maps', s.totMaps);

    const lista = $('#lista-stats-anuncios');
    if (!lista) return;
    if (!ads.length) {
      lista.innerHTML = '<p class="hint">Publique um anúncio para ver estatísticas.</p>';
      return;
    }
    lista.innerHTML = ads
      .map((a) => {
        const st = ensureStats(a.stats);
        const titulo = capitalizeNome(a.titulo) || 'Anúncio';
        return `
        <article class="ad-card stats-ad-card">
          <div class="ad-card-top">
            <img src="${escapeHtml(a.imagem || '')}" alt="" />
            <div class="ad-info">
              <strong class="painel-ad-title">${escapeHtml(titulo)}</strong>
              <div class="ad-meta">${escapeHtml(a.categoria || '')} · ${a.status === 'pausado' ? 'Pausado' : 'Ativo'}</div>
            </div>
          </div>
          <div class="ad-stats">
            <div><b>${st.interesses || 0}</b><span>Interesse</span></div>
            <div><b>${st.rejeicoes || 0}</b><span>Passou</span></div>
            <div><b>${st.views || 0}</b><span>Views</span></div>
          </div>
          <div class="ad-stats ad-stats-links">
            <div><b>${st.clicksWhatsapp || 0}</b><span>WhatsApp</span></div>
            <div><b>${st.clicksMaps || 0}</b><span>Maps</span></div>
            <div><b>${st.clicksInstagram || 0}</b><span>Instagram</span></div>
            <div><b>${st.clicksTiktok || 0}</b><span>TikTok</span></div>
            <div><b>${st.clicksShopee || 0}</b><span>Shopee</span></div>
            <div><b>${st.clicksMercadoLivre || 0}</b><span>Mercado Livre</span></div>
          </div>
        </article>`;
      })
      .join('');
  }

  function renderPainel() {
    const u = state.usuario;
    ensureAnunciosArray(u);
    if (!u.plano && u.tipo === 'anunciante') {
      claimFundadorGratis(u);
      saveUser();
    }
    const ads = u.anuncios || [];
    const plano = planoAtivo(u);

    $('#saldo-usados').textContent = String(ads.length);
    $('#saldo-cota').textContent = cotaLabel(u);
    const totalCota = getCotaTotal(u);
    const bar = $('#cota-progress-bar');
    if (bar) {
      const pct =
        totalCota === Infinity
          ? 100
          : Math.min(100, Math.round((ads.length / Math.max(totalCota, 1)) * 100));
      bar.style.width = `${pct}%`;
      bar.classList.toggle('is-full', pct >= 100 && totalCota !== Infinity);
    }
    const extra = getCotaExtra(u);
    if (extra?.ilimitado) {
      $('#saldo-hint').textContent = 'Cota ilimitada neste mês.';
    } else if (extra?.slots) {
      $('#saldo-hint').textContent = `Base 10 + ${extra.slots} extras. Apague para liberar vaga.`;
    } else {
      $('#saldo-hint').textContent = 'Apague um para liberar vaga, ou compre mais anúncios.';
    }

    const statusEl = $('#saldo-status');
    const labelEl = $('#saldo-label');
    const hintEl = $('#saldo-hint');
    const btnTaxa = $('#btn-pagar-taxa');
    if (btnTaxa) {
      btnTaxa.classList.toggle('hidden', !!plano.ok);
    }

    // Painel: sem datas/regras do grátis — isso fica só no início do cadastro
    if (!plano.ok) {
      statusEl.textContent = 'Pendente';
      statusEl.className = 'badge-pago badge-off';
      labelEl.textContent = plano.escolherPlano ? 'Escolha um plano' : 'Taxa mensal';
      hintEl.textContent = plano.escolherPlano
        ? 'Toque para escolher o Plano Base e continuar anunciando.'
        : 'Pague a taxa na Play para liberar anúncios neste mês.';
    } else {
      statusEl.textContent = plano.pago || !plano.gratis ? 'Pago' : 'Ativo';
      statusEl.className = 'badge-pago';
      labelEl.textContent = 'Saldo do mês';
      if (extra?.ilimitado) {
        hintEl.textContent = 'Cota ilimitada neste mês.';
      } else if (extra?.slots) {
        hintEl.textContent = `Base 10 + ${extra.slots} extras. Apague para liberar vaga.`;
      } else {
        hintEl.textContent = 'Apague um para liberar vaga, ou compre mais anúncios.';
      }
    }

    maybePromptEscolherPlano();

    const lista = $('#lista-meus-anuncios');
    if (!ads.length) {
      lista.innerHTML =
        '<p class="hint">Nenhum anúncio ainda. Toque em + Novo para publicar.</p>';
      renderCodigosAnunciante();
      return;
    }

    lista.innerHTML = ads
      .map((a) => {
        const pausado = a.status === 'pausado';
        const boosted = isBoosted(a);
        const titulo = capitalizeNome(a.titulo) || 'Anúncio';
        return `
        <article class="ad-card painel-ad-card" data-id="${a.id}">
          <div class="ad-card-top">
            <img src="${escapeHtml(a.imagem || '')}" alt="" />
            <div class="ad-info">
              <strong class="painel-ad-title">${escapeHtml(titulo)}</strong>
              <div class="ad-meta">${escapeHtml(a.categoria || '')} · ${escapeHtml(a.cidade || '')}/${escapeHtml(a.estado || '')} · ${pausado ? 'Pausado' : 'Ativo'}</div>
            </div>
          </div>
          <div class="ad-actions painel-ad-actions">
            <button type="button" data-act="toggle" data-id="${a.id}" class="${pausado ? 'btn-ad-reactivate' : 'btn-ad-pause'}">
              ${
                pausado
                  ? `<svg class="ad-btn-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><span>Reativar</span>`
                  : `<svg class="ad-btn-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg><span>Pausar</span>`
              }
            </button>
            <button type="button" data-act="edit" data-id="${a.id}" class="btn-ad-edit">
              <svg class="ad-btn-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
              <span>Editar</span>
            </button>
            <button type="button" data-act="delete" data-id="${a.id}" class="btn-ad-delete">
              <svg class="ad-btn-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
              <span>Apagar</span>
            </button>
          </div>
          <div class="ad-actions painel-ad-actions-2">
            <button type="button" data-act="impulsionar" data-id="${a.id}" class="btn-boost-link${boosted ? ' is-active' : ''}">
              <svg class="ad-btn-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/></svg>
              <span>${boosted ? 'Impulsionando' : 'Impulsionar'}</span>
            </button>
            <button type="button" data-act="codigo" data-id="${a.id}" class="btn-ad-codigo">
              <svg class="ad-btn-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h.01M17 7h.01M7 17h.01M17 17h.01M4 4h6v6H4V4zm10 0h6v6h-6V4zM4 14h6v6H4v-6zm10 0h6v6h-6v-6z"/></svg>
              <span>Gerar código</span>
            </button>
            ${
              pausado
                ? `<button type="button" data-act="republicar" data-id="${a.id}" class="btn-ad-reactivate">
                    <svg class="ad-btn-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
                    <span>Republicar</span>
                  </button>`
                : ''
            }
          </div>
          ${
            boosted
              ? `<p class="ad-boost-info">Destaque ativo</p>`
              : ''
          }
        </article>`;
      })
      .join('');

    renderCodigosAnunciante();
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toggleAnuncio(id) {
    const a = state.usuario.anuncios.find((x) => String(x.id) === String(id));
    if (!a) return;
    a.status = a.status === 'pausado' ? 'ativo' : 'pausado';
    saveUser();
    syncDemoStatus(a);
    renderPainel();
    void sincronizarAnuncioServidor(a);
    toast(a.status === 'pausado' ? 'Anúncio pausado' : 'Anúncio reativado');
  }

  function republicarAnuncio(id) {
    const a = state.usuario.anuncios.find((x) => String(x.id) === String(id));
    if (!a) return;
    a.status = 'ativo';
    a.republicadoEm = new Date().toISOString();
    saveUser();
    syncDemoStatus(a);
    renderPainel();
    void sincronizarAnuncioServidor(a);
    toast('Anúncio republicado na fila');
  }

  function apagarAnuncio(id) {
    if (!confirm('Apagar este anúncio? A vaga volta para você criar outro (máx. 10).')) return;
    ensureAnunciosArray(state.usuario);
    state.usuario.anuncios = state.usuario.anuncios.filter((x) => String(x.id) !== String(id));
    state.usuario.anuncio = state.usuario.anuncios[0] || null;
    state.usuario.saldo = {
      cota: COTA_MES,
      usados: state.usuario.anuncios.length,
      pago: true,
    };
    window.DEMO_ANUNCIOS = window.DEMO_ANUNCIOS.filter((d) => String(d.id) !== String(id));
    saveUser();
    renderPainel();
    const Api = window.DeuNegocioApi;
    if (Api?.isConfigured?.() && Api.getToken?.() && Api.deleteAnuncioRemoto) {
      void Api.deleteAnuncioRemoto(id).catch(() => {});
    }
    toast('Anúncio apagado — vaga liberada');
  }

  function syncDemoStatus(a) {
    const d = window.DEMO_ANUNCIOS.find((x) => x.id === a.id);
    if (d) {
      d.status = a.status;
      d.impulso = a.impulso;
    }
  }

  function abrirModalCota() {
    const total = getCotaTotal(state.usuario);
    $('#cota-atual-info').textContent =
      total === Infinity
        ? 'Cota atual: ilimitada neste mês'
        : `Cota atual: ${slotsUsados(state.usuario)}/${total} (base ${COTA_MES} + extras)`;
    $('#cota-erro').classList.add('hidden');
    $('#lista-cotas').innerHTML = COTA_PACOTES.map(
      (p) => `
      <button type="button" class="pacote-btn" data-cota="${p.id}">
        <strong>${p.label} — ${money(p.valor)}</strong>
        <span>${p.desc}</span>
      </button>`
    ).join('');
    $('#modal-cota').classList.remove('hidden');
  }

  async function comprarCota(pacoteId) {
    const pacote = COTA_PACOTES.find((p) => p.id === pacoteId);
    const erro = $('#cota-erro');
    if (!pacote) return;

    const atual = getCotaExtra(state.usuario);
    if (atual?.ilimitado) {
      erro.textContent = 'Você já tem cota ilimitada neste mês.';
      erro.classList.remove('hidden');
      return;
    }

    const productId = pacote.productId || `cota_${pacote.id}`;
    const paid = await pagarNaLoja({
      productId,
      valor: pacote.valor,
      label: pacote.label,
    });
    if (!paid.ok) return;

    let slots = (atual?.slots || 0) + (pacote.extra || 0);
    let ilimitado = pacote.extra === null;
    if (ilimitado) slots = 0;

    if (paid.server?.usuario && typeof paid.server.usuario.cota_extra_slots === 'number') {
      const serverSlots = paid.server.usuario.cota_extra_slots;
      state.usuario.cotaExtra = {
        mes: mesRef(),
        slots: serverSlots >= 9999 ? 0 : Math.max(0, serverSlots),
        ilimitado: serverSlots >= 9999,
        ultimoPacote: pacote.id,
        valorPago: (atual?.valorPago || 0) + pacote.valor,
      };
    } else {
      state.usuario.cotaExtra = {
        mes: mesRef(),
        slots: ilimitado ? 0 : slots,
        ilimitado,
        ultimoPacote: pacote.id,
        valorPago: (atual?.valorPago || 0) + pacote.valor,
      };
    }
    saveUser();
    $('#modal-cota').classList.add('hidden');
    renderPainel();
    toast(ilimitado ? 'Cota ilimitada liberada!' : `+${pacote.extra} anúncios liberados`);
  }

  function abrirModalImpulso(id) {
    const a = state.usuario.anuncios.find((x) => String(x.id) === String(id));
    if (!a) return;
    state.impulsoAnuncioId = a.id;
    $('#impulso-anuncio-nome').textContent = a.titulo;
    $('#impulso-restante').textContent = money(restanteImpulso(state.usuario));
    $('#impulso-erro').classList.add('hidden');

    const info = slotsImpulsoInfo(state.usuario);
    $('#impulso-status-pacote').textContent = info.ativo
      ? `Pacote ativo: ${info.texto}`
      : 'Sem pacote ativo';

    const jaAtivo = isBoosted(a);
    const podeUsarVaga =
      info.ativo &&
      !jaAtivo &&
      (info.ilimitado || info.usados < info.limite);

    const btnVaga = $('#btn-usar-vaga');
    const hint = $('#impulso-modo-hint');
    if (hint) {
      hint.classList.add('hidden');
      hint.textContent = '';
    }
    if (podeUsarVaga) {
      btnVaga.classList.remove('hidden');
      btnVaga.textContent = info.ilimitado
        ? 'Ativar destaque neste anúncio'
        : `Usar 1 vaga (${info.usados}/${info.limite})`;
    } else if (jaAtivo) {
      btnVaga.classList.add('hidden');
    } else {
      btnVaga.classList.add('hidden');
    }

    const packAtual = getPacoteImpulsoAtivo(state.usuario);
    $('#lista-pacotes').innerHTML = IMPULSO_PACOTES.map((p) => {
      const atual = packAtual && packAtual.pacoteId === p.id;
      return `
      <button type="button" class="pacote-btn" data-pacote="${p.id}">
        <strong>${p.label} — ${money(p.valor)}${atual ? ' · atual' : ''}</strong>
        <span>${p.desc}</span>
      </button>`;
    }).join('');

    $('#modal-impulso').classList.remove('hidden');
  }

  function ativarVagaNoAnuncio() {
    const a = state.usuario.anuncios.find((x) => String(x.id) === String(state.impulsoAnuncioId));
    const pack = getPacoteImpulsoAtivo(state.usuario);
    const erro = $('#impulso-erro');
    if (!a || !pack) {
      erro.textContent = 'Compre um pacote primeiro.';
      erro.classList.remove('hidden');
      return;
    }
    if (!Array.isArray(pack.anunciosIds)) pack.anunciosIds = [];
    if (pack.anunciosIds.includes(a.id)) {
      toast('Já está impulsionado');
      $('#modal-impulso').classList.add('hidden');
      return;
    }
    if (pack.limite !== null && pack.anunciosIds.length >= pack.limite) {
      erro.textContent = 'Vagas esgotadas. Compre um pacote maior.';
      erro.classList.remove('hidden');
      return;
    }

    pack.anunciosIds.push(a.id);
    a.impulso = { ativo: true, ate: pack.ate, pacoteId: pack.pacoteId };
    state.usuario.pacoteImpulso = pack;
    saveUser();
    syncDemoStatus(a);
    $('#modal-impulso').classList.add('hidden');
    renderPainel();
    toast('Anúncio impulsionado com 1 vaga do pacote');
  }

  async function comprarImpulso(pacoteId) {
    const pacote = IMPULSO_PACOTES.find((p) => p.id === pacoteId);
    const a = state.usuario.anuncios.find((x) => String(x.id) === String(state.impulsoAnuncioId));
    const erro = $('#impulso-erro');
    if (!pacote) return;

    const atual = getPacoteImpulsoAtivo(state.usuario);
    let aCobrar = pacote.valor;

    // Upgrade: paga só a diferença se já tem pacote no mês
    if (atual && atual.mes === mesRef()) {
      const pagoAntes = atual.valorPago || atual.valor || 0;
      aCobrar = Math.max(0, pacote.valor - pagoAntes);
      const limAtual = atual.limite === null ? Infinity : atual.limite;
      const limNovo = pacote.limite === null ? Infinity : pacote.limite;
      if (limNovo < limAtual) {
        erro.textContent = 'Só é possível ampliar o pacote (mais vagas), não reduzir.';
        erro.classList.remove('hidden');
        return;
      }
      if (aCobrar === 0 && limNovo === limAtual) {
        erro.textContent = 'Você já tem este pacote.';
        erro.classList.remove('hidden');
        return;
      }
    }

    const rest = restanteImpulso(state.usuario);
    if (aCobrar > rest) {
      erro.textContent = `Restam só ${money(rest)} neste mês (teto ${money(IMPULSO_TETO)}).`;
      erro.classList.remove('hidden');
      return;
    }

    const productId = pacote.productId || `impulso_${pacote.id}`;
    const paid = await pagarNaLoja({
      productId,
      valor: aCobrar,
      label: pacote.label,
    });
    if (!paid.ok) return;

    const ate = new Date();
    ate.setDate(ate.getDate() + IMPULSO_DIAS);

    const idsAntigos =
      atual && new Date(atual.ate) > new Date() ? [...(atual.anunciosIds || [])] : [];

    // Mantém anúncios já ativos, limitado ao novo teto
    let anunciosIds = idsAntigos;
    if (pacote.limite !== null) {
      anunciosIds = idsAntigos.slice(0, pacote.limite);
    }

    // Se clicou a partir de um anúncio, tenta incluir ele
    if (a && !anunciosIds.includes(a.id)) {
      if (pacote.limite === null || anunciosIds.length < pacote.limite) {
        anunciosIds.push(a.id);
      }
    }

    state.usuario.pacoteImpulso = {
      pacoteId: pacote.id,
      limite: pacote.limite,
      valor: pacote.valor,
      valorPago: (atual?.valorPago || 0) + aCobrar,
      mes: mesRef(),
      ate: (atual && new Date(atual.ate) > ate ? atual.ate : ate.toISOString()),
      anunciosIds,
      desde: new Date().toISOString(),
    };

    // Marca flags nos anúncios
    ensureAnunciosArray(state.usuario);
    state.usuario.anuncios.forEach((ad) => {
      if (anunciosIds.includes(ad.id) || pacote.limite === null) {
        if (pacote.limite === null || anunciosIds.includes(ad.id)) {
          ad.impulso = {
            ativo: pacote.limite === null ? true : anunciosIds.includes(ad.id),
            ate: state.usuario.pacoteImpulso.ate,
            pacoteId: pacote.id,
          };
          // Para "todos", marca todos ativos
          if (pacote.limite === null) {
            ad.impulso.ativo = true;
          }
        } else {
          ad.impulso = { ativo: false };
        }
      } else {
        ad.impulso = { ativo: false };
      }
    });

    if (pacote.limite === null) {
      state.usuario.pacoteImpulso.anunciosIds = state.usuario.anuncios.map((x) => x.id);
      state.usuario.anuncios.forEach((ad) => {
        ad.impulso = {
          ativo: true,
          ate: state.usuario.pacoteImpulso.ate,
          pacoteId: pacote.id,
        };
      });
    }

    gastoImpulsoMes(state.usuario);
    state.usuario.impulsoMes.total += aCobrar;
    saveUser();
    state.usuario.anuncios.forEach(syncDemoStatus);
    $('#modal-impulso').classList.add('hidden');
    renderPainel();
    toast(
      aCobrar > 0
        ? `Pacote ${pacote.label} ativado (${money(aCobrar)})`
        : `Pacote ${pacote.label} atualizado`
    );
  }

  function abrirModalGerarCodigo(anuncioId) {
    const a = (state.usuario?.anuncios || []).find((x) => String(x.id) === String(anuncioId));
    if (!a) {
      toast('Abra o código a partir de um anúncio');
      return;
    }
    state.codigoAnuncioId = a.id;
    const titulo = capitalizeNome(a.titulo) || a.negocioNome || 'Anúncio';
    const ref = $('#codigo-anuncio-ref');
    if (ref) ref.textContent = `Anúncio vinculado: ${titulo}`;
    const hid = $('#codigo-anuncio-id');
    if (hid) hid.value = String(a.id);
    $('#codigo-desconto').value = '';
    $('#codigo-cliente-nome').value = '';
    if ($('#codigo-regra')) $('#codigo-regra').value = '';
    $('#codigo-gerado-box').classList.add('hidden');
    $('#gerar-codigo-erro').classList.add('hidden');
    $('#modal-gerar-codigo').classList.remove('hidden');
  }

  function gerarCodigoAvaliacao() {
    const desconto = Number($('#codigo-desconto').value);
    const clienteNome = ($('#codigo-cliente-nome').value || '').trim();
    const regra = ($('#codigo-regra')?.value || '').trim();
    const anuncioId = String($('#codigo-anuncio-id')?.value || state.codigoAnuncioId || '').trim();
    const erro = $('#gerar-codigo-erro');
    const anuncio = (state.usuario?.anuncios || []).find((x) => String(x.id) === anuncioId);

    if (!anuncio) {
      erro.textContent = 'Vincule o código a um anúncio (use Gerar código no card).';
      erro.classList.remove('hidden');
      return;
    }
    if (!clienteNome || clienteNome.length < 2) {
      erro.textContent = 'Informe o nome do cliente.';
      erro.classList.remove('hidden');
      return;
    }
    if (!desconto || desconto <= 0) {
      erro.textContent = 'Informe o valor do desconto em R$.';
      erro.classList.remove('hidden');
      return;
    }
    if (!regra || regra.length < 8) {
      erro.textContent = 'Descreva a condição (ex.: compra acima de R$ 50).';
      erro.classList.remove('hidden');
      return;
    }
    erro.classList.add('hidden');

    const codigo = `DN-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const neg = state.usuario.negocio || {};
    const anuncioTitulo = capitalizeNome(anuncio.titulo) || anuncio.negocioNome || 'Anúncio';
    const item = {
      codigo,
      desconto,
      regra,
      clienteNome,
      anuncioId: String(anuncio.id),
      anuncioTitulo,
      anuncianteEmail: state.usuario.email,
      anuncianteNome: neg.nome || state.usuario.nome,
      whatsapp: neg.whatsapp || '',
      status: 'aguardando_cliente', // aguardando_cliente | pendente_avaliacao | ativo | usado
      criadoEm: new Date().toISOString(),
    };

    const globais = loadCodigosGlobais();
    globais.unshift(item);
    saveCodigosGlobais(globais);

    if (!Array.isArray(state.usuario.codigosGerados)) state.usuario.codigosGerados = [];
    state.usuario.codigosGerados.unshift(item);
    saveUser();

    $('#codigo-gerado-valor').textContent = codigo;
    $('#codigo-gerado-box').classList.remove('hidden');
    renderCodigosAnunciante();
    toast('Código gerado — passe só para o cliente');
  }

  function labelStatusCodigo(status) {
    const s = String(status || '');
    if (s === 'aguardando_cliente') return 'Aguardando o cliente digitar no app';
    if (s === 'pendente_avaliacao') return 'Aguardando avaliação do cliente';
    if (s === 'ativo') return 'Liberado — pronto para resgatar na próxima compra';
    if (s === 'usado') return 'Resgatado pelo cliente';
    return s || '—';
  }

  function aplicarPatchCodigo(codigo, patch) {
    const globais = loadCodigosGlobais();
    const g = globais.find((c) => c.codigo === codigo);
    if (g) {
      Object.assign(g, patch);
      saveCodigosGlobais(globais);
    }

    const emailAdv = normalizeEmail(g?.anuncianteEmail || '');
    const accounts = loadAccounts();
    Object.keys(accounts).forEach((email) => {
      const u = loadUserByEmail(email);
      if (!u) return;
      let changed = false;

      if (Array.isArray(u.codigosGerados)) {
        const mine = u.codigosGerados.find((c) => c.codigo === codigo);
        if (mine) {
          Object.assign(mine, patch);
          changed = true;
        }
      }
      if (Array.isArray(u.codigos)) {
        const c = u.codigos.find((x) => x.codigo === codigo);
        if (c) {
          Object.assign(c, patch);
          changed = true;
        }
      }

      // Aviso no menu do anunciante
      if (emailAdv && normalizeEmail(email) === emailAdv && patch.status === 'usado') {
        if (!Array.isArray(u.avisosResgate)) u.avisosResgate = [];
        u.avisosResgate.unshift({
          id: `${codigo}-${patch.usadoEm || Date.now()}`,
          codigo,
          nome: patch.resgatadoPorNome || 'Cliente',
          email: patch.resgatadoPorEmail || '',
          desconto: g?.desconto,
          regra: g?.regra || '',
          anuncioTitulo: g?.anuncioTitulo || '',
          em: patch.usadoEm || new Date().toISOString(),
          lido: false,
        });
        u.avisosResgate = u.avisosResgate.slice(0, 40);
        changed = true;
      }

      if (changed) {
        localStorage.setItem(userDataKey(email), JSON.stringify(u));
        if (normalizeEmail(state.usuario?.email) === normalizeEmail(email)) {
          state.usuario = u;
        }
      }
    });

    if (state.usuario?.codigosGerados) {
      const mine = state.usuario.codigosGerados.find((c) => c.codigo === codigo);
      if (mine) Object.assign(mine, patch);
    }
    if (state.usuario?.codigos) {
      const c = state.usuario.codigos.find((x) => x.codigo === codigo);
      if (c) Object.assign(c, patch);
    }
    if (state.usuario) saveUser();
  }

  /** Cliente resgata sozinho — app confirma e avisa o anunciante */
  function resgatarCodigoCliente(codigo) {
    if (!state.usuario || isGuest(state.usuario)) {
      toast('Entre na conta para resgatar a promoção');
      return;
    }
    const globais = loadCodigosGlobais();
    const item = globais.find((c) => c.codigo === codigo);
    if (!item) {
      toast('Código não encontrado');
      return;
    }
    if (item.status === 'usado') {
      toast('Este código já foi resgatado');
      return;
    }
    if (item.status !== 'ativo') {
      toast('Avalie o anúncio primeiro para liberar o resgate');
      return;
    }
    if (
      !confirm(
        `Resgatar promoção ${item.codigo} agora?\n${money(item.desconto)} · ${item.regra || 'Desconto'}\n\nUse só na hora da compra. O anunciante será avisado no app.`
      )
    ) {
      return;
    }

    const agora = new Date().toISOString();
    aplicarPatchCodigo(codigo, {
      status: 'usado',
      usadoEm: agora,
      resgatadoPorNome: state.usuario.nome || 'Cliente',
      resgatadoPorEmail: normalizeEmail(state.usuario.email),
      resgatadoPorConta: true,
    });

    renderCodigosCliente();
    toast('Promoção resgatada! Mostre ao anunciante — ele já foi avisado no app.');
  }

  function renderAvisosResgateAnunciante() {
    const box = $('#lista-avisos-resgate');
    if (!box) return;
    const avisos = state.usuario?.avisosResgate || [];
    if (!avisos.length) {
      box.innerHTML = '';
      box.classList.add('hidden');
      return;
    }
    box.classList.remove('hidden');
    const naoLidos = avisos.filter((a) => !a.lido).length;
    box.innerHTML = `
      <div class="glass-note" style="margin-bottom:0.75rem;padding:0.85rem 1rem;border-radius:14px;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.28)">
        <p class="font-semibold text-sm" style="margin:0 0 0.5rem">
          Resgates de promoção ${naoLidos ? `(${naoLidos} novo${naoLidos > 1 ? 's' : ''})` : ''}
        </p>
        ${avisos
          .slice(0, 8)
          .map((a) => {
            const quando = a.em ? new Date(a.em).toLocaleString('pt-BR') : '';
            return `<p class="text-sm text-ink-700" style="margin:0.35rem 0;line-height:1.4">
              <strong>${escapeHtml(a.nome || 'Cliente')}</strong> resgatou <strong>${escapeHtml(a.codigo)}</strong>
              ${a.desconto != null ? ` · ${money(a.desconto)}` : ''}
              ${a.anuncioTitulo ? ` · ${escapeHtml(a.anuncioTitulo)}` : ''}
              <span class="text-ink-500"> · ${escapeHtml(quando)}</span>
            </p>`;
          })
          .join('')}
        <button type="button" id="btn-marcar-avisos-lidos" class="btn btn-ghost btn-sm mt-2">Marcar como lidos</button>
      </div>`;
  }

  function renderCodigosAnunciante() {
    const list = $('#lista-codigos-anunciante');
    if (!list) return;

    // Sincroniza status/resgates vindos do armazenamento global (mesmo aparelho)
    const globais = loadCodigosGlobais();
    const emailAdv = normalizeEmail(state.usuario?.email);
    if (Array.isArray(state.usuario?.codigosGerados)) {
      let mudou = false;
      state.usuario.codigosGerados.forEach((c) => {
        const g = globais.find((x) => x.codigo === c.codigo);
        if (!g) return;
        if (
          g.status !== c.status ||
          g.resgatadoPorNome !== c.resgatadoPorNome ||
          g.usadoEm !== c.usadoEm
        ) {
          Object.assign(c, {
            status: g.status,
            usadoEm: g.usadoEm,
            resgatadoPorNome: g.resgatadoPorNome,
            resgatadoPorEmail: g.resgatadoPorEmail,
          });
          mudou = true;
          if (g.status === 'usado' && g.resgatadoPorNome) {
            if (!Array.isArray(state.usuario.avisosResgate)) state.usuario.avisosResgate = [];
            const id = `${g.codigo}-${g.usadoEm || ''}`;
            if (!state.usuario.avisosResgate.some((a) => a.id === id)) {
              state.usuario.avisosResgate.unshift({
                id,
                codigo: g.codigo,
                nome: g.resgatadoPorNome,
                email: g.resgatadoPorEmail || '',
                desconto: g.desconto,
                regra: g.regra || '',
                anuncioTitulo: g.anuncioTitulo || '',
                em: g.usadoEm || new Date().toISOString(),
                lido: false,
              });
            }
          }
        }
      });
      // Importa códigos gerados noutro perfil no mesmo e-mail via globais
      globais.forEach((g) => {
        if (normalizeEmail(g.anuncianteEmail) !== emailAdv) return;
        if (!state.usuario.codigosGerados.some((c) => c.codigo === g.codigo)) {
          state.usuario.codigosGerados.unshift({ ...g });
          mudou = true;
        }
      });
      if (mudou) saveUser();
    }

    renderAvisosResgateAnunciante();
    const items = state.usuario?.codigosGerados || [];
    if (!items.length) {
      list.innerHTML = '<p class="hint">Nenhum código ainda.</p>';
      return;
    }
    list.innerHTML = items
      .slice(0, 15)
      .map((c) => {
        const resgate =
          c.status === 'usado'
            ? `<div class="ad-meta" style="color:#047857;font-weight:600">
                Resgatado por ${escapeHtml(c.resgatadoPorNome || c.clienteNome || 'cliente')}
                ${c.resgatadoPorEmail ? ` (${escapeHtml(c.resgatadoPorEmail)})` : ''}
                ${c.usadoEm ? ` · ${escapeHtml(new Date(c.usadoEm).toLocaleString('pt-BR'))}` : ''}
              </div>`
            : '';
        return `
      <div class="ad-card" style="padding:0.75rem">
        <strong>${escapeHtml(c.codigo)}</strong>
        <div class="ad-meta">${escapeHtml(c.anuncioTitulo || 'Anúncio')} · ${money(c.desconto)} off · gerado para ${escapeHtml(c.clienteNome || '—')}</div>
        <div class="ad-meta">${escapeHtml(c.regra || '')}</div>
        <div class="ad-meta">${escapeHtml(labelStatusCodigo(c.status))}</div>
        ${resgate}
      </div>`;
      })
      .join('');
  }

  function textoAvaliacaoPendente(item) {
    const ad = item.anuncioTitulo ? `Anúncio: ${item.anuncioTitulo}` : '';
    const regra = item.regra || `${money(item.desconto)} de desconto`;
    return `${item.anuncianteNome}${ad ? ` · ${ad}` : ''} — ${regra} (libera após avaliar)`;
  }

  function validarCodigoCliente() {
    const raw = ($('#input-codigo-validar').value || '').trim().toUpperCase();
    const erro = $('#codigo-erro');
    if (!raw) {
      erro.textContent = 'Digite o código.';
      erro.classList.remove('hidden');
      return;
    }
    const globais = loadCodigosGlobais();
    const item = globais.find((c) => c.codigo === raw);
    if (!item) {
      erro.textContent = 'Código não encontrado. Confira com o anunciante.';
      erro.classList.remove('hidden');
      return;
    }
    if (!item.anuncioId) {
      erro.textContent = 'Este código não está ligado a um anúncio. Peça um código novo ao anunciante.';
      erro.classList.remove('hidden');
      return;
    }
    if (item.status === 'usado') {
      erro.textContent = 'Este código já foi utilizado.';
      erro.classList.remove('hidden');
      return;
    }
    if (item.status === 'ativo') {
      erro.textContent = 'Código já avaliado. Veja em Seus códigos.';
      erro.classList.remove('hidden');
      return;
    }

    ensureClienteData(state.usuario);
    item.status = 'pendente_avaliacao';
    item.clienteEmail = state.usuario.email;
    saveCodigosGlobais(globais);

    state.usuario.codigos = state.usuario.codigos.filter((c) => c.codigo !== item.codigo);
    state.usuario.codigos.unshift({ ...item });
    saveUser();

    state.codigoPendente = item.codigo;
    state.notaAvaliacao = 0;
    $('#avaliar-negocio').textContent = textoAvaliacaoPendente(item);
    const ref = $('#avaliar-anuncio-ref');
    if (ref) {
      ref.textContent = item.anuncioTitulo
        ? `Você vai avaliar: ${item.anuncioTitulo}`
        : '';
    }
    $('#avaliar-texto').value = '';
    $('#avaliar-erro').classList.add('hidden');
    $$('#stars button').forEach((b) => b.classList.remove('on'));
    erro.classList.add('hidden');
    showScreen('avaliar');
  }

  function anexarAvaliacaoNoAnuncio(item, avaliacao) {
    if (!item?.anuncioId || !avaliacao) return;
    const emailAdv = normalizeEmail(item.anuncianteEmail || '');
    if (emailAdv) {
      const profile = loadUserByEmail(emailAdv);
      if (profile?.anuncios) {
        const ad = profile.anuncios.find((x) => String(x.id) === String(item.anuncioId));
        if (ad) {
          if (!Array.isArray(ad.avaliacoes)) ad.avaliacoes = [];
          ad.avaliacoes.unshift({
            ...avaliacao,
            codigo: item.codigo,
            clienteNome: item.clienteNome || null,
            clienteEmail: item.clienteEmail || state.usuario?.email || null,
          });
          try {
            localStorage.setItem(userDataKey(emailAdv), JSON.stringify(profile));
          } catch (_) {}
        }
      }
    }
    const demo = (window.DEMO_ANUNCIOS || []).find((d) => String(d.id) === String(item.anuncioId));
    if (demo) {
      if (!Array.isArray(demo.avaliacoes)) demo.avaliacoes = [];
      demo.avaliacoes.unshift({ ...avaliacao, codigo: item.codigo });
    }
  }

  function enviarAvaliacao() {
    const texto = $('#avaliar-texto').value.trim();
    const erro = $('#avaliar-erro');
    if (!state.notaAvaliacao) {
      erro.textContent = 'Escolha uma nota de 1 a 5.';
      erro.classList.remove('hidden');
      return;
    }
    if (texto.length < 10) {
      erro.textContent = 'Escreva sua opinião (mín. 10 caracteres).';
      erro.classList.remove('hidden');
      return;
    }

    const avaliacao = {
      nota: state.notaAvaliacao,
      texto,
      em: new Date().toISOString(),
    };

    const globais = loadCodigosGlobais();
    const g = globais.find((c) => c.codigo === state.codigoPendente);
    if (g) {
      if (!g.anuncioId) {
        erro.textContent = 'Código sem anúncio vinculado.';
        erro.classList.remove('hidden');
        return;
      }
      g.status = 'ativo';
      g.avaliacao = avaliacao;
      saveCodigosGlobais(globais);
      anexarAvaliacaoNoAnuncio(g, avaliacao);
    }

    ensureClienteData(state.usuario);
    const c = state.usuario.codigos.find((x) => x.codigo === state.codigoPendente);
    if (c) {
      c.status = 'ativo';
      c.avaliacao = avaliacao;
    }
    saveUser();
    toast('Avaliação enviada! Desconto liberado para a próxima compra.');
    state.codigoPendente = null;
    goClientScreen('codigos');
  }

  function localLinha(i) {
    const cidadeUf = [i.cidade, i.estado].filter(Boolean).join('/');
    if (i.endereco) return `${cidadeUf} · ${i.endereco}`;
    return cidadeUf || 'Local não informado';
  }

  function mapsDoItem(i) {
    if (i.mapsUrl) return i.mapsUrl;
    if (i.endereco || i.cidade) {
      return mapsUrlDeTexto(montarQueryLocal(i.endereco, i.cidade, i.estado));
    }
    return null;
  }

  function enriquecerLocalDoDemo(i) {
    if (i.endereco && i.mapsUrl && i.instagram) return i;
    const demo = (window.DEMO_ANUNCIOS || []).find((d) => String(d.id) === String(i.id));
    if (!demo) return i;
    return {
      ...i,
      endereco: i.endereco || demo.endereco || null,
      mapsUrl: i.mapsUrl || demo.mapsUrl || null,
      cidade: i.cidade || demo.cidade,
      estado: i.estado || demo.estado,
      instagram: i.instagram || demo.instagram || null,
      tiktok: i.tiktok || demo.tiktok || null,
      shopee: i.shopee || demo.shopee || null,
      mercadoLivre: i.mercadoLivre || demo.mercadoLivre || null,
      whatsapp: i.whatsapp || demo.whatsapp || null,
    };
  }

  function addFavoritoFromInteresse(a) {
    ensureClienteData(state.usuario);
    if (isFavorito(a.id)) {
      toast('Já está nos favoritos');
      return;
    }
    state.usuario.favoritos.unshift({
      ...snapshotAnuncio(a),
      em: new Date().toISOString(),
    });
    saveUser();
    toast('Salvo nos favoritos');
    renderInteresses();
  }

  function renderInteresses() {
    ensureClienteData(state.usuario);
    const list = $('#lista-interesses');
    const items = state.usuario.interesses || [];
    if (!items.length) {
      list.innerHTML =
        '<p class="fav-hint">Nenhum interesse ainda. Dê Me Interessei no Explorar.</p>';
      return;
    }
    list.innerHTML = items
      .map((raw) => {
        const i = enriquecerLocalDoDemo(raw);
        const dias = Math.max(
          0,
          Math.ceil((new Date(i.expiraEm) - Date.now()) / 86400000)
        );
        const urgente = dias < 2;
        const temMaps = !!mapsDoItem(i);
        const jaFav = isFavorito(i.id);
        const img = i.imagem
          ? `<img class="fav-thumb" src="${i.imagem}" alt="" />`
          : `<div class="fav-thumb fav-thumb-empty" aria-hidden="true"></div>`;
        return `
        <article class="fav-card int-card">
          <div class="fav-card-main">
            ${img}
            <div class="fav-info">
              <strong>${escapeHtml(i.titulo || i.negocioNome || 'Anúncio')}</strong>
              <div class="fav-meta">${escapeHtml(localLinha(i))}</div>
              <span class="int-expira ${urgente ? 'is-urgent' : ''}">
                <span aria-hidden="true">⏳</span> Expira em ${dias}d
              </span>
              <button type="button" data-int-fav="${i.id}" class="fav-btn int-btn-fav" ${jaFav ? 'disabled' : ''}>
                ★ Favoritar
              </button>
            </div>
          </div>
          <div class="fav-card-actions">
            <button type="button" data-int-wa="${i.id}" class="fav-btn fav-btn-wa">WhatsApp</button>
            ${
              temMaps
                ? `<button type="button" data-int-maps="${i.id}" class="fav-btn fav-btn-maps">Maps</button>`
                : ''
            }
          </div>
          ${linkButtonsHtml(i, 'int')}
        </article>`;
      })
      .join('');
  }

  function renderFavoritos() {
    ensureClienteData(state.usuario);
    const list = $('#lista-favoritos');
    const items = state.usuario.favoritos || [];
    if (!items.length) {
      list.innerHTML =
        '<p class="fav-hint">Nenhum favorito. Toque em ★ no Explorar para salvar.</p>';
      return;
    }
    list.innerHTML = items
      .map((i) => {
        const temMaps = !!mapsDoItem(i);
        const img = i.imagem
          ? `<img class="fav-thumb" src="${i.imagem}" alt="" />`
          : `<div class="fav-thumb fav-thumb-empty" aria-hidden="true"></div>`;
        return `
      <article class="fav-card">
        <div class="fav-card-main">
          ${img}
          <div class="fav-info">
            <strong>${escapeHtml(i.titulo || i.negocioNome || 'Anúncio')}</strong>
            <div class="fav-meta">${escapeHtml(localLinha(i))}</div>
            <button type="button" data-rem-fav="${i.id}" class="fav-btn fav-btn-remove">
              <span aria-hidden="true">🗑️</span> Tirar dos favoritos
            </button>
          </div>
        </div>
        <div class="fav-card-actions">
          <button type="button" data-fav-wa="${i.id}" class="fav-btn fav-btn-wa">WhatsApp</button>
          ${
            temMaps
              ? `<button type="button" data-fav-maps="${i.id}" class="fav-btn fav-btn-maps">Maps</button>`
              : ''
          }
        </div>
        ${linkButtonsHtml(i, 'fav')}
      </article>`;
      })
      .join('');
  }

  function renderCodigosCliente() {
    ensureClienteData(state.usuario);
    const list = $('#lista-codigos-cliente');
    const items = state.usuario.codigos || [];
    if (!items.length) {
      list.innerHTML = '<p class="hint">Nenhum código ainda.</p>';
      return;
    }
    list.innerHTML = items
      .map((c) => {
        let extra = '';
        if (c.status === 'pendente_avaliacao') {
          extra = `<button type="button" class="btn btn-primary btn-sm" data-avaliar="${escapeHtml(c.codigo)}">Avaliar anúncio agora</button>`;
        } else if (c.status === 'ativo') {
          extra = `<p class="hint" style="margin:0.4rem 0 0">Promoção liberada: <strong>${money(c.desconto)}</strong>. ${escapeHtml(c.regra || '')} Toque em resgatar <strong>só na hora da compra</strong> — o anunciante é avisado automaticamente.</p>
            <button type="button" class="btn btn-primary btn-sm mt-2" data-usar-codigo="${escapeHtml(c.codigo)}">Resgatar promoção agora</button>`;
        } else if (c.status === 'usado') {
          extra = `<p class="hint" style="margin:0.4rem 0 0">Você resgatou esta promoção${c.usadoEm ? ` em ${escapeHtml(new Date(c.usadoEm).toLocaleString('pt-BR'))}` : ''}. O anunciante já foi informado.</p>`;
        } else if (c.status === 'aguardando_cliente') {
          extra = `<p class="hint" style="margin:0.4rem 0 0">${escapeHtml(labelStatusCodigo(c.status))}</p>`;
        }
        return `
        <div class="ad-card" style="padding:0.75rem">
          <strong>${escapeHtml(c.codigo)}</strong>
          <div class="ad-meta">${escapeHtml(c.anuncianteNome)} · ${escapeHtml(c.anuncioTitulo || 'Anúncio')} · ${escapeHtml(labelStatusCodigo(c.status))}</div>
          ${c.regra ? `<div class="ad-meta">${escapeHtml(c.regra)}</div>` : ''}
          ${extra}
        </div>`;
      })
      .join('');
  }

  function simularMetricas(id) {
    const a = state.usuario.anuncios.find((x) => String(x.id) === String(id));
    if (!a) return;
    a.stats = ensureStats(a.stats);
    a.stats.views += randDemo(5, 20);
    a.stats.interesses += randDemo(0, 4);
    a.stats.rejeicoes += randDemo(1, 5);
    a.stats.contatos = Math.min(a.stats.interesses, a.stats.contatos + randDemo(0, 2));
    a.stats.clicksInstagram += randDemo(0, 3);
    a.stats.clicksTiktok += randDemo(0, 2);
    a.stats.clicksShopee += randDemo(0, 2);
    a.stats.clicksMercadoLivre += randDemo(0, 2);
    a.stats.clicksWhatsapp += randDemo(1, 4);
    a.stats.clicksMaps += randDemo(0, 3);
    saveUser();
    renderPainel();
    renderEstatisticas();
    toast('Métricas atualizadas (preview)');
  }

  /* ---------- Feed ---------- */
  function labelRegiao(id) {
    return (window.REGIOES || []).find((r) => r.id === id)?.label || id || '';
  }

  function money(v) {
    return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function popularFiltrosFeed() {
    $('#filtro-estado').innerHTML =
      '<option value="">Estado</option>' +
      ESTADOS.map((e) => `<option value="${e}">${e}</option>`).join('');
    syncCidadesFeed();

    $('#filtro-categoria').innerHTML =
      '<option value="">Tipo de anúncio</option>' +
      TIPOS_NEGOCIO.map((c) => `<option value="${c.id}">${c.label}</option>`).join('');
    syncFiltroSubtipo();
  }

  function syncEstadosFeed() {
    // Mantido por compat — estados já listados todos
    syncCidadesFeed();
  }

  function syncCidadesFeed() {
    const uf = $('#filtro-estado').value;
    const sel = $('#filtro-cidade');
    const mapa = window.CIDADES_POR_UF || {};
    const cidades = mapa[uf] || [];
    if (!uf) {
      sel.disabled = true;
      sel.innerHTML = '<option value="">Cidade</option>';
      return;
    }
    sel.disabled = false;
    sel.innerHTML =
      '<option value="">Todas</option>' +
      cidades.map((c) => `<option value="${c}">${c}</option>`).join('');
  }

  function syncFiltroSubtipo() {
    const cat = $('#filtro-categoria').value;
    const sel = $('#filtro-subtipo');
    const lista = SUBTIPOS[cat] || [];
    if (!cat || !lista.length) {
      sel.disabled = true;
      sel.innerHTML = '<option value="">Subtipo</option>';
      return;
    }
    sel.disabled = false;
    sel.innerHTML =
      '<option value="">Todos</option>' +
      lista.map((s) => `<option value="${s}">${s}</option>`).join('');
  }

  function filtrosAtivos() {
    return !!(
      $('#filtro-estado')?.value ||
      $('#filtro-cidade')?.value ||
      $('#filtro-categoria')?.value ||
      $('#filtro-subtipo')?.value
    );
  }

  function syncFiltroDot() {
    const dot = $('#filtro-dot');
    if (!dot) return;
    dot.classList.toggle('hidden', !filtrosAtivos());
  }

  function limparFiltrosFeed() {
    $('#filtro-estado').value = '';
    syncCidadesFeed();
    $('#filtro-categoria').value = '';
    syncFiltroSubtipo();
    filtrar();
  }

  function abrirModalDenuncia() {
    const a = fila[idx];
    if (!a) return;
    $('#denuncia-anuncio-nome').textContent = a.negocioNome || a.titulo || 'Anúncio';
    $('#denuncia-motivo').value = '';
    $('#denuncia-detalhe').value = '';
    $('#denuncia-erro')?.classList.add('hidden');
    $('#modal-denuncia')?.classList.remove('hidden');
  }

  async function enviarDenuncia() {
    const a = fila[idx];
    const erro = $('#denuncia-erro');
    if (!a) {
      if (erro) {
        erro.textContent = 'Não foi possível enviar.';
        erro.classList.remove('hidden');
      }
      return;
    }
    const motivo = $('#denuncia-motivo')?.value || '';
    if (!motivo) {
      erro.textContent = 'Selecione o motivo da denúncia.';
      erro.classList.remove('hidden');
      return;
    }
    const payload = {
      anuncioId: a.id,
      anuncioTitulo: a.titulo || a.negocioNome || '',
      anuncianteEmail: a.anuncianteEmail || a.email || '',
      anuncianteNome: a.negocioNome || a.titulo || '',
      motivo,
      detalhe: ($('#denuncia-detalhe')?.value || '').trim(),
    };
    try {
      const Api = window.DeuNegocioApi;
      if (Api?.isConfigured?.() && Api.getToken() && Api.sendDenuncia) {
        await Api.sendDenuncia(payload);
      } else if (Mod?.addDenuncia) {
        Mod.addDenuncia({
          ...payload,
          reporterEmail: state.usuario?.email || '',
        });
      } else {
        throw new Error('Não foi possível enviar.');
      }
      $('#modal-denuncia')?.classList.add('hidden');
      toast('Denúncia enviada à moderação');
    } catch (err) {
      if (erro) {
        erro.textContent = err?.message || 'Falha ao enviar denúncia';
        erro.classList.remove('hidden');
      }
    }
  }

  async function syncFeedFromApi() {
    const Api = window.DeuNegocioApi;
    if (!Api?.isConfigured?.() || !Api.fetchAnuncios) return;
    try {
      const list = await Api.fetchAnuncios();
      const local = Array.isArray(window.DEMO_ANUNCIOS) ? window.DEMO_ANUNCIOS : [];
      const byId = new Map(local.map((a) => [String(a.id), a]));
      const serverIds = new Set();
      const merged = [];
      for (const a of list) {
        if (a == null || a.id == null) continue;
        const id = String(a.id);
        serverIds.add(id);
        merged.push({ ...(byId.get(id) || {}), ...a });
      }
      for (const a of local) {
        if (!serverIds.has(String(a.id))) merged.push(a);
      }
      window.DEMO_ANUNCIOS = merged;
    } catch (_) {
      /* offline / backend desligado — mantém lista local */
    }
  }

  async function sincronizarAnuncioServidor(anuncio) {
    const Api = window.DeuNegocioApi;
    if (!Api?.isConfigured?.()) {
      toast('Anúncio só neste aparelho. Ligue o backend no PC para sincronizar.');
      return false;
    }
    if (!Api.getToken?.()) {
      toast('Entre na conta (API) para o anúncio aparecer no PC e em outros celulares.');
      return false;
    }
    try {
      await Api.publishAnuncio(anuncio);
      return true;
    } catch (err) {
      toast(
        Api.traduzErroRede?.(err) ||
          err?.message ||
          'Não foi possível sincronizar o anúncio com o servidor'
      );
      return false;
    }
  }

  function filtrar() {
    const estado = $('#filtro-estado').value;
    const cidade = ($('#filtro-cidade').value || '').trim().toLowerCase();
    const categoria = $('#filtro-categoria').value;
    const subtipo = ($('#filtro-subtipo').value || '').trim().toLowerCase();

    syncImpulsosParaDemo();

    const apply = () => {
      const filtrados = (window.DEMO_ANUNCIOS || []).filter((a) => {
        if (a.status === 'pausado') return false;
        if (isAnuncioBloqueadoMod(a)) return false;
        if (estado && a.estado !== estado) return false;
        if (cidade && !(a.cidade || '').toLowerCase().includes(cidade)) return false;
        if (categoria && a.categoriaId !== categoria) return false;
        if (subtipo && (a.subtipo || '').toLowerCase() !== subtipo) return false;
        return true;
      });

      fila = ordenarFila(filtrados);
      idx = 0;
      syncFiltroDot();
      renderCard();
    };

    apply();
    void (async () => {
      await syncFeedFromApi();
      await syncAnunciosBloqueados();
      apply();
    })();
  }

  function syncImpulsosParaDemo() {
    const ads = state.usuario?.anuncios || [];
    ads.forEach((a) => {
      const d = window.DEMO_ANUNCIOS.find((x) => x.id === a.id);
      if (d) {
        d.impulso = a.impulso;
        d.status = a.status;
      }
    });
  }

  function renderCard() {
    const a = fila[idx];
    const card = $('#card');
    const vazio = $('#vazio');
    if (!a) {
      card.classList.add('hidden');
      vazio.classList.remove('hidden');
      $('#btn-nao').disabled = true;
      $('#btn-sim').disabled = true;
      $('#btn-fav').disabled = true;
      if ($('#btn-denunciar')) $('#btn-denunciar').disabled = true;
      if ($('#btn-share')) $('#btn-share').disabled = true;
      syncBtnFavorito(null);
      return;
    }
    card.classList.remove('hidden', 'fly-left', 'fly-right', 'dragging', 'lean-left', 'lean-right');
    card.style.transform = '';
    card.style.opacity = '';
    vazio.classList.add('hidden');
    $('#btn-nao').disabled = false;
    $('#btn-sim').disabled = false;
    $('#btn-fav').disabled = false;
    if ($('#btn-denunciar')) $('#btn-denunciar').disabled = false;
    if ($('#btn-share')) $('#btn-share').disabled = false;
    syncBtnFavorito(a);

    bumpViewIfMine(a);

    const boost = $('#card-boost');
    if (isBoosted(a)) boost.classList.remove('hidden');
    else boost.classList.add('hidden');

    const img = $('#card-img');
    const fallback = $('#card-fallback');
    if (a.imagem) {
      img.src = a.imagem;
      img.classList.remove('hidden');
      if (fallback) fallback.classList.add('hidden');
    } else {
      img.removeAttribute('src');
      img.classList.add('hidden');
      if (fallback) fallback.classList.remove('hidden');
    }

    $('#card-cat').textContent = badgeCategoria(a);
    $('#card-titulo').textContent = a.negocioNome || a.titulo || '';
    let desc = a.descricao || '';
    if (a.categoriaId === 'empresas' && (a.cargo || a.beneficios)) {
      desc =
        (a.cargo ? `Cargo: ${a.cargo}. ` : '') +
        (a.beneficios ? `Benefícios: ${a.beneficios}. ` : '') +
        desc;
    }
    if (a.categoriaId === 'eventos' && (a.dataEvento || a.localEvento)) {
      desc =
        (a.dataEvento ? `Data: ${a.dataEvento}. ` : '') +
        (a.localEvento ? `Local: ${a.localEvento}. ` : '') +
        desc;
    }
    $('#card-desc').textContent = desc;
    const distEl = $('#card-dist');
    if (distEl) distEl.textContent = distanciaLabel(a);
    $('#card-local').textContent = a.endereco
      ? `${a.cidade}/${a.estado} · ${a.endereco}`
      : `${a.cidade || ''} / ${a.estado || ''}`.replace(/^\s*\/\s*$/, 'Local não informado');
    $('#card-preco').textContent =
      a.sobConsulta || a.preco_ref == null
        ? 'Sob consulta'
        : money(a.preco_ref);
  }

  function badgeCategoria(a) {
    const icones = {
      restaurante: '🍽️',
      loja: '🛍️',
      autonomo: '⚡',
      servico: '🛠️',
      usado: '♻️',
      eventos: '🎉',
      empresas: '💼',
      outro: '✨',
    };
    const ico = icones[a.categoriaId] || '✨';
    const label = a.subtipo || a.categoria || 'Anúncio';
    return `${ico} ${label}`;
  }

  function distanciaLabel(a) {
    const km = distanciaKmAnuncio(a);
    if (km != null) {
      if (km < 1) return `📍 a ${(km * 1000).toFixed(0)} m de você`;
      return `📍 a ${km.toFixed(1)} km de você`;
    }
    if (state.clienteGeo?.status === 'ok') return '📍 região próxima';
    if (a.cidade && a.estado) return `📍 ${a.cidade}/${a.estado}`;
    return '';
  }

  function bumpViewIfMine(a) {
    if (!state.usuario?.anuncios) return;
    const mine = state.usuario.anuncios.find((x) => x.id === a.id);
    if (!mine) return;
    if (mine._viewedSession) return;
    mine._viewedSession = true;
    mine.stats = mine.stats || ensureStats({});
    mine.stats = ensureStats(mine.stats);
    mine.stats.views += 1;
    saveUser();
  }

  function snapshotAnuncio(a) {
    return {
      id: a.id,
      titulo: a.titulo,
      descricao: a.descricao,
      imagem: a.imagem,
      categoria: a.categoria,
      categoriaId: a.categoriaId,
      subtipo: a.subtipo || null,
      estado: a.estado,
      cidade: a.cidade,
      endereco: a.endereco || null,
      whatsapp: a.whatsapp,
      mapsUrl: a.mapsUrl || null,
      negocioNome: a.negocioNome || a.titulo,
      preco_ref: a.preco_ref ?? null,
      sobConsulta: !!a.sobConsulta,
      instagram: a.instagram || null,
      tiktok: a.tiktok || null,
      shopee: a.shopee || null,
      mercadoLivre: a.mercadoLivre || null,
      lat: a.lat ?? null,
      lng: a.lng ?? null,
    };
  }

  function categoriaAnuncioId(a) {
    return String(a?.categoriaId || a?.tipoId || a?.categoria || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function isAnuncioVaga(a) {
    const id = categoriaAnuncioId(a);
    const texto = `${a?.titulo || ''} ${a?.subtipo || ''} ${a?.categoria || ''}`.toLowerCase();
    return (
      id === 'empresas' ||
      id.includes('vaga') ||
      id.includes('emprego') ||
      /\bvaga\b|\bemprego\b|\bcontrat/.test(texto)
    );
  }

  function saudacaoWhatsAppPorTipo(a) {
    const id = categoriaAnuncioId(a);
    if (isAnuncioVaga(a)) {
      return 'Olá! Vim pelo app Deu Negócio e me interessei na vaga. Gostaria de saber mais sobre a oportunidade!';
    }
    if (id === 'servico' || id === 'autonomo') {
      return 'Olá! Vim pelo app Deu Negócio e me interessei no seu serviço. Gostaria de saber mais!';
    }
    if (id === 'restaurante') {
      return 'Olá! Vim pelo app Deu Negócio e me interessei no seu cardápio/oferta. Gostaria de saber mais!';
    }
    if (id === 'eventos' || id.includes('evento')) {
      return 'Olá! Vim pelo app Deu Negócio e me interessei no evento. Gostaria de saber mais!';
    }
    if (id === 'usado') {
      return 'Olá! Vim pelo app Deu Negócio e me interessei neste item. Ainda está disponível?';
    }
    if (id === 'loja' || id === 'lojista') {
      return 'Olá! Vim pelo app Deu Negócio e me interessei no seu produto. Gostaria de saber mais!';
    }
    return 'Olá! Vim pelo app Deu Negócio e me interessei no seu anúncio. Gostaria de saber mais!';
  }

  function montarMensagemWhatsApp(a) {
    const titulo = a?.titulo || a?.negocioNome || 'seu anúncio';
    const negocio = a?.negocioNome && a.negocioNome !== titulo ? a.negocioNome : '';
    const local = [a?.cidade, a?.estado].filter(Boolean).join('/');
    const vaga = isAnuncioVaga(a);
    const preco =
      a?.sobConsulta || a?.preco_ref == null
        ? vaga
          ? 'A combinar / conforme anúncio'
          : 'Sob consulta'
        : `R$ ${Number(a.preco_ref).toFixed(2).replace('.', ',')}`;
    const linhas = [saudacaoWhatsAppPorTipo(a), '', `📌 ${vaga ? 'Vaga' : 'Anúncio'}: ${titulo}`];
    if (negocio) linhas.push(`🏪 ${vaga ? 'Empresa' : 'Negócio'}: ${negocio}`);
    if (a?.categoria || a?.subtipo) {
      linhas.push(`🏷️ ${vaga ? 'Área' : 'Categoria'}: ${a.subtipo || a.categoria}`);
    }
    if (local) linhas.push(`📍 Local: ${local}`);
    if (a?.endereco && !vaga) linhas.push(`🗺️ Endereço: ${a.endereco}`);
    linhas.push(`${vaga ? '💼 Remuneração' : '💰 Valor'}: ${preco}`);
    if (a?.descricao) {
      const desc = String(a.descricao).trim().slice(0, 280);
      if (desc) linhas.push(`📝 ${desc}`);
    }
    const img = String(a?.imagem || '');
    if (/^https?:\/\//i.test(img)) {
      linhas.push('', `📷 Foto do anúncio: ${img}`);
    }
    linhas.push('', '— Enviado pelo app Deu Negócio');
    return linhas.join('\n');
  }

  /** Marca origem Deu Negócio nos links externos (quando a loja aceitar UTM). */
  function withDeuNegocioRef(url, adId, canal) {
    try {
      const u = new URL(String(url));
      if (!/^https?:$/i.test(u.protocol)) return String(url);
      u.searchParams.set('utm_source', 'deunegocio');
      u.searchParams.set('utm_medium', String(canal || 'app'));
      u.searchParams.set('utm_campaign', `anuncio_${adId || 'x'}`);
      return u.toString();
    } catch (_) {
      return String(url);
    }
  }

  function abrirWhatsAppAnuncio(a) {
    if (!requireAccountForWhatsApp(a)) return;
    if (!a?.whatsapp) {
      toast('Este anúncio não tem WhatsApp');
      return;
    }
    const phone = String(a.whatsapp).replace(/\D/g, '');
    if (phone.length < 10) {
      toast('WhatsApp inválido neste anúncio');
      return;
    }
    const digits = phone.startsWith('55') ? phone : `55${phone}`;
    const texto = encodeURIComponent(montarMensagemWhatsApp(a));
    bumpLinkClick(a.id, 'whatsapp');
    marcarPrimeiroClienteLocal(a);
    openExternal(`https://wa.me/${digits}?text=${texto}`);
  }

  async function syncAnunciosBloqueados() {
    const Api = window.DeuNegocioApi;
    try {
      if (Api?.isConfigured?.() && Api.getToken() && Api.fetchAnunciosBloqueados) {
        state.anunciosBloqueadosIds = (await Api.fetchAnunciosBloqueados()).map(String);
      }
    } catch (_) {}
  }

  function isAnuncioBloqueadoMod(a) {
    if (!a) return false;
    const id = String(a.id);
    if ((state.anunciosBloqueadosIds || []).includes(id)) return true;
    if (Mod?.isAnuncioRemovido?.(a.id)) return true;
    return false;
  }

  function addInteresse(a) {
    ensureClienteData(state.usuario);
    const expira = new Date();
    expira.setDate(expira.getDate() + INTERESSE_DIAS);
    state.usuario.interesses = state.usuario.interesses.filter((i) => i.id !== a.id);
    state.usuario.interesses.unshift({
      ...snapshotAnuncio(a),
      em: new Date().toISOString(),
      expiraEm: expira.toISOString(),
    });
    saveUser();
  }

  function isFavorito(id) {
    ensureClienteData(state.usuario);
    return (state.usuario.favoritos || []).some((f) => String(f.id) === String(id));
  }

  function syncBtnFavorito(a) {
    const btn = $('#btn-fav');
    if (!btn) return;
    const on = a && isFavorito(a.id);
    btn.classList.toggle('is-fav', !!on);
    btn.setAttribute('aria-label', on ? 'Tirar dos favoritos' : 'Favoritar');
    btn.title = on ? 'Tirar dos favoritos' : 'Favoritar';
  }

  const PLAY_STORE_URL =
    (window.__ENV__ && window.__ENV__.PLAY_STORE_URL) ||
    'https://play.google.com/store/apps/details?id=com.deunegocio.app';

  async function compartilharAnuncio(a) {
    if (!a) return;
    const titulo = a.titulo || a.negocioNome || 'Anúncio';
    const local = [a.cidade, a.estado].filter(Boolean).join(' · ');
    const linhas = [
      `Olha esse anúncio no Deu Negócio: ${titulo}`,
      local ? `📍 ${local}` : '',
      '',
      'Para ver o anúncio completo e falar com o anunciante, baixe o app Deu Negócio:',
      PLAY_STORE_URL,
    ].filter((x) => x !== '');
    const texto = linhas.join('\n');

    try {
      const CapShare = window.Capacitor?.Plugins?.Share;
      if (CapShare?.share) {
        await CapShare.share({
          title: 'Deu Negócio',
          text: texto,
          url: PLAY_STORE_URL,
          dialogTitle: 'Compartilhar anúncio',
        });
        return;
      }
    } catch (_) {}

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Deu Negócio', text: texto, url: PLAY_STORE_URL });
        return;
      } catch (err) {
        if (String(err?.name || '') === 'AbortError') return;
      }
    }

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(texto);
        toast('Texto copiado! Cole no WhatsApp para compartilhar.');
        return;
      }
    } catch (_) {}
    toast('Não foi possível compartilhar agora.');
  }

  function toggleFavorito(a) {
    ensureClienteData(state.usuario);
    const exists = state.usuario.favoritos.find((f) => String(f.id) === String(a.id));
    if (exists) {
      state.usuario.favoritos = state.usuario.favoritos.filter(
        (f) => String(f.id) !== String(a.id)
      );
      saveUser();
      toast('Removido dos favoritos');
      syncBtnFavorito(a);
      return false;
    }
    state.usuario.favoritos.unshift({
      ...snapshotAnuncio(a),
      em: new Date().toISOString(),
    });
    saveUser();
    toast('Salvo nos favoritos');
    syncBtnFavorito(a);
    return true;
  }

  function swipe(direcao) {
    const a = fila[idx];
    if (!a) return;
    const label = direcao === 'direita' ? 'Deu Negócio!' : 'Não Me Interessei';

    const mine = state.usuario?.anuncios?.find((x) => x.id === a.id);
    if (mine) {
      mine.stats = ensureStats(mine.stats);
      if (direcao === 'direita') {
        mine.stats.interesses += 1;
        mine.stats.contatos += 1;
      } else {
        mine.stats.rejeicoes += 1;
      }
      saveUser();
    }

    if (direcao === 'direita') {
      addInteresse(a);
      marcarPrimeiroClienteLocal(a);
    }

    const card = $('#card');
    card.classList.remove('dragging', 'lean-left', 'lean-right');
    card.style.transform = '';
    card.style.opacity = '';
    card.classList.add(direcao === 'direita' ? 'fly-right' : 'fly-left');
    toast(label);
    setTimeout(() => {
      idx += 1;
      renderCard();
    }, 260);
  }

  function logout() {
    setSessionEmail('');
    localStorage.removeItem(STORAGE_KEY);
    state.usuario = null;
    state.imagemDataUrl = null;
    state.pendingWhatsApp = null;
    enterAsGuest();
    toast('Saiu da conta — continue explorando como visitante');
  }

  async function excluirContaPermanente() {
    const u = state.usuario;
    if (!u?.email) return;
    if (
      !confirm(
        'Excluir permanentemente esta conta? E-mail, CPF e CNPJ ficarão na lista antifraude e não poderão obter novo período gratuito.'
      )
    ) {
      return;
    }
    const email = normalizeEmail(u.email);
    const Api = window.DeuNegocioApi;
    if (Api?.isConfigured?.() && Api.getToken() && Api.deleteAccount) {
      try {
        await Api.deleteAccount('conta_excluida');
      } catch (err) {
        toast(String(err?.message || 'Não foi possível excluir no servidor. Tente de novo.'));
        return;
      }
    }
    arquivarContaNoHistorico(u, 'conta_excluida');
    const accounts = loadAccounts();
    delete accounts[email];
    saveAccounts(accounts);
    localStorage.removeItem(userDataKey(email));
    try {
      const map = JSON.parse(localStorage.getItem('deu-negocio-docs-privados-v1') || '{}') || {};
      delete map[email];
      localStorage.setItem('deu-negocio-docs-privados-v1', JSON.stringify(map));
    } catch (_) {}
    try {
      Api?.setToken?.(null);
    } catch (_) {}
    closePerfilModal();
    logout();
    toast('Conta excluída no servidor e neste aparelho');
  }

  /* ---------- Eventos ---------- */
  function bind() {
    const btnGoogle = $('#btn-google');
    if (btnGoogle) {
      btnGoogle.classList.add('hidden');
      btnGoogle.setAttribute('hidden', 'hidden');
      btnGoogle.addEventListener('click', (e) => {
        e.preventDefault();
        toast('Login Google oficial ainda não disponível. Use e-mail e senha.');
        showScreen('criar');
      });
    }
    $('#btn-google-cancel')?.addEventListener('click', closeGoogleModal);

    $$('[data-toggle-password]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-toggle-password');
        const input = id ? document.getElementById(id) : null;
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
        btn.textContent = show ? '🙈' : '👁';
      });
    });

    $('#btn-ir-criar').addEventListener('click', () => {
      closeAuthGate();
      showScreen('criar');
    });
    $('#btn-ja-tenho').addEventListener('click', () => {
      closeAuthGate();
      showScreen('email-login');
    });
    $('#btn-continuar-visitante')?.addEventListener('click', () => {
      closeAuthGate();
      state.pendingWhatsApp = null;
      enterAsGuest();
    });
    $('#btn-criar-ja-tenho')?.addEventListener('click', () => showScreen('email-login'));
    $('#btn-login-ir-criar')?.addEventListener('click', () => showScreen('criar'));
    $('#btn-feed-entrar')?.addEventListener('click', () => {
      openAuthGate('Entre ou crie uma conta para salvar favoritos e falar no WhatsApp.');
    });
    $('#btn-gate-criar')?.addEventListener('click', () => {
      closeAuthGate();
      closePerfilModal();
      showScreen('criar');
    });
    $('#btn-gate-entrar')?.addEventListener('click', () => {
      closeAuthGate();
      closePerfilModal();
      showScreen('email-login');
    });
    $('#btn-gate-cancel')?.addEventListener('click', () => {
      state.pendingWhatsApp = null;
      closeAuthGate();
    });
    $('#modal-auth-gate')?.addEventListener('click', (e) => {
      if (e.target.id === 'modal-auth-gate') {
        state.pendingWhatsApp = null;
        closeAuthGate();
      }
    });
    $('#btn-perfil-criar')?.addEventListener('click', () => {
      closePerfilModal();
      showScreen('criar');
    });
    $('#btn-perfil-entrar')?.addEventListener('click', () => {
      closePerfilModal();
      showScreen('email-login');
    });

    $$('.btn-back').forEach((btn) => {
      btn.addEventListener('click', () => {
        const back = btn.dataset.back;
        if (back === 'criar' && state.origemAuth === 'google') {
          showScreen('login');
          return;
        }
        if (back === 'meus-anuncios') {
          goMeusAnuncios();
          return;
        }
        if (back === 'login') {
          closeAuthGate();
          const saved = loadUser();
          if (!saved) {
            state.pendingWhatsApp = null;
            enterAsGuest();
            return;
          }
        }
        showScreen(back);
      });
    });

    function syncCadastroTermosBtn() {
      const aceite = $('#cad-aceite-termos');
      const btn = $('#btn-criar-continuar');
      if (!btn) return;
      btn.disabled = !(aceite && aceite.checked);
    }

    $('#cad-aceite-termos')?.addEventListener('change', syncCadastroTermosBtn);
    $('#btn-abrir-termos')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const cfg = window.BILLING_CONFIG || {};
      const E = window.__ENV__ || {};
      const privacy = String(cfg.privacyPolicyUrl || E.PRIVACY_POLICY_URL || '').trim();
      const support = String(cfg.supportEmail || E.SUPPORT_EMAIL || 'suporte@deunegocio.app').trim();
      const linkP = $('#link-privacidade-url');
      if (linkP) {
        if (privacy) {
          linkP.href = privacy;
          linkP.textContent = privacy;
        } else {
          linkP.removeAttribute('href');
          linkP.textContent =
            'URL HTTPS pública — preencher PRIVACY_POLICY_URL no .env após hospedar (Play Console)';
        }
      }
      const linkS = $('#link-suporte-email');
      if (linkS) {
        linkS.href = `mailto:${support}`;
        linkS.textContent = support;
      }
      $('#modal-termos')?.classList.remove('hidden');
    });
    $('#btn-termos-fechar')?.addEventListener('click', () => {
      $('#modal-termos')?.classList.add('hidden');
    });
    $('#modal-termos')?.addEventListener('click', (e) => {
      if (e.target.id === 'modal-termos') $('#modal-termos').classList.add('hidden');
    });
    syncCadastroTermosBtn();

    async function submitCriarConta() {
        const nome = $('#cad-nome').value.trim();
        const email = $('#cad-email').value.trim();
        const senha = $('#cad-senha').value;
        const senha2 = $('#cad-senha2').value;
        const erro = $('#cad-erro');
        const aceite = $('#cad-aceite-termos');
        applyManterLogadoFromUi(true);

        if (!aceite?.checked) {
          erro.textContent = 'Aceite os Termos de Uso e Políticas de Privacidade para continuar.';
          erro.classList.remove('hidden');
          return;
        }
        if (!validarNomeCompleto(nome)) {
          erro.textContent = 'Informe o Nome Completo (Sem abreviações), com nome e sobrenome.';
          erro.classList.remove('hidden');
          return;
        }
        if (!email || senha.length < 6) {
          erro.textContent = 'Preencha e-mail e senha (mín. 6).';
          erro.classList.remove('hidden');
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          erro.textContent = 'Informe um e-mail válido.';
          erro.classList.remove('hidden');
          return;
        }
        if (senha !== senha2) {
          erro.textContent = 'As senhas não coincidem.';
          erro.classList.remove('hidden');
          return;
        }

        const Api = window.DeuNegocioApi;
        if (Api?.isConfigured?.()) {
          try {
            const data = await Api.register({ nome, email, senha });
            registerAccount({ nome, email, senha });
            if (data?.precisaConfirmarEmail) {
              state._verificarEmail = {
                email: normalizeEmail(email),
                nome,
                senha,
              };
              const hint = $('#verificar-email-hint');
              if (hint) {
                hint.textContent = data.codigoTemporario
                  ? `${data.mensagem || ''} Código de teste: ${data.codigoTemporario}`
                  : data.mensagem ||
                    `Enviamos um código para ${email}. Digite-o abaixo.`;
              }
              $('#verificar-codigo').value = data.codigoTemporario || '';
              $('#verificar-erro')?.classList.add('hidden');
              showScreen('verificar-email');
              toast('Confirme seu e-mail');
              return;
            }
          } catch (err) {
            erro.textContent =
              window.DeuNegocioApi?.traduzErroRede?.(err) ||
              err?.message ||
              'Falha ao criar conta no servidor.';
            erro.classList.remove('hidden');
            return;
          }
        } else {
          const reg = registerAccount({ nome, email, senha });
          if (!reg.ok) {
            erro.textContent = reg.erro;
            erro.classList.remove('hidden');
            return;
          }
        }

        erro.classList.add('hidden');
        afterAuth(nome, email, 'email', { forceEscolherTipo: true });
        const u = state.usuario;
        if (u) {
          u.aceitouTermosEm = new Date().toISOString();
          u.aceitouTermosVersao = '2026-08-v5';
          saveUser();
        }
        toast('Conta criada!');
    }

    $('#form-criar-conta')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if ($('#btn-criar-continuar')?.disabled) return;
      void submitCriarConta();
    });
    $('#btn-criar-continuar')?.addEventListener('click', (e) => {
      e.preventDefault();
      void submitCriarConta();
    });

    $('#btn-verificar-email')?.addEventListener('click', () => {
      void (async () => {
        const Api = window.DeuNegocioApi;
        const erro = $('#verificar-erro');
        const codigo = ($('#verificar-codigo')?.value || '').trim();
        const email = state._verificarEmail?.email || ($('#cad-email')?.value || '').trim();
        if (!Api?.verifyEmail) {
          if (erro) {
            erro.textContent = 'API indisponível.';
            erro.classList.remove('hidden');
          }
          return;
        }
        try {
          const data = await Api.verifyEmail({ email, codigo });
          const nome = state._verificarEmail?.nome || data.usuario?.nome || email;
          registerAccount({
            nome,
            email,
            senha: state._verificarEmail?.senha || 'temporaria',
          });
          afterAuth(nome, email, 'email', { forceEscolherTipo: true });
          const u = state.usuario;
          if (u) {
            u.aceitouTermosEm = new Date().toISOString();
            u.aceitouTermosVersao = '2026-08-v5';
            saveUser();
          }
          toast('E-mail confirmado!');
        } catch (err) {
          if (erro) {
            erro.textContent = err?.message || 'Código inválido';
            erro.classList.remove('hidden');
          }
        }
      })();
    });

    $('#btn-reenviar-codigo')?.addEventListener('click', () => {
      void (async () => {
        const Api = window.DeuNegocioApi;
        const erro = $('#verificar-erro');
        const email = state._verificarEmail?.email || ($('#cad-email')?.value || '').trim();
        try {
          const data = await Api.resendVerification({ email });
          const hint = $('#verificar-email-hint');
          if (hint) {
            hint.textContent = data.codigoTemporario
              ? `${data.mensagem || ''} Código de teste: ${data.codigoTemporario}`
              : data.mensagem || 'Código reenviado.';
          }
          if (data.codigoTemporario && $('#verificar-codigo')) {
            $('#verificar-codigo').value = data.codigoTemporario;
          }
          toast('Código reenviado');
          erro?.classList.add('hidden');
        } catch (err) {
          if (erro) {
            erro.textContent = err?.message || 'Falha ao reenviar';
            erro.classList.remove('hidden');
          }
        }
      })();
    });

    let recuperarEmailOk = null;
    function syncRecCanalUi() {
      const canal = $('#rec-canal')?.value || 'email';
      const label = $('#rec-contato-label');
      const input = $('#rec-contato');
      if (label) label.textContent = canal === 'whatsapp' ? 'WhatsApp' : 'E-mail';
      if (input) {
        input.placeholder = canal === 'whatsapp' ? '11999999999' : 'voce@email.com';
        input.type = canal === 'whatsapp' ? 'tel' : 'email';
      }
    }
    function resetRecuperarUi() {
      recuperarEmailOk = null;
      $('#recuperar-passo-identidade')?.classList.remove('hidden');
      $('#recuperar-passo-senha')?.classList.add('hidden');
      $('#rec-erro')?.classList.add('hidden');
      $('#rec-senha-erro')?.classList.add('hidden');
      if ($('#rec-nova-senha')) $('#rec-nova-senha').value = '';
      if ($('#rec-nova-senha2')) $('#rec-nova-senha2').value = '';
    }
    $('#btn-esqueci-senha')?.addEventListener('click', () => {
      resetRecuperarUi();
      syncRecCanalUi();
      showScreen('recuperar-senha');
    });
    $('#rec-canal')?.addEventListener('change', syncRecCanalUi);
    $('#btn-rec-validar')?.addEventListener('click', () => {
      const erro = $('#rec-erro');
      const canal = $('#rec-canal')?.value || 'email';
      const contato = ($('#rec-contato')?.value || '').trim();
      const docTipo = document.querySelector('input[name="rec-doc-tipo"]:checked')?.value || 'cpf';
      const documento = ($('#rec-documento')?.value || '').trim();
      const nomeCompleto = ($('#rec-nome')?.value || '').trim();

      if (!contato || !documento || !nomeCompleto) {
        if (erro) {
          erro.textContent = 'Preencha e-mail/WhatsApp, CPF/CNPJ e nome completo.';
          erro.classList.remove('hidden');
        }
        return;
      }
      if (!validarNomeCompleto(nomeCompleto)) {
        if (erro) {
          erro.textContent = 'Informe o Nome Completo (Sem abreviações).';
          erro.classList.remove('hidden');
        }
        return;
      }
      const digits = Mod?.onlyDigits?.(documento) || documento.replace(/\D/g, '');
      if (docTipo === 'cpf' && !Mod?.validarCpf?.(digits)) {
        if (erro) {
          erro.textContent = 'Informe um CPF válido.';
          erro.classList.remove('hidden');
        }
        return;
      }
      if (docTipo === 'cnpj' && !Mod?.validarCnpj?.(digits)) {
        if (erro) {
          erro.textContent = 'Informe um CNPJ válido.';
          erro.classList.remove('hidden');
        }
        return;
      }

      const hit = findAccountByRecovery({
        canal,
        contato,
        docTipo,
        documento: digits,
        nomeCompleto,
      });
      if (!hit) {
        if (erro) {
          erro.textContent =
            'Dados incorretos. Os dados informados não coincidem com nenhuma conta registrada.';
          erro.classList.remove('hidden');
        }
        return;
      }

      erro?.classList.add('hidden');
      recuperarEmailOk = hit.email;
      const destino = canal === 'whatsapp' ? `WhatsApp ${contato}` : contato;
      const hint = $('#rec-destino-hint');
      if (hint) {
        hint.textContent = `Identidade confirmada. Link de redefinição preparado para ${destino}. Defina sua nova senha abaixo.`;
      }
      $('#recuperar-passo-identidade')?.classList.add('hidden');
      $('#recuperar-passo-senha')?.classList.remove('hidden');
      toast('Identidade validada');
    });
    $('#btn-rec-salvar')?.addEventListener('click', () => {
      const erro = $('#rec-senha-erro');
      const s1 = $('#rec-nova-senha')?.value || '';
      const s2 = $('#rec-nova-senha2')?.value || '';
      if (!recuperarEmailOk) {
        if (erro) {
          erro.textContent = 'Valide a identidade novamente.';
          erro.classList.remove('hidden');
        }
        return;
      }
      if (s1.length < 6) {
        if (erro) {
          erro.textContent = 'A nova senha precisa ter no mínimo 6 caracteres.';
          erro.classList.remove('hidden');
        }
        return;
      }
      if (s1 !== s2) {
        if (erro) {
          erro.textContent = 'As senhas não coincidem.';
          erro.classList.remove('hidden');
        }
        return;
      }
      const res = redefinirSenhaConta(recuperarEmailOk, s1);
      if (!res.ok) {
        if (erro) {
          erro.textContent = res.erro;
          erro.classList.remove('hidden');
        }
        return;
      }
      const emailOk = recuperarEmailOk;
      erro?.classList.add('hidden');
      toast('Senha redefinida com sucesso');
      resetRecuperarUi();
      showScreen('email-login');
      if ($('#login-email')) $('#login-email').value = emailOk || '';
      recuperarEmailOk = null;
    });

    async function submitEmailLogin() {
        const email = $('#login-email').value.trim();
        const senha = $('#login-senha').value;
        const erro = $('#login-erro');
        applyManterLogadoFromUi(false);

        if (!email || !senha) {
          erro.textContent = 'Informe e-mail e senha.';
          erro.classList.remove('hidden');
          return;
        }

        const Api = window.DeuNegocioApi;
        let accountNome = null;
        let serverUser = null;

        if (Api?.isConfigured?.()) {
          try {
            const data = await Api.login({ email, senha });
            serverUser = data.usuario;
            accountNome = serverUser?.nome;
            loginAccount(email, senha);
          } catch (err) {
            if (err?.precisaConfirmarEmail) {
              state._verificarEmail = {
                email: normalizeEmail(err.email || email),
                nome: email,
                senha,
              };
              showScreen('verificar-email');
              toast('Confirme o e-mail para entrar');
              return;
            }
            // Fallback local se conta só existir offline
            const auth = loginAccount(email, senha);
            if (!auth.ok) {
              erro.textContent =
                window.DeuNegocioApi?.traduzErroRede?.(err) || err?.message || auth.erro;
              erro.classList.remove('hidden');
              return;
            }
            accountNome = auth.account.nome;
          }
        } else {
          const auth = loginAccount(email, senha);
          if (!auth.ok) {
            erro.textContent = auth.erro;
            erro.classList.remove('hidden');
            return;
          }
          accountNome = auth.account.nome;
        }

        erro.classList.add('hidden');
        const perfilOk = serverUser ? !!serverUser.perfil_definido : true;
        const profile =
          loadUserByEmail(email) || {
            nome: accountNome || email,
            email: normalizeEmail(email),
            origem: 'email',
            tipo: null,
            negocio: null,
            anuncio: null,
            anuncios: [],
            saldo: { cota: COTA_MES, usados: 0, pago: true },
            criadoEm: new Date().toISOString(),
          };
        if (serverUser) {
          profile.nome = serverUser.nome || profile.nome;
          profile.imagens_geradas_ia_count = serverUser.imagens_geradas_ia_count;
          profile.imagens_ia_limite = serverUser.imagens_ia_limite;
          if (serverUser.taxa_paga_mes) {
            profile.taxa_paga_mes = serverUser.taxa_paga_mes;
            syncTaxaDoServidor(profile);
          }
          syncTrialDoServidor(profile, serverUser);
          if (serverUser.cota_extra_slots) {
            profile.cotaExtra = {
              mes: mesRef(),
              slots: serverUser.cota_extra_slots,
              ilimitado: false,
            };
          }
          if (perfilOk) {
            profile.tipo = serverUser.tipo;
          } else {
            profile.tipo = null;
          }
        }
        enterWithProfile(profile);
        toast('Bem-vindo de volta!');
    }

    $('#form-email-login')?.addEventListener('submit', (e) => {
      e.preventDefault();
      void submitEmailLogin();
    });
    $('#btn-email-entrar')?.addEventListener('click', (e) => {
      e.preventDefault();
      void submitEmailLogin();
    });

    $$('[data-tipo]').forEach((btn) => {
      btn.addEventListener('click', () => setTipo(btn.dataset.tipo));
    });

    $('#lista-tipos').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-negocio]');
      if (btn) setTipoNegocio(btn.dataset.negocio);
    });

    $('#lista-subtipos').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-subtipo]');
      if (btn) setSubtipoNegocio(btn.dataset.subtipo);
    });
    $('#busca-subtipo').addEventListener('input', () => {
      const tipoId = state.usuario?.negocio?.tipoId;
      if (tipoId) renderSubtipos(tipoId, $('#busca-subtipo').value);
    });

    $('#neg-estado').addEventListener('change', () => syncCidadesNegocio());

    $$('input[name="neg-doc-tipo"]').forEach((r) => {
      r.addEventListener('change', () => setDocTipoUI(r.value));
    });
    $('#neg-cnpj')?.addEventListener('input', () => {
      onCnpjInput();
    });
    $('#neg-cpf')?.addEventListener('input', (e) => {
      if (!Mod) return;
      e.target.value = Mod.formatCpf(e.target.value);
    });

    $('#btn-usar-gps').addEventListener('click', usarMinhaLocalizacao);

    $('#btn-abrir-maps').addEventListener('click', () => {
      const endereco = $('#neg-endereco').value.trim();
      const cidade = $('#neg-cidade').value || '';
      const uf = $('#neg-estado').value || '';
      const maps = $('#neg-maps').value.trim();
      const url =
        maps ||
        mapsUrlDeTexto(montarQueryLocal(endereco, cidade, uf) || 'Brasil');
      if (!maps && (endereco || cidade)) {
        $('#neg-maps').value = url;
      }
      openExternal(url);
      toast(maps ? 'Abrindo o link salvo' : 'Abrindo no Maps pelo endereço');
    });

    $('#btn-neg-continuar').addEventListener('click', () => {
      if (salvarDadosNegocio()) abrirCriarAnuncio(false);
    });

    $('#btn-foto-propria').addEventListener('click', () => $('#anuncio-imagem').click());
    $('#btn-foto-ilustrativa').addEventListener('click', abrirModalIlustrativas);
    $('#btn-gerar-ia')?.addEventListener('click', () => {
      void gerarImagemComIa();
    });
    $('#btn-ia-pack-pagar')?.addEventListener('click', () => {
      void comprarPacoteIa();
    });
    $('#btn-ia-pack-cancel')?.addEventListener('click', () => {
      $('#modal-ia-pack')?.classList.add('hidden');
    });
    $('#modal-ia-pack')?.addEventListener('click', (e) => {
      if (e.target.id === 'modal-ia-pack') $('#modal-ia-pack').classList.add('hidden');
    });
    $('#btn-ilustrativas-fechar').addEventListener('click', () => {
      $('#modal-ilustrativas').classList.add('hidden');
    });
    $('#grade-ilustrativas').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ilust-idx]');
      if (!btn) return;
      escolherIlustrativaPorIdx(Number(btn.dataset.ilustIdx));
    });
    $('#anuncio-imagem').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        aplicarPreviewImagem(reader.result);
      };
      reader.readAsDataURL(file);
    });

    $('#btn-publicar').addEventListener('click', publicarAnuncio);
    const btnSair = $('#btn-sair');
    if (btnSair) btnSair.addEventListener('click', logout);
    $('#btn-sair-anunciante').addEventListener('click', logout);
    $('#btn-sair-stats')?.addEventListener('click', logout);
    const btnAvatar = $('#btn-feed-avatar');
    if (btnAvatar) btnAvatar.addEventListener('click', openPerfilModal);
    $('#btn-perfil-fechar')?.addEventListener('click', closePerfilModal);
    $('#btn-perfil-foto')?.addEventListener('click', () => $('#perfil-imagem')?.click());
    $('#btn-perfil-remover')?.addEventListener('click', removerFotoPerfil);
    $('#btn-perfil-tutorial')?.addEventListener('click', () => {
      closePerfilModal();
      const onFeed = $('#screen-feed')?.classList.contains('active');
      if (onFeed || state.usuario?.tipo === 'cliente') startTour('cliente', true);
      else startTour('anunciante', true);
    });
    $('#btn-tutorial-anunciante')?.addEventListener('click', () => startTour('anunciante', true));
    $('#tour-next')?.addEventListener('click', nextTourStep);
    $('#tour-skip')?.addEventListener('click', () => {
      endTour(true);
      toast('Tutorial pulado');
    });
    $('#btn-perfil-sair')?.addEventListener('click', () => {
      closePerfilModal();
      if (confirm('Deseja sair da conta?')) logout();
    });
    $('#btn-perfil-excluir')?.addEventListener('click', () => {
      excluirContaPermanente();
    });
    $('#perfil-imagem')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) salvarFotoPerfil(file);
    });
    $('#modal-perfil')?.addEventListener('click', (e) => {
      if (e.target.id === 'modal-perfil') closePerfilModal();
    });
    $('#btn-voltar-painel').addEventListener('click', goMeusAnuncios);

    $('#btn-novo-anuncio').addEventListener('click', () => abrirCriarAnuncio(true));

    $('#lista-meus-anuncios').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const id = btn.dataset.id;
      if (btn.dataset.act === 'toggle') toggleAnuncio(id);
      if (btn.dataset.act === 'edit') abrirEditarAnuncio(id);
      if (btn.dataset.act === 'delete') apagarAnuncio(id);
      if (btn.dataset.act === 'republicar') republicarAnuncio(id);
      if (btn.dataset.act === 'impulsionar') abrirModalImpulso(id);
      if (btn.dataset.act === 'codigo') abrirModalGerarCodigo(id);
      if (btn.dataset.act === 'simular') simularMetricas(id);
    });

    $('#lista-codigos-anunciante')?.addEventListener('click', (e) => {
      /* resgates agora são feitos pelo cliente */
    });

    document.body.addEventListener('click', (e) => {
      const usar = e.target.closest('[data-usar-codigo]');
      if (usar?.dataset.usarCodigo) {
        resgatarCodigoCliente(usar.dataset.usarCodigo);
        return;
      }
      if (e.target.id === 'btn-marcar-avisos-lidos' || e.target.closest('#btn-marcar-avisos-lidos')) {
        if (state.usuario?.avisosResgate) {
          state.usuario.avisosResgate.forEach((a) => {
            a.lido = true;
          });
          saveUser();
          renderAvisosResgateAnunciante();
        }
      }
    });

    $$('.bottom-nav .nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nav = btn.dataset.nav;
        if (nav === 'meus-anuncios') goMeusAnuncios();
        if (nav === 'estatisticas') goEstatisticas();
        if (nav === 'criar-anuncio') abrirCriarAnuncio(true);
      });
    });

    document.body.addEventListener('click', (e) => {
      const nav = e.target.closest('[data-client-nav]');
      if (nav) goClientScreen(nav.dataset.clientNav);
    });

    $('#btn-nao').addEventListener('click', () => swipe('esquerda'));
    $('#btn-sim').addEventListener('click', () => swipe('direita'));
    $('#btn-fav').addEventListener('click', (e) => {
      e.stopPropagation();
      const a = fila[idx];
      if (a) toggleFavorito(a);
    });
    $('#btn-share')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const a = fila[idx];
      if (a) compartilharAnuncio(a);
    });
    $('#btn-share')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    $('#btn-denunciar')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      abrirModalDenuncia();
    });
    $('#btn-denunciar')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    $('#btn-denuncia-cancel')?.addEventListener('click', () => {
      $('#modal-denuncia')?.classList.add('hidden');
    });
    $('#btn-denuncia-enviar')?.addEventListener('click', enviarDenuncia);
    $('#modal-denuncia')?.addEventListener('click', (e) => {
      if (e.target.id === 'modal-denuncia') $('#modal-denuncia').classList.add('hidden');
    });
    $('#btn-fab-suporte')?.addEventListener('click', abrirModalSuporte);
    $('#btn-suporte-enviar')?.addEventListener('click', enviarTicketSuporte);
    $('#btn-suporte-cancel')?.addEventListener('click', fecharModalSuporte);
    $('#modal-suporte')?.addEventListener('click', (e) => {
      if (e.target.id === 'modal-suporte') fecharModalSuporte();
    });
    $('#btn-fav').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });

    let startX = null;
    let dragging = false;
    const cardEl = () => $('#card');

    cardEl().addEventListener('pointerdown', (e) => {
      if (e.button != null && e.button !== 0) return;
      if (e.target.closest('button')) return;
      startX = e.clientX;
      dragging = true;
      const card = cardEl();
      card.classList.add('dragging');
      card.classList.remove('lean-left', 'lean-right', 'fly-left', 'fly-right');
      try {
        card.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    cardEl().addEventListener('pointermove', (e) => {
      if (!dragging || startX == null) return;
      const dx = e.clientX - startX;
      const rot = dx / 28;
      const card = cardEl();
      card.style.transform = `translateX(${dx}px) rotate(${rot}deg)`;
      card.style.opacity = String(Math.max(0.55, 1 - Math.abs(dx) / 420));
      card.classList.toggle('lean-right', dx > 48);
      card.classList.toggle('lean-left', dx < -48);
    });

    const endDrag = (e) => {
      if (!dragging || startX == null) return;
      const dx = e.clientX - startX;
      startX = null;
      dragging = false;
      const card = cardEl();
      card.classList.remove('dragging', 'lean-left', 'lean-right');
      if (dx > 80) {
        swipe('direita');
        return;
      }
      if (dx < -80) {
        swipe('esquerda');
        return;
      }
      card.style.transform = '';
      card.style.opacity = '';
    };

    cardEl().addEventListener('pointerup', endDrag);
    cardEl().addEventListener('pointercancel', endDrag);

    $('#filtro-estado').addEventListener('change', () => {
      syncCidadesFeed();
    });
    $('#filtro-categoria').addEventListener('change', () => {
      syncFiltroSubtipo();
    });
    $('#btn-abrir-filtros').addEventListener('click', () => {
      $('#modal-filtros').classList.remove('hidden');
    });
    $('#btn-filtros-fechar').addEventListener('click', () => {
      $('#modal-filtros').classList.add('hidden');
    });
    $('#btn-filtros-aplicar').addEventListener('click', () => {
      filtrar();
      $('#modal-filtros').classList.add('hidden');
      toast(filtrosAtivos() ? 'Filtros aplicados' : 'Mostrando todos');
    });
    $('#btn-filtros-limpar').addEventListener('click', () => {
      limparFiltrosFeed();
      toast('Filtros limpos');
    });

    // Impulso
    $('#btn-impulso-cancel').addEventListener('click', () => {
      $('#modal-impulso').classList.add('hidden');
    });
    $('#btn-usar-vaga').addEventListener('click', ativarVagaNoAnuncio);
    $('#lista-pacotes').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pacote]');
      if (btn) void comprarImpulso(btn.dataset.pacote);
    });

    // Códigos anunciante (sempre a partir de um anúncio)
    $('#btn-gerar-codigo-fechar')?.addEventListener('click', () => {
      $('#modal-gerar-codigo').classList.add('hidden');
    });
    $('#btn-confirmar-codigo')?.addEventListener('click', gerarCodigoAvaliacao);

    $('#btn-abrir-cota').addEventListener('click', abrirModalCota);
    $('#btn-pagar-taxa')?.addEventListener('click', () => {
      void pagarTaxaMensal();
    });
    $('#saldo-status')?.addEventListener('click', () => {
      const plano = planoAtivo(state.usuario);
      if (plano.escolherPlano) abrirModalEscolherPlano(true);
      else if (!plano.ok) void pagarTaxaMensal();
    });
    $('#btn-plano-base')?.addEventListener('click', () => {
      fecharModalEscolherPlano();
      if (state.usuario?.plano) {
        state.usuario.plano.pendenteEscolhaPlano = false;
        state.usuario.plano.escolhaPlanoAdiada = false;
        saveUser();
      }
      void pagarTaxaMensal();
    });
    $('#btn-plano-depois')?.addEventListener('click', () => {
      if (state.usuario?.plano) {
        state.usuario.plano.escolhaPlanoAdiada = true;
        state.usuario.plano.pendenteEscolhaPlano = false;
        saveUser();
      }
      fecharModalEscolherPlano();
      toast('Ok — você pode escolher o plano depois, ainda no período grátis.');
    });
    $('#btn-cota-cancel').addEventListener('click', () => $('#modal-cota').classList.add('hidden'));
    $('#lista-cotas').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cota]');
      if (btn) void comprarCota(btn.dataset.cota);
    });

    $('#anuncio-sob-consulta').addEventListener('change', () => {
      const sob = $('#anuncio-sob-consulta').checked;
      $('#anuncio-preco').disabled = sob;
      if (sob) $('#anuncio-preco').value = '';
    });

    // Cliente códigos / avaliação
    $('#btn-validar-codigo').addEventListener('click', validarCodigoCliente);
    $('#btn-voltar-codigos').addEventListener('click', () => goClientScreen('codigos'));
    $('#btn-enviar-avaliacao').addEventListener('click', enviarAvaliacao);
    $('#stars').addEventListener('click', (e) => {
      const b = e.target.closest('[data-star]');
      if (!b) return;
      state.notaAvaliacao = Number(b.dataset.star);
      $$('#stars button').forEach((x) => {
        x.classList.toggle('on', Number(x.dataset.star) <= state.notaAvaliacao);
      });
    });

    $('#lista-interesses').addEventListener('click', (e) => {
      const fav = e.target.closest('[data-int-fav]');
      if (fav) {
        if (fav.disabled) {
          toast('Já está nos favoritos');
          return;
        }
        const item = state.usuario.interesses.find((i) => String(i.id) === fav.dataset.intFav);
        if (item) addFavoritoFromInteresse(item);
      }
      const wa = e.target.closest('[data-int-wa]');
      if (wa) {
        const item = state.usuario.interesses.find((i) => String(i.id) === wa.dataset.intWa);
        if (item?.whatsapp) {
          abrirWhatsAppAnuncio(item);
        } else toast('WhatsApp não informado');
      }
      const maps = e.target.closest('[data-int-maps]');
      if (maps) {
        const item = state.usuario.interesses.find((i) => String(i.id) === maps.dataset.intMaps);
        const url = item && mapsDoItem(item);
        if (url) {
          bumpLinkClick(item.id, 'maps');
          openExternal(url);
        } else toast('Endereço não informado');
      }
      const linkBtn = e.target.closest('[data-int-link]');
      if (linkBtn) {
        const item = state.usuario.interesses.find(
          (i) => String(i.id) === String(linkBtn.dataset.intId)
        );
        if (item) abrirLinkAnuncio(enriquecerLocalDoDemo(item), linkBtn.dataset.intLink);
      }
    });

    $('#lista-favoritos').addEventListener('click', (e) => {
      const rem = e.target.closest('[data-rem-fav]');
      if (rem) {
        state.usuario.favoritos = state.usuario.favoritos.filter(
          (f) => String(f.id) !== rem.dataset.remFav
        );
        saveUser();
        renderFavoritos();
        toast('Removido');
      }
      const wa = e.target.closest('[data-fav-wa]');
      if (wa) {
        const item = state.usuario.favoritos.find((i) => String(i.id) === wa.dataset.favWa);
        if (item?.whatsapp) {
          abrirWhatsAppAnuncio(item);
        } else toast('WhatsApp não informado');
      }
      const maps = e.target.closest('[data-fav-maps]');
      if (maps) {
        const item = state.usuario.favoritos.find((i) => String(i.id) === maps.dataset.favMaps);
        const url = item && mapsDoItem(item);
        if (url) {
          bumpLinkClick(item.id, 'maps');
          openExternal(url);
        } else toast('Endereço não informado');
      }
      const linkBtn = e.target.closest('[data-fav-link]');
      if (linkBtn) {
        const item = state.usuario.favoritos.find(
          (i) => String(i.id) === String(linkBtn.dataset.favId)
        );
        if (item) abrirLinkAnuncio(enriquecerLocalDoDemo(item), linkBtn.dataset.favLink);
      }
    });

    $('#lista-codigos-cliente').addEventListener('click', (e) => {
      const av = e.target.closest('[data-avaliar]');
      if (!av) return;
      state.codigoPendente = av.dataset.avaliar;
      const c = state.usuario.codigos.find((x) => x.codigo === state.codigoPendente);
      state.notaAvaliacao = 0;
      $('#avaliar-negocio').textContent = c ? textoAvaliacaoPendente(c) : 'Avaliar';
      const ref = $('#avaliar-anuncio-ref');
      if (ref) {
        ref.textContent = c?.anuncioTitulo ? `Você vai avaliar: ${c.anuncioTitulo}` : '';
      }
      $('#avaliar-texto').value = '';
      $$('#stars button').forEach((b) => b.classList.remove('on'));
      showScreen('avaliar');
    });
  }

  /* ---------- Tutorial interativo ---------- */
  const tourState = {
    active: false,
    role: null,
    step: 0,
    force: false,
    resizeHandler: null,
  };

  const TOURS = {
    cliente: [
      {
        title: 'Bem-vindo ao Explorar',
        text: 'Aqui você descobre anúncios perto de você. Deslize os cards ou use as setas para decidir.',
        target: null,
        placement: 'center',
      },
      {
        title: 'Seu perfil',
        text: 'Toque no avatar para colocar foto de perfil ou sair da conta.',
        target: '[data-tour="feed-avatar"]',
        placement: 'bottom',
      },
      {
        title: 'Filtros',
        text: 'Use os filtros para buscar por estado, cidade e tipo de negócio.',
        target: '[data-tour="feed-filtros"]',
        placement: 'bottom',
      },
      {
        title: 'Sem interesse',
        text: 'Deslize para a esquerda (ou toque aqui) se o anúncio não for para você.',
        target: '[data-tour="swipe-nao"]',
        placement: 'bottom',
      },
      {
        title: 'Deu Negócio!',
        text: 'Deslize para a direita (ou toque aqui) quando quiser o contato. A negociação acontece fora do app, no WhatsApp.',
        target: '[data-tour="swipe-sim"]',
        placement: 'bottom',
      },
      {
        title: 'Favoritar',
        text: 'No canto superior direito do anúncio, toque na estrela para salvar e ver depois na aba Favoritos.',
        target: '[data-tour="swipe-fav"]',
        placement: 'bottom',
      },
      {
        title: 'Compartilhar',
        text: 'O ícone do meio compartilha o anúncio. Quem receber precisa baixar o Deu Negócio para ver — assim o app se espalha.',
        target: '[data-tour="swipe-share"]',
        placement: 'bottom',
      },
      {
        title: 'Denunciar',
        text: 'A bandeira, no mesmo canto à direita, denuncia anúncio suspeito. A moderação pode remover e bloquear a conta.',
        target: '[data-tour="swipe-denunciar"]',
        placement: 'bottom',
      },
      {
        title: 'Menu inferior',
        text: 'Interesses, Favoritos e Códigos. Em Códigos você digita o código do anunciante, avalia o anúncio vinculado e só então libera o desconto.',
        target: '[data-tour="nav-cliente"]',
        placement: 'top',
      },
    ],
    anunciante: [
      {
        title: 'Painel do anunciante',
        text: 'Aqui você gerencia seus anúncios, cota do mês e códigos de avaliação.',
        target: '[data-tour="painel-cota"]',
        placement: 'bottom',
      },
      {
        title: 'Sua cota',
        text: 'Cada conta tem limite de anúncios no mês. Apague um para liberar vaga ou libere mais anúncios.',
        target: '[data-tour="painel-cota"]',
        placement: 'bottom',
      },
      {
        title: 'Criar anúncio',
        text: 'Toque em + Novo (ou na aba Novo) para publicar. Na foto, use a galeria ou gere com IA descrevendo o produto em um cenário real (mesa, loja, restaurante).',
        target: '[data-tour="painel-novo"]',
        placement: 'bottom',
      },
      {
        title: 'Gerar imagem com IA',
        text: 'Descreva o produto apoiado em uma superfície. Ex.: “Foto profissional de três hambúrgueres artesanais de sabores diferentes, organizados e apoiados em cima de uma mesa de madeira de um restaurante, fundo desfocado, fotografia de comida, realista.” Limite: 3 gerações grátis.',
        target: '[data-tour="ia-gerar"]',
        placement: 'top',
        openScreen: 'criar-anuncio',
      },
      {
        title: 'Códigos de avaliação',
        text: 'Gere um código no anúncio, passe ao cliente e peça a avaliação no app. Na próxima compra, confirme o resgate você mesmo.',
        target: '[data-tour="painel-codigos"]',
        placement: 'top',
        openScreen: 'meus-anuncios',
      },
      {
        title: 'Estatísticas',
        text: 'Na aba Stats você vê interesses, visualizações e cliques em WhatsApp, Maps, Instagram e lojas.',
        target: '[data-tour="nav-stats"]',
        placement: 'top',
        openScreen: 'meus-anuncios',
      },
      {
        title: 'Dica de ouro',
        text: 'O Deu Negócio só intermediá o contato. A venda/negociação acontece no WhatsApp ou nos seus links.',
        target: '[data-tour="nav-anunciante"]',
        placement: 'top',
      },
    ],
  };

  function maybeStartTour(role) {
    if (!state.usuario || tourState.active) return;
    if (role === 'cliente' && state.usuario.tutorialClienteVisto) return;
    if (role === 'anunciante' && state.usuario.tutorialAnuncianteVisto) return;
    // anunciante preview no feed não deve disparar tutorial de cliente automaticamente se já for anunciante
    if (role === 'cliente' && state.usuario.tipo === 'anunciante') return;
    setTimeout(() => startTour(role, false), 450);
  }

  function startTour(role, force = true) {
    const steps = TOURS[role];
    if (!steps?.length) return;
    closePerfilModal();
    $('#modal-perfil')?.classList.add('hidden');
    tourState.active = true;
    tourState.role = role;
    tourState.step = 0;
    tourState.force = !!force;
    $('#tour-root')?.classList.remove('hidden');
    if (!tourState.resizeHandler) {
      tourState.resizeHandler = () => {
        if (tourState.active) renderTourStep();
      };
      window.addEventListener('resize', tourState.resizeHandler);
    }
    renderTourStep();
  }

  function endTour(markSeen) {
    clearTourHighlight();
    $('#tour-root')?.classList.add('hidden');
    if (markSeen && state.usuario && tourState.role) {
      if (tourState.role === 'cliente') state.usuario.tutorialClienteVisto = true;
      if (tourState.role === 'anunciante') state.usuario.tutorialAnuncianteVisto = true;
      saveUser();
    }
    tourState.active = false;
    tourState.role = null;
    tourState.step = 0;
  }

  function clearTourHighlight() {
    $$('.tour-target-pulse').forEach((el) => el.classList.remove('tour-target-pulse'));
  }

  function renderTourStep() {
    const steps = TOURS[tourState.role] || [];
    const step = steps[tourState.step];
    const root = $('#tour-root');
    if (!step || !root) return endTour(false);

    clearTourHighlight();

    if (tourState.role === 'cliente') {
      const feed = $('#screen-feed');
      if (feed && !feed.classList.contains('active')) {
        try {
          goClientScreen('feed');
        } catch (_) {
          showScreen('feed');
        }
      }
    }

    if (step.openScreen === 'criar-anuncio') {
      const criar = $('#screen-criar-anuncio');
      if (criar && !criar.classList.contains('active')) {
        const backBtn = $('#screen-criar-anuncio .btn-back');
        if (backBtn) backBtn.dataset.back = 'meus-anuncios';
        showScreen('criar-anuncio');
        updateIaUi();
      }
    } else if (step.openScreen === 'meus-anuncios') {
      const painel = $('#screen-meus-anuncios');
      if (painel && !painel.classList.contains('active')) {
        goMeusAnuncios();
      }
    } else if (step.openScreen === 'estatisticas') {
      goEstatisticas();
    }

    const total = steps.length;
    const isLast = tourState.step >= total - 1;
    $('#tour-step-label').textContent = `${tourState.step + 1} / ${total}`;
    $('#tour-title').textContent = step.title;
    $('#tour-text').textContent = step.text;
    $('#tour-next').textContent = isLast ? 'Concluir' : 'Próximo';
    $('#tour-dots').innerHTML = steps
      .map((_, i) => `<span class="tour-dot${i === tourState.step ? ' is-active' : ''}"></span>`)
      .join('');

    const paint = () => {
      const target = step.target ? document.querySelector(step.target) : null;
      const spotlight = $('#tour-spotlight');
      const card = $('#tour-card');
      const phone = document.querySelector('.phone-shell') || document.querySelector('.phone-content') || document.body;
      const phoneRect = phone.getBoundingClientRect();
      const cardW = Math.min(320, Math.max(260, phoneRect.width - 32));

      if (target && target.getBoundingClientRect().width > 0 && step.placement !== 'center') {
        target.classList.add('tour-target-pulse');
        const r = target.getBoundingClientRect();
        const pad = 8;
        spotlight.classList.remove('is-hidden');
        spotlight.style.top = `${r.top - pad}px`;
        spotlight.style.left = `${r.left - pad}px`;
        spotlight.style.width = `${r.width + pad * 2}px`;
        spotlight.style.height = `${r.height + pad * 2}px`;
        positionTourCard(card, r, step.placement || 'bottom', phoneRect, cardW);
      } else {
        spotlight.classList.add('is-hidden');
        card.style.width = `${cardW}px`;
        card.style.top = `${phoneRect.top + Math.max(72, phoneRect.height * 0.18)}px`;
        card.style.left = `${phoneRect.left + (phoneRect.width - cardW) / 2}px`;
      }
    };

    // Aguarda layout (feed / tela) antes de posicionar o spotlight
    requestAnimationFrame(() => setTimeout(paint, step.openScreen || tourState.role === 'cliente' ? 60 : 0));
  }

  function positionTourCard(card, targetRect, placement, phoneRect, cardWFixed) {
    const cardW = cardWFixed || Math.min(320, phoneRect.width - 32);
    const gap = 14;
    let top = targetRect.bottom + gap;
    let left = targetRect.left + targetRect.width / 2 - cardW / 2;

    if (placement === 'top') {
      top = targetRect.top - gap - 180;
    } else if (placement === 'left') {
      top = targetRect.top;
      left = targetRect.left - cardW - gap;
    } else if (placement === 'right') {
      top = targetRect.top;
      left = targetRect.right + gap;
    } else if (placement === 'center') {
      top = phoneRect.top + phoneRect.height * 0.18;
      left = phoneRect.left + (phoneRect.width - cardW) / 2;
    }

    left = Math.max(phoneRect.left + 12, Math.min(left, phoneRect.right - cardW - 12));
    top = Math.max(phoneRect.top + 56, Math.min(top, phoneRect.bottom - 220));
    card.style.width = `${cardW}px`;
    card.style.top = `${top}px`;
    card.style.left = `${left}px`;
  }

  function nextTourStep() {
    const steps = TOURS[tourState.role] || [];
    if (tourState.step >= steps.length - 1) {
      endTour(true);
      toast('Tutorial concluído!');
      return;
    }
    tourState.step += 1;
    renderTourStep();
  }

  function hideBootSplash() {
    const el = $('#boot-splash');
    if (!el || el.classList.contains('is-gone')) return;
    el.classList.add('is-hiding');
    setTimeout(() => {
      el.classList.add('is-gone', 'hidden');
    }, 480);
  }

  async function applyRemoteConfig() {
    try {
      if (!window.DeuNegocioApi?.isConfigured?.()) return;
      const cfg = await window.DeuNegocioApi.fetchPublicConfig();
      if (!cfg || typeof cfg !== 'object') return;
      window.__REMOTE_CONFIG__ = cfg;
      const cota = Number(cfg.cota_base);
      if (Number.isFinite(cota) && cota > 0) window.COTA_BASE = cota;
      const ia = Number(cfg.ia_limite_gratis);
      if (Number.isFinite(ia) && ia >= 0 && window.AI_IMAGE_CONFIG) {
        window.AI_IMAGE_CONFIG.freeLimit = ia;
      }
      if (cfg.support_email) window.__SUPPORT_EMAIL__ = cfg.support_email;
      if (cfg.privacy_policy_url) window.__PRIVACY_URL__ = cfg.privacy_policy_url;
      if (cfg.play_store_url && window.__ENV__) {
        window.__ENV__.PLAY_STORE_URL = cfg.play_store_url;
      }
      if (cfg.mensagem_manutencao && String(cfg.mensagem_manutencao).trim()) {
        toast(String(cfg.mensagem_manutencao).trim());
      }
      if (cfg.banner_aviso && String(cfg.banner_aviso).trim()) {
        const bar = document.createElement('div');
        bar.id = 'remote-banner';
        bar.className = 'fixed top-0 inset-x-0 z-[80] px-3 py-2 text-center text-sm bg-amber-100 text-amber-950';
        bar.textContent = String(cfg.banner_aviso).trim();
        document.body.prepend(bar);
      }
    } catch (_) {
      /* offline / API antiga — app segue com defaults locais */
    }
  }

  function boot() {
    renderTiposNegocio();
    popularEstados();
    bind();
    void applyRemoteConfig();

    const note = $('#login-note');
    if (note) {
      note.textContent =
        'Clientes podem explorar o feed sem cadastro. Conta só é pedida ao contactar no WhatsApp. Anunciantes: criar conta ou entrar.';
    }
    $('#btn-google')?.classList.add('hidden');
    $('#btn-google')?.setAttribute('hidden', 'hidden');
    $('#modal-google')?.classList.add('hidden');

    const SPLASH_MS = 2800;
    const started = Date.now();

    const proceed = () => {
      const saved = loadUser();
      if (saved?.email && !isGuest(saved)) {
        if (saved.tipo === 'cliente') {
          state.usuario = saved;
          goFeed();
          hideBootSplash();
          return;
        }
        if (saved.tipo === 'anunciante' && (saved.anuncios?.length || saved.anuncio)) {
          state.usuario = saved;
          ensureAnunciosArray(state.usuario);
          state.usuario.anuncios.forEach((a) => {
            if (!window.DEMO_ANUNCIOS.find((d) => d.id === a.id)) {
              window.DEMO_ANUNCIOS = [a, ...window.DEMO_ANUNCIOS];
            }
          });
          goMeusAnuncios();
          hideBootSplash();
          return;
        }
        enterWithProfile(saved);
        hideBootSplash();
        return;
      }
      enterAsGuest();
      hideBootSplash();
    };

    const wait = Math.max(0, SPLASH_MS - (Date.now() - started));
    setTimeout(proceed, wait);
  }

  boot();
})();
