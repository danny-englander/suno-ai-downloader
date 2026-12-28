/**
 * Suno Downloader - Express server.
 *
 * Serves the React frontend (dist/) and the API:
 *   GET  /api/health  -> { ok: true }
 *   GET  /api/info?url=<link>        -> { ok, title, clip_id, song_url }
 *   POST /api/download  { url }      -> streams the decrypted .m4a file
 */
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveInfo, downloadTrack } from "./suno.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 8080;

app.use(express.json({ limit: "1mb" }));

function sanitizeFilename(name) {
  const clean = String(name)
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .trim()
    .slice(0, 120);
  return clean || "suno_track";
}

// ---- API ----------------------------------------------------------------

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/info", async (req, res) => {
  try {
    const url = req.query.url;
    if (!url) {
      return res.status(400).json({ ok: false, error: "URL required" });
    }
    const info = await resolveInfo(url);
    res.json({ ok: true, ...info });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

app.post("/api/download", async (req, res) => {
  try {
    const url = req.body?.url;
    if (!url || typeof url !== "string") {
      return res.status(400).json({ ok: false, error: "URL required" });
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
    res.send(buffer);
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ---- Frontend (production) ----------------------------------------------

app.use(express.static(path.join(__dirname, "..", "dist")));

// SPA fallback: send index.html for any non-API route
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  res.sendFile(path.join(__dirname, "..", "dist", "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Suno Downloader running on http://0.0.0.0:${PORT}`);
});
