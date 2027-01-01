// ===========================================================
// EVERMOON SMP — FILE KONFIGURASI UTAMA (MUDAH DIEDIT DI GITHUB)
// Ubah IP Minecraft, Port, Link WA, dan Endpoint AI di sini.
// PERINGATAN: JANGAN pernah menulis API Key rahasia di file ini!
// Simpan API Key hanya di Environment Variables Vercel.
// ===========================================================

window.EVERMOON_CONFIG = {
  // Pengaturan Server Minecraft (Hanya Bedrock Edition)
  minecraft: {
    name: "EVERMOON SMP",
    ip: "play.evermoonsmp.my.id",   // Contoh: "play.evermoonsmp.my.id"
    port: "19132", // Contoh: "19132"
  },

  // Link Grup WhatsApp Resmi
  whatsappUrl: "https://chat.whatsapp.com/H3Ib6w3Mriz6zB7sEKYFih?s=cl&p=a&iam=2",

  // Pengaturan Chat Maskot AI (mengarah ke serverless API Vercel)
  ai: {
    endpoint: "/api/mascot-chat",
    systemPrompt:
      "Kamu adalah maskot resmi EVERMOON SMP yang ramah, singkat, berbahasa Indonesia, dan bernuansa lunar fantasy. Server hanya mendukung Minecraft Bedrock Edition.",
  },
};
