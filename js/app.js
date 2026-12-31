// ============================================================
// EVERMOON SMP 2027 — FRONTEND SPA APPLICATION
// Tidak ada password admin, API key, atau GitHub token di sini.
// Semua operasi tulis berjalan melalui Vercel Serverless API (/api/*).
// ============================================================

(function () {
  "use strict";

  const CFG = window.EVERMOON_CONFIG || {
    minecraft: { name: "EVERMOON SMP", ip: "", port: "" },
    whatsappUrl: "https://chat.whatsapp.com/H3Ib6w3Mriz6zB7sEKYFih?s=cl&p=a&iam=2",
    ai: { endpoint: "/api/mascot-chat" },
  };

  const VALID_ROUTES = [
    "home",
    "evernews",
    "announcements",
    "leaderboard",
    "community",
    "admin-login",
    "admin",
  ];

  const I18N = {
    id: {
      nav_home: "Home",
      nav_news: "EverNews",
      nav_ann: "Announcement",
      nav_lb: "Leaderboard",
      nav_comm: "Community",
      nav_admin: "Admin Login",
      nav_dashboard: "Dashboard",
      hero_title_1: "Explore Beyond",
      hero_desc:
        "Pusat resmi komunitas EVERMOON SMP. Baca kabar EverNews terbaru, pantau pengumuman server, cek ranking kekayaan pemain, dan terhubung langsung dengan komunitas tanpa perlu registrasi akun member.",
    },
    en: {
      nav_home: "Home",
      nav_news: "EverNews",
      nav_ann: "Announcement",
      nav_lb: "Leaderboard",
      nav_comm: "Community",
      nav_admin: "Admin Login",
      nav_dashboard: "Dashboard",
      hero_title_1: "Explore Beyond",
      hero_desc:
        "Official hub for EVERMOON SMP. Read the latest EverNews, track server announcements, check the real Minecraft wealth leaderboard, and connect with the community with no member signup required.",
    },
  };

  const state = {
    route: "home",
    lang: localStorage.getItem("evermoon_lang") || "id",
    theme: localStorage.getItem("evermoon_theme") || "dark",
    news: [],
    announcements: [],
    legacyContent: { news: [], articles: [], announcements: [], events: [] },
    adminNews: [],
    adminAnnouncements: [],
    adminPoints: [],
    adminLogs: [],
    newsFilter: "ALL",
    annFilter: "ALL",
    leaderboard: {
      mode: "points",
      integration: { connected: false, currency: "Coins", note: "" },
      top3: [],
      items: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
      query: "",
    },
    adminUser: null,
    pendingPointTx: null,
    modalOpen: false,
  };

  // ======================== HELPERS ========================
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeImgSrc(url) {
    const u = String(url || "").trim();
    if (!u || /^data:/i.test(u)) return "";
    if (/^\/(uploads|assets)\/[a-zA-Z0-9._\-\/]+$/.test(u) && !u.includes("..")) return u;
    if (/^https:\/\/[a-zA-Z0-9.-]+(\/[^\s"'<>]*)?$/i.test(u)) return u;
    return "";
  }

  function avatarUrl(playerName) {
    const safe = encodeURIComponent(String(playerName || "Steve").trim());
    return `https://mc-heads.net/avatar/${safe}/64`;
  }

  function formatNumber(val) {
    const n = Number(val) || 0;
    return n.toLocaleString("id-ID");
  }

  function formatDateTime(iso) {
    if (!iso) return "-";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function showToast(msg) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.remove("show"), 2800);
  }

  function setStatus(id, msg, type = "") {
    const el = $(id);
    if (!el) return;
    el.textContent = msg || "";
    el.className = `status-msg ${type}`.trim();
  }

  // ======================== THEME & I18N ========================
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme);
    const btn = $("#theme-toggle-btn");
    if (btn) {
      btn.innerHTML = state.theme === "dark"
        ? `<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`
        : `<svg class="ico" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
    }
  }

  function applyLang() {
    const dict = I18N[state.lang] || I18N.id;
    $$("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (dict[key]) el.textContent = dict[key];
    });
    const btn = $("#lang-toggle-btn");
    if (btn) btn.textContent = state.lang.toUpperCase();
    updateAdminNavLabel();
  }

  function updateAdminNavLabel() {
    const dict = I18N[state.lang] || I18N.id;
    const label = state.adminUser ? dict.nav_dashboard : dict.nav_admin;
    const route = state.adminUser ? "admin" : "admin-login";
    ["#nav-admin-btn", "#mobile-admin-btn"].forEach((sel) => {
      const el = $(sel);
      if (el) {
        el.textContent = label;
        el.setAttribute("data-route", route);
      }
    });
  }

  // ======================== ROUTER ========================
  function navigate(route) {
    let target = String(route || "home").replace(/^#/, "").trim() || "home";
    if (target === "news") target = "evernews";
    if (target === "admin" && !state.adminUser) target = "admin-login";

    if (!VALID_ROUTES.includes(target)) {
      target = "notfound";
    }

    state.route = target;
    $$(".view").forEach((v) => v.classList.remove("active"));
    const activeView = $(`#view-${target}`) || $("#view-notfound");
    if (activeView) activeView.classList.add("active");

    $$(".nav-link").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-route") === target);
    });

    $("#mobile-drawer")?.classList.remove("open");
    if (location.hash !== `#${target}`) {
      history.replaceState(null, "", `#${target}`);
    }

    if (target === "leaderboard") {
      loadLeaderboard();
    } else if (target === "admin" && state.adminUser) {
      loadAdminData();
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ======================== PUBLIC DATA LOADING ========================
  async function safeFetchJson(url) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async function loadPublicData() {
    const [newsApi, annApi, legacyFile] = await Promise.all([
      safeFetchJson("/api/evernews"),
      safeFetchJson("/api/announcements"),
      safeFetchJson("data/content.json"),
    ]);

    if (newsApi && Array.isArray(newsApi.items)) {
      state.news = newsApi.items;
    } else {
      const newsFile = await safeFetchJson("data/evernews.json");
      state.news = Array.isArray(newsFile?.items)
        ? newsFile.items.filter((i) => (i.status || "published") === "published")
        : [];
    }

    if (annApi && Array.isArray(annApi.items)) {
      state.announcements = annApi.items;
    } else {
      const annFile = await safeFetchJson("data/announcements.json");
      state.announcements = Array.isArray(annFile?.items)
        ? annFile.items.filter((i) => (i.status || "published") === "published")
        : [];
    }

    if (legacyFile && typeof legacyFile === "object") {
      state.legacyContent = {
        news: Array.isArray(legacyFile.news) ? legacyFile.news : [],
        articles: Array.isArray(legacyFile.articles) ? legacyFile.articles : [],
        announcements: Array.isArray(legacyFile.announcements) ? legacyFile.announcements : [],
        events: Array.isArray(legacyFile.events) ? legacyFile.events : [],
      };
    }

    renderHome();
    renderEverNews();
    renderAnnouncements();
    renderLegacyCommunity();
    loadLeaderboard();
  }

  async function loadLeaderboard(pageOverride) {
    const mode = state.leaderboard.mode === "wealth" ? "wealth" : "points";
    const page = pageOverride || state.leaderboard.pagination.page || 1;
    const q = state.leaderboard.query || "";
    const params = new URLSearchParams({ scope: mode, page: String(page), limit: "10" });
    if (q) params.set("q", q);

    let data = await safeFetchJson(`/api/leaderboard?${params.toString()}`);
    if (!data) {
      const raw = await safeFetchJson("data/leaderboard.json");
      if (mode === "points") {
        const pts = Array.isArray(raw?.internalPoints) ? raw.internalPoints : [];
        const ranked = pts
          .filter((e) => e && e.playerName && Number.isFinite(Number(e.points)))
          .sort((a, b) => Number(b.points) - Number(a.points))
          .map((e, i) => ({ ...e, rank: i + 1 }));
        const filtered = q
          ? ranked.filter((p) => p.playerName.toLowerCase().includes(q.toLowerCase()))
          : ranked;
        data = {
          scope: "points",
          updatedAt: raw?.updatedAt || null,
          top3: ranked.slice(0, 3),
          items: filtered.slice(0, 10),
          pagination: { page: 1, limit: 10, total: filtered.length, totalPages: 1 },
        };
      } else {
        const feed = Array.isArray(raw?.wealthFeed) ? raw.wealthFeed : [];
        const ranked = feed
          .filter((e) => e && e.playerName && Number.isFinite(Number(e.wealth)))
          .sort((a, b) => Number(b.wealth) - Number(a.wealth))
          .map((e, i) => ({ ...e, rank: i + 1 }));
        const filtered = q
          ? ranked.filter((p) => p.playerName.toLowerCase().includes(q.toLowerCase()))
          : ranked;
        data = {
          scope: "wealth",
          integration: raw?.wealthIntegration || { connected: false, currency: "Coins" },
          top3: ranked.slice(0, 3),
          items: filtered.slice(0, 10),
          pagination: { page: 1, limit: 10, total: filtered.length, totalPages: 1 },
        };
      }
    }

    state.leaderboard.integration = data.integration || { connected: false, currency: "Coins" };
    state.leaderboard.updatedAt = data.updatedAt || null;
    state.leaderboard.top3 = Array.isArray(data.top3) ? data.top3 : [];
    state.leaderboard.items = Array.isArray(data.items) ? data.items : [];
    state.leaderboard.pagination = data.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 };

    renderLeaderboard();
  }

  // ======================== RENDERERS ========================
  function renderCardHtml(item, type) {
    const img = safeImgSrc(item.image);
    const thumb = img
      ? `<div class="card-thumb-wrap"><img class="card-thumb" src="${esc(img)}" alt="${esc(item.title)}" loading="lazy" /></div>`
      : `<div class="card-thumb-placeholder">EVERMOON / ${type === "evernews" ? "NEWS" : "INFO"}</div>`;

    return `
      <article class="glass content-card" data-open-type="${esc(type)}" data-open-id="${esc(item.id)}">
        ${thumb}
        <div class="card-body">
          <div class="card-meta">
            <span class="badge">${esc(item.category || "Umum")}</span>
            <span>${esc(item.date || "")}</span>
          </div>
          <h3 class="card-title">${esc(item.title)}</h3>
          <p class="card-desc">${esc(item.description || item.summary || "")}</p>
        </div>
      </article>
    `;
  }

  function renderPreviewList(items, type, emptyText) {
    if (!items.length) {
      return `<p style="color:var(--text-soft);font-size:0.9rem;margin:0;">${esc(emptyText)}</p>`;
    }
    return items
      .slice(0, 3)
      .map(
        (it) => `
      <button type="button" class="preview-item" data-open-type="${esc(type)}" data-open-id="${esc(it.id)}">
        <div>
          <div style="font-weight:600;font-size:0.94rem;">${esc(it.title)}</div>
          <div class="mono" style="font-size:0.72rem;color:var(--text-soft);margin-top:0.18rem;">${esc(it.category || "Umum")} · ${esc(it.date || "")}</div>
        </div>
        <svg class="ico ico-sm" style="color:var(--brand-orange-light);" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
      </button>
    `
      )
      .join("");
  }

  function renderHome() {
    $("#stat-news-count").textContent = String(state.news.length);
    $("#stat-ann-count").textContent = String(state.announcements.length);
    $("#home-news-preview").innerHTML = renderPreviewList(
      state.news,
      "evernews",
      "Belum ada EverNews yang dipublikasikan."
    );
    $("#home-ann-preview").innerHTML = renderPreviewList(
      state.announcements,
      "announcements",
      "Belum ada pengumuman yang dipublikasikan."
    );
  }

  function renderEverNews() {
    const grid = $("#evernews-grid");
    const list =
      state.newsFilter === "ALL"
        ? state.news
        : state.news.filter((it) => it.category === state.newsFilter);

    if (!list.length) {
      grid.innerHTML = `
        <div class="glass empty-state" style="grid-column:1/-1;">
          <img src="assets/mascot-book.png" alt="Belum ada berita" />
          <h3>Belum Ada EverNews</h3>
          <p>Administrator belum memublikasikan berita pada kategori ini.</p>
        </div>`;
      return;
    }
    grid.innerHTML = list.map((it) => renderCardHtml(it, "evernews")).join("");
  }

  function renderAnnouncements() {
    const grid = $("#announcements-grid");
    const list =
      state.annFilter === "ALL"
        ? state.announcements
        : state.announcements.filter((it) => it.category === state.annFilter);

    if (!list.length) {
      grid.innerHTML = `
        <div class="glass empty-state" style="grid-column:1/-1;">
          <img src="assets/mascot-book.png" alt="Belum ada pengumuman" />
          <h3>Belum Ada Announcement</h3>
          <p>Belum ada pengumuman resmi pada kategori ini.</p>
        </div>`;
      return;
    }
    grid.innerHTML = list.map((it) => renderCardHtml(it, "announcements")).join("");
  }

  function renderLeaderboard() {
    const { mode, integration, top3, items, pagination, updatedAt } = state.leaderboard;
    const isPoints = mode === "points";
    const banner = $("#wealth-integration-banner");
    const podium = $("#wealth-podium");
    const content = $("#lb-content");
    const pagWrap = $("#lb-pagination");
    const unit = isPoints ? "pts" : (integration?.currency || "Coins");
    const valOf = (p) => (isPoints ? p.points : p.wealth);

    $$("#lb-mode-tabs [data-lb-mode]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-lb-mode") === mode);
    });

    $("#stat-wealth-status").textContent = isPoints
      ? `${pagination.total} Player`
      : (integration?.connected ? "Live" : "Standby");

    $("#lb-updated-badge").textContent = isPoints
      ? (updatedAt ? `Update: ${formatDateTime(updatedAt)}` : "Sumber: Admin Point Manager")
      : (integration?.connected ? `Sync: ${formatDateTime(integration.lastSyncedAt)}` : "Sumber: BDS (Belum Sinkron)");

    if (!isPoints && (!integration?.connected || (!top3.length && !items.length))) {
      banner.style.display = "block";
      banner.innerHTML = `<strong>Status Sinkronisasi BDS:</strong> Karena server memakai <strong>Bedrock Dedicated Server (BDS)</strong>, data Wealth belum otomatis tersinkronisasi dari scoreboard / Script API server. Gunakan tab <strong>Points</strong> untuk menampilkan poin yang dikelola dari Admin Point Manager.`;
    } else {
      banner.style.display = "none";
    }

    if (!top3.length) {
      podium.innerHTML = "";
    } else {
      podium.innerHTML = top3
        .map(
          (p) => `
        <div class="glass podium-card rank-${p.rank}">
          <span class="badge ${p.rank === 1 ? "" : "badge-navy"}" style="margin-bottom:0.65rem;">#${p.rank} ${isPoints ? "Points" : "Wealth"}</span>
          <img class="skin-avatar" src="${esc(avatarUrl(p.playerName))}" alt="${esc(p.playerName)}" loading="lazy" />
          <div style="font-weight:700;font-size:1rem;">${esc(p.playerName)}</div>
          <div class="mono" style="color:var(--brand-orange-light);font-weight:600;margin-top:0.25rem;">${formatNumber(valOf(p))} ${esc(unit)}</div>
        </div>
      `
        )
        .join("");
    }

    if (!items.length) {
      content.innerHTML = `
        <div class="empty-state">
          <img src="assets/mascot-curious.png" alt="Belum ada data" />
          <h3>${isPoints ? "Belum Ada Data Points Pemain" : "Belum Ada Data Wealth BDS"}</h3>
          <p>${
            isPoints
              ? "Tambahkan poin pemain lewat Admin Dashboard → Point Manager agar langsung tampil di sini."
              : "Sinkronkan ekspor scoreboard / Script API BDS ke array <code>wealthFeed</code> di <code>data/leaderboard.json</code>."
          }</p>
        </div>`;
      pagWrap.style.display = "none";
      return;
    }

    content.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Pemain</th>
              <th>${isPoints ? "Total Points" : `Total Wealth (${esc(unit)})`}</th>
              ${isPoints ? "<th>Keterangan Terakhir</th>" : ""}
            </tr>
          </thead>
          <tbody>
            ${items
              .map(
                (p) => `
              <tr>
                <td class="mono"><strong>#${p.rank}</strong></td>
                <td>
                  <div class="player-cell">
                    <img class="skin-avatar-sm" src="${esc(avatarUrl(p.playerName))}" alt="${esc(p.playerName)}" loading="lazy" />
                    <span>${esc(p.playerName)}</span>
                  </div>
                </td>
                <td class="mono"><strong style="color:var(--brand-orange-light);">${formatNumber(valOf(p))} ${esc(unit)}</strong></td>
                ${isPoints ? `<td style="color:var(--text-muted);">${esc(p.lastReason || "-")}</td>` : ""}
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>`;

    pagWrap.style.display = "flex";
    $("#lb-page-info").textContent = `Halaman ${pagination.page} / ${pagination.totalPages} (${pagination.total} pemain)`;
    $("#lb-prev-btn").disabled = pagination.page <= 1;
    $("#lb-next-btn").disabled = pagination.page >= pagination.totalPages;
  }

  function renderLegacyCommunity() {
    const grid = $("#legacy-community-grid");
    const combined = [
      ...state.legacyContent.articles.map((a) => ({ ...a, _type: "Artikel" })),
      ...state.legacyContent.events.map((e) => ({ ...e, _type: "Acara" })),
    ];
    if (!combined.length) {
      grid.innerHTML = `<p style="color:var(--text-soft);margin:0;">Belum ada arsip artikel atau acara komunitas.</p>`;
      return;
    }
    grid.innerHTML = combined
      .map(
        (it) => `
      <div class="glass" style="padding:1.1rem;border-radius:14px;">
        <div class="card-meta" style="margin-bottom:0.4rem;">
          <span class="badge badge-navy">${esc(it._type)}</span>
          <span>${esc(it.date || "")}</span>
        </div>
        <h3 class="card-title" style="font-size:1rem;">${esc(it.title)}</h3>
        <p class="card-desc" style="margin-top:0.35rem;">${esc(it.summary || "")}</p>
      </div>`
      )
      .join("");
  }

  // ======================== DETAIL & SEARCH MODALS ========================
  function openDetail(type, id) {
    const list = type === "evernews" ? state.news : state.announcements;
    const item = list.find((it) => it.id === id);
    if (!item) return;

    const imgEl = $("#detail-img");
    const src = safeImgSrc(item.image);
    if (src) {
      imgEl.src = src;
      imgEl.style.display = "block";
    } else {
      imgEl.style.display = "none";
    }
    $("#detail-category").textContent = item.category || "Umum";
    $("#detail-date").textContent = item.date || "";
    $("#detail-title").textContent = item.title || "";
    $("#detail-body").textContent = item.content || item.description || "";
    $("#detail-modal").classList.add("open");
    state.modalOpen = true;
  }

  function renderSearch(q) {
    const term = String(q || "").trim().toLowerCase();
    const box = $("#search-results");
    if (!term) {
      box.innerHTML = `<p style="color:var(--text-soft);font-size:0.88rem;margin:0;">Masukkan kata kunci untuk mencari berita atau pengumuman.</p>`;
      return;
    }
    const hits = [
      ...state.news.map((i) => ({ ...i, _route: "evernews", _label: "EverNews" })),
      ...state.announcements.map((i) => ({ ...i, _route: "announcements", _label: "Announcement" })),
    ].filter(
      (i) =>
        String(i.title || "").toLowerCase().includes(term) ||
        String(i.description || "").toLowerCase().includes(term) ||
        String(i.category || "").toLowerCase().includes(term)
    );

    if (!hits.length) {
      box.innerHTML = `<p style="color:var(--text-soft);font-size:0.88rem;margin:0;">Tidak ada hasil untuk "${esc(term)}".</p>`;
      return;
    }
    box.innerHTML = hits
      .slice(0, 12)
      .map(
        (h) => `
      <button type="button" class="glass" data-open-type="${esc(h._route)}" data-open-id="${esc(h.id)}"
        style="text-align:left;padding:0.75rem 0.95rem;border-radius:10px;border:1px solid var(--glass-border);cursor:pointer;background:rgba(255,255,255,0.04);">
        <div style="font-weight:700;">${esc(h.title)}</div>
        <div style="font-size:0.78rem;color:var(--text-soft);">${esc(h._label)} • ${esc(h.category)} • ${esc(h.date || "")}</div>
      </button>`
      )
      .join("");
  }

  // ======================== ADMIN AUTH & DASHBOARD ========================
  async function checkAdminSession() {
    const data = await safeFetchJson("/api/admin-login");
    if (data?.authenticated && data.username) {
      state.adminUser = data.username;
    } else {
      state.adminUser = null;
    }
    updateAdminNavLabel();
  }

  async function loadAdminData() {
    if (!state.adminUser) return;
    $("#admin-user-label").textContent = state.adminUser;

    const [newsRes, annRes, ptsRes, logsRes] = await Promise.all([
      safeFetchJson("/api/evernews?all=1"),
      safeFetchJson("/api/announcements?all=1"),
      safeFetchJson("/api/leaderboard?scope=points"),
      safeFetchJson("/api/point-logs"),
    ]);

    state.adminNews = Array.isArray(newsRes?.items) ? newsRes.items : [];
    state.adminAnnouncements = Array.isArray(annRes?.items) ? annRes.items : [];
    state.adminPoints = Array.isArray(ptsRes?.players) ? ptsRes.players : [];
    state.adminLogs = Array.isArray(logsRes?.logs) ? logsRes.logs : [];

    renderAdminTables();
  }

  function renderAdminTables() {
    // EverNews Table
    const nBody = $("#admin-news-tbody");
    nBody.innerHTML = state.adminNews.length
      ? state.adminNews
          .map(
            (it) => `
        <tr>
          <td><strong>${esc(it.title)}</strong></td>
          <td>${esc(it.category)}</td>
          <td>${esc(it.date)}</td>
          <td><span class="badge ${it.status === "published" ? "badge-success" : "badge-navy"}">${esc(it.status)}</span></td>
          <td style="display:flex;gap:0.35rem;flex-wrap:wrap;">
            <button class="btn btn-secondary btn-sm" data-edit-news="${esc(it.id)}">Edit</button>
            <button class="btn btn-danger btn-sm" data-del-news="${esc(it.id)}">Hapus</button>
          </td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="5" style="color:var(--text-soft);">Belum ada berita.</td></tr>`;

    // Announcement Table
    const aBody = $("#admin-ann-tbody");
    aBody.innerHTML = state.adminAnnouncements.length
      ? state.adminAnnouncements
          .map(
            (it) => `
        <tr>
          <td><strong>${esc(it.title)}</strong></td>
          <td>${esc(it.category)}</td>
          <td>${esc(it.date)}</td>
          <td><span class="badge ${it.status === "published" ? "badge-success" : "badge-navy"}">${esc(it.status)}</span></td>
          <td style="display:flex;gap:0.35rem;flex-wrap:wrap;">
            <button class="btn btn-secondary btn-sm" data-edit-ann="${esc(it.id)}">Edit</button>
            <button class="btn btn-danger btn-sm" data-del-ann="${esc(it.id)}">Hapus</button>
          </td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="5" style="color:var(--text-soft);">Belum ada pengumuman.</td></tr>`;

    renderAdminPointsTable();
    renderAdminLogsTable();
    renderAdminLegacyTable();
  }

  function renderAdminPointsTable() {
    const q = ($("#pt-search-input")?.value || "").trim().toLowerCase();
    const list = q
      ? state.adminPoints.filter((p) => String(p.playerName || "").toLowerCase().includes(q))
      : state.adminPoints;
    const body = $("#admin-points-tbody");
    body.innerHTML = list.length
      ? list
          .map(
            (p) => `
        <tr>
          <td><strong>${esc(p.playerName)}</strong></td>
          <td><span class="badge">${formatNumber(p.points)} pts</span></td>
          <td>${esc(p.lastReason || "-")}</td>
          <td>${esc(formatDateTime(p.updatedAt))}</td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="4" style="color:var(--text-soft);">Belum ada data Internal Points pemain.</td></tr>`;
  }

  function renderAdminLogsTable() {
    const q = ($("#log-search-input")?.value || "").trim().toLowerCase();
    const act = ($("#log-action-filter")?.value || "").trim().toLowerCase();
    let list = [...state.adminLogs];
    if (act) list = list.filter((l) => l.action === act);
    if (q) {
      list = list.filter(
        (l) =>
          String(l.playerName || "").toLowerCase().includes(q) ||
          String(l.reason || "").toLowerCase().includes(q) ||
          String(l.admin || "").toLowerCase().includes(q)
      );
    }
    const body = $("#admin-logs-tbody");
    body.innerHTML = list.length
      ? list
          .map(
            (l) => `
        <tr>
          <td>${esc(formatDateTime(l.timestamp))}</td>
          <td><strong>${esc(l.playerName)}</strong></td>
          <td><span class="badge ${l.action === "add" ? "badge-success" : "badge-danger"}">${l.action === "add" ? "+" : "-"}${formatNumber(l.amount)}</span></td>
          <td>${formatNumber(l.previousPoints)} → <strong>${formatNumber(l.newPoints)}</strong></td>
          <td>${esc(l.reason)}</td>
          <td>${esc(l.admin)}</td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="6" style="color:var(--text-soft);">Belum ada riwayat perubahan poin.</td></tr>`;
  }

  function renderAdminLegacyTable() {
    const body = $("#admin-legacy-tbody");
    const rows = [
      ...state.legacyContent.articles.map((a) => ({ ...a, _kind: "articles" })),
      ...state.legacyContent.events.map((e) => ({ ...e, _kind: "events" })),
    ];
    body.innerHTML = rows.length
      ? rows
          .map(
            (r) => `
        <tr>
          <td><span class="badge badge-navy">${esc(r._kind)}</span></td>
          <td>${esc(r.title)}</td>
          <td>${esc(r.date || "")}</td>
          <td><button class="btn btn-danger btn-sm" data-del-legacy="${esc(r._kind)}:${esc(r.id)}">Hapus</button></td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="4" style="color:var(--text-soft);">Belum ada artikel atau acara lama.</td></tr>`;
  }

  // ======================== IMAGE UPLOAD HELPER ========================
  function bindImageUploader({ fileInputId, previewId, urlInputId, btnId, progressId, statusId, folder }) {
    const fileInput = $(fileInputId);
    const preview = $(previewId);
    const urlInput = $(urlInputId);
    const btn = $(btnId);
    const progress = $(progressId);
    const fill = progress?.querySelector(".progress-fill");
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    const maxBytes = 3 * 1024 * 1024;

    fileInput?.addEventListener("change", () => {
      const file = fileInput.files?.[0];
      if (!file) {
        preview.style.display = "none";
        return;
      }
      if (!allowed.includes(file.type)) {
        setStatus(statusId, "Format tidak didukung. Pilih JPG, PNG, atau WebP.", "error");
        fileInput.value = "";
        preview.style.display = "none";
        return;
      }
      if (file.size > maxBytes) {
        setStatus(statusId, "Ukuran file melebihi batas 3 MB.", "error");
        fileInput.value = "";
        preview.style.display = "none";
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        preview.src = reader.result;
        preview.style.display = "block";
        setStatus(statusId, `Siap upload: ${file.name} (${Math.round(file.size / 1024)} KB)`);
      };
      reader.readAsDataURL(file);
    });

    btn?.addEventListener("click", async () => {
      const file = fileInput?.files?.[0];
      if (!file) {
        setStatus(statusId, "Pilih file gambar terlebih dahulu.", "error");
        return;
      }
      btn.disabled = true;
      progress?.classList.add("active");
      if (fill) fill.style.width = "30%";
      setStatus(statusId, "Membaca & memvalidasi gambar...");

      const base64Data = await new Promise((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ""));
        r.onerror = () => resolve("");
        r.readAsDataURL(file);
      });

      if (!base64Data) {
        btn.disabled = false;
        progress?.classList.remove("active");
        setStatus(statusId, "Gagal membaca file gambar.", "error");
        return;
      }

      if (fill) fill.style.width = "65%";
      setStatus(statusId, "Mengunggah ke GitHub Repository...");

      try {
        const res = await fetch("/api/upload-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            folder,
            filename: file.name,
            mimeType: file.type,
            dataBase64: base64Data,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        if (fill) fill.style.width = "100%";
        urlInput.value = data.url || data.path;
        setStatus(statusId, `Berhasil upload: ${data.githubPath}`, "success");
        showToast("Gambar berhasil diunggah ke GitHub!");
      } catch (err) {
        setStatus(statusId, `Upload gagal: ${err.message}`, "error");
      } finally {
        btn.disabled = false;
        setTimeout(() => {
          progress?.classList.remove("active");
          if (fill) fill.style.width = "0%";
        }, 900);
      }
    });
  }

  // ======================== CHAT MASCOT AI ========================
  function localMascotReply(text) {
    const t = text.toLowerCase();
    if (t.includes("ip") || t.includes("port") || t.includes("masuk") || t.includes("join")) {
      const ip = CFG.minecraft?.ip;
      const port = CFG.minecraft?.port;
      return ip
        ? `EVERMOON SMP khusus Minecraft Bedrock Edition!\nIP: ${ip}\nPort: ${port || "19132"}`
        : "IP & Port server belum diisi di js/config.js. Cek grup WhatsApp resmi kami di menu Community ya!";
    }
    if (t.includes("wa") || t.includes("whatsapp") || t.includes("grup")) {
      return `Kamu bisa gabung ke grup WhatsApp resmi Evermoon SMP lewat menu Community atau klik:\n${CFG.whatsappUrl}`;
    }
    if (t.includes("leaderboard") || t.includes("kaya") || t.includes("wealth")) {
      return "Wealth Leaderboard khusus menampilkan kekayaan asli pemain dari ekonomi server Minecraft, terpisah dari Internal Points admin.";
    }
    return "Halo! Server EVERMOON SMP mendukung Minecraft Bedrock Edition. Kalau AI server sedang istirahat, kamu tetap bisa cek EverNews, Announcement, atau grup WhatsApp kami!";
  }

  function appendChat(role, text) {
    const box = $("#chat-messages");
    const div = document.createElement("div");
    div.className = `chat-bubble ${role}`;
    div.textContent = text;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  // ======================== AMBIENT PARTICLES (LIGHTWEIGHT) ========================
  function initAmbient() {
    const canvas = $("#ambient-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const count = 28;
    let w = 0, h = 0, last = 0;

    function resize() {
      w = canvas.width = Math.min(window.innerWidth, 1440);
      h = canvas.height = Math.min(window.innerHeight, 900);
    }
    resize();
    window.addEventListener("resize", resize);

    const stars = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 1.6 + 0.5,
      s: Math.random() * 0.25 + 0.08,
      o: Math.random() * 0.65 + 0.2,
    }));

    function frame(ts) {
      requestAnimationFrame(frame);
      if (state.modalOpen || $("#chat-panel")?.classList.contains("open")) return;
      if (ts - last < 33) return; // Cap ~30fps untuk hemat baterai Android
      last = ts;

      ctx.clearRect(0, 0, w, h);
      const isLight = state.theme === "light";
      for (const p of stars) {
        p.y -= p.s;
        if (p.y < -4) { p.y = h + 4; p.x = Math.random() * w; }
        ctx.fillStyle = isLight
          ? `rgba(43,42,99,${p.o * 0.28})`
          : `rgba(255,189,89,${p.o})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    requestAnimationFrame(frame);
  }

  // ======================== EVENT WIRING ========================
  function init() {
    applyTheme();
    applyLang();

    // Set WhatsApp & Bedrock Server info from config.js
    const waUrl = CFG.whatsappUrl || "#";
    $("#hero-wa-link").href = waUrl;
    $("#comm-wa-link").href = waUrl;

    const ip = (CFG.minecraft?.ip || "").trim();
    const port = (CFG.minecraft?.port || "19132").trim();
    const mcDeepUrl = ip
      ? `minecraft://?addExternalServer=${encodeURIComponent(CFG.minecraft?.name || "EVERMOON SMP")}|${ip}:${port}`
      : "";
    if (ip) {
      $("#server-ip-text").textContent = `${ip}:${port}`;
    }
    ["#hero-mc-btn", "#bedrock-deeplink-btn"].forEach((sel) => {
      const btn = $(sel);
      if (!btn) return;
      if (mcDeepUrl) {
        btn.href = mcDeepUrl;
      } else {
        btn.href = "#community";
        btn.addEventListener("click", (e) => {
          e.preventDefault();
          showToast("Isi IP & Port server di js/config.js agar tombol langsung membuka Minecraft Bedrock!");
          navigate("community");
        });
      }
    });

    $("#copy-ip-btn")?.addEventListener("click", () => {
      if (!ip) return showToast("IP server belum diatur di js/config.js");
      navigator.clipboard?.writeText(`${ip}:${port}`).then(() => showToast("IP Server disalin!"));
    });

    // Global click delegation
    document.addEventListener("click", (e) => {
      const routeEl = e.target.closest("[data-route]");
      if (routeEl) {
        e.preventDefault();
        navigate(routeEl.getAttribute("data-route"));
        return;
      }

      const openEl = e.target.closest("[data-open-type][data-open-id]");
      if (openEl) {
        $("#search-modal").classList.remove("open");
        openDetail(openEl.getAttribute("data-open-type"), openEl.getAttribute("data-open-id"));
        return;
      }

      const editNews = e.target.closest("[data-edit-news]");
      if (editNews) {
        const it = state.adminNews.find((x) => x.id === editNews.getAttribute("data-edit-news"));
        if (it) {
          $("#news-id").value = it.id;
          $("#news-title").value = it.title || "";
          $("#news-category").value = it.category || "Update";
          $("#news-date").value = it.date || "";
          $("#news-status").value = it.status || "draft";
          $("#news-image-url").value = it.image || "";
          $("#news-desc").value = it.description || "";
          $("#news-content").value = it.content || "";
          $("#news-form-heading").textContent = "Edit EverNews";
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        return;
      }

      const delNews = e.target.closest("[data-del-news]");
      if (delNews) {
        deleteRecord("/api/evernews", delNews.getAttribute("data-del-news"), "#news-admin-status");
        return;
      }

      const editAnn = e.target.closest("[data-edit-ann]");
      if (editAnn) {
        const it = state.adminAnnouncements.find((x) => x.id === editAnn.getAttribute("data-edit-ann"));
        if (it) {
          $("#ann-id").value = it.id;
          $("#ann-title").value = it.title || "";
          $("#ann-category").value = it.category || "Informasi penting";
          $("#ann-date").value = it.date || "";
          $("#ann-status").value = it.status || "draft";
          $("#ann-image-url").value = it.image || "";
          $("#ann-desc").value = it.description || "";
          $("#ann-content").value = it.content || "";
          $("#ann-form-heading").textContent = "Edit Announcement";
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        return;
      }

      const delAnn = e.target.closest("[data-del-ann]");
      if (delAnn) {
        deleteRecord("/api/announcements", delAnn.getAttribute("data-del-ann"), "#ann-admin-status");
        return;
      }

      const delLegacy = e.target.closest("[data-del-legacy]");
      if (delLegacy) {
        const [kind, id] = delLegacy.getAttribute("data-del-legacy").split(":");
        if (!confirm("Hapus item ini dari content.json?")) return;
        const next = {
          ...state.legacyContent,
          [kind]: (state.legacyContent[kind] || []).filter((x) => x.id !== id),
        };
        saveLegacyContent(next);
      }
    });

    // Toggles
    $("#menu-toggle-btn")?.addEventListener("click", () => $("#mobile-drawer").classList.toggle("open"));
    $("#theme-toggle-btn")?.addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      localStorage.setItem("evermoon_theme", state.theme);
      applyTheme();
    });
    $("#lang-toggle-btn")?.addEventListener("click", () => {
      state.lang = state.lang === "id" ? "en" : "id";
      localStorage.setItem("evermoon_lang", state.lang);
      applyLang();
    });

    // Filters
    $("#news-filters")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cat]");
      if (!btn) return;
      state.newsFilter = btn.getAttribute("data-cat");
      $$("#news-filters .pill-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderEverNews();
    });
    $("#ann-filters")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cat]");
      if (!btn) return;
      state.annFilter = btn.getAttribute("data-cat");
      $$("#ann-filters .pill-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderAnnouncements();
    });

    // Leaderboard search & pagination
    let lbTimer;
    $("#lb-search-input")?.addEventListener("input", (e) => {
      clearTimeout(lbTimer);
      lbTimer = setTimeout(() => {
        state.leaderboard.query = e.target.value.trim();
        loadLeaderboard(1);
      }, 280);
    });
    $("#lb-mode-tabs")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-lb-mode]");
      if (!btn) return;
      state.leaderboard.mode = btn.getAttribute("data-lb-mode");
      loadLeaderboard(1);
    });
    $("#lb-prev-btn")?.addEventListener("click", () => loadLeaderboard(state.leaderboard.pagination.page - 1));
    $("#lb-next-btn")?.addEventListener("click", () => loadLeaderboard(state.leaderboard.pagination.page + 1));

    // Search & Detail Modals
    $("#open-search-btn")?.addEventListener("click", () => {
      $("#search-modal").classList.add("open");
      state.modalOpen = true;
      $("#search-input").focus();
      renderSearch($("#search-input").value);
    });
    $("#close-search-btn")?.addEventListener("click", () => {
      $("#search-modal").classList.remove("open");
      state.modalOpen = false;
    });
    $("#search-input")?.addEventListener("input", (e) => renderSearch(e.target.value));
    $("#close-detail-btn")?.addEventListener("click", () => {
      $("#detail-modal").classList.remove("open");
      state.modalOpen = false;
    });

    // Admin Tabs
    $$("[data-admin-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tab = btn.getAttribute("data-admin-tab");
        $$("[data-admin-tab]").forEach((b) => b.classList.toggle("active", b === btn));
        $$(".admin-panel").forEach((p) => p.classList.toggle("active", p.id === `admin-panel-${tab}`));
      });
    });

    // Default dates in forms
    const today = new Date().toISOString().slice(0, 10);
    ["#news-date", "#ann-date", "#leg-date"].forEach((s) => {
      const el = $(s);
      if (el) el.value = today;
    });

    // Admin Login Form
    $("#admin-login-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("#login-submit-btn");
      btn.disabled = true;
      setStatus("#admin-login-error", "Memverifikasi...");
      try {
        const res = await fetch("/api/admin-login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: $("#login-username").value.trim(),
            password: $("#login-password").value,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Login gagal.");
        state.adminUser = data.username;
        updateAdminNavLabel();
        $("#admin-login-form").reset();
        setStatus("#admin-login-error", "");
        showToast("Login admin berhasil!");
        navigate("admin");
      } catch (err) {
        setStatus("#admin-login-error", err.message, "error");
      } finally {
        btn.disabled = false;
      }
    });

    // Logout
    $("#admin-logout-btn")?.addEventListener("click", async () => {
      await fetch("/api/admin-logout", { method: "POST" }).catch(() => {});
      state.adminUser = null;
      updateAdminNavLabel();
      showToast("Berhasil logout.");
      navigate("home");
    });

    // Image Uploaders
    bindImageUploader({
      fileInputId: "#news-image-file",
      previewId: "#news-image-preview",
      urlInputId: "#news-image-url",
      btnId: "#news-upload-btn",
      progressId: "#news-upload-progress",
      statusId: "#news-upload-status",
      folder: "evernews",
    });
    bindImageUploader({
      fileInputId: "#ann-image-file",
      previewId: "#ann-image-preview",
      urlInputId: "#ann-image-url",
      btnId: "#ann-upload-btn",
      progressId: "#ann-upload-progress",
      statusId: "#ann-upload-status",
      folder: "announcements",
    });

    // EverNews CRUD Form
    $("#news-reset-btn")?.addEventListener("click", () => {
      $("#admin-news-form").reset();
      $("#news-id").value = "";
      $("#news-date").value = today;
      $("#news-image-preview").style.display = "none";
      $("#news-form-heading").textContent = "Buat EverNews Baru";
    });
    $("#admin-news-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = $("#news-id").value.trim();
      const payload = {
        id: id || undefined,
        title: $("#news-title").value.trim(),
        category: $("#news-category").value,
        date: $("#news-date").value,
        status: $("#news-status").value,
        image: $("#news-image-url").value.trim(),
        description: $("#news-desc").value.trim(),
        content: $("#news-content").value.trim() || $("#news-desc").value.trim(),
      };
      setStatus("#news-admin-status", "Menyimpan ke GitHub...");
      try {
        const res = await fetch("/api/evernews", {
          method: id ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Gagal menyimpan berita.");
        setStatus("#news-admin-status", "EverNews berhasil disimpan ke GitHub!", "success");
        showToast("EverNews tersimpan!");
        $("#news-reset-btn").click();
        await Promise.all([loadAdminData(), loadPublicData()]);
      } catch (err) {
        setStatus("#news-admin-status", err.message, "error");
      }
    });

    // Announcement CRUD Form
    $("#ann-reset-btn")?.addEventListener("click", () => {
      $("#admin-ann-form").reset();
      $("#ann-id").value = "";
      $("#ann-date").value = today;
      $("#ann-image-preview").style.display = "none";
      $("#ann-form-heading").textContent = "Buat Announcement Baru";
    });
    $("#admin-ann-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = $("#ann-id").value.trim();
      const payload = {
        id: id || undefined,
        title: $("#ann-title").value.trim(),
        category: $("#ann-category").value,
        date: $("#ann-date").value,
        status: $("#ann-status").value,
        image: $("#ann-image-url").value.trim(),
        description: $("#ann-desc").value.trim(),
        content: $("#ann-content").value.trim() || $("#ann-desc").value.trim(),
      };
      setStatus("#ann-admin-status", "Menyimpan ke GitHub...");
      try {
        const res = await fetch("/api/announcements", {
          method: id ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Gagal menyimpan pengumuman.");
        setStatus("#ann-admin-status", "Announcement berhasil disimpan ke GitHub!", "success");
        showToast("Announcement tersimpan!");
        $("#ann-reset-btn").click();
        await Promise.all([loadAdminData(), loadPublicData()]);
      } catch (err) {
        setStatus("#ann-admin-status", err.message, "error");
      }
    });

    // Point Manager + Confirmation Modal
    $("#admin-point-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const tx = {
        playerName: $("#pt-player").value.trim(),
        action: $("#pt-action").value,
        amount: Number.parseInt($("#pt-amount").value, 10),
        reason: $("#pt-reason").value.trim(),
      };
      if (!tx.playerName || !Number.isInteger(tx.amount) || tx.amount <= 0 || !tx.reason) {
        setStatus("#pt-admin-status", "Lengkapi nama pemain, jumlah poin valid, dan alasan.", "error");
        return;
      }
      state.pendingPointTx = tx;
      const existing = state.adminPoints.find(
        (p) => String(p.playerName || "").toLowerCase() === tx.playerName.toLowerCase()
      );
      const currentPts = existing ? Number(existing.points) || 0 : 0;
      const nextPts = tx.action === "add" ? currentPts + tx.amount : currentPts - tx.amount;

      $("#confirm-point-summary").innerHTML = `
        <div><strong>Pemain:</strong> ${esc(tx.playerName)}</div>
        <div><strong>Aksi:</strong> ${tx.action === "add" ? "Tambah poin (+)" : "Kurangi poin (-)"}</div>
        <div><strong>Jumlah:</strong> ${formatNumber(tx.amount)} pts</div>
        <div><strong>Estimasi Total:</strong> ${formatNumber(currentPts)} → <strong>${formatNumber(nextPts)}</strong> pts</div>
        <div><strong>Alasan:</strong> ${esc(tx.reason)}</div>
      `;
      $("#confirm-point-modal").classList.add("open");
      state.modalOpen = true;
    });

    $("#cancel-point-btn")?.addEventListener("click", () => {
      state.pendingPointTx = null;
      $("#confirm-point-modal").classList.remove("open");
      state.modalOpen = false;
    });

    $("#execute-point-btn")?.addEventListener("click", async () => {
      const tx = state.pendingPointTx;
      if (!tx) return;
      const btn = $("#execute-point-btn");
      btn.disabled = true;
      setStatus("#pt-admin-status", "Menyimpan poin & mencatat Audit Log...");
      try {
        const res = await fetch("/api/leaderboard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(tx),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Gagal menyimpan perubahan poin.");
        $("#admin-point-form").reset();
        setStatus(
          "#pt-admin-status",
          data.warning || `Berhasil! Transaksi untuk ${tx.playerName} tercatat di Audit Logs.`,
          "success"
        );
        showToast("Poin & Audit Log tersimpan!");
        await loadAdminData();
      } catch (err) {
        setStatus("#pt-admin-status", err.message, "error");
      } finally {
        btn.disabled = false;
        state.pendingPointTx = null;
        $("#confirm-point-modal").classList.remove("open");
        state.modalOpen = false;
      }
    });

    $("#pt-search-input")?.addEventListener("input", renderAdminPointsTable);
    $("#log-search-input")?.addEventListener("input", renderAdminLogsTable);
    $("#log-action-filter")?.addEventListener("change", renderAdminLogsTable);

    // Legacy Content Form
    $("#admin-legacy-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const kind = $("#leg-type").value;
      const item = {
        id: `${kind}-${Date.now()}`,
        title: $("#leg-title").value.trim(),
        date: $("#leg-date").value,
        summary: $("#leg-summary").value.trim(),
      };
      const next = {
        ...state.legacyContent,
        [kind]: [item, ...(state.legacyContent[kind] || [])],
      };
      saveLegacyContent(next);
    });

    // AI Chat
    const toggleChat = (open) => {
      $("#chat-panel").classList.toggle("open", open);
      if (open) $("#chat-input").focus();
    };
    $("#chat-fab")?.addEventListener("click", () => toggleChat(!$("#chat-panel").classList.contains("open")));
    $("#chat-close-btn")?.addEventListener("click", () => toggleChat(false));
    $("#open-chat-from-comm")?.addEventListener("click", () => toggleChat(true));

    $("#chat-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = $("#chat-input");
      const msg = input.value.trim();
      if (!msg) return;
      input.value = "";
      appendChat("user", msg);
      try {
        const res = await fetch(CFG.ai?.endpoint || "/api/mascot-chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: msg, systemPrompt: CFG.ai?.systemPrompt }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.reply) {
          appendChat("bot", localMascotReply(msg));
          return;
        }
        appendChat("bot", data.reply);
      } catch {
        appendChat("bot", localMascotReply(msg));
      }
    });

    // Boot
    initAmbient();
    Promise.all([checkAdminSession(), loadPublicData()]).then(() => {
      navigate(location.hash ? location.hash.slice(1) : "home");
    });
    window.addEventListener("hashchange", () => {
      navigate(location.hash ? location.hash.slice(1) : "home");
    });
  }

  async function deleteRecord(endpoint, id, statusSel) {
    if (!confirm("Yakin ingin menghapus item ini dari GitHub?")) return;
    setStatus(statusSel, "Menghapus...");
    try {
      const res = await fetch(`${endpoint}?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gagal menghapus.");
      setStatus(statusSel, "Berhasil dihapus dari GitHub.", "success");
      showToast("Item dihapus!");
      await Promise.all([loadAdminData(), loadPublicData()]);
    } catch (err) {
      setStatus(statusSel, err.message, "error");
    }
  }

  async function saveLegacyContent(nextPayload) {
    setStatus("#leg-admin-status", "Menyimpan ke data/content.json...");
    try {
      const res = await fetch("/api/save-content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextPayload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan content.json");
      state.legacyContent = nextPayload;
      setStatus("#leg-admin-status", "Berhasil disimpan ke content.json!", "success");
      $("#admin-legacy-form")?.reset();
      renderAdminLegacyTable();
      renderLegacyCommunity();
    } catch (err) {
      setStatus("#leg-admin-status", err.message, "error");
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
