/**
 * Cloudflare Worker：云端站点 API
 * - /api/ranking、/api/status：返回构建时导出的静态快照
 * - /api/auth/*：管理员（airende）密码登录，HMAC 签名会话 Cookie
 * - /api/favs：登录后收藏与备注读写（Cloudflare D1）
 */

const SESSION_COOKIE = "aihn_session";
const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;
const MAX_NOTE_LEN = 120;
const MAX_NOTE_FIELD_LEN = 600;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_FAILS = 10;

const loginFails = new Map(); // ip -> { count, resetAt }

const enc = new TextEncoder();
const dec = new TextDecoder();

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function getCookie(request, name) {
  const raw = request.headers.get("Cookie") || "";
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return null;
}

function b64urlEncode(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function b64urlDecode(str) {
  let s = str.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmacSign(secret, data) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return b64urlEncode(new Uint8Array(sig));
}

function adminUser(env) {
  return String(env.ADMIN_USER || "airende").trim().toLowerCase();
}

async function createSession(env, user) {
  const payload = b64urlEncode(
    enc.encode(JSON.stringify({ u: user, exp: Date.now() + SESSION_TTL_MS }))
  );
  const sig = await hmacSign(env.SESSION_SECRET, payload);
  return `${payload}.${sig}`;
}

async function readSession(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token || !env.SESSION_SECRET) return null;
  const idx = token.lastIndexOf(".");
  if (idx <= 0) return null;
  const payload = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = await hmacSign(env.SESSION_SECRET, payload);
  if (!timingSafeEqual(sig, expected)) return null;
  try {
    const data = JSON.parse(dec.decode(b64urlDecode(payload)));
    if (!data || data.u !== adminUser(env)) return null;
    if (typeof data.exp !== "number" || data.exp < Date.now()) return null;
    return data.u;
  } catch {
    return null;
  }
}

function sessionCookie(token, secure) {
  return (
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(
      SESSION_TTL_MS / 1000
    )}${secure ? "; Secure" : ""}`
  );
}

function clearCookie(secure) {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

function sameOrigin(request, url) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  return origin === url.origin;
}

async function serveAsset(request, env, path) {
  const url = new URL(request.url);
  const assetUrl = new URL(path, url.origin);
  const res = await env.ASSETS.fetch(new Request(assetUrl.toString(), { method: "GET" }));
  if (!res.ok) return json({ error: "数据快照尚未生成" }, 503);
  return new Response(res.body, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
    },
  });
}

function normalizeFavRow(row) {
  return {
    id: row.id,
    savedAt: row.saved_at,
    note: row.note || "",
    board: row.board || "",
    growth: Number(row.growth) || 0,
    ...(row.rate === null || row.rate === undefined ? {} : { rate: Number(row.rate) }),
  };
}

async function handleLogin(request, env, url) {
  if (request.method !== "POST") return json({ ok: false, error: "Method Not Allowed" }, 405);
  if (!sameOrigin(request, url)) return json({ ok: false, error: "Forbidden" }, 403);
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET || !env.DB) {
    return json({ ok: false, error: "云端服务尚未配置完成，请稍后再试" }, 503);
  }
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now();
  const rec = loginFails.get(ip);
  if (rec && rec.resetAt > now && rec.count >= LOGIN_MAX_FAILS) {
    return json({ ok: false, error: "尝试次数过多，请 10 分钟后再试" }, 429);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "请求格式错误" }, 400);
  }
  const username = String((body && body.username) || "").trim().toLowerCase();
  const password = String((body && body.password) || "");
  const expectedUser = adminUser(env);

  const userHash = await sha256Hex(username);
  const expectedUserHash = await sha256Hex(expectedUser);
  const passHash = await sha256Hex(password);
  const expectedPassHash = await sha256Hex(String(env.ADMIN_PASSWORD));

  if (!timingSafeEqual(userHash, expectedUserHash) || !timingSafeEqual(passHash, expectedPassHash)) {
    const next = rec && rec.resetAt > now ? rec : { count: 0, resetAt: now + LOGIN_WINDOW_MS };
    next.count += 1;
    loginFails.set(ip, next);
    await new Promise((r) => setTimeout(r, 450));
    return json({ ok: false, error: "账号或密码不正确" }, 401);
  }

  loginFails.delete(ip);
  const token = await createSession(env, expectedUser);
  return json(
    { ok: true, user: expectedUser },
    200,
    { "Set-Cookie": sessionCookie(token, url.protocol === "https:") }
  );
}

async function handleLogout(request, env, url) {
  if (request.method !== "POST") return json({ ok: false, error: "Method Not Allowed" }, 405);
  if (!sameOrigin(request, url)) return json({ ok: false, error: "Forbidden" }, 403);
  return json({ ok: true }, 200, { "Set-Cookie": clearCookie(url.protocol === "https:") });
}

async function handleMe(request, env) {
  if (request.method !== "GET") return json({ ok: false, error: "Method Not Allowed" }, 405);
  const user = await readSession(request, env);
  return json({ authenticated: !!user, user: user || null });
}

async function handleFavs(request, env, url) {
  if (!sameOrigin(request, url)) return json({ ok: false, error: "Forbidden" }, 403);
  const user = await readSession(request, env);
  if (!user) return json({ ok: false, error: "请先登录 airende 账号" }, 401);
  if (!env.DB) return json({ ok: false, error: "云端数据库尚未配置" }, 503);
  const owner = adminUser(env);

  if (request.method === "GET") {
    const { results } = await env.DB.prepare(
      "SELECT id, saved_at, note, board, growth, rate FROM favorites WHERE owner = ? ORDER BY saved_at DESC"
    )
      .bind(owner)
      .all();
    return json({ ok: true, favs: (results || []).map(normalizeFavRow) });
  }

  if (request.method === "POST") {
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, error: "请求格式错误" }, 400);
    }
    const id = String((body && body.id) || "").trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(id) || id.length > 200) {
      return json({ ok: false, error: "无效的项目 ID" }, 400);
    }
    const note = Array.from(String((body && body.note) || ""))
      .slice(0, MAX_NOTE_LEN)
      .join("");
    const board = String((body && body.board) || "daily").slice(0, 40) || "daily";
    const growthNum = Number(body && body.growth);
    const growth = Number.isFinite(growthNum) ? growthNum : 0;
    const rateRaw = body && body.rate;
    const rateNum = Number(rateRaw);
    const rate = rateRaw === undefined || rateRaw === null || !Number.isFinite(rateNum) ? null : rateNum;
    const savedRaw = body && body.savedAt;
    const savedAt =
      typeof savedRaw === "string" && savedRaw.length > 0 && savedRaw.length <= 40
        ? savedRaw
        : new Date().toISOString();
    const nowIso = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO favorites(owner, id, saved_at, note, board, growth, rate, updated_at)
       VALUES(?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(owner, id) DO UPDATE SET
         saved_at = excluded.saved_at,
         note = excluded.note,
         board = excluded.board,
         growth = excluded.growth,
         rate = excluded.rate,
         updated_at = excluded.updated_at`
    )
      .bind(owner, id, savedAt, note, board, growth, rate, nowIso)
      .run();

    return json({
      ok: true,
      favorite: { id, savedAt, note, board, growth, ...(rate === null ? {} : { rate }) },
    });
  }

  if (request.method === "DELETE") {
    const id = String(url.searchParams.get("id") || "").trim();
    if (!id || id.length > 200) return json({ ok: false, error: "缺少项目 ID" }, 400);
    await env.DB.prepare("DELETE FROM favorites WHERE owner = ? AND id = ?")
      .bind(owner, id)
      .run();
    return json({ ok: true, id });
  }

  return json({ ok: false, error: "Method Not Allowed" }, 405);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/api/ranking") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return json({ ok: false, error: "Method Not Allowed" }, 405);
      }
      return serveAsset(request, env, "/data/ranking.json");
    }
    if (path === "/api/status") {
      return serveAsset(request, env, "/data/status.json");
    }
    if (path === "/api/refresh") {
      return json(
        {
          started: false,
          updating: false,
          ok: false,
          error: "云端站点为发布快照，请在本地采集更新后重新部署",
        },
        403
      );
    }
    if (path === "/api/health") {
      return json({ ok: true, cloud: true });
    }
    if (path === "/api/auth/login") return handleLogin(request, env, url);
    if (path === "/api/auth/logout") return handleLogout(request, env, url);
    if (path === "/api/auth/me") return handleMe(request, env);
    if (path === "/api/favs") return handleFavs(request, env, url);

    if (path.startsWith("/api/")) return json({ ok: false, error: "Not Found" }, 404);
    return env.ASSETS.fetch(request);
  },
};
