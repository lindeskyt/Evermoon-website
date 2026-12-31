export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "AI_API_KEY belum terbaca di server Vercel. Pastikan sudah disimpan lalu klik Redeploy.",
    });
  }

  const { message, systemPrompt } = req.body || {};
  if (!message || typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "Pesan tidak boleh kosong." });
  }

  // Normalize AI_API_URL so /v1 never gets doubled
  let rawUrl = (process.env.AI_API_URL || "https://api.openai.com/v1").trim().replace(/\/+$/, "");
  if (!rawUrl.endsWith("/chat/completions")) {
    rawUrl = `${rawUrl}/chat/completions`;
  }

  const model = (process.env.AI_MODEL || "gpt-4o-mini").trim();

  try {
    const upstream = await fetch(rawUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content:
              systemPrompt ||
              "Kamu adalah maskot resmi EVERMOON SMP yang ramah, singkat, berbahasa Indonesia, dan bernuansa lunar fantasy. Server hanya mendukung Minecraft Bedrock Edition.",
          },
          { role: "user", content: message.trim().slice(0, 1000) },
        ],
        temperature: 0.7,
        max_tokens: 350,
      }),
    });

    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const detail = data?.error?.message || `HTTP ${upstream.status}`;
      return res.status(upstream.status).json({ error: `API AI gagal: ${detail}` });
    }

    const reply = data?.choices?.[0]?.message?.content?.trim();
    return res.status(200).json({
      reply: reply || "Maaf, maskot belum menerima jawaban dari AI.",
    });
  } catch (err) {
    return res.status(502).json({
      error: "Gagal menghubungi server AI. Periksa AI_API_URL di Vercel.",
    });
  }
}
