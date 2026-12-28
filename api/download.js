import { downloadTrack } from "../server/suno.js";

function sanitizeFilename(name) {
  const clean = String(name)
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .trim()
    .slice(0, 120);
  return clean || "suno_track";
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Method not allowed" });
    return;
  }
  try {
    const url = req.body?.url;
    if (!url || typeof url !== "string") {
      res.status(400).json({ ok: false, error: "URL required" });
      return;
    }
    const { title, format, buffer } = await downloadTrack(url);

    const filename = `${sanitizeFilename(title)}.${format}`;
    const mime = format === "m4a" ? "audio/mp4" : "audio/webm";
    res.setHeader("Content-Type", mime);
    res.setHeader("Content-Length", buffer.length);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`
    );
    res.status(200).send(buffer);
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
}
