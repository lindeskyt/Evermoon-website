import {
  githubUpdateJson,
  parseJsonBody,
  requireAdmin,
  sanitizeText,
  setSecurityHeaders,
} from "./_lib.js";

const DEFAULT_CONTENT = { news: [], articles: [], announcements: [], events: [] };

function sanitizeLegacyList(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 200).map((item, idx) => ({
    id: sanitizeText(item?.id || `legacy-${Date.now()}-${idx}`, 80),
    title: sanitizeText(item?.title || "", 180),
    summary: sanitizeText(item?.summary || item?.description || "", 600),
    tag: sanitizeText(item?.tag || item?.category || "Umum", 40),
    date: sanitizeText(item?.date || "", 20),
    icon: sanitizeText(item?.icon || "", 4),
  })).filter((it) => it.title);
}

export default async function handler(req, res) {
  setSecurityHeaders(res);

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const adminUser = requireAdmin(req, res);
  if (!adminUser) return;

  const { news, articles, announcements, events } = parseJsonBody(req);
  const payload = {
    news: sanitizeLegacyList(news),
    articles: sanitizeLegacyList(articles),
    announcements: sanitizeLegacyList(announcements),
    events: sanitizeLegacyList(events),
  };

  const result = await githubUpdateJson(
    "data/content.json",
    DEFAULT_CONTENT,
    () => payload,
    `chore(content): update by ${adminUser} via Evermoon Admin`
  );

  if (!result.ok) {
    return res.status(result.status || 500).json({ error: result.error });
  }

  return res.status(200).json({ ok: true, updatedBy: adminUser });
}
