/**
 * Suno download logic (Node version of the Python CLI logic).
 *
 * Suno now encrypts its audio streams. To download a song you must:
 *   1. Resolve the clip UUID from the link (/song/<uuid> or /s/<share>)
 *   2. Get the title via the oembed endpoint
 *   3. Request playback rights via the mango/rights endpoint
 *   4. Download the encrypted stream from the CDN
 *   5. Decrypt AES-GCM-wrapped key + AES-CTR audio (same as the web player)
 */
import { createHash, createDecipheriv } from "node:crypto";

export const UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
export const SONG_RE =
  /song\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36";
const HEADERS = {
  "User-Agent": UA,
  Referer: "https://suno.com/",
  Origin: "https://suno.com",
};

const OEMBED_URL = "https://studio-api-prod.suno.com/api/oembed";
const RIGHTS_URL = "https://studio-api-prod.suno.com/api/mango/rights";

const CDN_URLS = [
  (clip) => `https://d2lwuy8qc234o3.cloudfront.net/1/clip/${clip}.m4a`,
  (clip) => `https://d2lwuy8qc234o3.cloudfront.net/1/clip/${clip}.webm`,
];

/** Extract a clip UUID from a Suno link, share link or bare UUID. */
export function extractClipId(link) {
  const trimmed = String(link).trim();

  const songMatch = SONG_RE.exec(trimmed);
  if (songMatch) return songMatch[1].toLowerCase();

  const uuidMatch = UUID_RE.exec(trimmed);
  if (uuidMatch && trimmed.length === 36) return uuidMatch[0].toLowerCase();

  // Share link: fetch the page and read the canonical /song/<uuid> URL
  return null; // resolved by fetching the page (see resolveInfo)
}

async function httpGet(url, { timeout = 30000 } = {}) {
  const res = await fetch(url, {
    headers: HEADERS,
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res;
}

/** Get the song title via Suno's oembed endpoint. */
export async function getTitle(clip) {
  const url = `${OEMBED_URL}?url=${encodeURIComponent(
    `https://suno.com/song/${clip}`
  )}`;
  const data = await (await httpGet(url)).json();
  return data.title || clip.slice(0, 8);
}

/** Request the playback rights needed to decrypt the audio stream. */
export async function requestRights(clip) {
  const res = await fetch(RIGHTS_URL, {
    method: "POST",
    headers: { ...HEADERS, "Content-Type": "application/json" },
    body: JSON.stringify({
      content_params: { content_id: clip, content_type: "clip" },
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} on rights request`);
  }
  const rights = await res.json();
  if (!rights.key || !rights.iv || !rights.glt) {
    throw new Error("Unexpected rights response");
  }
  return rights;
}

/** Decrypt the encrypted audio stream the same way the web player does. */
export function decryptClip(clip, enc, rights) {
  const userKey = createHash("sha256").update(rights.glt).digest();

  const unwrap = (pkgB64) => {
    const raw = Buffer.from(pkgB64, "base64");
    const nonce = raw.subarray(0, 12);
    const ct = raw.subarray(12, raw.length - 16); // exclude GCM auth tag
    const tag = raw.subarray(raw.length - 16);
    const decipher = createDecipheriv("aes-256-gcm", userKey, nonce);
    decipher.setAAD(Buffer.from(clip));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]);
  };

  const contentKey = unwrap(rights.key);
  const contentIv = unwrap(rights.iv);

  const ctrAlgo =
    contentKey.length === 16
      ? "aes-128-ctr"
      : contentKey.length === 24
        ? "aes-192-ctr"
        : contentKey.length === 32
          ? "aes-256-ctr"
          : null;
  if (!ctrAlgo) {
    throw new Error(
      `Unsupported content key length: ${contentKey.length} bytes`
    );
  }
  const iv =
    contentIv.length === 16
      ? contentIv
      : contentIv.length < 16
        ? Buffer.concat([contentIv, Buffer.alloc(16 - contentIv.length)])
        : contentIv.subarray(0, 16);

  const decipher = createDecipheriv(ctrAlgo, contentKey, iv);
  return Buffer.concat([decipher.update(enc), decipher.final()]);
}

/** Download the encrypted audio stream from Suno's CDN. */
export async function fetchEncryptedStream(clip) {
  let lastError = null;
  for (const makeUrl of CDN_URLS) {
    try {
      const res = await httpGet(makeUrl(clip), { timeout: 60000 });
      const buffer = Buffer.from(await res.arrayBuffer());
      if (buffer.length === 0) throw new Error("Empty stream");
      const isM4a = makeUrl(clip).endsWith(".m4a");
      return { buffer, format: isM4a ? "m4a" : "webm" };
    } catch (e) {
      lastError = e;
    }
  }
  throw new Error(`Could not download the audio stream: ${lastError?.message}`);
}

/** Resolve a Suno link to { clipId, title, songUrl }. */
export async function resolveInfo(link) {
  let clip = extractClipId(link);

  // Share links: fetch the page and extract the canonical /song/<uuid>
  if (!clip) {
    const res = await httpGet(String(link).trim(), { timeout: 30000 });
    const html = await res.text();
    const m = SONG_RE.exec(html);
    if (m) {
      clip = m[1].toLowerCase();
    } else {
      const uuids = [...html.matchAll(UUID_RE)].map((u) => u[0].toLowerCase());
      if (uuids.length) {
        clip = uuids[0];
      } else {
        throw new Error("Could not find a song UUID in that link");
      }
    }
  }

  const title = await getTitle(clip);
  return {
    clipId: clip,
    title,
    songUrl: `https://suno.com/song/${clip}`,
  };
}

/** Download and decrypt one Suno link. Returns { title, format, buffer }. */
export async function downloadTrack(link) {
  const { clipId, title } = await resolveInfo(link);

  const rights = await requestRights(clipId);
  const { buffer, format } = await fetchEncryptedStream(clipId);
  const plain = decryptClip(clipId, buffer, rights);

  // Sanity check: the decrypted data should look like an MP4/WebM container
  const head = plain.subarray(0, 50);
  if (!head.includes(Buffer.from("ftyp")) && !head.includes(Buffer.from("\x1a\x45\xdf\xa3"))) {
    throw new Error("Decryption failed - keys expire fast, please try again");
  }

  return { title, format, buffer: plain };
}
