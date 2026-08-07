/**
 * Deu Negócio — lógica do painel administrativo (NW.js)
 */
(function () {
  const { TAXA_MENSAL, COTA_ANUNCIOS, REGIOES, CATEGORIA_LABEL, mesAtual, Store } =
    window.DeuNegocioData;

  let db = Store.load();
  let rejectTargetId = null;
  /** Dados ao vivo do app (API backend) */
  let remote = {
    usuarios: [],
    tickets_suporte: [],
    denuncias: [],
    anuncios_bloqueados: [],
    financeiro: null,
    config: null,
    blacklist: [],
    syncedAt: null,
    erro: null,
  };

  const titles = {
    financeiro: ['Auditoria Financeira', 'Faturamento, assinaturas e microtransações'],
    config: ['Configurações Globais', 'Controle remoto do app sem novo build'],
    blacklist: ['Lista Negra', 'Contas excluídas e liberação de reuso'],
    denuncias: ['Denúncias', 'Analisar denúncias, excluir anúncios e bloquear login'],
    suporte: ['Suporte / Tickets', 'Sugestões, reclamações e feedbacks enviados pelo app'],
  };

  const CONFIG_LABELS = {
    cota_base: 'Cota base de anúncios (Plano Base / grátis)',
    taxa_mensal_valor: 'Valor referência taxa mensal (R$)',
    max_fundadores_gratis: 'Legado — não usado no novo modelo',
    programa_gratis: 'Programa grátis (deixe true — é automático; só false se quiser desligar emergência)',
    dias_gratis: 'Dias grátis contados desde o cadastro (automático)',
    ia_limite_gratis: 'Limite de gerações IA (grátis)',
    support_email: 'E-mail de suporte',
    privacy_policy_url: 'URL política de privacidade',
    termos_url: 'URL dos termos de uso',
    play_store_url: 'URL da Play Store',
    mensagem_manutencao: 'Mensagem de manutenção (vazia = off)',
    banner_aviso: 'Banner de aviso no app',
    versao_minima_app: 'Versão mínima do app',
    allow_guest_swipe: 'Permitir visitante no feed (true/false)',
    feature_ia: 'Feature IA ligada (true/false)',
    feature_turbinar: 'Feature turbinar ligada (true/false)',
    feature_codigos_avaliacao: 'Códigos de avaliação (true/false)',
    texto_periodo_gratis: 'Texto do selo período grátis',
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function money(v) {
    return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function badge(status) {
    return `<span class="badge badge-${escapeHtml(status)}">${escapeHtml(status)}</span>`;
  }

  function userName(id) {
    return Store.usuario(db, id)?.nome || `Usuário #${id}`;
  }

  function qs(sel) {
    return document.querySelector(sel);
  }

  function qsa(sel) {
    return [...document.querySelectorAll(sel)];
  }

  /* ---------- Navegação ---------- */
  function showView(name) {
    qsa('.view').forEach((el) => el.classList.add('hidden'));
    qs(`#view-${name}`)?.classList.remove('hidden');

    qsa('.nav-btn').forEach((btn) => {
      const active = btn.dataset.view === name;
      btn.classList.toggle('nav-active', active);
      btn.classList.toggle('text-ink-400', !active);
      if (!active) btn.classList.add('hover:bg-white/5', 'hover:text-white');
    });

    const [title, subtitle] = titles[name] || ['Admin', ''];
    qs('#page-title').textContent = title;
    qs('#page-subtitle').textContent = subtitle;

    renderAll();
  }

  /* ---------- Dashboard ---------- */
  function renderDashboard() {
    if (!qs('#kpi-grid')) return;
    const mes = mesAtual();
    const anunciantes = db.usuarios.filter((u) =>
      ['anunciante', 'ambos'].includes(u.tipo)
    ).length;
    const pagos = db.assinaturas.filter(
      (a) => a.mes_referencia === mes && a.status_pagamento === 'pago'
    ).length;
    const pendPag = db.assinaturas.filter(
      (a) => a.status_pagamento === 'pendente'
    ).length;
    const pendAds = db.anuncios.filter((a) => a.status === 'pendente').length;

    qs('#kpi-grid').innerHTML = [
      kpi('Usuários', db.usuarios.length, 'Clientes + anunciantes'),
      kpi('Anunciantes', anunciantes, 'Com perfil de anúncio'),
      kpi('Pagamentos OK', pagos, `Mês ${mes}`),
      kpi('Pendências', pendPag + pendAds, `${pendPag} pag. · ${pendAds} anúncios`),
    ].join('');

    const byCat = {};
    db.anuncios.forEach((a) => {
      byCat[a.categoria] = (byCat[a.categoria] || 0) + 1;
    });
    const max = Math.max(1, ...Object.values(byCat));
    qs('#chart-categorias').innerHTML =
      Object.keys(CATEGORIA_LABEL)
        .map((cat) => {
          const n = byCat[cat] || 0;
          const pct = Math.round((n / max) * 100);
          return `
            <div>
              <div class="flex justify-between text-sm mb-1">
                <span>${CATEGORIA_LABEL[cat]}</span>
                <span class="text-ink-500">${n}</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            </div>`;
        })
        .join('') || '<p class="text-ink-500 text-sm">Sem anúncios.</p>';

    const pendencias = [];
    db.assinaturas
      .filter((a) => a.status_pagamento === 'pendente')
      .forEach((a) =>
        pendencias.push(
          `<li class="flex justify-between gap-2"><span>Pagamento · ${userName(a.usuario_id)}</span>${badge('pendente')}</li>`
        )
      );
    db.anuncios
      .filter((a) => a.status === 'pendente')
      .forEach((a) =>
        pendencias.push(
          `<li class="flex justify-between gap-2"><span>Anúncio · ${a.titulo}</span>${badge('pendente')}</li>`
        )
      );
    qs('#pendencias').innerHTML =
      pendencias.slice(0, 8).join('') ||
      '<li class="text-ink-500">Nenhuma pendência no momento.</li>';
  }

  function kpi(label, value, hint) {
    return `
      <div class="bg-white rounded-xl border border-ink-200 p-5">
        <p class="text-xs font-medium uppercase tracking-wide text-ink-500">${label}</p>
        <p class="mt-2 text-3xl font-bold text-ink-900">${value}</p>
        <p class="mt-1 text-sm text-ink-500">${hint}</p>
      </div>`;
  }

  function statusBadgeFin(status) {
    const s = String(status || '').toLowerCase();
    const cls =
      s === 'aprovado'
        ? 'badge-pago'
        : s === 'reembolsado'
          ? 'badge-cancelado'
          : s === 'recusado'
            ? 'badge-suspenso'
            : 'badge-pendente';
    return `<span class="badge ${cls}">${escapeHtml(status)}</span>`;
  }

  /* ---------- Auditoria Financeira ---------- */
  async function loadFinanceiro() {
    try {
      remote.financeiro = await window.DeuNegocioAdminApi.fetchFinanceiro();
    } catch (err) {
      remote.financeiro = { erro: err?.message || 'Falha ao carregar financeiro' };
    }
  }

  function renderFinanceiro() {
    const grid = qs('#kpi-financeiro');
    const tbody = qs('#tbody-financeiro');
    if (!grid || !tbody) return;

    const fin = remote.financeiro;
    if (!fin || fin.erro) {
      grid.innerHTML = kpi('Erro', '—', fin?.erro || 'Sem dados');
      tbody.innerHTML =
        '<tr><td colspan="6" class="px-4 py-8 text-center text-ink-500">Não foi possível carregar as transações.</td></tr>';
      return;
    }

    const m = fin.metricas || {};
    grid.innerHTML = `
      <div class="bg-white rounded-xl border border-ink-200 p-5">
        <p class="text-xs font-medium uppercase tracking-wide text-ink-500">Faturamento bruto do mês</p>
        <p class="mt-2 text-3xl font-bold text-ink-900">${money(m.faturamentoBrutoMes || 0)}</p>
        <p class="mt-1 text-sm text-ink-500">Mês ${escapeHtml(fin.mes || '')} · taxa + micros</p>
      </div>
      <div class="bg-white rounded-xl border border-ink-200 p-5">
        <p class="text-xs font-medium uppercase tracking-wide text-ink-500">Assinaturas ativas (Plano Base)</p>
        <p class="mt-2 text-3xl font-bold text-ink-900">${m.assinaturasAtivasBase || 0}</p>
        <p class="mt-1 text-sm text-ink-500">Anunciantes com taxa paga neste mês</p>
      </div>
      <div class="bg-white rounded-xl border border-ink-200 p-5">
        <p class="text-xs font-medium uppercase tracking-wide text-ink-500">Microtransações</p>
        <p class="mt-2 text-3xl font-bold text-ink-900">${money(m.arrecadadoMicroMes || 0)}</p>
        <p class="mt-1 text-sm text-ink-500">${m.qtdMicroMes || 0} compras · Taxa mensal: ${money(m.arrecadadoTaxaMes || 0)}</p>
      </div>`;

    const rows = (fin.transacoes || []).map((t) => {
      const st = String(t.status || '').toLowerCase();
      return `
        <tr class="border-t border-ink-100">
          <td class="px-4 py-3">
            <div class="font-medium">${escapeHtml(t.nome)}</div>
            <div class="text-xs text-ink-500">${escapeHtml(t.email)} · #${escapeHtml(t.usuarioId)}</div>
          </td>
          <td class="px-4 py-3 font-mono text-xs">${escapeHtml(t.transactionId)}</td>
          <td class="px-4 py-3 text-xs">${escapeHtml(t.produto)}</td>
          <td class="px-4 py-3 font-semibold">${money(Number(t.valor || 0))}</td>
          <td class="px-4 py-3">${statusBadgeFin(st)}</td>
          <td class="px-4 py-3 text-xs text-ink-500">${escapeHtml(t.data || '—')}</td>
        </tr>`;
    });
    tbody.innerHTML =
      rows.join('') ||
      '<tr><td colspan="6" class="px-4 py-8 text-center text-ink-500">Nenhuma transação ainda.</td></tr>';
  }

  /* ---------- Config remota ---------- */
  async function loadConfig() {
    try {
      remote.config = await window.DeuNegocioAdminApi.fetchConfig();
    } catch (err) {
      remote.config = { erro: err?.message || 'Falha ao carregar config' };
    }
  }

  function renderConfig() {
    const box = qs('#config-fields');
    if (!box) return;
    const cfg = remote.config?.config || remote.config?.defaults || {};
    if (remote.config?.erro) {
      box.innerHTML = `<p class="text-red-600 text-sm col-span-2">${escapeHtml(remote.config.erro)}</p>`;
      return;
    }
    const keys = Object.keys(CONFIG_LABELS);
    box.innerHTML = keys
      .map((k) => {
        const label = CONFIG_LABELS[k];
        const val = cfg[k] != null ? cfg[k] : '';
        const isLong = String(k).includes('mensagem') || String(k).includes('banner') || String(k).includes('url');
        if (isLong) {
          return `
            <div class="md:col-span-2">
              <label class="block text-xs font-medium text-ink-500 mb-1" for="cfg-${escapeHtml(k)}">${escapeHtml(label)}</label>
              <input id="cfg-${escapeHtml(k)}" name="${escapeHtml(k)}" class="input w-full" value="${escapeHtml(val)}" />
            </div>`;
        }
        return `
          <div>
            <label class="block text-xs font-medium text-ink-500 mb-1" for="cfg-${escapeHtml(k)}">${escapeHtml(label)}</label>
            <input id="cfg-${escapeHtml(k)}" name="${escapeHtml(k)}" class="input w-full" value="${escapeHtml(val)}" />
          </div>`;
      })
      .join('');
  }

  /* ---------- Lista negra ---------- */
  async function loadBlacklist() {
    try {
      const data = await window.DeuNegocioAdminApi.fetchBlacklist();
      remote.blacklist = data.itens || [];
    } catch (err) {
      remote.blacklist = [];
      remote._blacklistErro = err?.message || 'Falha';
    }
  }

  function renderBlacklist() {
    const tbody = qs('#tbody-blacklist');
    if (!tbody) return;
    if (remote._blacklistErro) {
      tbody.innerHTML = `<tr><td colspan="5" class="px-4 py-8 text-center text-red-600">${escapeHtml(remote._blacklistErro)}</td></tr>`;
      remote._blacklistErro = null;
      return;
    }
    const rows = (remote.blacklist || []).map((r) => `
      <tr class="border-t border-ink-100">
        <td class="px-4 py-3">${escapeHtml(r.email)}</td>
        <td class="px-4 py-3 font-mono text-xs" title="${escapeHtml(r.docHash || '')}">${escapeHtml(r.docResumo || '—')}</td>
        <td class="px-4 py-3 text-xs">${escapeHtml(r.motivo || '—')}</td>
        <td class="px-4 py-3 text-xs text-ink-500">${escapeHtml(r.deletadoEm || '—')}</td>
        <td class="px-4 py-3">
          <button type="button" class="btn btn-primary" data-act="liberar-reuso" data-id="${escapeHtml(r.id)}">Liberar reuso</button>
        </td>
      </tr>`);
    tbody.innerHTML =
      rows.join('') ||
      '<tr><td colspan="5" class="px-4 py-8 text-center text-ink-500">Nenhuma conta na lista negra.</td></tr>';
  }

  /* ---------- Usuários (legado — não exibido no menu) ---------- */
  function renderUsuarios() {
    if (!qs('#tbody-usuarios')) return;
    const q = (qs('#filtro-usuario-q')?.value || '').toLowerCase();
    const tipo = qs('#filtro-usuario-tipo')?.value || '';
    const status = qs('#filtro-usuario-status')?.value || '';

    const demoUsers = db.usuarios || [];
    const apiUsers = (remote.usuarios || []).map((u) => ({
      id: `api-${u.id}`,
      nome: u.nome,
      email: u.email,
      telefone: u.telefone,
      tipo: u.tipo,
      status: u.status,
      bloqueado_ate: u.bloqueado_ate || null,
      bloqueio_motivo: u.bloqueio_motivo || null,
      regiao: '',
      estado: '',
      cidade: '',
      _fromApi: true,
    }));
    const byEmail = new Map();
    [...apiUsers, ...demoUsers].forEach((u) => {
      const key = String(u.email || u.id).toLowerCase();
      if (!byEmail.has(key)) byEmail.set(key, u);
    });

    const rows = [...byEmail.values()]
      .filter((u) => {
        if (tipo && u.tipo !== tipo) return false;
        if (status && u.status !== status) return false;
        if (q && !`${u.nome} ${u.email}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .map((u) => {
        const loc = u._fromApi
          ? 'App (API)'
          : `${Store.labelRegiao(u.regiao)} · ${u.estado} · ${u.cidade}`;
        const suspendBtn = u._fromApi
          ? u.status === 'bloqueado'
            ? `<button class="btn btn-primary" data-act="api-liberar" data-id="${u.id}">Liberar</button>
               <div class="text-xs text-ink-500 mt-1">${u.bloqueado_ate ? 'Até ' + new Date(u.bloqueado_ate).toLocaleDateString('pt-BR') : 'Definitivo'}${u.bloqueio_motivo ? ' · ' + escapeHtml(u.bloqueio_motivo) : ''}</div>`
            : `<button class="btn btn-warn" data-act="api-block-dias" data-id="${u.id}" data-dias="3">3 dias</button>
               <button class="btn btn-warn" data-act="api-block-dias" data-id="${u.id}" data-dias="7">7 dias</button>
               <button class="btn btn-warn" data-act="api-block-dias" data-id="${u.id}" data-dias="30">30 dias</button>
               <button class="btn btn-danger" data-act="api-block-def" data-id="${u.id}">Definitivo</button>`
          : u.status === 'bloqueado' || u.status === 'suspenso'
            ? `<button class="btn btn-primary" data-act="ativar" data-id="${u.id}">Reativar</button>`
            : `<button class="btn btn-warn" data-act="suspender" data-id="${u.id}">Suspender</button>
               <button class="btn btn-danger" data-act="bloquear" data-id="${u.id}">Bloquear login</button>`;
        return `
          <tr class="border-t border-ink-100">
            <td class="px-4 py-3">
              <div class="font-medium">${escapeHtml(u.nome)}</div>
              <div class="text-ink-500 text-xs">${escapeHtml(u.email)} · ${escapeHtml(u.telefone || '—')}</div>
            </td>
            <td class="px-4 py-3 capitalize">${escapeHtml(u.tipo)}</td>
            <td class="px-4 py-3 text-ink-600">${escapeHtml(loc)}</td>
            <td class="px-4 py-3">${badge(u.status)}</td>
            <td class="px-4 py-3 space-x-2">${suspendBtn}</td>
          </tr>`;
      });

    qs('#tbody-usuarios').innerHTML =
      rows.join('') ||
      '<tr><td colspan="5" class="px-4 py-8 text-center text-ink-500">Nenhum usuário encontrado.</td></tr>';
  }

  /* ---------- Pagamentos ---------- */
  function renderPagamentos() {
    if (!qs('#tbody-pagamentos')) return;
    const status = qs('#filtro-pag-status')?.value || '';
    const rows = db.assinaturas
      .filter((a) => !status || a.status_pagamento === status)
      .map((a) => {
        const u = Store.usuario(db, a.usuario_id);
        const canValidate = a.status_pagamento === 'pendente';
        const validacao = a.validado_em
          ? `${a.validado_por || '—'} · ${new Date(a.validado_em).toLocaleString('pt-BR')}`
          : '—';
        return `
          <tr class="border-t border-ink-100">
            <td class="px-4 py-3">
              <div class="font-medium">${escapeHtml(u?.nome || '—')}</div>
              <div class="text-xs text-ink-500">${escapeHtml(u?.email || '')}</div>
            </td>
            <td class="px-4 py-3">${escapeHtml(a.mes_referencia)}</td>
            <td class="px-4 py-3 font-semibold">${money(a.valor)}</td>
            <td class="px-4 py-3">${badge(a.status_pagamento)}</td>
            <td class="px-4 py-3 text-xs text-ink-500">${escapeHtml(validacao)}</td>
            <td class="px-4 py-3 space-x-2">
              <button class="btn btn-primary" data-act="validar-pag" data-id="${escapeHtml(a.id)}" ${canValidate ? '' : 'disabled'}>
                Validar pagamento
              </button>
              <button class="btn btn-ghost" data-act="cancelar-pag" data-id="${escapeHtml(a.id)}" ${canValidate ? '' : 'disabled'}>
                Cancelar
              </button>
            </td>
          </tr>`;
      });

    qs('#tbody-pagamentos').innerHTML =
      rows.join('') ||
      '<tr><td colspan="6" class="px-4 py-8 text-center text-ink-500">Nenhuma assinatura.</td></tr>';
  }

  /* ---------- Anúncios ---------- */
  function fillLocationFilters() {
    const regSelect = qs('#filtro-anuncio-regiao');
    if (!regSelect) return;
    if (!regSelect.dataset.ready) {
      regSelect.innerHTML =
        '<option value="">Todas</option>' +
        REGIOES.map((r) => `<option value="${r.id}">${r.label}</option>`).join('');
      regSelect.dataset.ready = '1';
    }
  }

  function syncEstados() {
    const regSelect = qs('#filtro-anuncio-regiao');
    const estSelect = qs('#filtro-anuncio-estado');
    if (!regSelect || !estSelect) return;
    const regiao = regSelect.value;
    const estados = REGIOES.find((r) => r.id === regiao)?.estados || [];
    const current = estSelect.value;
    estSelect.innerHTML =
      '<option value="">Todos</option>' +
      estados.map((e) => `<option value="${e}">${e}</option>`).join('');
    if (estados.includes(current)) estSelect.value = current;
  }

  function renderAnuncios() {
    if (!qs('#lista-anuncios')) return;
    fillLocationFilters();
    const status = qs('#filtro-anuncio-status')?.value || '';
    const cat = qs('#filtro-anuncio-cat')?.value || '';
    const regiao = qs('#filtro-anuncio-regiao')?.value || '';
    const estado = qs('#filtro-anuncio-estado')?.value || '';
    const cidade = (qs('#filtro-anuncio-cidade')?.value || '').toLowerCase();

    const cards = db.anuncios
      .filter((a) => {
        if (status && a.status !== status) return false;
        if (cat && a.categoria !== cat) return false;
        if (regiao && a.regiao !== regiao) return false;
        if (estado && a.estado !== estado) return false;
        if (cidade && !a.cidade.toLowerCase().includes(cidade)) return false;
        return true;
      })
      .map((a) => {
        const preco =
          a.preco_ref != null ? money(a.preco_ref) + ' (referência)' : 'Sob consulta';
        const motivo = a.motivo_mod
          ? `<p class="mt-2 text-xs text-red-600">Motivo: ${a.motivo_mod}</p>`
          : '';
        const actions =
          a.status === 'pendente'
            ? `
              <button class="btn btn-primary" data-act="aprovar" data-id="${a.id}">Aprovar</button>
              <button class="btn btn-danger" data-act="rejeitar" data-id="${a.id}">Rejeitar</button>
              <button class="btn btn-danger" data-act="excluir-anuncio" data-id="${a.id}">Excluir</button>`
            : a.status === 'aprovado'
              ? `<button class="btn btn-ghost" data-act="pausar" data-id="${a.id}">Pausar</button>
                 <button class="btn btn-danger" data-act="rejeitar" data-id="${a.id}">Rejeitar</button>
                 <button class="btn btn-danger" data-act="excluir-anuncio" data-id="${a.id}">Excluir</button>`
              : a.status === 'pausado'
                ? `<button class="btn btn-primary" data-act="aprovar" data-id="${a.id}">Reativar</button>
                   <button class="btn btn-danger" data-act="excluir-anuncio" data-id="${a.id}">Excluir</button>`
                : `<button class="btn btn-ghost" data-act="aprovar" data-id="${a.id}">Reavaliar / Aprovar</button>
                   <button class="btn btn-danger" data-act="excluir-anuncio" data-id="${a.id}">Excluir</button>`;

        return `
          <article class="bg-white rounded-xl border border-ink-200 p-5 flex flex-col">
            <div class="flex items-start justify-between gap-3">
              <div>
                <p class="text-xs font-semibold uppercase tracking-wide text-brand-700">${CATEGORIA_LABEL[a.categoria] || a.categoria}</p>
                <h3 class="mt-1 font-semibold text-lg leading-snug">${a.titulo}</h3>
              </div>
              ${badge(a.status)}
            </div>
            <p class="mt-2 text-sm text-ink-600 flex-1">${a.descricao || ''}</p>
            <div class="mt-3 grid grid-cols-2 gap-2 text-xs text-ink-500">
              <div><span class="font-medium text-ink-700">Anunciante:</span> ${userName(a.anunciante_id)}</div>
              <div><span class="font-medium text-ink-700">Preço ref.:</span> ${preco}</div>
              <div class="col-span-2">
                <span class="font-medium text-ink-700">Local:</span>
                ${Store.labelRegiao(a.regiao)} · ${a.estado} · ${a.cidade}
              </div>
              <div><span class="font-medium text-ink-700">Crédito mês:</span> ${a.mes_credito}</div>
            </div>
            ${motivo}
            <div class="mt-4 flex flex-wrap gap-2">${actions}</div>
          </article>`;
      });

    qs('#lista-anuncios').innerHTML =
      cards.join('') ||
      '<p class="text-ink-500 col-span-full text-center py-10">Nenhum anúncio com esses filtros.</p>';
  }

  /* ---------- Denúncias / bloqueios ---------- */
  function renderDenuncias() {
    const Mod = window.DeuNegocioModeration;
    const local = Mod?.load?.() || { denuncias: [], bloqueios: [], anunciosRemovidos: [] };
    const status = qs('#filtro-denuncia-status')?.value || '';
    const list = qs('#lista-denuncias');
    if (!list) return;

    const remoteDens = remote.denuncias || [];
    const merged = [...remoteDens];
    (local.denuncias || []).forEach((d) => {
      if (!merged.some((x) => String(x.id) === String(d.id))) merged.push(d);
    });
    const itens = merged.filter((d) => !status || d.status === status);
    list.innerHTML =
      itens
        .map((d) => {
          const quando = d.criadoEm ? new Date(d.criadoEm).toLocaleString('pt-BR') : '—';
          return `
          <article class="bg-white rounded-xl border border-ink-200 p-5">
            <div class="flex items-start justify-between gap-3">
              <div>
                <p class="text-xs font-semibold uppercase tracking-wide text-red-700">Denúncia · ${escapeHtml(d.motivo || '—')}</p>
                <h3 class="mt-1 font-semibold text-lg">${escapeHtml(d.anuncioTitulo || 'Anúncio #' + d.anuncioId)}</h3>
                <p class="text-sm text-ink-500 mt-1">Anunciante: ${escapeHtml(d.anuncianteNome || '—')} · ${escapeHtml(d.anuncianteEmail || 'sem e-mail')}</p>
                <p class="text-sm text-ink-500">Denunciante: ${escapeHtml(d.reporterEmail || '—')}</p>
                <p class="text-sm text-ink-600 mt-2">${escapeHtml(d.detalhe || 'Sem detalhes adicionais.')}</p>
                <p class="text-xs text-ink-400 mt-2">${escapeHtml(quando)} · ${badge(d.status || 'aberta')}</p>
              </div>
            </div>
            <div class="mt-4 flex flex-wrap gap-2">
              <button class="btn btn-danger" data-act="excluir-anuncio-den" data-id="${escapeHtml(d.anuncioId)}" data-den="${escapeHtml(d.id)}" data-email="${escapeHtml(d.anuncianteEmail || '')}">Bloquear anúncio</button>
              <button class="btn btn-danger" data-act="bloquear-email" data-email="${escapeHtml(d.anuncianteEmail || '')}" data-den="${escapeHtml(d.id)}" ${d.anuncianteEmail ? '' : 'disabled'}>Bloquear usuário</button>
              <button class="btn btn-ghost" data-act="resolver-den" data-den="${escapeHtml(d.id)}">Marcar resolvida</button>
              <button class="btn btn-ghost" data-act="descartar-den" data-den="${escapeHtml(d.id)}">Descartar</button>
            </div>
          </article>`;
        })
        .join('') ||
      '<p class="text-ink-500 text-center py-8">Nenhuma denúncia.</p>';

    const bloqueios = local.bloqueios || [];
    qs('#tbody-bloqueios').innerHTML =
      bloqueios
        .map(
          (b) => `
        <tr class="border-t border-ink-100">
          <td class="px-4 py-3 font-medium">${escapeHtml(b.email)}</td>
          <td class="px-4 py-3 text-ink-600">${escapeHtml(b.motivo || '—')}</td>
          <td class="px-4 py-3 text-xs text-ink-500">${b.em ? escapeHtml(new Date(b.em).toLocaleString('pt-BR')) : '—'}</td>
          <td class="px-4 py-3">
            <button class="btn btn-primary" data-act="liberar-email" data-email="${escapeHtml(b.email)}">Liberar</button>
          </td>
        </tr>`
        )
        .join('') ||
      '<tr><td colspan="4" class="px-4 py-8 text-center text-ink-500">Nenhum login bloqueado.</td></tr>';
  }

  /* ---------- Tickets de suporte ---------- */
  function ticketTipoLabel(tipo) {
    if (tipo === 'sugestao') return 'Sugestão';
    if (tipo === 'reclamacao') return 'Reclamação/Bug';
    return 'Outros';
  }

  function ticketGrupoDe(t) {
    if (t.suporteGrupo) return t.suporteGrupo;
    const tipo = String(t.usuarioTipo || '').toLowerCase();
    const isAnunciante = tipo === 'anunciante' || tipo === 'ambos';
    if (!isAnunciante) return 'cliente';
    if (t.anunciantePagante) return 'anunciante_pagante';
    return 'anunciante_gratis';
  }

  function ticketGrupoLabel(grupo) {
    if (grupo === 'anunciante_pagante') return 'Anunciantes que pagaram (taxa ou pacote)';
    if (grupo === 'anunciante_gratis') return 'Anunciantes sem compra';
    return 'Clientes';
  }

  function ticketCardHtml(t) {
    const quando = t.data || t.criadoEm
      ? new Date(t.data || t.criadoEm).toLocaleString('pt-BR')
      : '—';
    const grupo = ticketGrupoDe(t);
    const seloPagante =
      grupo === 'anunciante_pagante'
        ? '<span class="ml-2 text-[10px] font-bold uppercase tracking-wide text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">Pagante</span>'
        : grupo === 'anunciante_gratis'
          ? '<span class="ml-2 text-[10px] font-bold uppercase tracking-wide text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">Sem compra</span>'
          : '<span class="ml-2 text-[10px] font-bold uppercase tracking-wide text-sky-800 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full">Cliente</span>';
    return `
          <article class="bg-white rounded-xl border border-ink-200 p-5">
            <div class="flex items-start justify-between gap-3">
              <div>
                <p class="text-xs font-semibold uppercase tracking-wide text-brand-700">Ticket · ${escapeHtml(ticketTipoLabel(t.tipo))}${seloPagante}</p>
                <h3 class="mt-1 font-semibold text-lg">${escapeHtml(t.usuarioNome || 'Usuário')} · ${escapeHtml(t.usuarioEmail || t.id_usuario || '—')}</h3>
                <p class="text-sm text-ink-500 mt-1">Perfil: ${escapeHtml(t.usuarioTipo || '—')} · ID: ${escapeHtml(t.id_usuario || '—')}</p>
                <p class="text-sm text-ink-700 mt-3 whitespace-pre-wrap">${escapeHtml(t.mensagem || '—')}</p>
                ${
                  t.resposta
                    ? `<div class="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"><strong>Resposta enviada:</strong><p class="mt-1 whitespace-pre-wrap">${escapeHtml(t.resposta)}</p></div>`
                    : `<div class="mt-3">
                        <label class="text-xs font-semibold text-ink-500">Responder ao usuário</label>
                        <textarea class="input mt-1" rows="3" data-ticket-reply="${escapeHtml(t.id)}" placeholder="Escreva a resposta que o usuário verá no app…"></textarea>
                      </div>`
                }
                <p class="text-xs text-ink-400 mt-2">${escapeHtml(quando)} · ${badge(t.status || 'aberta')}</p>
              </div>
            </div>
            <div class="mt-4 flex flex-wrap gap-2">
              ${
                t.resposta
                  ? ''
                  : `<button class="btn btn-primary" data-act="responder-ticket" data-ticket="${escapeHtml(t.id)}">Enviar resposta</button>`
              }
              <button class="btn btn-ghost" data-act="resolver-ticket" data-ticket="${escapeHtml(t.id)}">Marcar resolvida</button>
              <button class="btn btn-ghost" data-act="descartar-ticket" data-ticket="${escapeHtml(t.id)}">Descartar</button>
            </div>
          </article>`;
  }

  function renderTicketsSuporte() {
    const Mod = window.DeuNegocioModeration;
    const local = Mod?.load?.() || { tickets_suporte: [] };
    const status = qs('#filtro-ticket-status')?.value || '';
    const tipo = qs('#filtro-ticket-tipo')?.value || '';
    const grupoFiltro = qs('#filtro-ticket-grupo')?.value || '';
    const list = qs('#lista-tickets-suporte');
    if (!list) return;

    const remoteTickets = remote.tickets_suporte || [];
    const merged = [...remoteTickets];
    (local.tickets_suporte || []).forEach((t) => {
      if (!merged.some((x) => String(x.id) === String(t.id))) merged.push(t);
    });

    const itens = merged.filter((t) => {
      if (status && t.status !== status) return false;
      if (tipo && t.tipo !== tipo) return false;
      const g = ticketGrupoDe(t);
      if (grupoFiltro && g !== grupoFiltro) return false;
      return true;
    });

    const grupos = [
      { id: 'cliente', items: [] },
      { id: 'anunciante_gratis', items: [] },
      { id: 'anunciante_pagante', items: [] },
    ];
    itens.forEach((t) => {
      const g = ticketGrupoDe(t);
      const bucket = grupos.find((x) => x.id === g) || grupos[0];
      bucket.items.push(t);
    });

    const visible = grupoFiltro ? grupos.filter((g) => g.id === grupoFiltro) : grupos;

    list.innerHTML =
      visible
        .map((g) => {
          const cards =
            g.items.map(ticketCardHtml).join('') ||
            `<p class="text-ink-500 text-sm py-4">Nenhum ticket neste grupo.</p>`;
          return `
          <section class="space-y-3">
            <div class="flex items-center justify-between gap-2 border-b border-ink-100 pb-2">
              <h3 class="font-bold text-base text-ink-800">${escapeHtml(ticketGrupoLabel(g.id))}</h3>
              <span class="text-xs font-semibold text-ink-500">${g.items.length}</span>
            </div>
            <div class="space-y-3">${cards}</div>
          </section>`;
        })
        .join('') ||
      '<p class="text-ink-500 text-center py-8">Nenhum ticket de suporte.</p>';
  }

  /* ---------- Saldos ---------- */
  function renderSaldos() {
    if (!qs('#tbody-saldos')) return;
    const rows = db.saldos.map((s) => {
      const ass = db.assinaturas.find((a) => a.id === s.assinatura_id);
      const pct = Math.round((s.usados / Math.max(1, s.cota_total)) * 100);
      return `
        <tr class="border-t border-ink-100">
          <td class="px-4 py-3 font-medium">${userName(s.usuario_id)}</td>
          <td class="px-4 py-3">${s.mes_referencia}</td>
          <td class="px-4 py-3">${s.cota_total}</td>
          <td class="px-4 py-3">
            <div class="flex items-center gap-2">
              <span>${s.usados}</span>
              <div class="progress-track w-24"><div class="progress-fill" style="width:${pct}%"></div></div>
            </div>
          </td>
          <td class="px-4 py-3 font-semibold ${s.restantes === 0 ? 'text-red-600' : 'text-brand-700'}">${s.restantes}</td>
          <td class="px-4 py-3">${ass ? badge(ass.status_pagamento) : '—'}</td>
        </tr>`;
    });

    qs('#tbody-saldos').innerHTML =
      rows.join('') ||
      '<tr><td colspan="6" class="px-4 py-8 text-center text-ink-500">Sem saldos registrados.</td></tr>';
  }

  async function syncFromApi() {
    const Api = window.DeuNegocioAdminApi;
    if (!Api?.fetchOverview) return;
    try {
      const data = await Api.fetchOverview();
      remote = {
        usuarios: data.usuarios || [],
        tickets_suporte: data.tickets_suporte || [],
        denuncias: data.denuncias || [],
        anuncios_bloqueados: data.anuncios_bloqueados || [],
        syncedAt: data.geradoEm || new Date().toISOString(),
        erro: null,
      };
      const status = qs('#api-sync-status');
      if (status) {
        status.textContent = `API OK · ${new Date(remote.syncedAt).toLocaleString('pt-BR')} · ${remote.usuarios.length} usuários · ${remote.tickets_suporte.length} tickets · ${remote.denuncias.length} denúncias`;
        status.classList.remove('text-red-600');
        status.classList.add('text-emerald-700');
      }
    } catch (err) {
      remote.erro = err?.message || 'Falha ao sincronizar API';
      const status = qs('#api-sync-status');
      if (status) {
        status.textContent = `API offline: ${remote.erro}`;
        status.classList.add('text-red-600');
        status.classList.remove('text-emerald-700');
      }
    }
  }

  function renderAll() {
    qs('#mes-ref').textContent = `Mês de referência: ${mesAtual()}`;
    void (async () => {
      await syncFromApi();
      await Promise.all([loadFinanceiro(), loadConfig(), loadBlacklist()]);
      renderFinanceiro();
      renderConfig();
      renderBlacklist();
      renderDenuncias();
      renderTicketsSuporte();
    })();
  }

  /* ---------- Modal ---------- */
  function openModal(anuncioId) {
    rejectTargetId = anuncioId;
    qs('#modal-motivo').value = '';
    qs('#modal').classList.remove('hidden');
    qs('#modal').classList.add('flex');
  }

  function closeModal() {
    rejectTargetId = null;
    qs('#modal').classList.add('hidden');
    qs('#modal').classList.remove('flex');
  }

  /* ---------- Eventos ---------- */
  qsa('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => showView(btn.dataset.view));
  });

  qs('#btn-reset').addEventListener('click', () => {
    if (confirm('Limpar dados locais do painel? Usuários/tickets da API continuam no backend.')) {
      db = Store.reset();
      renderAll();
    }
  });

  qs('#btn-refresh-financeiro')?.addEventListener('click', () => {
    void (async () => {
      await loadFinanceiro();
      renderFinanceiro();
    })();
  });

  qs('#btn-refresh-config')?.addEventListener('click', () => {
    void (async () => {
      await loadConfig();
      renderConfig();
    })();
  });

  qs('#btn-refresh-blacklist')?.addEventListener('click', () => {
    void (async () => {
      await loadBlacklist();
      renderBlacklist();
    })();
  });

  qs('#btn-credito-manual')?.addEventListener('click', () => {
    void (async () => {
      const usuarioId = Number(qs('#credito-usuario-id')?.value);
      const productId = qs('#credito-produto')?.value || 'taxa_mensal_10';
      const motivo = (qs('#credito-motivo')?.value || '').trim();
      if (!usuarioId) {
        alert('Informe o ID do usuário.');
        return;
      }
      if (motivo.length < 5) {
        alert('Informe um motivo claro (mín. 5 caracteres).');
        return;
      }
      if (
        !confirm(
          'Confirma crédito emergencial? Use apenas se o usuário já pagou na Play e o sync falhou.'
        )
      ) {
        return;
      }
      try {
        const r = await window.DeuNegocioAdminApi.postCreditoManual({
          usuarioId,
          productId,
          motivo,
        });
        alert(r.aviso || 'Crédito aplicado.');
        qs('#credito-motivo').value = '';
        await loadFinanceiro();
        renderFinanceiro();
      } catch (err) {
        alert(err?.message || 'Falha ao conceder crédito');
      }
    })();
  });

  qs('#form-config')?.addEventListener('submit', (e) => {
    e.preventDefault();
    void (async () => {
      const config = {};
      Object.keys(CONFIG_LABELS).forEach((k) => {
        const el = qs(`#cfg-${k}`);
        if (el) config[k] = el.value;
      });
      try {
        remote.config = await window.DeuNegocioAdminApi.saveConfig(config);
        alert('Configurações salvas. O app aplica no próximo boot / sync.');
        renderConfig();
      } catch (err) {
        alert(err?.message || 'Falha ao salvar');
      }
    })();
  });

  [
    '#filtro-usuario-q',
    '#filtro-usuario-tipo',
    '#filtro-usuario-status',
    '#filtro-pag-status',
    '#filtro-anuncio-status',
    '#filtro-anuncio-cat',
    '#filtro-anuncio-regiao',
    '#filtro-anuncio-estado',
    '#filtro-anuncio-cidade',
    '#filtro-denuncia-status',
    '#filtro-ticket-status',
    '#filtro-ticket-tipo',
    '#filtro-ticket-grupo',
  ].forEach((sel) => {
    const el = qs(sel);
    if (!el) return;
    const evt = el.tagName === 'INPUT' ? 'input' : 'change';
    el.addEventListener(evt, () => {
      if (sel === '#filtro-anuncio-regiao') syncEstados();
      renderAll();
    });
  });

  qs('#btn-refresh-mod')?.addEventListener('click', () => renderAll());
  qs('#btn-refresh-tickets')?.addEventListener('click', () => renderAll());

  document.body.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const act = btn.dataset.act;
    const Mod = window.DeuNegocioModeration;

    switch (act) {
      case 'ativar':
        db = Store.liberarUsuario(db, id);
        break;
      case 'suspender':
        db = Store.setUsuarioStatus(db, id, 'suspenso');
        break;
      case 'bloquear': {
        const u = Store.usuario(db, id);
        const motivo = prompt('Motivo do bloqueio de login:', 'Violação das regras da plataforma') || 'Bloqueado pelo admin';
        db = Store.bloquearUsuario(db, id, motivo);
        if (u?.email) Mod?.bloquearLogin?.(u.email, motivo, 'admin');
        break;
      }
      case 'validar-pag':
        db = Store.validarPagamento(db, id);
        break;
      case 'cancelar-pag':
        db = Store.rejeitarPagamento(db, id);
        break;
      case 'aprovar':
        db = Store.moderarAnuncio(db, id, 'aprovado', null);
        break;
      case 'pausar':
        db = Store.moderarAnuncio(db, id, 'pausado', null);
        break;
      case 'rejeitar':
        openModal(id);
        return;
      case 'excluir-anuncio':
      case 'excluir-anuncio-den':
        if (!confirm('Bloquear este anúncio? Ele some do feed do app.')) return;
        void (async () => {
          try {
            await window.DeuNegocioAdminApi?.blockAnuncio?.(
              btn.dataset.id,
              'Removido pela moderação',
              btn.dataset.email || ''
            );
          } catch (_) {}
          db = Store.excluirAnuncio(db, id);
          Mod?.removerAnuncio?.(btn.dataset.id || id);
          if (btn.dataset.den) {
            try {
              await window.DeuNegocioAdminApi?.patchDenuncia?.(btn.dataset.den, 'resolvida');
            } catch (_) {}
            Mod?.setDenunciaStatus?.(btn.dataset.den, 'resolvida');
          }
          renderAll();
        })();
        return;
      case 'bloquear-email': {
        const email = btn.dataset.email;
        if (!email) break;
        const motivo = prompt('Motivo do bloqueio:', 'Denúncia procedente') || 'Bloqueado por denúncia';
        void (async () => {
          const apiUser = (remote.usuarios || []).find(
            (u) => String(u.email).toLowerCase() === String(email).toLowerCase()
          );
          if (apiUser?.id) {
            try {
              await window.DeuNegocioAdminApi?.blockUser?.(apiUser.id, {
                modo: 'definitivo',
                motivo,
              });
            } catch (_) {}
          }
          Mod?.bloquearLogin?.(email, motivo, 'denuncia');
          const user = db.usuarios.find((u) => String(u.email).toLowerCase() === String(email).toLowerCase());
          if (user) db = Store.bloquearUsuario(db, user.id, motivo);
          if (btn.dataset.den) {
            try {
              await window.DeuNegocioAdminApi?.patchDenuncia?.(btn.dataset.den, 'resolvida');
            } catch (_) {}
            Mod?.setDenunciaStatus?.(btn.dataset.den, 'resolvida');
          }
          renderAll();
        })();
        return;
      }
      case 'api-block-dias':
        void (async () => {
          const dias = Number(btn.dataset.dias) || 7;
          const motivo =
            prompt(`Motivo do bloqueio por ${dias} dias:`, 'Violação das regras') ||
            'Bloqueado pelo admin';
          try {
            await window.DeuNegocioAdminApi?.blockUser?.(id, { modo: 'dias', dias, motivo });
          } catch (err) {
            alert(err?.message || 'Falha ao bloquear');
          }
          renderAll();
        })();
        return;
      case 'api-block-def':
        void (async () => {
          const motivo =
            prompt('Motivo do bloqueio definitivo:', 'Violação grave das regras') ||
            'Bloqueado permanentemente';
          try {
            await window.DeuNegocioAdminApi?.blockUser?.(id, { modo: 'definitivo', motivo });
          } catch (err) {
            alert(err?.message || 'Falha ao bloquear');
          }
          renderAll();
        })();
        return;
      case 'api-liberar':
        void (async () => {
          try {
            await window.DeuNegocioAdminApi?.blockUser?.(id, { modo: 'liberar' });
          } catch (err) {
            alert(err?.message || 'Falha ao liberar');
          }
          renderAll();
        })();
        return;
      case 'liberar-reuso':
        void (async () => {
          if (
            !confirm(
              'Liberar reuso deste e-mail/documento? Só faça se for caso legítimo (lojista honesto).'
            )
          ) {
            return;
          }
          try {
            await window.DeuNegocioAdminApi.liberarBlacklist(btn.dataset.id);
            await loadBlacklist();
            renderBlacklist();
          } catch (err) {
            alert(err?.message || 'Falha ao liberar');
          }
        })();
        return;
      case 'responder-ticket':
        void (async () => {
          const ta = document.querySelector(`textarea[data-ticket-reply="${btn.dataset.ticket}"]`);
          const resposta = (ta?.value || '').trim();
          if (resposta.length < 2) {
            alert('Escreva a resposta para o usuário.');
            return;
          }
          try {
            await window.DeuNegocioAdminApi?.patchTicket?.(btn.dataset.ticket, 'resolvida', resposta);
          } catch (err) {
            alert(err?.message || 'Falha ao enviar resposta');
            return;
          }
          renderAll();
        })();
        return;
      case 'liberar-email':
        Mod?.liberarLogin?.(btn.dataset.email);
        {
          const user = db.usuarios.find(
            (u) => String(u.email).toLowerCase() === String(btn.dataset.email || '').toLowerCase()
          );
          if (user) db = Store.liberarUsuario(db, user.id);
          const apiUser = (remote.usuarios || []).find(
            (u) => String(u.email).toLowerCase() === String(btn.dataset.email || '').toLowerCase()
          );
          if (apiUser?.id) {
            void window.DeuNegocioAdminApi?.blockUser?.(apiUser.id, { modo: 'liberar' });
          }
        }
        break;
      case 'resolver-den':
        void (async () => {
          try {
            await window.DeuNegocioAdminApi?.patchDenuncia?.(btn.dataset.den, 'resolvida');
          } catch (_) {}
          Mod?.setDenunciaStatus?.(btn.dataset.den, 'resolvida');
          renderAll();
        })();
        return;
      case 'descartar-den':
        void (async () => {
          try {
            await window.DeuNegocioAdminApi?.patchDenuncia?.(btn.dataset.den, 'descartada');
          } catch (_) {}
          Mod?.setDenunciaStatus?.(btn.dataset.den, 'descartada');
          renderAll();
        })();
        return;
      case 'resolver-ticket':
        void (async () => {
          try {
            await window.DeuNegocioAdminApi?.patchTicket?.(btn.dataset.ticket, 'resolvida');
          } catch (_) {}
          Mod?.setTicketSuporteStatus?.(btn.dataset.ticket, 'resolvida');
          renderAll();
        })();
        return;
      case 'descartar-ticket':
        void (async () => {
          try {
            await window.DeuNegocioAdminApi?.patchTicket?.(btn.dataset.ticket, 'descartada');
          } catch (_) {}
          Mod?.setTicketSuporteStatus?.(btn.dataset.ticket, 'descartada');
          renderAll();
        })();
        return;
      default:
        return;
    }
    renderAll();
  });

  qs('#modal-cancel').addEventListener('click', closeModal);
  qs('#modal-confirm').addEventListener('click', () => {
    const motivo = qs('#modal-motivo').value.trim() || 'Rejeitado pela moderação.';
    if (rejectTargetId != null) {
      db = Store.moderarAnuncio(db, rejectTargetId, 'rejeitado', motivo);
    }
    closeModal();
    renderAll();
  });
  qs('#modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal') closeModal();
  });

  /* ---------- Boot ---------- */
  fillLocationFilters();
  syncEstados();
  showView('financeiro');
})();
