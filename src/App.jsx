import { useState, useRef } from "react";

const EXAMPLES = [
  "https://suno.com/song/549d3d4b-3d9b-4c1a-9f1e-1e2e3e4e5e6e",
  "https://suno.com/s/e7c9a1b2c3d4",
];

export default function App() {
  const [url, setUrl] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get("url") || "";
    } catch {
      return "";
    }
  });
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState("idle"); // idle | resolving | downloading | done | error
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState(0);
  const downloadingRef = useRef(false);

  async function handleInfo() {
    if (!url.trim()) {
      setStatus("error");
      setMessage("Veuillez coller un lien Suno.");
      return;
    }
    setStatus("resolving");
    setMessage("Résolution du lien…");
    setTitle("");
    try {
      const res = await fetch(
        `/api/info?url=${encodeURIComponent(url.trim())}`
      );
      const data = await res.json();
      if (!data.ok) {
        setStatus("error");
        setMessage(data.error || "Lien introuvable.");
        return;
      }
      setTitle(data.title);
      setMessage(`Titre détecté : ${data.title}`);
      setStatus("idle");
    } catch (err) {
      setStatus("error");
      setMessage("Erreur réseau. Réessayez.");
    }
  }

  async function handleDownload() {
    if (downloadingRef.current) return;
    if (!url.trim()) {
      setStatus("error");
      setMessage("Veuillez coller un lien Suno.");
      return;
    }
    downloadingRef.current = true;
    setStatus("downloading");
    setMessage("Téléchargement et déchiffrement en cours…");
    setProgress(10);

    try {
      const res = await fetch("/api/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });

      if (!res.ok) {
        let errMsg = "Échec du téléchargement.";
        try {
          const e = await res.json();
          errMsg = e.error || errMsg;
        } catch {}
        throw new Error(errMsg);
      }

      setProgress(70);
      const blob = await res.blob();
      setProgress(90);

      const cd = res.headers.get("Content-Disposition") || "";
      const match = cd.match(/filename="([^"]+)"/);
      const filename =
        (match && match[1]) ||
        (title ? `${title}.m4a` : "suno-track.m4a");

      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(link.href);

      setProgress(100);
      setStatus("done");
      setMessage(`Téléchargé : ${filename}`);
    } catch (err) {
      setStatus("error");
      setMessage(err.message || "Une erreur est survenue.");
    } finally {
      downloadingRef.current = false;
    }
  }

  function fillExample(e) {
    setUrl(e);
    setStatus("idle");
    setMessage("");
    setTitle("");
  }

  return (
    <div className="page">
      <header className="hero">
        <div className="badge">M4A</div>
        <h1>
          Suno <span className="grad">Downloader</span>
        </h1>
        <p className="subtitle">
          Collez un lien Suno, récupérez la musique directement en <b>.m4a</b> —
          sans compte, sans filigrane.
        </p>
      </header>

      <main className="card">
        <label className="label" htmlFor="url">
          Lien de la chanson Suno
        </label>
        <input
          id="url"
          className="input"
          type="text"
          placeholder="https://suno.com/song/…"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            if (status !== "idle") {
              setStatus("idle");
              setMessage("");
            }
          }}
          onBlur={handleInfo}
          disabled={status === "downloading" || status === "resolving"}
        />

        <div className="examples">
          {EXAMPLES.map((e) => (
            <button
              key={e}
              className="chip"
              type="button"
              onClick={() => fillExample(e)}
            >
              {e.length > 42 ? e.slice(0, 42) + "…" : e}
            </button>
          ))}
        </div>

        <div className="actions">
          <button
            className="btn primary"
            onClick={handleDownload}
            disabled={status === "downloading" || status === "resolving"}
          >
            {status === "downloading" ? "Téléchargement…" : "Télécharger en M4A"}
          </button>
          <button
            className="btn ghost"
            onClick={handleInfo}
            disabled={status === "downloading" || status === "resolving"}
          >
            Voir le titre
          </button>
        </div>

        {status !== "idle" && (
          <div className={`status ${status}`}>
            {status === "downloading" && (
              <div className="bar">
                <div className="bar-fill" style={{ width: `${progress}%` }} />
              </div>
            )}
            <span className="status-msg">{message}</span>
          </div>
        )}

        <ul className="tips">
          <li>Formats acceptés : <code>/song/uuid</code> et <code>/s/code</code></li>
          <li>Téléchargements illimités, sans compte ni limite côté application.</li>
          <li>Le traitement se fait côté serveur (Node.js) puis est déchiffré.</li>
          <li>Aucune donnée n'est stockée : le fichier est généré à la volée.</li>
        </ul>
      </main>

      <footer className="foot">
        Projet by Arsene gab.
      </footer>
    </div>
  );
}
