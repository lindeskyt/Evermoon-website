import crypto from "crypto";
import {
  githubPutBinary,
  parseJsonBody,
  requireAdmin,
  setSecurityHeaders,
  slugify,
} from "./_lib.js";

// Batas aman di bawah limit payload Vercel Serverless (4.5 MB)
const MAX_FILE_BYTES = 3 * 1024 * 1024; // 3 MB
const ALLOWED_FOLDERS = ["evernews", "announcements"];
const ALLOWED_MIMES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

// Verifikasi magic bytes file agar file palsu yang diganti ekstensi tetap ditolak
function detectImageType(buffer) {
  if (!buffer || buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

export default async function handler(req, res) {
  setSecurityHeaders(res);

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const adminUser = requireAdmin(req, res);
  if (!adminUser) return;

  const { folder, filename, mimeType, dataBase64 } = parseJsonBody(req);

  const safeFolder = String(folder || "").trim().toLowerCase();
  if (!ALLOWED_FOLDERS.includes(safeFolder)) {
    return res.status(400).json({ error: "Folder upload harus 'evernews' atau 'announcements'." });
  }

  if (!ALLOWED_MIMES[mimeType]) {
    return res.status(400).json({ error: "Format gambar tidak didukung. Gunakan JPG, PNG, atau WebP." });
  }

  if (typeof dataBase64 !== "string" || !dataBase64.trim()) {
    return res.status(400).json({ error: "Data file gambar tidak ditemukan." });
  }

  // Bersihkan prefix data URL jika ada — transport saja, TIDAK pernah disimpan sebagai Base64 di JSON
  const rawBase64 = dataBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, "").trim();
  const buffer = Buffer.from(rawBase64, "base64");

  if (!buffer.length) {
    return res.status(400).json({ error: "File gambar rusak atau kosong." });
  }

  if (buffer.length > MAX_FILE_BYTES) {
    return res.status(413).json({
      error: "Ukuran gambar terlalu besar. Maksimal 3 MB per file.",
    });
  }

  const detected = detectImageType(buffer);
  if (!detected || detected.mime !== mimeType) {
    return res.status(400).json({
      error: "Isi file tidak cocok dengan format gambar JPG, PNG, atau WebP.",
    });
  }

  const baseName = slugify(String(filename || "image").replace(/\.[^.]+$/, ""), "img");
  const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const targetPath = `uploads/${safeFolder}/${baseName}-${stamp}.${detected.ext}`;

  const uploadRes = await githubPutBinary(
    targetPath,
    buffer,
    `chore(upload): ${targetPath} by ${adminUser}`
  );

  if (!uploadRes.ok) {
    return res.status(uploadRes.status || 500).json({ error: uploadRes.error });
  }

  // Gunakan downloadUrl agar gambar langsung tampil sebelum Vercel selesai redeploy,
  // sekaligus sediakan path relatif /uploads/... untuk arsip lokal.
  return res.status(201).json({
    ok: true,
    url: uploadRes.downloadUrl,
    path: uploadRes.path,
    githubPath: uploadRes.githubPath,
    size: buffer.length,
    mimeType: detected.mime,
  });
}
