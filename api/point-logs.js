import {
  githubGetJson,
  requireAdmin,
  sanitizeText,
  setSecurityHeaders,
} from "./_lib.js";

const LOGS_PATH = "data/point-logs.json";
const DEFAULT_LOGS = { version: 1, updatedAt: null, logs: [] };

export default async function handler(req, res) {
  setSecurityHeaders(res);

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const adminUser = requireAdmin(req, res);
  if (!adminUser) return;

  const query = sanitizeText(req.query?.q || "", 60).toLowerCase();
  const actionFilter = sanitizeText(req.query?.action || "", 16).toLowerCase();

  const result = await githubGetJson(LOGS_PATH, DEFAULT_LOGS);
  if (!result.ok) {
    return res.status(result.status || 500).json({ error: result.error });
  }

  let logs = Array.isArray(result.data?.logs) ? result.data.logs : [];
  if (actionFilter === "add" || actionFilter === "subtract") {
    logs = logs.filter((l) => l?.action === actionFilter);
  }
  if (query) {
    logs = logs.filter(
      (l) =>
        String(l?.playerName || "").toLowerCase().includes(query) ||
        String(l?.reason || "").toLowerCase().includes(query) ||
        String(l?.admin || "").toLowerCase().includes(query)
    );
  }

  return res.status(200).json({
    updatedAt: result.data?.updatedAt || null,
    total: logs.length,
    logs,
  });
}
