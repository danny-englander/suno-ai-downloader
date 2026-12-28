import { resolveInfo } from "../server/suno.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.status(405).json({ ok: false, error: "Method not allowed" });
    return;
  }
  try {
    const url = req.query.url;
    if (!url) {
      res.status(400).json({ ok: false, error: "URL required" });
      return;
    }
    const info = await resolveInfo(url);
    res.status(200).json({ ok: true, ...info });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
}
