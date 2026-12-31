import crypto from "crypto";
import {
  githubGetJson,
  githubUpdateJson,
  parseJsonBody,
  requireAdmin,
  sanitizeText,
  setSecurityHeaders,
  verifyAdminCookie,
} from "./_lib.js";

const LEADERBOARD_PATH = "data/leaderboard.json";
const LOGS_PATH = "data/point-logs.json";

const DEFAULT_LEADERBOARD = {
  version: 1,
  updatedAt: null,
  wealthIntegration: {
    connected: false,
    source: "unconfigured",
    currency: "Coins",
    lastSyncedAt: null,
    note: "Integrasi ekonomi real-time dari server Minecraft Bedrock belum terhubung. Tidak ada data dummy yang ditampilkan di leaderboard produksi.",
  },
  wealthFeed: [],
  internalPoints: [],
};

const DEFAULT_LOGS = { version: 1, updatedAt: null, logs: [] };

export default async function handler(req, res) {
  setSecurityHeaders(res);

  if (req.method === "GET") {
    const scope = String(req.query?.scope || "wealth").toLowerCase();
    const query = sanitizeText(req.query?.q || "", 60).toLowerCase();
    const page = Math.max(1, Number.parseInt(req.query?.page || "1", 10) || 1);
    const limit = Math.min(50, Math.max(5, Number.parseInt(req.query?.limit || "10", 10) || 10));

    // Points (dikelola Admin untuk server BDS) — publik boleh BACA saja; ubah tetap wajib login admin (POST).
    if (scope === "points") {
      const result = await githubGetJson(LEADERBOARD_PATH, DEFAULT_LEADERBOARD);
      if (!result.ok) return res.status(result.status || 500).json({ error: result.error });

      const rawPts = Array.isArray(result.data?.internalPoints) ? result.data.internalPoints : [];
      let ranked = rawPts
        .filter((p) => p && typeof p.playerName === "string" && Number.isFinite(Number(p.points)))
        .map((p) => ({
          playerName: sanitizeText(p.playerName, 40),
          points: Number(p.points),
          lastReason: sanitizeText(p.lastReason || "", 200),
          updatedAt: p.updatedAt || null,
        }))
        .sort((a, b) => b.points - a.points)
        .map((p, idx) => ({ ...p, rank: idx + 1 }));

      const top3 = ranked.slice(0, 3);
      if (query) {
        ranked = ranked.filter((p) => p.playerName.toLowerCase().includes(query));
      }

      const total = ranked.length;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const safePage = Math.min(page, totalPages);
      const start = (safePage - 1) * limit;
      const items = ranked.slice(start, start + limit);

      return res.status(200).json({
        scope: "points",
        updatedAt: result.data?.updatedAt || null,
        total,
        players: ranked,
        top3,
        items,
        pagination: { page: safePage, limit, total, totalPages },
      });
    }

    // Publik: HANYA menampilkan Wealth (kekayaan ekonomi asli server Minecraft)
    const result = await githubGetJson(LEADERBOARD_PATH, DEFAULT_LEADERBOARD);
    if (!result.ok) return res.status(result.status || 500).json({ error: result.error });

    const integration = result.data?.wealthIntegration || DEFAULT_LEADERBOARD.wealthIntegration;
    const rawFeed = Array.isArray(result.data?.wealthFeed) ? result.data.wealthFeed : [];

    // Filter hanya entri dengan struktur kekayaan valid (tidak ada data dummy yang disuntikkan)
    let ranked = rawFeed
      .filter((entry) => entry && typeof entry.playerName === "string" && Number.isFinite(Number(entry.wealth)))
      .map((entry) => ({
        playerName: sanitizeText(entry.playerName, 40),
        wealth: Number(entry.wealth),
        lastUpdated: entry.lastUpdated || integration.lastSyncedAt || null,
      }))
      .sort((a, b) => b.wealth - a.wealth)
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

    const top3 = ranked.slice(0, 3);
    if (query) {
      ranked = ranked.filter((p) => p.playerName.toLowerCase().includes(query));
    }

    const total = ranked.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * limit;
    const items = ranked.slice(start, start + limit);

    return res.status(200).json({
      scope: "wealth",
      integration,
      updatedAt: result.data?.updatedAt || null,
      top3,
      items,
      pagination: {
        page: safePage,
        limit,
        total,
        totalPages,
      },
    });
  }

  // POST: Admin Point Manager — menambah/mengurangi Internal Points dan mencatat ke Audit Logs
  if (req.method === "POST") {
    const adminUser = requireAdmin(req, res);
    if (!adminUser) return;

    const body = parseJsonBody(req);
    const playerName = sanitizeText(body.playerName, 32).replace(/[^a-zA-Z0-9_.\- ]/g, "").trim();
    const action = sanitizeText(body.action, 16).toLowerCase();
    const amount = Number.parseInt(body.amount, 10);
    const reason = sanitizeText(body.reason, 240);

    if (!playerName || playerName.length < 2) {
      return res.status(400).json({ error: "Nama pemain wajib diisi (minimal 2 karakter)." });
    }
    if (action !== "add" && action !== "subtract") {
      return res.status(400).json({ error: "Aksi harus 'add' atau 'subtract'." });
    }
    if (!Number.isInteger(amount) || amount <= 0 || amount > 1_000_000) {
      return res.status(400).json({ error: "Jumlah poin harus bilangan bulat antara 1 hingga 1.000.000." });
    }
    if (!reason || reason.length < 3) {
      return res.status(400).json({ error: "Alasan perubahan poin wajib diisi." });
    }

    const now = new Date().toISOString();
    let auditEntry = null;

    // 1. Update Internal Points di data/leaderboard.json (tanpa menyentuh wealthFeed!)
    const lbResult = await githubUpdateJson(
      LEADERBOARD_PATH,
      DEFAULT_LEADERBOARD,
      (current) => {
        const safeCurrent = current && typeof current === "object" ? current : structuredClone(DEFAULT_LEADERBOARD);
        const list = Array.isArray(safeCurrent.internalPoints) ? [...safeCurrent.internalPoints] : [];
        const idx = list.findIndex(
          (p) => String(p?.playerName || "").toLowerCase() === playerName.toLowerCase()
        );

        const prevPoints = idx >= 0 ? Number(list[idx].points) || 0 : 0;
        const delta = action === "add" ? amount : -amount;
        const newPoints = prevPoints + delta;

        if (newPoints < 0) {
          return {
            __abort: true,
            status: 400,
            error: `Poin ${playerName} saat ini ${prevPoints}. Tidak bisa dikurangi ${amount} (hasil akan negatif).`,
          };
        }

        const record = {
          playerName: idx >= 0 ? list[idx].playerName : playerName,
          points: newPoints,
          lastReason: reason,
          updatedAt: now,
        };

        if (idx >= 0) {
          list[idx] = record;
        } else {
          list.push(record);
        }

        auditEntry = {
          id: `log-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
          playerName: record.playerName,
          action,
          amount,
          previousPoints: prevPoints,
          newPoints,
          reason,
          admin: adminUser,
          timestamp: now,
        };

        return {
          version: 1,
          updatedAt: now,
          wealthIntegration: safeCurrent.wealthIntegration || DEFAULT_LEADERBOARD.wealthIntegration,
          wealthFeed: Array.isArray(safeCurrent.wealthFeed) ? safeCurrent.wealthFeed : [],
          internalPoints: list,
        };
      },
      `chore(points): ${action} ${amount} for ${playerName} by ${adminUser}`
    );

    if (!lbResult.ok) {
      return res.status(lbResult.status || 500).json({ error: lbResult.error });
    }

    // 2. Catat transaksi ke Audit Logs (data/point-logs.json)
    const logResult = await githubUpdateJson(
      LOGS_PATH,
      DEFAULT_LOGS,
      (current) => {
        const logs = Array.isArray(current?.logs) ? current.logs : [];
        return {
          version: 1,
          updatedAt: now,
          logs: [auditEntry, ...logs].slice(0, 1000),
        };
      },
      `chore(audit): log point ${action} ${amount} for ${playerName} by ${adminUser}`
    );

    if (!logResult.ok) {
      return res.status(200).json({
        ok: true,
        warning: `Poin diperbarui, tetapi audit log gagal dicatat: ${logResult.error}`,
        entry: auditEntry,
        players: lbResult.data.internalPoints,
      });
    }

    return res.status(200).json({
      ok: true,
      entry: auditEntry,
      players: lbResult.data.internalPoints,
      logs: logResult.data.logs,
    });
  }

  return res.status(405).json({ error: "Method not allowed" });
}
