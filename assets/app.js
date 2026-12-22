/*
 * AI GitHub 涨星榜 · 前端交互
 * 原生 JS，零依赖。
 * 数据源优先级：后端 /api/ranking（真实数据，缓存在 localStorage 里秒开）→ 内置演示数据（window.AIHN_DATA）。
 *
 * 榜单模型：13 个平级的一级榜单（日榜 / 周榜 / 月榜 / 上升最快 / 新星榜 + 8 个 AI 分类榜），
 * 每个榜单在 rankings[boardId] 下各自独立保存 Top 20 与周期快照（delta / 新上榜）。
 * 另有：全库搜索（全部 AI 项目）、7 天迷你柱状图、可玩性筛选、榜单变化播报、
 * 随机逛逛、URL 记住当前榜单（#board=xxx）。
 * 收藏夹、备注默认保存在浏览器 localStorage（游客模式，无需登录）；
 * 站点管理员登录后改走云端同步（仅 /api/favs，对应 CLOUD 模式）。
 */
(function () {
  "use strict";

  var CACHE_KEY = "aihn-cache-v1";
  function readCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var cached = JSON.parse(raw);
      if (cached && cached.meta && cached.boards && cached.rankings && cached.projects) return cached;
    } catch (e) {}
    return null;
  }

  /* 打开页面先秒开：有上次后端数据缓存就用缓存；本地模式无缓存退回内置演示数据 */
  var CLOUD = !!window.AIHN_CLOUD; // Cloudflare 云端部署模式：访客收藏存本地，仅管理员登录后走云端同步
  var DATA = readCache() || (CLOUD ? null : window.AIHN_DATA);
  var LIVE = !!(DATA && DATA.meta && DATA.meta.demo === false);
  var bootLoaded = false; // 云端无缓存时先拉取真实数据再初始化，避免闪现演示数据
  if (!DATA && !CLOUD) {
    document.addEventListener("DOMContentLoaded", function () {
      var el = document.getElementById("emptyState");
      if (el) {
        el.hidden = false;
        el.innerHTML = "<h3>数据未加载</h3><p>没有找到榜单数据，请确认 assets/data.js 已正确引入。</p>";
      }
    });
    return;
  }

  /* ---------------- 常量与存储 ---------------- */
  var KEYS = { favs: "aihn-favs-v2", theme: "aihn-theme", lastUpdate: "aihn-lastUpdate" };
  var BOARDS = DATA ? DATA.boards : [];
  var BOARD_IDS = BOARDS.map(function (b) { return b.id; });
  var MAX_NOTE = 120;
  var LIB_BOARD = "__library"; // 全库搜索收藏时记录的来源标识
  var DEFAULT_FEATURES = [
    { key: "demo", name: "有 Demo", desc: "README 提供可直接在线体验的 Demo / Playground，或本身就是打开即用的网页应用" },
    { key: "local", name: "本地可跑", desc: "提供可安装在自己电脑上使用的软件/工具/库（桌面客户端、CLI、Docker、pip/npm 安装等）" },
    { key: "free", name: "免 API Key", desc: "不申请 API Key、不付费也能使用核心功能" },
    { key: "ext", name: "扩展 / MCP", desc: "形态是浏览器扩展、IDE 插件、MCP 服务/客户端或 CLI 命令行工具" },
    { key: "app", name: "完整应用", desc: "面向终端用户的完整应用（网页界面、桌面软件、聊天客户端等），而非仅供开发者调用的 SDK" },
    { key: "zh", name: "支持中文", desc: "界面或文档支持中文，或专门针对中文场景优化" }
  ];
  function featureList() {
    if (DATA && DATA.features && DATA.features.keys && DATA.features.keys.length) {
      var names = DATA.features.names || {}, descs = DATA.features.descs || {};
      return DATA.features.keys.map(function (k) {
        return { key: k, name: names[k] || k, desc: descs[k] || "" };
      });
    }
    return DEFAULT_FEATURES;
  }

  var store = {
    get: function (key, fallback) {
      try {
        var raw = localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); return true; }
      catch (e) { return false; }
    }
  };

  /* ---------------- 状态 ---------------- */
  var state = {
    view: "rank",           // rank | fav
    board: "daily",         // 当前一级榜单 id（日榜 / 周榜 / 月榜 / 上升最快 / 新星榜 / 8 个分类榜）
    query: "",
    newOnly: false,
    favOnly: false,
    fullSearch: false,      // 全库搜索：不限当前榜单，搜索全部 AI 项目
    randomId: null,
    favModalId: null,       // 「收藏并写备注」弹层中的项目 id
    user: null,             // 已登录的站点管理员（仅 CLOUD 模式，固定为 airende）；空 = 游客模式
    favs: loadFavs(),       // 游客模式读浏览器本地；管理员登录后由 loadCloudFavs 换成云端收藏
    lastUpdate: loadLastUpdate(),
    editingNoteId: null,
    drafts: {}
  };

  /* ---------------- 工具函数 ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function pad2(n) { return n < 10 ? "0" + n : String(n); }
  function toDate(v) { return v instanceof Date ? v : new Date(v); }

  function fmtDateTime(v) {
    var d = toDate(v);
    if (isNaN(d.getTime())) return "—";
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) +
      " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  }
  function fmtDate(v) {
    var d = toDate(v);
    if (isNaN(d.getTime())) return "—";
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }
  function relTime(v) {
    var t = toDate(v).getTime();
    if (isNaN(t)) return "—";
    var diff = Date.now() - t;
    if (diff < 45000) return "刚刚";
    var m = Math.floor(diff / 60000);
    if (m < 60) return Math.max(m, 1) + " 分钟前";
    var h = Math.floor(m / 60);
    if (h < 24) return h + " 小时前";
    var d = Math.floor(h / 24);
    if (d === 1) return "昨天";
    if (d < 7) return d + " 天前";
    return fmtDate(v);
  }
  function fmtNum(n) {
    n = Number(n) || 0;
    if (n >= 1000) {
      var k = Math.round(n / 100) / 10;
      return (k % 1 === 0 ? String(Math.round(k)) : String(k)) + "k";
    }
    return String(n);
  }
  function fmtGrowth(n) { return "+" + fmtNum(n); }

  function boardMeta(id) {
    if (id === LIB_BOARD) return { id: LIB_BOARD, name: "全库", tab: "全库", metric: "growth", prev: "", desc: "全库 AI 项目" };
    for (var i = 0; i < BOARDS.length; i++) if (BOARDS[i].id === id) return BOARDS[i];
    return BOARDS[0];
  }
  function langColor(lang) { return DATA.languages[lang] || "#8B949E"; }
  function getFav(id) {
    for (var i = 0; i < state.favs.length; i++) if (state.favs[i].id === id) return state.favs[i];
    return null;
  }
  function isFav(id) { return !!getFav(id); }

  function loadFavs() {
    if (!DATA || !DATA.projects) return []; // 云端模式首屏尚未拉到数据时，收藏等 bootCloud 拿到 DATA 后再读
    var raw = store.get(KEYS.favs, []);
    if (!Array.isArray(raw)) return [];
    var out = [];
    raw.forEach(function (f) {
      if (!f || typeof f.id !== "string" || !DATA.projects[f.id]) return;
      if (out.some(function (x) { return x.id === f.id; })) return;
      out.push({
        id: f.id,
        savedAt: typeof f.savedAt === "string" ? f.savedAt : new Date().toISOString(),
        note: typeof f.note === "string" ? f.note.slice(0, MAX_NOTE) : "",
        board: (f.board === LIB_BOARD || BOARD_IDS.indexOf(f.board) !== -1) ? f.board : BOARD_IDS[0],
        growth: typeof f.growth === "number" && isFinite(f.growth) ? f.growth : 0,
        rate: typeof f.rate === "number" && isFinite(f.rate) ? f.rate : undefined
      });
    });
    return out;
  }
  function persistFavs() {
    if (CLOUD && state.user) return; // 管理员已登录：收藏以云端为准，不写本地
    store.set(KEYS.favs, state.favs);
  }

  /* ---------------- 云端模式：登录与收藏同步 ---------------- */
  function apiSend(path, opts) {
    opts = opts || {};
    var init = {
      method: opts.method || "GET",
      cache: "no-store",
      credentials: "same-origin",
      headers: { Accept: "application/json" }
    };
    if (opts.body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    return fetch(path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) {
          var err = new Error((j && j.error) || ("HTTP " + r.status));
          err.status = r.status;
          throw err;
        }
        return j;
      });
    });
  }

  function renderAuthUi() {
    var btn = $("#authBtn");
    if (!btn) return;
    btn.hidden = !CLOUD;
    if (!CLOUD) return;
    if (state.user) {
      btn.classList.add("is-on");
      btn.title = "已登录管理员 " + state.user + "，收藏已同步到云端，点击退出登录";
      btn.setAttribute("aria-label", "已登录管理员 " + state.user + "，点击退出登录");
      btn.innerHTML = icon("user") + '<span class="auth-name">' + esc(state.user) + "</span>";
    } else {
      btn.classList.remove("is-on");
      btn.title = "暂不支持注册，目前仅支持游客模式（管理员可在此登录）";
      btn.setAttribute("aria-label", "登录说明：暂不支持注册，目前仅支持游客模式");
      btn.innerHTML = icon("user") + '<span class="auth-name">登录</span>';
    }
  }

  /* 游客模式说明弹层：点击「登录」时出现，告诉访客本站不开放注册、直接用游客模式 */
  function openGuestNotice() {
    var modal = $("#guestModal");
    if (!modal) return;
    modal.hidden = false;
  }
  function closeGuestNotice() {
    var modal = $("#guestModal");
    if (modal) modal.hidden = true;
  }

  function setAuthUser(user) {
    state.user = user || null;
    renderAuthUi();
  }

  function showLoginError(msg) {
    var el = $("#loginError");
    if (!el) return;
    el.textContent = msg || "";
    el.hidden = !msg;
  }

  function openLogin() {
    if (!CLOUD) return;
    var modal = $("#loginModal");
    if (!modal) return;
    closeGuestNotice();
    showLoginError("");
    var pass = $("#loginPass");
    if (pass) pass.value = "";
    modal.hidden = false;
    setTimeout(function () { if (pass) pass.focus(); }, 30);
  }

  function closeLogin() {
    var modal = $("#loginModal");
    if (modal) modal.hidden = true;
    showLoginError("");
    var pass = $("#loginPass");
    if (pass) pass.value = "";
  }

  function submitLogin(e) {
    if (e) e.preventDefault();
    var passEl = $("#loginPass");
    var btn = $("#loginSubmit");
    var password = passEl ? passEl.value : "";
    if (!password) { showLoginError("请输入密码"); if (passEl) passEl.focus(); return; }
    if (btn) { btn.disabled = true; btn.textContent = "登录中…"; }
    apiSend("/api/auth/login", { method: "POST", body: { username: "airende", password: password } }).then(function (j) {
      setAuthUser((j && j.user) || "airende");
      showToast("已登录 airende，正在加载云端收藏", { icon: "check" });
      return loadCloudFavs().then(function () { closeLogin(); });
    }).catch(function (err) {
      var msg = err && err.status === 401 ? "密码不正确，请重试" : ("登录失败：" + ((err && err.message) || "请稍后重试"));
      showLoginError(msg);
      if (passEl) passEl.select();
    }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = "登录"; }
    });
  }

  function logoutCloud() {
    apiSend("/api/auth/logout", { method: "POST" }).catch(function () {}).then(function () {
      setAuthUser(null);
      state.favs = loadFavs(); // 退出后回到游客模式：显示本机浏览器里的收藏
      state.editingNoteId = null;
      state.drafts = {};
      renderAll(false);
      showToast("已退出管理员登录，回到游客模式（收藏保存在本机浏览器）", { icon: "user", duration: 4600 });
    });
  }

  function normalizeCloudFav(f) {
    if (!f || typeof f.id !== "string") return null;
    var board = (f.board === LIB_BOARD || BOARD_IDS.indexOf(f.board) !== -1) ? f.board : BOARD_IDS[0];
    return {
      id: f.id,
      savedAt: typeof f.savedAt === "string" ? f.savedAt : new Date().toISOString(),
      note: typeof f.note === "string" ? f.note.slice(0, MAX_NOTE) : "",
      board: board,
      growth: typeof f.growth === "number" && isFinite(f.growth) ? f.growth : 0,
      rate: typeof f.rate === "number" && isFinite(f.rate) ? f.rate : undefined
    };
  }

  function loadCloudFavs() {
    if (!CLOUD || !state.user) { state.favs = []; renderAll(false); return Promise.resolve(); }
    return apiSend("/api/favs").then(function (j) {
      var list = (j && j.favs) || [];
      var seen = {};
      state.favs = list.map(normalizeCloudFav).filter(function (f) {
        if (!f || !DATA.projects[f.id] || seen[f.id]) return false;
        seen[f.id] = true;
        return true;
      });
      renderAll(false);
    }).catch(function (err) {
      if (err && err.status === 401) {
        setAuthUser(null); state.favs = loadFavs(); renderAll(false);
        showToast("登录已过期，已回到游客模式（收藏保存在本机浏览器）", { icon: "user", duration: 5200 });
      } else {
        showToast("读取云端收藏失败：" + ((err && err.message) || "请稍后重试"), { icon: "info", duration: 5200 });
      }
    });
  }

  function handleCloudSyncError(err, what) {
    if (err && err.status === 401) {
      setAuthUser(null); state.favs = loadFavs(); renderAll(false);
      showToast("登录已过期，已回到游客模式（收藏保存在本机浏览器）", { icon: "user", duration: 5200 });
      return;
    }
    showToast(what + "失败：" + ((err && err.message) || "请检查网络后重试"), { icon: "info", duration: 5600 });
    loadCloudFavs();
  }

  function cloudPutFav(fav) {
    if (!CLOUD || !state.user || !fav) return;
    var body = {
      id: fav.id,
      savedAt: fav.savedAt,
      note: fav.note || "",
      board: fav.board || BOARD_IDS[0],
      growth: Number(fav.growth) || 0
    };
    if (typeof fav.rate === "number" && isFinite(fav.rate)) body.rate = fav.rate;
    apiSend("/api/favs", { method: "POST", body: body }).catch(function (err) {
      handleCloudSyncError(err, "保存收藏");
    });
  }

  function cloudDeleteFav(id) {
    if (!CLOUD || !state.user) return;
    apiSend("/api/favs?id=" + encodeURIComponent(id), { method: "DELETE" }).catch(function (err) {
      handleCloudSyncError(err, "取消收藏");
    });
  }

  function loadLastUpdate() {
    if (DATA && DATA.meta && DATA.meta.demo === false) {
      var liveDate = new Date(DATA.meta.lastUpdate);
      if (!isNaN(liveDate.getTime())) return liveDate;
    }
    var saved = store.get(KEYS.lastUpdate, null);
    if (!DATA || !DATA.meta) {
      var cached = saved ? new Date(saved) : new Date();
      return isNaN(cached.getTime()) ? new Date() : cached;
    }
    var candidate = saved ? new Date(saved) : new Date(DATA.meta.lastUpdate);
    if (isNaN(candidate.getTime())) candidate = new Date(DATA.meta.lastUpdate);
    return candidate;
  }
  function persistLastUpdate() { store.set(KEYS.lastUpdate, state.lastUpdate.toISOString()); }

  /* ---------------- 图标（内联 SVG） ---------------- */
  var ICON_PATHS = {
    arrowUp: '<path d="M12 19V5"/><polyline points="5.5 11.5 12 5 18.5 11.5"/>',
    arrowDown: '<path d="M12 5v14"/><polyline points="5.5 12.5 12 19 18.5 12.5"/>',
    bookmark: '<path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>',
    note: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    search: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    info: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    shuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
    alert: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="13"/><line x1="12" y1="16.5" x2="12.01" y2="16.5"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.3" fill="currentColor" stroke="none"/><circle cx="15.5" cy="15.5" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="15.5" cy="8.5" r="1.3" fill="currentColor" stroke="none"/><circle cx="8.5" cy="15.5" r="1.3" fill="currentColor" stroke="none"/>'
  };
  function icon(name, cls) {
    return '<svg class="ico' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
      'aria-hidden="true" focusable="false">' + (ICON_PATHS[name] || "") + "</svg>";
  }

  /* ---------------- 提示条 ---------------- */
  var toastEl = null;
  var toastTimer = null;
  function showToast(message, opts) {
    opts = opts || {};
    var region = $("#toastRegion");
    if (!region) return;
    clearTimeout(toastTimer);
    if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
    var el = document.createElement("div");
    el.className = "toast";
    el.setAttribute("role", "status");
    el.innerHTML =
      icon(opts.icon || "check") +
      '<span class="toast-msg">' + esc(message) + "</span>" +
      (opts.action ? '<button type="button" class="toast-action">' + esc(opts.action) + "</button>" : "") +
      '<button type="button" class="toast-close" aria-label="关闭提示">' + icon("x") + "</button>";
    function close() {
      if (!el.parentNode) return;
      el.classList.add("is-leaving");
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 200);
      if (toastEl === el) toastEl = null;
    }
    $(".toast-close", el).addEventListener("click", close);
    if (opts.action) {
      $(".toast-action", el).addEventListener("click", function () {
        if (typeof opts.onAction === "function") opts.onAction();
        close();
      });
    }
    region.appendChild(el);
    toastEl = el;
    toastTimer = setTimeout(close, opts.duration || 4200);
  }
  /* ---------------- 复制到剪贴板 ---------------- */
  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      ta.style.left = "-1000px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(ta);
      if (ok) resolve(); else reject(new Error("copy failed"));
    });
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }
  /* GitHub 仓库 HTTPS 克隆地址（与仓库页「Code → HTTPS」框内一致，可用于 git clone） */
  function repoHttpUrl(id) {
    return "https://github.com/" + id + ".git";
  }
  function copyRepoUrl(id, btn) {
    var url = repoHttpUrl(id);
    copyText(url).then(function () {
      if (btn) {
        btn.classList.add("is-done");
        setTimeout(function () { btn.classList.remove("is-done"); }, 1200);
      }
      showToast("已复制仓库地址：" + url, { icon: "check", duration: 3800 });
    }).catch(function () {
      showToast("复制失败，请手动复制：" + url, { icon: "info", duration: 6000 });
    });
  }

  function announce(msg) {
    var live = $("#liveStatus");
    if (live) live.textContent = msg;
  }

  /* ---------------- 数据整理 ---------------- */
  function buildDataset() {
    if (state.view === "fav") {
      return state.favs.filter(function (f) { return !!DATA.projects[f.id]; }).slice().sort(function (a, b) {
        return toDate(b.savedAt).getTime() - toDate(a.savedAt).getTime();
      }).map(function (f, i) {
        return { id: f.id, p: DATA.projects[f.id], fav: f, rank: i + 1, growth: f.growth, rate: f.rate, board: f.board };
      });
    }
    if (state.fullSearch) {
      /* 全库搜索：不限榜单，遍历全部 AI 项目（实时数据下是全部被判定为 AI 的仓库），按近 7 天新增排序 */
      var all = Object.keys(DATA.projects).map(function (id) {
        var p = DATA.projects[id];
        return { id: id, p: p, rank: 0, growth: p.g7 || 0, rate: p.rate, noDelta: true, lib: true };
      });
      all.sort(function (a, b) {
        return (b.growth || 0) - (a.growth || 0) || ((b.p.stars || 0) - (a.p.stars || 0)) || a.id.localeCompare(b.id);
      });
      all.forEach(function (it, i) { it.rank = i + 1; });
      return all;
    }
    return (DATA.rankings[state.board] || []).map(function (r, i) {
      return { id: r.id, p: DATA.projects[r.id], rank: i + 1, growth: r.growth, rate: r.rate, delta: r.delta };
    });
  }

  function searchTokens() {
    return state.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  }
  function matchesQuery(item, tokens) {
    if (!tokens.length) return true;
    var p = item.p;
    var hay = (item.id + " " + p.desc + " " + p.descEn + " " + p.tags.join(" ") +
      " " + boardMeta(p.category).name + " " + p.lang).toLowerCase();
    return tokens.every(function (t) { return hay.indexOf(t) !== -1; });
  }
  function applyFilters(items) {
    var tokens = searchTokens();
    return items.filter(function (it) {
      if (state.view === "rank") {
        if (!state.fullSearch && state.newOnly && it.delta !== null) return false;
        if (state.favOnly && !isFav(it.id)) return false;
      }
      return matchesQuery(it, tokens);
    });
  }
  function filtersActive() {
    if (state.query.trim()) return true;
    if (state.view === "rank" && state.favOnly) return true;
    if (state.view === "rank" && !state.fullSearch && state.newOnly) return true;
    return false;
  }
  /* 收藏时记录当前榜单（或全库）的独立快照（新增 Star + 所属榜单），便于收藏夹内展示 */
  function snapshotFor(id) {
    if (state.fullSearch) {
      var lp = DATA.projects[id] || {};
      return { growth: lp.g7 || 0, board: LIB_BOARD };
    }
    var cur = (DATA.rankings[state.board] || []).filter(function (r) { return r.id === id; })[0];
    if (cur) return { growth: cur.growth, rate: cur.rate, board: state.board };
    for (var i = 0; i < BOARD_IDS.length; i++) {
      var hit = (DATA.rankings[BOARD_IDS[i]] || []).filter(function (r) { return r.id === id; })[0];
      if (hit) return { growth: hit.growth, rate: hit.rate, board: BOARD_IDS[i] };
    }
    return { growth: 0, board: state.board };
  }

  /* ---------------- 渲染：顶部与控件 ---------------- */
  function renderUpdateTime() {
    var el = $("#lastUpdate");
    if (!el) return;
    el.textContent = fmtDateTime(state.lastUpdate);
    el.setAttribute("datetime", state.lastUpdate.toISOString());
    el.setAttribute("title", "上次更新时间：" + fmtDateTime(state.lastUpdate));
  }

  function renderTabs() {
    $$(".main-tab").forEach(function (tab) {
      var on = tab.getAttribute("data-view") === state.view;
      tab.classList.toggle("is-active", on);
      if (on) tab.setAttribute("aria-current", "page"); else tab.removeAttribute("aria-current");
    });
    var count = $("#favCount");
    if (count) {
      count.textContent = String(state.favs.length);
      count.classList.toggle("has-items", state.favs.length > 0);
      count.setAttribute("aria-label", "已收藏 " + state.favs.length + " 个项目");
    }
  }

  /* 榜单条使用短标签，让 13 个一级榜单在桌面端一屏完整显示；完整名称仍在标题与 tooltip 中 */
  var RAIL_TABS = {
    agent: "Agent", multimodal: "多模态", productivity: "办公效率", devtools: "开发工具",
    inference: "推理优化", gaming: "AI 游戏", rag: "RAG", learning: "学习资料"
  };
  function railTabLabel(b) { return RAIL_TABS[b.id] || b.tab; }

  /* 一级榜单切换条：全部榜单同层并列（日 / 周 / 月 / 上升最快 + 分类榜 8 个，仅以细分隔线区分类型，不构成层级） */
  function renderBoardRail() {
    var rail = $("#boardRail");
    if (!rail) return;
    var html = "";
    BOARDS.forEach(function (b, i) {
      html += '<button type="button" class="board-tab" data-board="' + esc(b.id) + '" aria-pressed="false" title="' +
        esc(b.name + "：" + b.desc) + '">' + esc(railTabLabel(b)) + "</button>";
      if (b.type === "period" && BOARDS[i + 1] && BOARDS[i + 1].type !== "period") {
        html += '<span class="board-divider" aria-hidden="true"></span>';
      }
    });
    rail.innerHTML = html;
  }

  function syncControls() {
    var favView = state.view === "fav";

    $$("#boardRail .board-tab").forEach(function (b) {
      var on = b.getAttribute("data-board") === state.board;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    var railWrap = $("#boardRailWrap");
    if (railWrap) railWrap.hidden = favView;

    var toolbar = $(".toolbar");
    if (toolbar) toolbar.classList.toggle("is-fav-view", favView);

    var search = $("#searchInput");
    if (search) {
      if (search.value !== state.query) search.value = state.query;
      var wrap = search.closest(".search");
      if (wrap) wrap.classList.toggle("has-value", search.value.length > 0);
    }
    var libBtn = $("#libToggle");
    if (libBtn) {
      libBtn.setAttribute("aria-pressed", String(state.fullSearch));
      libBtn.classList.toggle("is-active", state.fullSearch);
      libBtn.hidden = !LIVE;
    }
    var newOnly = $("#newOnly");
    if (newOnly) {
      newOnly.checked = state.newOnly;
      newOnly.disabled = favView || state.fullSearch;
      var newLabel = newOnly.closest(".toggle");
      /* 收藏夹与全库搜索不绑定单一榜单，隐藏「仅看本榜新上榜」 */
      if (newLabel) newLabel.hidden = favView || state.fullSearch;
    }
    var favOnly = $("#favOnly");
    if (favOnly) {
      favOnly.checked = state.favOnly;
      var favLabel = favOnly.closest(".toggle");
      if (favLabel) favLabel.hidden = favView;
    }
  }

  /* 把 repo 名缩成 owner/repo 或 repo（用于播报文案） */
  function shortRepo(full) {
    var parts = String(full || "").split("/");
    return parts[parts.length - 1] || full;
  }

  /* 榜单变化播报：相对本榜上一期快照的新上榜 / 掉榜 / 升幅最大 */
  function renderBrief() {
    var bar = $("#briefBar");
    if (!bar) return;
    if (state.view !== "rank" || state.fullSearch || !DATA.changes) { bar.hidden = true; return; }
    var c = DATA.changes[state.board];
    if (!c) { bar.hidden = true; return; }
    var parts = [];
    if (!c.prevCount) {
      parts.push("首次收录快照：本期 <b>" + (c.total || 20) + "</b> 个项目全部计为新上榜，明日起播报升降与掉榜");
    } else {
      parts.push("新上榜 <b>" + c.new + "</b>");
      parts.push("掉榜 <b>" + c.dropped + "</b>");
      if (c.riser && c.riser.id) parts.push("升幅最大 <b>" + esc(shortRepo(c.riser.id)) + "</b> ↑" + c.riser.delta);
      if (c.topNew) parts.push("新面孔 <b>" + esc(shortRepo(c.topNew)) + "</b>");
    }
    bar.innerHTML = '<span class="brief-label">' + icon("refresh") + "本榜变化</span>" +
      '<span class="brief-text">' + parts.join('<span class="brief-dot">·</span>') + "</span>";
    bar.hidden = false;
  }

  /* ---------------- 渲染：卡片 ---------------- */
  /* 7 天迷你柱状图：数组为最近 7 个完整自然日的每日新增 Star（旧 → 新） */
  function sparkHtml(spark) {
    if (!spark || !spark.length) return "";
    var max = 1, sum = 0;
    for (var i = 0; i < spark.length; i++) { if (spark[i] > max) max = spark[i]; sum += spark[i]; }
    if (!sum) return "";
    var bars = spark.map(function (n) {
      var h = Math.max(10, Math.round((n / max) * 100));
      return '<i style="height:' + h + '%"></i>';
    }).join("");
    return '<span class="spark" title="近 7 天每日新增 Star（左旧右新）：' + spark.join(" / ") + '" aria-hidden="true">' + bars + "</span>";
  }

  function deltaHtml(delta) {
    if (delta === null || delta === undefined) {
      return '<span class="delta delta-new" title="本榜较上一期快照新上榜" aria-label="新上榜">新</span>';
    }
    if (delta > 0) {
      return '<span class="delta delta-up" title="较本榜上一期快照上升 ' + delta + ' 位" aria-label="较上一期上升 ' + delta + ' 位">' +
        icon("arrowUp") + delta + "</span>";
    }
    if (delta < 0) {
      var n = Math.abs(delta);
      return '<span class="delta delta-down" title="较本榜上一期快照下降 ' + n + ' 位" aria-label="较上一期下降 ' + n + ' 位">' +
        icon("arrowDown") + n + "</span>";
    }
    return ""; // 名次持平不展示徽章，减少视觉噪音
  }

  function noteBlockHtml(entry) {
    var editing = state.editingNoteId === entry.id;
    var draft = state.drafts[entry.id] !== undefined ? state.drafts[entry.id] : (entry.note || "");
    if (editing) {
      var len = Array.from(draft).length;
      return '<div class="note-block note-editor" data-note-for="' + esc(entry.id) + '">' +
        '<textarea maxlength="' + MAX_NOTE + '" placeholder="写一句备注：打算用它来干嘛…" ' +
        'aria-label="给 ' + esc(entry.id) + ' 的个人备注">' + esc(draft) + "</textarea>" +
        '<div class="note-editor-foot"><span class="note-count" aria-hidden="true">' + len + "/" + MAX_NOTE + "</span>" +
        '<div class="note-editor-actions">' +
        '<button type="button" class="btn-mini" data-action="cancel-note" data-id="' + esc(entry.id) + '">取消</button>' +
        '<button type="button" class="btn-mini is-primary" data-action="save-note" data-id="' + esc(entry.id) + '">保存备注</button>' +
        "</div></div></div>";
    }
    if (entry.note) {
      return '<div class="note-block"><div class="note-view">' + icon("note") +
        '<p class="note-text">' + esc(entry.note) + "</p>" +
        '<button type="button" class="note-edit-btn" data-action="edit-note" data-id="' + esc(entry.id) + '" ' +
        'aria-label="编辑 ' + esc(entry.id) + ' 的备注">编辑</button></div></div>';
    }
    return '<div class="note-block"><button type="button" class="note-add" data-action="edit-note" data-id="' + esc(entry.id) + '">' +
      icon("plus") + "添加个人备注</button></div>";
  }

  function cardHtml(item, index, animate) {
    var p = item.p;
    var id = item.id;
    var isFavView = state.view === "fav";
    var catBoard = boardMeta(p.category);
    var parts = id.split("/");
    var owner = parts[0] || "";
    var repo = parts.slice(1).join("/") || id;

    var style = [];
    var classes = "card";
    var topN = !isFavView && item.rank <= 3;
    if (topN) {
      classes += " is-top";
      style.push("--rank-accent: var(--rank-" + item.rank + ")");
    }
    if (animate) style.push("animation-delay: " + Math.min(index, 8) * 22 + "ms");

    var favOn = isFav(id);
    var libMode = !isFavView && state.fullSearch;
    var favLib = isFavView && item.fav && item.fav.board === LIB_BOARD;
    var metricBoard = isFavView ? boardMeta(item.fav.board) : boardMeta(state.board);
    var rateBoard = !!(metricBoard && metricBoard.metric === "rate"); // 「上升最快」「新星榜」按涨速排名
    var hasRate = !libMode && !favLib && rateBoard && typeof item.rate === "number" && isFinite(item.rate);
    var growthLabel, growthTitle, growthText, rateCls = "";
    if (libMode || favLib) {
      growthLabel = "近 7 天新增";
      growthText = fmtGrowth(item.growth);
      growthTitle = (favLib ? "收藏时全库中的近 7 天新增 Star：" : "近 7 天新增 Star（全库项目按近 7 天新增排序）：") + item.growth;
    } else if (hasRate) {
      /* 主指标：7 天涨速 = 近 7 天新增 ÷ 7 天前总 Star，大字显示百分比 */
      var baseStars = Math.max(item.p.stars - item.growth, 0);
      growthLabel = "7 天涨速";
      growthText = "+" + Math.round(item.rate * 100) + "%";
      growthTitle = "7 天涨速 = 近 7 天新增 Star ÷ 7 天前总 Star（" + fmtNum(item.growth) + " ÷ " + fmtNum(baseStars) + "）";
      rateCls = " is-rate";
    } else if (rateBoard) {
      growthLabel = "7 天新增";
      growthText = fmtGrowth(item.growth);
      growthTitle = "近 7 天新增 Star：" + item.growth;
    } else {
      growthLabel = isFavView ? boardMeta(item.fav.board).tab + "新增" : "本周期新增";
      growthTitle = isFavView
        ? "收藏时「" + boardMeta(item.fav.board).name + "」的本周期新增 Star：" + item.growth
        : "本周期新增 Star（较本榜上一期快照）：" + item.growth;
      growthText = fmtGrowth(item.growth);
    }

    var rankZone;
    if (isFavView) {
      rankZone = '<div class="rank-zone"><span class="rank-num"><span class="hash">#</span>' + item.rank + "</span>" +
        '<span class="fav-flag">' + icon("bookmark") + "已收藏</span></div>";
    } else if (libMode) {
      rankZone = '<div class="rank-zone"><span class="rank-num' + (topN ? " rank-" + item.rank : "") + '">' +
        '<span class="hash">#</span>' + item.rank + "</span></div>";
    } else {
      rankZone = '<div class="rank-zone"><span class="rank-num' + (topN ? " rank-" + item.rank : "") + '">' +
        '<span class="hash">#</span>' + item.rank + "</span>" + deltaHtml(item.delta) + "</div>";
    }

    var featMap = {};
    featureList().forEach(function (f) { featMap[f.key] = f; });
    var featHtml = "";
    if (p.feat && p.feat.length) {
      var badges = p.feat.filter(function (k) { return !!featMap[k]; }).map(function (k) {
        return '<span class="feat-badge" title="' + esc(featMap[k].desc) + '">' + esc(featMap[k].name) + "</span>";
      }).join("");
      if (badges) featHtml = '<div class="feat-row" aria-label="可玩性特征">' + badges + "</div>";
    }
    var timeMeta = isFavView
      ? '<span class="saved-at" title="收藏时间：' + esc(fmtDateTime(item.fav.savedAt)) + '">' + icon("bookmark") +
        "收藏于 " + esc(fmtDateTime(item.fav.savedAt)) + "</span>" +
        '<span class="updated" title="仓库最近更新：' + esc(fmtDateTime(p.updated)) + '">' + icon("clock") +
        "更新于 " + esc(relTime(p.updated)) + "</span>"
      : '<span class="updated" title="仓库最近更新：' + esc(fmtDateTime(p.updated)) + '">' + icon("clock") +
        "更新于 " + esc(relTime(p.updated)) + "</span>";

    return '<li class="' + classes + '" data-id="' + esc(id) + '"' + (style.length ? ' style="' + style.join("; ") + '"' : "") + ">" +
      rankZone +
      '<div class="card-body">' +
        '<div class="title-row">' +
          '<h3 style="margin:0;min-width:0;max-width:100%"><a class="repo-link" href="https://github.com/' + esc(id) + '" target="_blank" rel="noopener noreferrer" title="在 GitHub 打开 ' + esc(id) + '">' +
            '<span class="repo-owner">' + esc(owner) + '</span><span class="repo-slash">/</span><span class="repo-name">' + esc(repo) + "</span>" +
            '<svg class="repo-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="8 7 17 7 17 16"/></svg>' +
          "</a></h3>" +
          '<button type="button" class="copy-url-btn" data-action="copy-repo-url" data-id="' + esc(id) + '" ' +
            'aria-label="复制 ' + esc(id) + ' 的仓库 HTTPS 地址" title="复制仓库 HTTPS 地址：https://github.com/' + esc(id) + '.git（与 GitHub 页面 Code → HTTPS 一致，可 git clone）">' +
            icon("copy") + "</button>" +
          '<span class="cat-tag">' + esc(catBoard.name) + "</span>" +
          '<span class="lang"><i class="lang-dot" style="background:' + esc(langColor(p.lang)) + '" aria-hidden="true"></i>' + esc(p.lang) + "</span>" +
        "</div>" +
        '<p class="desc">' + esc(p.desc) + "</p>" +
        featHtml +
        '<div class="meta-row">' +
          '<ul class="tags" aria-label="标签">' + p.tags.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" +
          timeMeta +
        "</div>" +
        (isFavView && item.fav ? noteBlockHtml(item.fav) : "") +
      "</div>" +
      '<div class="stats">' +
        '<div class="stat-stack">' +
          '<span class="stat-label" title="' + esc(growthTitle) + '">' + esc(growthLabel) + "</span>" +
          '<span class="growth' + rateCls + '" title="' + esc(growthTitle) + '">' + esc(growthText) + "</span>" +
          '<span class="total" title="总 Star 数：' + p.stars + '">' + icon("star") + esc(fmtNum(p.stars)) + "</span>" +
          sparkHtml(p.spark) +
        "</div>" +
        '<button type="button" class="fav-btn" data-action="toggle-fav" data-id="' + esc(id) + '" aria-pressed="' + favOn + '" ' +
          'aria-label="' + (favOn ? "取消收藏 " : "收藏 ") + esc(id) + '" title="' + (favOn ? "取消收藏" : "加入收藏夹") + '">' +
          icon("bookmark") + "</button>" +
      "</div>" +
    "</li>";
  }

  function emptyHtml(kind) {
    if (kind === "fav-empty") {
      return '<span class="empty-icon" aria-hidden="true">' + icon("bookmark") + "</span>" +
        "<h3>收藏夹还是空的</h3>" +
        "<p>逛榜单时点卡片右侧的书签按钮，收藏时可以顺手记下打算用它来干嘛。收藏与备注保存在本机浏览器（游客模式），刷新后还在，换设备或清除浏览器数据会丢失。</p>" +
        '<button type="button" class="btn-primary" data-action="go-rank">去逛排行榜</button>';
    }
    return '<span class="empty-icon" aria-hidden="true">' + icon("search") + "</span>" +
      "<h3>没有找到符合条件的项目</h3>" +
      "<p>换个关键词，或者放宽新上榜或收藏筛选后再试试。</p>" +
      '<button type="button" class="btn-primary" data-action="clear-filters">清除全部筛选</button>';
  }

  /* ---------------- 渲染：头部、列表、空状态 ---------------- */
  function renderHead(shown) {
    var isFavView = state.view === "fav";
    var eyebrow = $("#listEyebrow");
    var title = $("#listTitle");
    var meta = $("#listMeta");
    var exportBtn = $("#exportBtn");

    if (isFavView) {
      if (eyebrow) eyebrow.textContent = "MY FAVORITES";
      if (title) title.textContent = "我的收藏夹";
      var favTotal = state.favs.length;
      var favMeta;
      if (favTotal === 0) favMeta = "还没有收藏项目";
      else if (filtersActive()) favMeta = "显示 " + shown + " / " + favTotal + " 个收藏项目";
      else favMeta = "已收藏 " + favTotal + " 个项目 · " + ((CLOUD && state.user) ? "已同步到云端" : "保存在本机浏览器（游客模式）");
      if (meta) meta.textContent = favMeta;
      if (exportBtn) exportBtn.hidden = favTotal === 0;
      return;
    }

    if (state.fullSearch) {
      var libTotal = Object.keys(DATA.projects).length;
      if (eyebrow) eyebrow.textContent = "FULL LIBRARY";
      if (title) title.textContent = "全库搜索 · " + libTotal + " 个 AI 项目";
      if (meta) {
        meta.textContent = filtersActive()
          ? "匹配 " + shown + " / " + libTotal + " 个 AI 项目" + (shown > 100 ? " · 仅显示前 100 个" : "")
          : "不限当前榜单 · 按近 7 天新增 Star 排序" + (libTotal > 100 ? " · 显示前 100 个" : "");
      }
      if (exportBtn) exportBtn.hidden = true;
      return;
    }

    var board = boardMeta(state.board);
    var rowsNow = DATA.rankings[state.board] || [];
    var total = rowsNow.length;
    var newTotal = rowsNow.filter(function (r) { return r.delta === null; }).length;
    if (eyebrow) eyebrow.textContent = board.eyebrow;
    if (title) title.textContent = board.name + " · Top " + total;
    if (meta) {
      meta.textContent = filtersActive()
        ? "显示 " + shown + " / " + total + " 个项目"
        : (board.note ? board.note + " · " : "") + board.prev + " · " + total + " 个项目";
    }
    if (exportBtn) exportBtn.hidden = true;
  }

  function renderList(items, animate) {
    var list = $("#rankList");
    var empty = $("#emptyState");
    if (!list || !empty) return;

    if (!items.length) {
      list.hidden = true;
      list.innerHTML = "";
      empty.hidden = false;
      empty.innerHTML = emptyHtml(state.view === "fav" && state.favs.length === 0 ? "fav-empty" : "no-results");
      return;
    }
    empty.hidden = true;
    empty.innerHTML = "";
    list.hidden = false;
    list.classList.toggle("is-anim", !!animate);
    list.innerHTML = items.map(function (it, i) { return cardHtml(it, i, animate); }).join("");

    if (state.editingNoteId) {
      var ta = list.querySelector("textarea");
      if (ta) {
        ta.focus();
        var end = ta.value.length;
        try { ta.setSelectionRange(end, end); } catch (e) {}
      }
    }
  }

  function renderAll(animate) {
    syncControls();
    renderTabs();

    var dataset = buildDataset();
    var items = applyFilters(dataset);
    /* 全库搜索时结果可能有几百条，最多渲染前 100 条避免页面过重 */
    var shownItems = (state.fullSearch && items.length > 100) ? items.slice(0, 100) : items;

    renderHead(items.length);
    var guestBanner = $("#guestBanner");
    if (guestBanner) guestBanner.hidden = !(state.view === "fav" && !(CLOUD && state.user));
    renderBrief();
    renderList(shownItems, animate);

    if (state.view === "fav") {
      announce("收藏夹：" + state.favs.length + " 个收藏项目" + (filtersActive() ? "，当前显示 " + items.length + " 个" : ""));
    } else if (state.fullSearch) {
      announce("全库搜索：" + items.length + " 个 AI 项目");
    } else {
      announce(boardMeta(state.board).name + "：" + items.length + " 个项目");
    }
  }

  /* ---------------- 收藏操作 ---------------- */
  function toggleFav(id) {
    var p = DATA.projects[id];
    if (!p) return;
    var repo = id.split("/").slice(1).join("/") || id;
    var idx = -1;
    for (var i = 0; i < state.favs.length; i++) if (state.favs[i].id === id) { idx = i; break; }

    if (idx >= 0) {
      var removed = state.favs.splice(idx, 1)[0];
      if (state.editingNoteId === id) { state.editingNoteId = null; delete state.drafts[id]; }
      persistFavs();
      if (CLOUD && state.user) cloudDeleteFav(id);
      renderAll(false);
      showToast("已取消收藏 " + repo, {
        icon: "bookmark",
        action: "撤销",
        onAction: function () { restoreFav(removed); }
      });
    } else {
      /* 收藏前先弹出「写备注」弹层：可填写打算用来做什么，也可点「仅收藏」跳过 */
      openFavModal(id);
    }
  }

  function normalizeNote(raw) {
    return Array.from(String(raw == null ? "" : raw).replace(/\s+$/g, "")).slice(0, MAX_NOTE).join("");
  }

  /* 真正写入收藏（备注可空），供收藏备注弹层调用 */
  function addFav(id, note) {
    if (isFav(id)) return;
    var p = DATA.projects[id];
    if (!p) return;
    var repo = id.split("/").slice(1).join("/") || id;
    var val = normalizeNote(note);
    var snap = snapshotFor(id);
    var entry = { id: id, savedAt: new Date().toISOString(), note: val, board: snap.board, growth: snap.growth, rate: snap.rate };
    state.favs.unshift(entry);
    persistFavs();
    if (CLOUD && state.user) cloudPutFav(entry);
    renderAll(false);
    if ($("#randomModal") && !$("#randomModal").hidden && state.randomId) renderRandomCard(state.randomId);
    var btn = $$(".fav-btn").filter(function (b) { return b.getAttribute("data-id") === id; })[0];
    if (btn) {
      var card = btn.closest(".card");
      if (card) {
        card.classList.add("just-faved");
        setTimeout(function () { card.classList.remove("just-faved"); }, 420);
      }
    }
    var guest = CLOUD && !state.user;
    showToast((val ? "已收藏并记下备注 " : "已收藏 ") + repo + (guest ? " · 已存本机浏览器" : ""), {
      icon: "bookmark",
      action: state.view === "rank" ? "查看收藏夹" : "",
      onAction: function () { setView("fav"); }
    });
  }

  /* ---------------- 收藏备注弹层 ---------------- */
  function openFavModal(id) {
    var p = DATA.projects[id];
    var modal = $("#favModal");
    if (!p || !modal) return;
    state.favModalId = id;
    var title = $("#favModalRepo");
    if (title) title.textContent = id;
    var ta = $("#favNoteInput");
    if (ta) ta.value = "";
    var cnt = $("#favNoteCount");
    if (cnt) cnt.textContent = "0/" + MAX_NOTE;
    var tip = $("#favModalTip");
    if (tip) {
      tip.textContent = (CLOUD && state.user)
        ? "已登录管理员 " + state.user + "：收藏与备注会同步到云端。"
        : "游客模式：收藏与备注只保存在本机浏览器，不会上传服务器，清除浏览器数据后会丢失。";
    }
    modal.hidden = false;
    if (ta) setTimeout(function () { ta.focus(); }, 30);
  }
  function closeFavModal() {
    var modal = $("#favModal");
    if (modal) modal.hidden = true;
    state.favModalId = null;
  }
  function submitFavModal(withNote) {
    var id = state.favModalId;
    if (!id) return;
    var ta = $("#favNoteInput");
    var val = withNote && ta ? normalizeNote(ta.value) : "";
    closeFavModal();
    addFav(id, val);
  }

  function restoreFav(entry) {
    if (!entry || isFav(entry.id)) return;
    state.favs.unshift(entry);
    persistFavs();
    if (CLOUD && state.user) cloudPutFav(entry);
    renderAll(false);
    showToast("已恢复收藏 " + (entry.id.split("/").slice(1).join("/") || entry.id), { icon: "bookmark" });
  }

  /* ---------------- 备注操作 ---------------- */
  function startEditNote(id) {
    if (!getFav(id)) return;
    state.editingNoteId = id;
    state.drafts[id] = getFav(id).note || "";
    renderAll(false);
  }
  function cancelEditNote(id) {
    state.editingNoteId = null;
    delete state.drafts[id];
    renderAll(false);
  }
  function saveNote(id) {
    var fav = getFav(id);
    if (!fav) return;
    var ta = $("#rankList textarea");
    var raw = ta ? ta.value : (state.drafts[id] || "");
    var val = normalizeNote(raw);
    fav.note = val;
    persistFavs();
    if (CLOUD && state.user) cloudPutFav(fav);
    state.editingNoteId = null;
    delete state.drafts[id];
    renderAll(false);
    showToast(val ? "备注已保存" : "备注已清空", { icon: "note" });
  }

  /* ---------------- 视图与筛选切换 ---------------- */
  function resetFilters() {
    state.query = "";
    state.newOnly = false;
    state.favOnly = false;
  }

  /* 把当前视图与榜单写进 URL hash，便于刷新保留与分享链接 */
  function syncHash() {
    try {
      if (state.view === "fav") history.replaceState(null, "", "#favorites");
      else history.replaceState(null, "", "#board=" + encodeURIComponent(state.board));
    } catch (e) {}
  }

  function parseHash() {
    var h = location.hash || "";
    if (h === "#favorites") { state.view = "fav"; return; }
    var m = /^#board=([A-Za-z0-9_-]+)$/.exec(h);
    if (m) {
      state.board = decodeURIComponent(m[1]);
      state.view = "rank";
    }
  }

  function setView(view) {
    var next = view === "fav" ? "fav" : "rank";
    if (next === state.view) return;
    state.view = next;
    state.editingNoteId = null;
    state.drafts = {};
    resetFilters();
    if (next !== "rank") state.fullSearch = false;
    syncHash();
    renderAll(true);
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  /* 窄屏下让当前选中的一级榜单标签滚动到可见区域 */
  function ensureActiveBoardVisible() {
    var rail = $("#boardRail");
    if (!rail || rail.offsetParent === null) return;
    var el = rail.querySelector(".board-tab.is-active");
    if (!el) return;
    var rr = rail.getBoundingClientRect(), er = el.getBoundingClientRect();
    if (er.left < rr.left + 4) rail.scrollLeft -= (rr.left + 10 - er.left);
    else if (er.right > rr.right - 4) rail.scrollLeft += (er.right - rr.right + 10);
  }

  /* 切换一级榜单：直接读取该榜自己的 rankings 与快照，不受其他榜单影响 */
  function setBoard(boardId) {
    if (BOARD_IDS.indexOf(boardId) === -1) return;
    if (boardId === state.board && !state.fullSearch) return;
    state.board = boardId;
    state.fullSearch = false;
    state.editingNoteId = null;
    state.drafts = {};
    syncHash();
    renderAll(true);
    ensureActiveBoardVisible();
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  /* 全库搜索开关：打开后搜索 / 筛选作用于全部 AI 项目（按近 7 天新增排序） */
  function setFullSearch(on) {
    if (state.fullSearch === !!on) return;
    if (on && !LIVE) return; // 演示数据没有 7 天新增数据，不提供全库搜索
    state.fullSearch = !!on;
    if (on) state.newOnly = false;
    state.editingNoteId = null;
    state.drafts = {};
    renderAll(true);
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  function clearFilters() {
    resetFilters();
    renderAll(false);
  }

  /* ---------------- 与服务端同步（真实数据） ---------------- */
  var refreshing = false;

  function apiGet(path) {
    return fetch(path, { cache: "no-store", headers: { Accept: "application/json" } }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  /* 用后端的真实数据替换当前数据集；返回是否有变化（有变化才重新渲染） */
  function applyLivePayload(payload, animate) {
    if (!payload || !payload.meta || !payload.rankings || !payload.projects) return false;
    if (payload.meta.demo !== false) return false;
    var wasDemo = !(DATA && DATA.meta && DATA.meta.demo === false);
    var oldStamp = DATA && DATA.meta ? String(DATA.meta.lastUpdate || "") : "";
    var changed = wasDemo || oldStamp !== String(payload.meta.lastUpdate || "");
    DATA = payload;
    LIVE = true;
    BOARDS = DATA.boards;
    BOARD_IDS = BOARDS.map(function (b) { return b.id; });
    if (BOARD_IDS.indexOf(state.board) === -1) state.board = BOARD_IDS[0];
    renderBoardRail(); // 榜单数量可能随数据源变化（如实时数据比演示数据多「上升最快」）
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(payload)); } catch (e) {}
    state.favs = state.favs.filter(function (f) { return !!DATA.projects[f.id]; });
    state.lastUpdate = new Date(payload.meta.lastUpdate);
    if (isNaN(state.lastUpdate.getTime())) state.lastUpdate = new Date();
    renderUpdateTime();
    updateSourceUi();
    if (changed) { renderAll(!!animate); return true; }
    return false;
  }

  function pullFromServer(animate) {
    return apiGet("/api/ranking").then(function (payload) {
      return applyLivePayload(payload, animate);
    }).catch(function () { return false; });
  }

  function updateSourceUi() {
    var chip = $(".demo-chip");
    if (chip) {
      chip.textContent = CLOUD && LIVE ? "云端数据" : (LIVE ? "实时数据" : "演示数据");
      chip.classList.toggle("is-live", LIVE);
      chip.title = CLOUD && LIVE
        ? "数据来源：GitHub Trending 与 GitHub API、DeepSeek 中文摘要与可玩性特征；" +
          BOARDS.length + " 个榜单各自独立快照，当前为云端发布快照（" + fmtDateTime(state.lastUpdate) + "）。"
        : (LIVE
          ? "数据来源：GitHub Trending 与 GitHub API（仓库元数据、按日 Star 历史）、DeepSeek 中文摘要与可玩性特征；" +
            BOARDS.length + " 个榜单各自独立快照，每日 " + (DATA.meta.autoUpdateAt || "04:30") + " 自动更新。"
          : "当前展示内置示例数据（旧版示例，不含「上升最快」「新星榜」与全库搜索），尚未连上本地后端；在项目目录启动后端后刷新页面即可看到真实数据。");
    }
    var refreshBtn = $("#refreshBtn");
    if (refreshBtn && CLOUD) refreshBtn.hidden = true;
    renderAuthUi();
    var liveNote = $("#sourceLive"), demoNote = $("#sourceDemo");
    if (liveNote) liveNote.hidden = !LIVE;
    if (demoNote) demoNote.hidden = LIVE;
    var libBtn = $("#libToggle");
    if (libBtn) libBtn.hidden = !LIVE;
    if (!LIVE && state.fullSearch) state.fullSearch = false;
  }

  function setRefreshBusy(on) {
    refreshing = on;
    var btn = $("#refreshBtn");
    if (!btn) return;
    btn.classList.toggle("is-loading", on);
    if (on) {
      btn.setAttribute("aria-busy", "true");
      btn.setAttribute("aria-label", "正在更新数据");
    } else {
      btn.removeAttribute("aria-busy");
      btn.setAttribute("aria-label", "立即更新榜单数据");
    }
  }

  /* 轮询服务端更新状态，直到本次更新结束 */
  function pollServerUpdate(onDone, onTimeout) {
    var deadline = Date.now() + 10 * 60 * 1000;
    function tick() {
      apiGet("/api/status").then(function (st) {
        if (st && st.updating) {
          if (Date.now() > deadline) { onTimeout(st); return; }
          setTimeout(tick, 2200);
          return;
        }
        onDone(st);
      }).catch(function () {
        if (Date.now() > deadline) { onTimeout(null); return; }
        setTimeout(tick, 3000);
      });
    }
    setTimeout(tick, 1200);
  }

  /* 「立即更新」：真实模式下调后端刷新接口；没有后端时退回演示行为 */
  function manualRefresh() {
    if (CLOUD) {
      showToast("云端站点展示的是发布快照，数据更新后重新部署即可", { icon: "info", duration: 5200 });
      return;
    }
    if (refreshing) return;
    setRefreshBusy(true);
    var req;
    try {
      req = fetch("/api/refresh", { method: "POST", headers: { Accept: "application/json" } }).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      });
    } catch (e) {
      req = Promise.reject(e);
    }
    req.then(function () {
      pollServerUpdate(function (st) {
        pullFromServer(true).then(function () {
          setRefreshBusy(false);
          if (st && st.lastResult === "failed") {
            showToast("更新失败：" + (st.lastError || "请稍后重试"), { icon: "info", duration: 6500 });
          } else {
            showToast("榜单已更新（GitHub 实时数据）", { icon: "refresh" });
            announce("数据更新完成，上次更新时间 " + fmtDateTime(state.lastUpdate));
          }
        });
      }, function () {
        setRefreshBusy(false);
        showToast("更新仍在后台进行，稍后刷新页面查看结果", { icon: "info", duration: 6000 });
      });
    }).catch(function () {
      // 后端不可用（file:// 直接打开，或静态服务器没有 /api）
      if (LIVE) {
        setRefreshBusy(false);
        showToast("无法连接本地后端，暂时展示上次缓存的数据", { icon: "info", duration: 5200 });
        return;
      }
      setTimeout(function () {
        state.lastUpdate = new Date();
        persistLastUpdate();
        renderUpdateTime();
        setRefreshBusy(false);
        showToast("未连接本地后端，当前仍是演示数据；在项目目录启动后端后可拉取真实榜单", { icon: "info", duration: 5200 });
        announce("演示数据，上次更新时间 " + fmtDateTime(state.lastUpdate));
      }, 700);
    });
  }

  /* 刷新页面自动检查：距上次更新超过冷却阈值时，后台静默触发一次更新，完成后提示 */
  function checkAutoUpdate() {
    if (!LIVE || CLOUD) return;
    var elapsed = Date.now() - state.lastUpdate.getTime();
    var cooldownMs = (Number(DATA.meta.cooldownHours) || 6) * 3600 * 1000;
    if (elapsed <= cooldownMs) return;
    setTimeout(function () {
      fetch("/api/refresh", { method: "POST", headers: { Accept: "application/json" } })
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function () {
          pollServerUpdate(function (st) {
            if (st && st.lastResult === "failed") return;
            pullFromServer(true).then(function () {
              showToast("距上次更新已超过 " + (DATA.meta.cooldownHours || 6) + " 小时，已在后台完成自动更新", {
                icon: "refresh", duration: 6500
              });
            });
          }, function () {});
        }).catch(function () {});
    }, 1500);
  }

  function exportFavs() {
    if (!state.favs.length) {
      showToast("收藏夹是空的，先去榜单收藏几个项目吧", { icon: "info" });
      return;
    }
    var payload = {
      app: "AI GitHub 涨星榜",
      version: 2,
      exportedAt: new Date().toISOString(),
      favorites: state.favs.map(function (f) {
        var p = DATA.projects[f.id] || {};
        return {
          id: f.id, category: p.category || "", note: f.note,
          savedAt: f.savedAt, board: f.board, growth: f.growth
        };
      })
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    var d = new Date();
    a.href = url;
    a.download = "aihn-favorites-" + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + ".json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    showToast("已导出 " + state.favs.length + " 条收藏备份", { icon: "download" });
  }

  /* ---------------- 弹层：随机逛逛 ---------------- */
  function modalOpen(el) { if (el) el.hidden = false; }
  function closeModal(el) { if (el) el.hidden = true; }
  function closeAllModals() {
    closeModal($("#randomModal"));
  }

  function renderRandomCard(id) {
    var body = $("#randomBody");
    var p = DATA.projects[id];
    if (!body || !p) return;
    var parts = id.split("/");
    var owner = parts[0] || "", repo = parts.slice(1).join("/") || id;
    var cat = boardMeta(p.category);
    var favOn = isFav(id);
    var featMap = {};
    featureList().forEach(function (f) { featMap[f.key] = f; });
    var badges = (p.feat || []).filter(function (k) { return !!featMap[k]; }).map(function (k) {
      return '<span class="feat-badge" title="' + esc(featMap[k].desc) + '">' + esc(featMap[k].name) + "</span>";
    }).join("");
    var growth = p.g7 || 0;
    body.innerHTML =
      '<div class="modal-head">' +
        '<p class="eyebrow">RANDOM DISCOVERY · 随机发现</p>' +
        '<h3 class="modal-title" id="randomTitle"><a class="repo-link" href="https://github.com/' + esc(id) + '" target="_blank" rel="noopener noreferrer">' +
          '<span class="repo-owner">' + esc(owner) + '</span><span class="repo-slash">/</span><span class="repo-name">' + esc(repo) + "</span></a></h3>" +
        '<div class="modal-tags"><span class="cat-tag">' + esc(cat.name) + '</span><span class="lang"><i class="lang-dot" style="background:' + esc(langColor(p.lang)) + '" aria-hidden="true"></i>' + esc(p.lang) + "</span></div>" +
      "</div>" +
      '<p class="modal-desc">' + esc(p.desc) + "</p>" +
      (badges ? '<div class="feat-row" aria-label="可玩性特征">' + badges + "</div>" : "") +
      '<div class="modal-stats">' +
        '<div class="modal-stat"><span class="stat-label">近 7 天新增</span><b class="modal-num">' + esc(fmtGrowth(growth)) + "</b></div>" +
        '<div class="modal-stat"><span class="stat-label">总 Star</span><b class="modal-num">' + esc(fmtNum(p.stars || 0)) + "</b></div>" +
        '<div class="modal-stat modal-spark"><span class="stat-label">近 7 天走势</span>' + sparkHtml(p.spark) + "</div>" +
      "</div>" +
      '<ul class="tags modal-taglist" aria-label="标签">' + (p.tags || []).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" +
      '<div class="modal-actions">' +
        '<button type="button" class="btn-primary" data-modal-act="random-again">' + icon("dice") + "换一个</button>" +
        '<button type="button" class="btn-ghost' + (favOn ? " is-on" : "") + '" data-modal-act="random-fav" data-id="' + esc(id) + '" aria-pressed="' + favOn + '">' +
          icon("bookmark") + (favOn ? "取消收藏" : "收藏") + "</button>" +
        '<a class="btn-ghost" href="https://github.com/' + esc(id) + '" target="_blank" rel="noopener noreferrer">去 GitHub 看看</a>' +
      "</div>";
  }

  function openRandom() {
    var ids = Object.keys(DATA.projects);
    if (!ids.length) return;
    var pool = ids.filter(function (x) { return x !== state.randomId; });
    var id = pool[Math.floor(Math.random() * pool.length)] || ids[0];
    state.randomId = id;
    renderRandomCard(id);
    modalOpen($("#randomModal"));
  }

  /* ---------------- 主题 ---------------- */
  function applyTheme(theme, persist) {
    var next = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", next === "dark" ? "#0D1117" : "#F4F6F9");
    var btn = $("#themeBtn");
    if (btn) {
      btn.setAttribute("aria-pressed", String(next === "dark"));
      btn.setAttribute("title", next === "dark" ? "切换到浅色模式" : "切换到深色模式");
    }
    if (persist) {
      try { localStorage.setItem(KEYS.theme, next); } catch (e) {}
    }
  }

  /* ---------------- 事件绑定 ---------------- */
  function bindEvents() {
    // 顶部视图切换
    $$(".main-tab").forEach(function (tab) {
      tab.addEventListener("click", function () { setView(tab.getAttribute("data-view")); });
    });

    // 一级榜单切换（事件委托）
    var rail = $("#boardRail");
    if (rail) {
      rail.addEventListener("click", function (e) {
        var btn = e.target.closest(".board-tab");
        if (btn) setBoard(btn.getAttribute("data-board"));
      });
    }

    // 搜索（防抖）
    var search = $("#searchInput");
    var searchTimer = null;
    if (search) {
      search.addEventListener("input", function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          state.query = search.value;
          renderAll(false);
        }, 110);
      });
      search.addEventListener("keydown", function (e) {
        if (e.key === "Escape") {
          if (search.value) {
            search.value = "";
            state.query = "";
            renderAll(false);
          } else {
            search.blur();
          }
        }
      });
      var clearBtn = $("#searchClear");
      if (clearBtn) {
        clearBtn.addEventListener("click", function () {
          search.value = "";
          state.query = "";
          renderAll(false);
          search.focus();
        });
      }
    }

    // 快捷键 “/” 聚焦搜索
    document.addEventListener("keydown", function (e) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      var t = e.target;
      var tag = t && t.tagName ? t.tagName.toLowerCase() : "";
      if (tag === "input" || tag === "textarea" || tag === "select" || (t && t.isContentEditable)) return;
      if (search && !search.disabled) {
        e.preventDefault();
        search.focus();
        search.select();
      }
    });

    // 全库搜索开关
    var libBtn = $("#libToggle");
    if (libBtn) libBtn.addEventListener("click", function () { setFullSearch(!state.fullSearch); });

    // 随机逛逛
    var randomBtn = $("#randomBtn");
    if (randomBtn) randomBtn.addEventListener("click", openRandom);
    var randomModal = $("#randomModal");
    if (randomModal) {
      randomModal.addEventListener("click", function (e) {
        if (e.target.closest("[data-close-modal]")) { closeAllModals(); return; }
        var act = e.target.closest("[data-modal-act]");
        if (!act) return;
        var name = act.getAttribute("data-modal-act");
        if (name === "random-again") openRandom();
        else if (name === "random-fav") {
          var rid = act.getAttribute("data-id");
          toggleFav(rid);
          renderRandomCard(rid);
        }
      });
    }
    var authBtn = $("#authBtn");
    if (authBtn) authBtn.addEventListener("click", function () {
      if (state.user) logoutCloud(); else openGuestNotice();
    });
    var guestModal = $("#guestModal");
    if (guestModal) {
      guestModal.addEventListener("click", function (e) {
        if (e.target.closest("[data-close-modal]") || e.target.closest('[data-modal-act="guest-ok"]')) {
          closeGuestNotice();
        } else if (e.target.closest("#adminLoginLink")) {
          openLogin();
        }
      });
    }
    var favModal = $("#favModal");
    if (favModal) {
      favModal.addEventListener("click", function (e) {
        if (e.target.closest("[data-close-modal]")) closeFavModal();
      });
    }
    var favForm = $("#favForm");
    if (favForm) favForm.addEventListener("submit", function (e) { e.preventDefault(); submitFavModal(true); });
    var favSkip = $("#favSkipBtn");
    if (favSkip) favSkip.addEventListener("click", function () { submitFavModal(false); });
    var favInput = $("#favNoteInput");
    if (favInput) favInput.addEventListener("input", function () {
      var cnt = $("#favNoteCount");
      if (cnt) cnt.textContent = Array.from(favInput.value).length + "/" + MAX_NOTE;
    });
    var loginModal = $("#loginModal");
    if (loginModal) {
      loginModal.addEventListener("click", function (e) {
        if (e.target.closest("[data-close-modal]") || e.target.closest('[data-modal-act="login-cancel"]')) {
          closeLogin();
        }
      });
    }
    var loginForm = $("#loginForm");
    if (loginForm) loginForm.addEventListener("submit", submitLogin);
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      if ($("#favModal") && !$("#favModal").hidden) { closeFavModal(); return; }
      if ($("#loginModal") && !$("#loginModal").hidden) { closeLogin(); return; }
      if ($("#guestModal") && !$("#guestModal").hidden) { closeGuestNotice(); return; }
      if (!$("#randomModal").hidden) { closeAllModals(); }
    });
    window.addEventListener("hashchange", function () {
      var pv = state.view, pb = state.board;
      parseHash();
      if (state.view !== pv || state.board !== pb) {
        state.editingNoteId = null;
        state.drafts = {};
        renderAll(true);
        ensureActiveBoardVisible();
      }
    });

    // 筛选开关
    var newOnly = $("#newOnly");
    if (newOnly) newOnly.addEventListener("change", function () { state.newOnly = newOnly.checked; renderAll(false); });
    var favOnly = $("#favOnly");
    if (favOnly) favOnly.addEventListener("change", function () { state.favOnly = favOnly.checked; renderAll(false); });

    // 列表内操作（事件委托）
    var list = $("#rankList");
    if (list) {
      list.addEventListener("click", function (e) {
        var actionEl = e.target.closest("[data-action]");
        if (!actionEl) return;
        var action = actionEl.getAttribute("data-action");
        var id = actionEl.getAttribute("data-id");
        if (action === "toggle-fav") toggleFav(id);
        else if (action === "copy-repo-url") copyRepoUrl(id, actionEl);
        else if (action === "edit-note") startEditNote(id);
        else if (action === "save-note") saveNote(id);
        else if (action === "cancel-note") cancelEditNote(id);
      });
      list.addEventListener("input", function (e) {
        var ta = e.target.closest(".note-editor textarea");
        if (!ta) return;
        var block = ta.closest(".note-editor");
        var id = block ? block.getAttribute("data-note-for") : null;
        if (id) state.drafts[id] = ta.value;
        var counter = block ? $(".note-count", block) : null;
        if (counter) counter.textContent = Array.from(ta.value).length + "/" + MAX_NOTE;
      });
      list.addEventListener("keydown", function (e) {
        var ta = e.target.closest(".note-editor textarea");
        if (!ta) return;
        var block = ta.closest(".note-editor");
        var id = block ? block.getAttribute("data-note-for") : null;
        if (!id) return;
        if (e.key === "Escape") { e.preventDefault(); cancelEditNote(id); }
        else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); saveNote(id); }
      });
    }

    // 空状态按钮
    var empty = $("#emptyState");
    if (empty) {
      empty.addEventListener("click", function (e) {
        var actionEl = e.target.closest("[data-action]");
        if (!actionEl) return;
        var action = actionEl.getAttribute("data-action");
        if (action === "clear-filters") clearFilters();
        else if (action === "go-rank") setView("rank");
      });
    }

    // 顶部按钮
    var refreshBtn = $("#refreshBtn");
    if (refreshBtn) refreshBtn.addEventListener("click", manualRefresh);
    var themeBtn = $("#themeBtn");
    if (themeBtn) {
      themeBtn.addEventListener("click", function () {
        var cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
        applyTheme(cur === "dark" ? "light" : "dark", true);
      });
    }
    var exportBtn = $("#exportBtn");
    if (exportBtn) exportBtn.addEventListener("click", exportFavs);
  }

  /* ---------------- 云端首屏加载骨架（避免先闪现演示数据） ---------------- */
  function showBootSkeleton() {
    document.body.classList.add("is-booting");
    var rail = $("#boardRail");
    if (rail) {
      var pills = "";
      for (var i = 0; i < 7; i++) pills += '<span class="sk sk-pill" aria-hidden="true"></span>';
      rail.innerHTML = pills;
    }
    var list = $("#rankList");
    if (list) {
      var cards = "";
      for (var j = 0; j < 4; j++) {
        cards += '<li class="sk-card" aria-hidden="true">' +
          '<div class="sk-col"><span class="sk sk-rank"></span><span class="sk sk-pill-sm"></span></div>' +
          '<div class="sk-body">' +
            '<span class="sk sk-line w50 tall"></span>' +
            '<span class="sk sk-line w100"></span><span class="sk sk-line w96"></span><span class="sk sk-line w72"></span>' +
            '<div class="sk-row"><span class="sk sk-chip"></span><span class="sk sk-chip"></span><span class="sk sk-chip"></span></div>' +
            '<span class="sk sk-line w42 sm"></span>' +
          '</div>' +
          '<div class="sk-side"><span class="sk sk-num"></span><span class="sk sk-line w60 sm"></span><span class="sk sk-spark"></span></div>' +
        '</li>';
      }
      list.innerHTML = cards;
    }
  }
  function showBootError() {
    document.body.classList.remove("is-booting");
    var toolbar = $(".toolbar"); if (toolbar) toolbar.hidden = true;
    var head = $(".list-head"); if (head) head.hidden = true;
    var list = $("#rankList"); if (list) list.innerHTML = "";
    var empty = $("#emptyState");
    if (empty) {
      empty.hidden = false;
      empty.innerHTML = '<span class="empty-icon" aria-hidden="true">' + icon("alert") + "</span>" +
        "<h3>榜单加载失败</h3>" +
        "<p>暂时获取不到云端数据，可能是网络波动，请稍后重试。</p>" +
        '<button type="button" class="btn-primary" id="bootRetry">重新加载</button>';
      var btn = $("#bootRetry");
      if (btn) btn.addEventListener("click", function () { location.reload(); });
    }
  }
  function bootCloud() {
    showBootSkeleton();
    apiGet("/api/ranking").then(function (payload) {
      if (!payload || !payload.meta || payload.meta.demo !== false || !payload.rankings || !payload.projects) {
        throw new Error("bad payload");
      }
      DATA = payload;
      LIVE = true;
      BOARDS = DATA.boards;
      BOARD_IDS = BOARDS.map(function (b) { return b.id; });
      state.favs = loadFavs(); // DATA 就绪后读取游客模式的本机收藏
      bootLoaded = true;
      document.body.classList.remove("is-booting");
      init();
    }).catch(function () { showBootError(); });
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    var initialTheme = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    applyTheme(initialTheme, false);
    parseHash();
    renderBoardRail();
    renderUpdateTime();
    bindEvents();
    renderAll(true);
    updateSourceUi();
    ensureActiveBoardVisible();
    // 打开页面即向后端拉一次最新缓存数据；拿不到（file:// 或无后端）就继续用演示数据
    if (bootLoaded) {
      ensureActiveBoardVisible();
      checkAutoUpdate();
    } else {
      pullFromServer(false).then(function () { ensureActiveBoardVisible(); checkAutoUpdate(); });
    }
    renderAuthUi();
    if (CLOUD) {
      apiSend("/api/auth/me").then(function (j) {
        if (j && j.authenticated && j.user) {
          setAuthUser(j.user);
          return loadCloudFavs();
        }
        setAuthUser(null);
      }).catch(function () { setAuthUser(null); });
    }
  }

  function start() {
    if (CLOUD && !DATA) bootCloud(); else init();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
