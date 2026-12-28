(() => {
  const WEB_BASE = "https://suno-m4a-downloader.vercel.app";
  const UUID_RE =
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  const SONG_PATH_RE =
    /\/song\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

  let lastSongUrl = null;
  let toastTimer = null;

  function showToast(text, duration = 3500) {
    let el = document.getElementById("suno-m4a-ext-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "suno-m4a-ext-toast";
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), duration);
  }

  function extractFromUrl(url) {
    if (!url) return null;
    const m = SONG_PATH_RE.exec(url);
    return m ? `https://suno.com/song/${m[1].toLowerCase()}` : null;
  }

  function detectCurrentSongUrl() {
    // 1. Current page URL (/song/<uuid>)
    const fromLocation = extractFromUrl(window.location.href);
    if (fromLocation) return fromLocation;

    // 2. Last clicked song in this tab
    if (lastSongUrl) return lastSongUrl;

    // 3. Look for a song link near the bottom player bar
    const links = Array.from(document.querySelectorAll('a[href*="/song/"]'));
    const nearBottom = links
      .filter((a) => {
        const r = a.getBoundingClientRect();
        return r.height > 0 && r.bottom > window.innerHeight - 180;
      })
      .map((a) => extractFromUrl(a.href))
      .find(Boolean);
    if (nearBottom) return nearBottom;

    // 4. MediaSession artwork URL often contains the clip UUID
    const artwork = navigator.mediaSession?.metadata?.artwork || [];
    for (const art of artwork) {
      const m = UUID_RE.exec(art?.src || "");
      if (m) return `https://suno.com/song/${m[0].toLowerCase()}`;
    }

    // 5. Audio element src if it contains a UUID
    const audio = document.querySelector("audio");
    if (audio && audio.src) {
      const m = UUID_RE.exec(audio.src);
      if (m) return `https://suno.com/song/${m[0].toLowerCase()}`;
    }

    // 6. Most recent audio/clip request seen in Performance API
    try {
      const entries = performance.getEntriesByType("resource");
      for (let i = entries.length - 1; i >= 0; i--) {
        const name = entries[i].name || "";
        if (
          name.includes("/clip/") ||
          name.includes("cdn1.suno.ai/") ||
          name.includes("cdn2.suno.ai/") ||
          name.includes(".m4a") ||
          name.includes(".mp3") ||
          name.includes(".webm")
        ) {
          const m = UUID_RE.exec(name);
          if (m) return `https://suno.com/song/${m[0].toLowerCase()}`;
        }
      }
    } catch {}

    return null;
  }

  // Track clicks on song links/rows so clicking Play immediately captures the song
  document.addEventListener(
    "click",
    (e) => {
      const link = e.target.closest?.('a[href*="/song/"]');
      if (link) {
        const found = extractFromUrl(link.href);
        if (found) lastSongUrl = found;
        return;
      }
      const container = e.target.closest?.("[data-clip-id], [data-testid]");
      if (container) {
        const clipAttr = container.getAttribute("data-clip-id");
        if (clipAttr && UUID_RE.test(clipAttr)) {
          lastSongUrl = `https://suno.com/song/${clipAttr.toLowerCase()}`;
          return;
        }
        const innerLink = container.querySelector?.('a[href*="/song/"]');
        if (innerLink) {
          const found = extractFromUrl(innerLink.href);
          if (found) lastSongUrl = found;
        }
      }
    },
    true
  );

  async function handleDirectDownload(btn) {
    let songUrl = detectCurrentSongUrl();
    if (!songUrl) {
      const pasted = window.prompt(
        "Aucune chanson détectée automatiquement.\nColle le lien Suno (/song/... ou /s/...) :"
      );
      if (!pasted || !pasted.trim()) return;
      songUrl = pasted.trim();
    }

    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Téléchargement…";
    showToast("Téléchargement et déchiffrement en cours…", 6000);

    try {
      const res = await fetch(`${WEB_BASE}/api/download`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: songUrl }),
      });

      if (!res.ok) {
        let msg = `Erreur HTTP ${res.status}`;
        try {
          const data = await res.json();
          if (data?.error) msg = data.error;
        } catch {}
        throw new Error(msg);
      }

      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition") || "";
      const match = /filename="([^"]+)"/.exec(cd);
      const filename = match ? match[1] : "suno-track.m4a";

      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);

      showToast(`Téléchargé : ${filename}`, 4000);
    } catch (err) {
      showToast(`Erreur : ${err.message}`, 5000);
    } finally {
      btn.disabled = false;
      btn.textContent = originalText;
    }
  }

  function handleOpenWeb() {
    const songUrl = detectCurrentSongUrl();
    const target = songUrl
      ? `${WEB_BASE}/?url=${encodeURIComponent(songUrl)}`
      : WEB_BASE;
    window.open(target, "_blank", "noopener,noreferrer");
  }

  function mount() {
    if (document.getElementById("suno-m4a-ext-bar")) return;

    const bar = document.createElement("div");
    bar.id = "suno-m4a-ext-bar";

    const dlBtn = document.createElement("button");
    dlBtn.type = "button";
    dlBtn.className = "suno-m4a-ext-btn suno-m4a-ext-dl";
    dlBtn.textContent = "Télécharger";
    dlBtn.title = "Télécharger la chanson en cours en M4A";
    dlBtn.addEventListener("click", () => handleDirectDownload(dlBtn));

    const webBtn = document.createElement("button");
    webBtn.type = "button";
    webBtn.className = "suno-m4a-ext-btn suno-m4a-ext-web";
    webBtn.textContent = "Télécharger sur le Web";
    webBtn.title = "Ouvrir sur suno-m4a-downloader.vercel.app";
    webBtn.addEventListener("click", handleOpenWeb);

    bar.appendChild(dlBtn);
    bar.appendChild(webBtn);
    document.body.appendChild(bar);
  }

  mount();
  const observer = new MutationObserver(mount);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
})();
