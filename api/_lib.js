import crypto from "crypto";

// ============================================================
// EVERMOON 2027 — SHARED BACKEND HELPERS (VERCEL SERVERLESS)
// Memakai Environment Variables yang sudah ada di Vercel:
// - ADMIN_USERNAME, ADMIN_PASSWORD, ADMIN_SESSION_SECRET (opsional)
// - GITHUB_TOKEN, GITHUB_REPO, GITHUB_BRANCH (opsional, default: main)
// ============================================================

export const SESSION_COOKIE_NAME = "evermoon_admin";
export const SESSION_MAX_AGE_SEC = 60 * 60 * 6; // 6 jam

// Rate limiter in-memory untuk percobaan login admin per IP
// Catatan: pada serverless cold start Vercel, state di memori akan di-reset.
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 menit
const LOGIN_MAX_ATTEMPTS = 5;
const loginAttempts = new Map();

// Antrean tulis in-process per path file agar update konkuren tidak saling menimpa
const writeQueues = new Map();

export function enqueueWrite(key, taskFn) {
  const prev = writeQueues.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(() => taskFn());
  writeQueues.set(key, next.finally(() => {
    if (writeQueues.get(key) === next) {
      writeQueues.delete(key);
    }
  }));
  return next;
}

export function setSecurityHeaders(res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
}

export function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ""), "utf8");
  const bufB = Buffer.from(String(b || ""), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getClientIp(req) {
  const forwarded = req.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

export function checkLoginRateLimit(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    return { allowed: true, remaining: LOGIN_MAX_ATTEMPTS, retryAfterSec: 0 };
  }
  if (entry.count >= LOGIN_MAX_ATTEMPTS) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return {
    allowed: true,
    remaining: LOGIN_MAX_ATTEMPTS - entry.count,
    retryAfterSec: 0,
  };
}

export function recordFailedLogin(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
    loginAttempts.set(ip, entry);
  }
}

export function clearLoginAttempts(ip) {
  loginAttempts.delete(ip);
}

function getSessionSecret() {
  const expectedPass = process.env.ADMIN_PASSWORD || "";
  return (
    process.env.ADMIN_SESSION_SECRET ||
    crypto.createHash("sha256").update(expectedPass).digest("hex")
  );
}

export function createSessionCookieHeader(username) {
  const secret = getSessionSecret();
  const exp = Date.now() + SESSION_MAX_AGE_SEC * 1000;
  const cleanUser = encodeURIComponent(String(username).trim());
  const payload = `${cleanUser}.${exp}`;
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return `${SESSION_COOKIE_NAME}=${payload}.${sig}; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=${SESSION_MAX_AGE_SEC}`;
}

export function clearSessionCookieHeader() {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=0`;
}

export function verifyAdminCookie(cookieHeader) {
  if (!cookieHeader || typeof cookieHeader !== "string") return null;
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE_NAME}=([^;]+)`));
  if (!match) return null;

  const rawToken = decodeURIComponent(match[1]);
  const parts = rawToken.split(".");
  if (parts.length !== 3) return null;

  const [encodedUser, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return null;

  if (!process.env.ADMIN_PASSWORD && !process.env.ADMIN_SESSION_SECRET) return null;

  const secret = getSessionSecret();
  const payload = `${encodedUser}.${expStr}`;
  const expectedSig = crypto.createHmac("sha256", secret).update(payload).digest("hex");

  if (!safeEqual(sig, expectedSig)) return null;
  try {
    return decodeURIComponent(encodedUser);
  } catch {
    return null;
  }
}

export function requireAdmin(req, res) {
  const adminUser = verifyAdminCookie(req.headers?.cookie);
  if (!adminUser) {
    res.status(401).json({ error: "Sesi admin tidak valid atau sudah berakhir. Silakan login ulang." });
    return null;
  }
  return adminUser;
}

// Sanitasi string polos (anti-XSS) — hapus tag HTML dan karakter kontrol berbahaya
export function sanitizeText(value, maxLen = 300) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/<[^>]*>/g, "")
    .trim()
    .slice(0, maxLen);
}

// Validasi URL gambar: hanya izinkan path lokal /uploads/..., /assets/..., atau https://
export function sanitizeImageUrl(url) {
  if (typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  // Tolak Base64 data URI agar gambar tidak pernah masuk sebagai Base64 ke JSON
  if (/^data:/i.test(trimmed)) return "";
  if (/^\/(uploads|assets)\/[a-zA-Z0-9._\-\/]+$/.test(trimmed) && !trimmed.includes("..")) {
    return trimmed;
  }
  if (/^https:\/\/[a-zA-Z0-9.-]+(\/[^\s"'<>]*)?$/i.test(trimmed)) {
    return trimmed.slice(0, 500);
  }
  return "";
}

export function isValidIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return false;
  const d = new Date(`${value.trim()}T00:00:00Z`);
  return !Number.isNaN(d.getTime());
}

export function slugify(text, fallback = "item") {
  const s = String(text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return s || fallback;
}

export function getGitHubConfig() {
  const token = (process.env.GITHUB_TOKEN || "").trim();
  const repo = (process.env.GITHUB_REPO || "")
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");
  const branch = (process.env.GITHUB_BRANCH || "main").trim() || "main";
  return { token, repo, branch };
}

function buildGitHubHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
    "User-Agent": "evermoon-smp-cms",
  };
}

export function parseJsonBody(req) {
  if (!req.body) return {};
  if (typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return {};
}

export async function githubGetJson(filePath, defaultValue) {
  const { token, repo, branch } = getGitHubConfig();
  if (!token || !repo) {
    return {
      ok: false,
      status: 500,
      error: "GITHUB_TOKEN atau GITHUB_REPO belum diisi di Environment Variables Vercel.",
    };
  }

  const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
  const url = `https://api.github.com/repos/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;

  try {
    const res = await fetch(url, { headers: buildGitHubHeaders(token) });
    if (res.status === 404) {
      return { ok: true, data: structuredClone(defaultValue), sha: null, exists: false };
    }
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      return {
        ok: false,
        status: res.status,
        error: `Gagal membaca ${filePath} dari GitHub: ${errData.message || res.status}`,
      };
    }
    const json = await res.json();
    const raw = Buffer.from(json.content || "", "base64").toString("utf8");
    let parsed = defaultValue;
    try {
      parsed = raw.trim() ? JSON.parse(raw) : structuredClone(defaultValue);
    } catch {
      parsed = structuredClone(defaultValue);
    }
    return { ok: true, data: parsed, sha: json.sha, exists: true };
  } catch {
    return { ok: false, status: 502, error: "Gagal menghubungi GitHub API." };
  }
}

// Atomic read-modify-write dengan antrean in-process dan retry konflik SHA (HTTP 409)
export async function githubUpdateJson(filePath, defaultValue, mutateFn, commitMessage, maxRetries = 3) {
  const { token, repo, branch } = getGitHubConfig();
  if (!token || !repo) {
    return {
      ok: false,
      status: 500,
      error: "GITHUB_TOKEN atau GITHUB_REPO belum diisi di Environment Variables Vercel.",
    };
  }

  return enqueueWrite(filePath, async () => {
    const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
    const apiBase = `https://api.github.com/repos/${repo}/contents/${encodedPath}`;
    const headers = buildGitHubHeaders(token);

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const current = await githubGetJson(filePath, defaultValue);
      if (!current.ok) return current;

      let updated;
      try {
        updated = await mutateFn(current.data);
      } catch (err) {
        return {
          ok: false,
          status: err.statusCode || 400,
          error: err.message || "Data tidak valid.",
        };
      }

      if (updated && updated.__abort) {
        return {
          ok: false,
          status: updated.status || 400,
          error: updated.error || "Perubahan dibatalkan.",
        };
      }

      const contentBase64 = Buffer.from(JSON.stringify(updated, null, 2) + "\n", "utf8").toString("base64");
      const putBody = {
        message: commitMessage,
        content: contentBase64,
        branch,
      };
      if (current.sha) putBody.sha = current.sha;

      try {
        const putRes = await fetch(apiBase, {
          method: "PUT",
          headers,
          body: JSON.stringify(putBody),
        });

        if (putRes.status === 409 && attempt < maxRetries) {
          // Konflik SHA: tunggu sebentar lalu ulangi read-modify-write dengan SHA terbaru
          await new Promise((r) => setTimeout(r, 180 * (attempt + 1) + Math.floor(Math.random() * 120)));
          continue;
        }

        if (!putRes.ok) {
          const errData = await putRes.json().catch(() => ({}));
          return {
            ok: false,
            status: putRes.status,
            error: `Gagal menyimpan ${filePath} ke GitHub: ${errData.message || putRes.status}`,
          };
        }

        return { ok: true, data: updated };
      } catch {
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
          continue;
        }
        return { ok: false, status: 502, error: "Gagal menghubungi GitHub API saat menyimpan." };
      }
    }

    return { ok: false, status: 409, error: "Konflik penyimpanan GitHub (SHA). Silakan coba lagi." };
  });
}

export async function githubPutBinary(filePath, buffer, commitMessage) {
  const { token, repo, branch } = getGitHubConfig();
  if (!token || !repo) {
    return {
      ok: false,
      status: 500,
      error: "GITHUB_TOKEN atau GITHUB_REPO belum diisi di Environment Variables Vercel.",
    };
  }

  const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
  const apiBase = `https://api.github.com/repos/${repo}/contents/${encodedPath}`;
  const headers = buildGitHubHeaders(token);

  try {
    let sha;
    const getRes = await fetch(`${apiBase}?ref=${encodeURIComponent(branch)}`, { headers });
    if (getRes.ok) {
      const existing = await getRes.json();
      sha = existing.sha;
    }

    const putBody = {
      message: commitMessage,
      content: buffer.toString("base64"),
      branch,
    };
    if (sha) putBody.sha = sha;

    const putRes = await fetch(apiBase, {
      method: "PUT",
      headers,
      body: JSON.stringify(putBody),
    });

    if (!putRes.ok) {
      const errData = await putRes.json().catch(() => ({}));
      return {
        ok: false,
        status: putRes.status,
        error: `Gagal mengunggah file ke GitHub: ${errData.message || putRes.status}`,
      };
    }

    const result = await putRes.json().catch(() => ({}));
    const downloadUrl =
      result?.content?.download_url ||
      `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(branch)}/${encodedPath}`;

    return {
      ok: true,
      path: `/${filePath}`,
      githubPath: filePath,
      downloadUrl,
    };
  } catch {
    return { ok: false, status: 502, error: "Gagal menghubungi GitHub API saat upload." };
  }
}
