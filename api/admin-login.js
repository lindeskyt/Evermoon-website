import {
  checkLoginRateLimit,
  clearLoginAttempts,
  clearSessionCookieHeader,
  createSessionCookieHeader,
  getClientIp,
  parseJsonBody,
  recordFailedLogin,
  safeEqual,
  setSecurityHeaders,
  verifyAdminCookie,
} from "./_lib.js";

export default async function handler(req, res) {
  setSecurityHeaders(res);

  // Cek sesi admin aktif
  if (req.method === "GET") {
    const adminUser = verifyAdminCookie(req.headers.cookie);
    if (!adminUser) {
      return res.status(200).json({ authenticated: false, username: null });
    }
    return res.status(200).json({ authenticated: true, username: adminUser });
  }

  // Logout melalui DELETE
  if (req.method === "DELETE") {
    res.setHeader("Set-Cookie", clearSessionCookieHeader());
    return res.status(200).json({ ok: true });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const expectedUser = process.env.ADMIN_USERNAME;
  const expectedPass = process.env.ADMIN_PASSWORD;

  if (!expectedUser || !expectedPass) {
    return res.status(500).json({
      error: "ADMIN_USERNAME atau ADMIN_PASSWORD belum diisi di Environment Variables Vercel.",
    });
  }

  const ip = getClientIp(req);
  const limit = checkLoginRateLimit(ip);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfterSec));
    return res.status(429).json({
      error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${Math.ceil(limit.retryAfterSec / 60)} menit.`,
    });
  }

  const { username, password } = parseJsonBody(req);
  if (typeof username !== "string" || typeof password !== "string" || !username.trim() || !password) {
    return res.status(400).json({ error: "Username dan password wajib diisi." });
  }

  const okUser = safeEqual(username.trim(), expectedUser.trim());
  const okPass = safeEqual(password, expectedPass);

  if (!okUser || !okPass) {
    recordFailedLogin(ip);
    const updatedLimit = checkLoginRateLimit(ip);
    return res.status(401).json({
      error: "Username atau password admin salah.",
      remainingAttempts: updatedLimit.remaining,
    });
  }

  clearLoginAttempts(ip);
  res.setHeader("Set-Cookie", createSessionCookieHeader(expectedUser.trim()));
  return res.status(200).json({ ok: true, username: expectedUser.trim() });
}
