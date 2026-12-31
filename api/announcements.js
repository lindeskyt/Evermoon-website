import crypto from "crypto";
import {
  githubGetJson,
  githubUpdateJson,
  isValidIsoDate,
  parseJsonBody,
  requireAdmin,
  sanitizeImageUrl,
  sanitizeText,
  setSecurityHeaders,
  verifyAdminCookie,
} from "./_lib.js";

const FILE_PATH = "data/announcements.json";
const DEFAULT_STORE = { version: 1, updatedAt: null, items: [] };
const ALLOWED_CATEGORIES = [
  "Maintenance",
  "Server Update",
  "Event",
  "Informasi penting",
  "Perubahan peraturan",
];
const ALLOWED_STATUS = ["draft", "published"];

function normalizeAnnouncement(body, existing, adminUser) {
  const title = sanitizeText(body.title, 160);
  const description = sanitizeText(body.description || body.summary, 400);
  const content = sanitizeText(body.content || description, 4000);
  const categoryRaw = sanitizeText(body.category, 50);
  const category = ALLOWED_CATEGORIES.includes(categoryRaw) ? categoryRaw : "Informasi penting";
  const statusRaw = sanitizeText(body.status, 20).toLowerCase();
  const status = ALLOWED_STATUS.includes(statusRaw) ? statusRaw : "draft";
  const date = isValidIsoDate(body.date)
    ? body.date.trim()
    : existing?.date || new Date().toISOString().slice(0, 10);
  const image = sanitizeImageUrl(body.image || "");
  const now = new Date().toISOString();

  if (!title) return { error: "Judul pengumuman wajib diisi." };
  if (!description) return { error: "Deskripsi pengumuman wajib diisi." };

  return {
    item: {
      id: existing?.id || `ann-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      title,
      description,
      content,
      category,
      date,
      image,
      status,
      author: existing?.author || adminUser,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    },
  };
}

export default async function handler(req, res) {
  setSecurityHeaders(res);

  if (req.method === "GET") {
    const includeAll = req.query?.all === "1" || req.query?.all === "true";
    const adminUser = includeAll ? verifyAdminCookie(req.headers?.cookie) : null;

    const result = await githubGetJson(FILE_PATH, DEFAULT_STORE);
    if (!result.ok) {
      return res.status(result.status || 500).json({ error: result.error });
    }

    const rawItems = Array.isArray(result.data?.items) ? result.data.items : [];
    const items = adminUser
      ? rawItems
      : rawItems.filter((it) => (it?.status || "published") === "published");

    items.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    return res.status(200).json({
      items,
      updatedAt: result.data?.updatedAt || null,
      isAdminView: Boolean(adminUser),
    });
  }

  const adminUser = requireAdmin(req, res);
  if (!adminUser) return;

  const body = parseJsonBody(req);

  if (req.method === "POST") {
    const { item, error } = normalizeAnnouncement(body, null, adminUser);
    if (error) return res.status(400).json({ error });

    const result = await githubUpdateJson(
      FILE_PATH,
      DEFAULT_STORE,
      (current) => {
        const items = Array.isArray(current?.items) ? current.items : [];
        return {
          version: 1,
          updatedAt: new Date().toISOString(),
          items: [item, ...items],
        };
      },
      `feat(announcements): add "${item.title}" by ${adminUser}`
    );

    if (!result.ok) return res.status(result.status || 500).json({ error: result.error });
    return res.status(201).json({ ok: true, item, items: result.data.items });
  }

  if (req.method === "PUT") {
    const id = sanitizeText(body.id, 80);
    if (!id) return res.status(400).json({ error: "ID pengumuman wajib diisi." });

    let savedItem = null;
    const result = await githubUpdateJson(
      FILE_PATH,
      DEFAULT_STORE,
      (current) => {
        const items = Array.isArray(current?.items) ? [...current.items] : [];
        const idx = items.findIndex((it) => it?.id === id);
        if (idx === -1) {
          return { __abort: true, status: 404, error: "Pengumuman tidak ditemukan." };
        }
        const { item, error } = normalizeAnnouncement(body, items[idx], adminUser);
        if (error) {
          return { __abort: true, status: 400, error };
        }
        items[idx] = item;
        savedItem = item;
        return {
          version: 1,
          updatedAt: new Date().toISOString(),
          items,
        };
      },
      `chore(announcements): update ${id} by ${adminUser}`
    );

    if (!result.ok) return res.status(result.status || 500).json({ error: result.error });
    return res.status(200).json({ ok: true, item: savedItem, items: result.data.items });
  }

  if (req.method === "DELETE") {
    const id = sanitizeText(body.id || req.query?.id, 80);
    if (!id) return res.status(400).json({ error: "ID pengumuman wajib diisi." });

    const result = await githubUpdateJson(
      FILE_PATH,
      DEFAULT_STORE,
      (current) => {
        const items = Array.isArray(current?.items) ? current.items : [];
        const nextItems = items.filter((it) => it?.id !== id);
        if (nextItems.length === items.length) {
          return { __abort: true, status: 404, error: "Pengumuman tidak ditemukan." };
        }
        return {
          version: 1,
          updatedAt: new Date().toISOString(),
          items: nextItems,
        };
      },
      `chore(announcements): delete ${id} by ${adminUser}`
    );

    if (!result.ok) return res.status(result.status || 500).json({ error: result.error });
    return res.status(200).json({ ok: true, deletedId: id, items: result.data.items });
  }

  return res.status(405).json({ error: "Method not allowed" });
}
