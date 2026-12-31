# EVERMOON SMP — Official Community Platform (2027)

Website komunitas resmi **EVERMOON SMP** (*Minecraft Bedrock Edition Only*) berbasis arsitektur **HTML5 + CSS3 + Modular JavaScript + Vercel Serverless API** dengan penyimpanan data penuh di **GitHub Repository** (tanpa Supabase dan tanpa Firebase).

## A. Project Overview

- **Konsep Desain:** Modern Glassmorphism dengan warna identitas Evermoon (`#F59B05` Orange, `#FFBD59` Light Orange, `#2B2A63` Dark Navy, `#F8F6F2` Warm White), mendukung Dark Mode & Light Mode, responsif untuk Android, iOS, tablet, dan desktop.
- **Sistem Akun:** Tidak ada registrasi member. Semua pengunjung langsung dapat membaca EverNews, Announcement, Wealth Leaderboard, dan Community. Hanya **Administrator** yang wajib login.
- **Fitur Utama:**
  - **EverNews & Announcement Manager:** Create, edit, delete, draft/publish, kategori, tanggal publikasi, dan filter kategori.
  - **Real Image Upload System:** Upload JPG, PNG, atau WebP (maks. 3 MB, validasi magic bytes) langsung ke folder `uploads/` di GitHub via server-side Vercel API (tidak menyimpan Base64 di JSON).
  - **Wealth Leaderboard (Publik):** Menampilkan ranking kekayaan asli pemain dari ekonomi server Minecraft (`wealthFeed`), Top 3 podium, avatar skin Minecraft, pencarian, dan pagination. **Dipisahkan tegas dari Internal Points admin** dan tidak memakai data dummy.
  - **Point Manager & Audit Logs (Admin):** Menambah/mengurangi `internalPoints` pemain dengan alasan wajib, modal konfirmasi sebelum simpan, dan pencatatan otomatis ke `data/point-logs.json`.
  - **Evermoon AI Mascot Chat:** Proxy serverless `/api/mascot-chat` dengan fallback balasan lokal.
  - **Fitur Lama Tetap Terjaga:** Pencarian global, multi-bahasa ID/EN, tautan grup WhatsApp resmi, konfigurasi koneksi Bedrock Edition, serta arsip `data/content.json`.

## B. Project Structure

Struktur aktual repository (berbasis `lindeskyt/Evermoon-preview-fixed`, tanpa `package.json`, `src/`, maupun build step tambahan):

```text
Evermoon-preview-fixed/
├── api/
│   ├── _lib.js                 # Utilitas bersama: auth cookie, rate limit, XSS, retry SHA, antrean tulis
│   ├── admin-login.js          # POST login (rate limited), GET cek sesi, DELETE logout
│   ├── admin-logout.js         # POST logout (hapus cookie sesi)
│   ├── announcements.js        # CRUD Announcement -> data/announcements.json
│   ├── evernews.js             # CRUD EverNews -> data/evernews.json
│   ├── leaderboard.js          # GET Wealth publik, GET/POST Internal Points admin + Audit Log
│   ├── mascot-chat.js          # Proxy AI chat ke endpoint LLM
│   ├── point-logs.js           # GET Audit Logs perubahan poin (khusus admin)
│   ├── save-content.js         # Kompatibilitas lama -> data/content.json
│   └── upload-image.js         # Upload gambar biner admin -> uploads/
├── assets/
│   ├── logo.png                # Logo resmi EVERMOON SMP
│   ├── mascot-book.png         # Pose maskot (empty state / info)
│   ├── mascot-curious.png      # Pose maskot (login / 404 / standby)
│   ├── mascot-lantern.png      # Pose maskot (hero / AI chat FAB)
│   ├── mascot-wave.png         # Pose maskot (community)
│   └── mc-night-bg.jpg         # Latar belakang Minecraft malam shader
├── css/
│   └── style.css               # Styling Glassmorphism, dark/light mode, responsif mobile
├── data/
│   ├── announcements.json      # Penyimpanan pengumuman resmi
│   ├── content.json            # Arsip lama (articles, events)
│   ├── evernews.json           # Penyimpanan berita EverNews
│   ├── leaderboard.json        # wealthFeed (ekonomi asli) & internalPoints (admin)
│   └── point-logs.json         # Audit logs seluruh transaksi poin admin
├── js/
│   ├── app.js                  # Logika SPA, router, leaderboard, chat AI, & admin dashboard
│   └── config.js               # IP/Port Minecraft Bedrock, link WA, endpoint AI
├── uploads/
│   ├── announcements/          # Hasil upload gambar pengumuman (.gitkeep)
│   └── evernews/               # Hasil upload gambar berita (.gitkeep)
├── index.html                  # Halaman utama SPA & seluruh view/modal
├── README.md                   # Dokumentasi lengkap proyek
└── vercel.json                 # Konfigurasi routing Vercel (cleanUrls)
```

## C. File Descriptions

| File/Folder | Fungsi |
|---|---|
| `index.html` | Struktur halaman SPA: Home, EverNews, Announcement, Wealth Leaderboard, Community, Admin Login, Dashboard Admin 5-tab, modal detail, pencarian, dan widget AI chat. |
| `css/style.css` | Design system Glassmorphism (warna `#F59B05`, `#FFBD59`, `#2B2A63`, `#F8F6F2`), optimasi blur ringan agar mulus di Android, mode gelap/terang. |
| `js/config.js` | Konfigurasi non-rahasia: IP/Port server Minecraft Bedrock, link WhatsApp komunitas, dan endpoint AI. |
| `js/app.js` | Logika client-side SPA, proteksi XSS saat render, upload gambar dengan preview & progress bar, modal konfirmasi poin, dan fallback chat lokal. |
| `api/_lib.js` | Helper backend: verifikasi cookie `HttpOnly` HMAC-SHA256, rate limiter login, sanitasi teks/URL, antrean tulis in-process, serta retry otomatis pada konflik SHA (HTTP 409). |
| `api/admin-login.js` | Login admin dengan `crypto.timingSafeEqual` dan pembatasan 5 percobaan gagal per 15 menit per IP. |
| `api/admin-logout.js` | Menghapus cookie sesi `evermoon_admin`. |
| `api/evernews.js` | API baca publik (hanya `published`) dan CRUD admin (`draft`/`published`) ke `data/evernews.json`. |
| `api/announcements.js` | API baca publik dan CRUD admin ke `data/announcements.json` untuk kategori Maintenance, Server Update, Event, Informasi penting, dan Perubahan peraturan. |
| `api/upload-image.js` | Validasi MIME + magic bytes (JPG/PNG/WebP), batas 3 MB, dan commit file biner ke `uploads/<folder>/` via GitHub Contents API. |
| `api/leaderboard.js` | `GET` publik hanya menampilkan `wealthFeed`; `GET ?scope=points` dan `POST` khusus admin untuk mengelola `internalPoints` + mencatat `data/point-logs.json`. |
| `api/point-logs.js` | Membaca riwayat perubahan poin dari `data/point-logs.json` (wajib login admin). |
| `api/save-content.js` | Endpoint kompatibilitas lama untuk memperbarui `data/content.json`. |
| `api/mascot-chat.js` | Menghubungkan widget Evermoon AI ke provider LLM yang kompatibel dengan OpenAI API. |
| `data/` | Penyimpanan utama berbasis file JSON di GitHub. |
| `uploads/` | Penyimpanan gambar hasil upload administrator. |
| `vercel.json` | Pengaturan Vercel (`cleanUrls: true`). |

## D. Environment Variables

Seluruh variabel di bawah ini **menggunakan kembali nama Environment Variables lama** dari project Vercel Anda. Atur di **Vercel Dashboard → Project Settings → Environment Variables**. **Jangan pernah menyimpan nilai rahasia di repository GitHub atau `js/config.js`.**

| Nama Variabel | Wajib | Kegunaan |
|---|---|---|
| `ADMIN_USERNAME` | Wajib | Username login administrator. |
| `ADMIN_PASSWORD` | Wajib | Password login administrator (juga menjadi fallback secret tanda tangan cookie bila `ADMIN_SESSION_SECRET` kosong). |
| `ADMIN_SESSION_SECRET` | Opsional | Kunci rahasia tambahan untuk HMAC-SHA256 pada cookie sesi `evermoon_admin`. |
| `GITHUB_TOKEN` | Wajib (CMS/Upload) | Personal Access Token GitHub dengan izin `Contents: Read and write` (fine-grained) atau scope `repo` (classic) pada repo ini. |
| `GITHUB_REPO` | Wajib (CMS/Upload) | Format `username/nama-repo` (contoh: `lindeskyt/Evermoon-preview-fixed`). |
| `GITHUB_BRANCH` | Opsional | Branch target penyimpanan data (default: `main`). |
| `AI_API_KEY` | Wajib (Chat AI) | API Key provider AI untuk `/api/mascot-chat`. |
| `AI_API_URL` | Opsional | Base URL API AI (default: `https://api.openai.com/v1`). |
| `AI_MODEL` | Opsional | Nama model AI (default: `gpt-4o-mini`). |

> Setelah menambah atau mengubah Environment Variable di Vercel, selalu lakukan **Redeploy** agar perubahan aktif.

## E. Installation & Deployment

1. **Menjalankan Lokal (Opsional):**
   - Karena tidak memakai build tool (`package.json`), file statis bisa dibuka dengan live server lokal, atau gunakan Vercel CLI (`vercel dev`) agar endpoint `/api/*` berjalan lengkap dengan file `.env.local`.
2. **Upload / Push ke GitHub:**
   - Ganti file di repository `lindeskyt/Evermoon-preview-fixed` (branch `main`) dengan isi paket ini.
3. **Deployment di Vercel:**
   - Project Vercel yang sudah terhubung ke GitHub akan otomatis melakukan build & deploy setiap kali branch `main` diperbarui.
   - Tidak perlu mengganti atau menghapus Environment Variables yang sudah tersimpan di Vercel.
4. **Mengisi IP Server Minecraft Bedrock:**
   - Edit `js/config.js` pada bagian `minecraft.ip` dan `minecraft.port` agar tombol salin IP dan deep-link `minecraft://` aktif.

## F. Admin Guide

1. **Login Admin:** Buka menu **Admin Login**, masukkan `ADMIN_USERNAME` dan `ADMIN_PASSWORD`. Sesi menggunakan cookie `HttpOnly; Secure; SameSite=Strict` selama 6 jam.
2. **Membuat/Mengedit EverNews:** Masuk ke tab **EverNews Manager** → isi judul, kategori, tanggal, status (`draft` atau `published`), deskripsi, dan isi lengkap → klik **Simpan EverNews**.
3. **Membuat/Mengedit Announcement:** Masuk ke tab **Announcement Manager** → pilih kategori (`Maintenance`, `Server Update`, `Event`, `Informasi penting`, atau `Perubahan peraturan`) → simpan.
4. **Upload Gambar:** Di form EverNews/Announcement, pilih file JPG/PNG/WebP (maks. 3 MB) → cek preview → klik **Upload ke GitHub**. URL gambar otomatis terisi ke form setelah selesai.
5. **Menambah / Mengurangi Poin:** Buka tab **Point Manager** → masukkan nama pemain, aksi (`+` / `-`), jumlah, dan alasan wajib → klik **Lanjutkan ke Konfirmasi** → periksa ringkasan pada modal → klik **Ya, Simpan & Catat Log**.
6. **Melihat Audit Logs:** Buka tab **Audit Logs** untuk mencari dan memfilter seluruh transaksi poin berdasarkan pemain, alasan, admin, atau jenis aksi.

## G. Maintenance Guide

- **Menghubungkan Ekonomi Minecraft (Wealth Leaderboard):**
  - Saat ini `data/leaderboard.json` berada pada status `wealthIntegration.connected: false` dengan `wealthFeed: []` (tanpa data dummy).
  - Untuk menghubungkan ekonomi server Minecraft Bedrock asli, kirimkan / sinkronkan data saldo pemain ke `data/leaderboard.json` dengan format:
    ```json
    "wealthIntegration": {
      "connected": true,
      "source": "nama-plugin-ekonomi",
      "currency": "Coins",
      "lastSyncedAt": "2027-01-05T12:00:00Z",
      "note": ""
    },
    "wealthFeed": [
      { "playerName": "ContohPemain", "wealth": 125000 }
    ]
    ```
  - Pastikan `internalPoints` tetap terpisah dan tidak disalin ke `wealthFeed`.
- **Konflik GitHub API (HTTP 409 SHA Conflict):**
  - `api/_lib.js` sudah menggunakan antrean tulis in-process dan retry otomatis hingga 3 kali saat terjadi benturan SHA. Jika tetap gagal karena dua admin menekan simpan bersamaan di instance serverless berbeda, cukup tekan simpan ulang sekali lagi.
- **Backup Data:**
  - Seluruh data tersimpan di folder `data/` dan gambar di `uploads/` dengan riwayat penuh di Git commits. Anda dapat mengunduh ZIP repository atau melakukan `git clone` secara berkala sebagai backup.
- **Catatan Keamanan Serverless:**
  - Rate limiter login disimpan di memori proses Vercel (efektif mencegah brute-force cepat pada instance aktif; akan reset saat cold start). Disarankan menggunakan `ADMIN_PASSWORD` yang kuat dan mengaktifkan `ADMIN_SESSION_SECRET` khusus.
