// SocialComposer.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { collection, getDocs, query, where, orderBy, limit } from "firebase/firestore";
import { db } from "./lib/firebase";
import { Link } from "react-router-dom";
import "./Home.css"; // styles généraux (btn, card, etc.)

export default function SocialComposer() {
  const [vrai, setVrai] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  // Options d'édition (sans liens)
  const [opts, setOpts] = useState({
    includeHashtags: true,
    emojis: true,
    tone: "auto", // auto | hype | sobre | pedago | court
  });

  // Permet de changer manuellement de variante si tu veux un autre style le même jour
  const [variantOffset, setVariantOffset] = useState(0);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setErr("");
        setLoading(true);
        const v = await fetchLatestVrai();
        if (!mounted) return;
        setVrai(v);
      } catch (e) {
        console.error(e);
        setErr("Impossible de récupérer le vrai deal du jour.");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  // --------- Génération de texte (variable par jour) ----------
  const text = useMemo(() => {
    return buildDailyPost({ deal: vrai, opts, variantOffset });
  }, [vrai, opts, variantOffset]);

  async function copyToClipboard() {
    try {
      await navigator.clipboard.writeText(text);
      alert("Texte copié 🎉");
    } catch {
      alert("Copie impossible. Sélectionne et copie manuellement.");
    }
  }

  return (
    <main className="page">
      <header className="nav">
        <div className="brand">OnCompare<span className="dot">.</span></div>
        <nav className="nav-links" style={{ gap: 10 }}>
          <Link to="/admin" className="btn small">← Retour Admin</Link>
        </nav>
      </header>

      <section className="section" style={{ maxWidth: 900, margin: "20px auto" }}>
        <h1 style={{ marginTop: 0 }}>Générer le post Facebook — {formatToday()}</h1>
        <p className="subtitle">
          Texte auto-varié par jour (sans liens) + image carrée prête à publier.
        </p>

        {err && <div className="alert error">{err}</div>}
        {loading && <div className="article-card">Chargement…</div>}

        {!loading && !err && (
          <>
            {/* Options */}
            <div className="card" style={{ padding: 16, marginBottom: 12 }}>
              <h3 style={{ marginTop: 0 }}>Options</h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 10 }}>
                <label className="q-field" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={opts.emojis}
                    onChange={(e) => setOpts({ ...opts, emojis: e.target.checked })}
                  />
                  <span>Emojis (🔥 ✅)</span>
                </label>

                <label className="q-field" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={opts.includeHashtags}
                    onChange={(e) => setOpts({ ...opts, includeHashtags: e.target.checked })}
                  />
                  <span>Inclure des hashtags</span>
                </label>

                <label className="q-field" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ width: 120 }}>Tonalité</span>
                  <select
                    value={opts.tone}
                    onChange={(e) => setOpts({ ...opts, tone: e.target.value })}
                  >
                    <option value="auto">Auto (varie par jour)</option>
                    <option value="hype">Hype</option>
                    <option value="sobre">Sobre</option>
                    <option value="pedago">Pédago</option>
                    <option value="court">Très court</option>
                  </select>
                </label>

                <button
                  className="btn small"
                  type="button"
                  onClick={() => setVariantOffset((v) => v + 1)}
                  title="Changer de style (même jour)"
                >
                  Changer de style
                </button>
              </div>
            </div>

            {/* Zone texte */}
            <div className="card" style={{ padding: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                <h3 style={{ margin: 0 }}>Texte généré (sans liens)</h3>
                <button className="btn small" onClick={copyToClipboard}>Copier le texte</button>
              </div>
              <textarea
                readOnly
                value={text}
                style={{
                  width: "100%",
                  minHeight: 260,
                  marginTop: 10,
                  background: "var(--bg)",
                  border: "1px solid var(--line)",
                  borderRadius: 12,
                  padding: 12,
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
                  fontSize: 14,
                  lineHeight: 1.5
                }}
              />
            </div>

            {/* Générateur d'image (carré 1080) */}
            <DealImageComposer deal={vrai} />
          </>
        )}
      </section>
    </main>
  );
}

/* -------------------- Firestore -------------------- */
async function fetchLatestVrai() {
  const col = collection(db, "deals");
  const qy = query(col, where("type", "==", "vrai"), orderBy("createdAt", "desc"), limit(1));
  const snap = await getDocs(qy);
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return { id: doc.id, ...doc.data() };
}

/* -------------------- Génération de texte varié -------------------- */
function buildDailyPost({ deal, opts, variantOffset = 0 }) {
  const { emojis, includeHashtags, tone } = opts;
  const E = (x) => (emojis ? x : "");
  const todayKey = getTodayKey(); // YYYY-MM-DD
  const baseSeed = `${todayKey}|${(deal?.title || "").slice(0, 40)}`;
  const idx = pickVariantIndex({
    tone,
    seed: baseSeed,
    offset: variantOffset,
  });

  const data = computeDealNumbers(deal);
  const templates = getTemplates({ tone, E });

  let body;
  if (!deal) {
    body = `${E("🔥 ")}VRAI DEAL DU JOUR ${E("✅")}\n(aucun publié aujourd’hui)`;
  } else {
    const tpl = templates[idx % templates.length];
    body = tpl(data);
  }

  if (includeHashtags) {
    body += `\n\n#Rabais #Deals #OnCompare #Québec`;
  }

  return body;
}

function computeDealNumbers(deal) {
  const title = deal?.title || "Produit";
  const median = toNumOrNull(deal?.priceMedian90d);
  const now = toNumOrNull(deal?.priceNow);
  let pct = isFinite(deal?.percentOff) ? Number(deal.percentOff) : null;

  if ((pct === null || !isFinite(pct)) && isFinite(now) && isFinite(median) && median > 0) {
    pct = (1 - now / median) * 100;
  }

  const pctRounded = isFinite(pct) ? Math.round(pct) : null;
  const savings = (isFinite(now) && isFinite(median)) ? Math.max(0, median - now) : null;

  return {
    title,
    now,
    median,
    pctRounded,
    savings,
    fmtNow: isFinite(now) ? formatPrice(now) : null,
    fmtMedian: isFinite(median) ? formatPrice(median) : null,
    fmtSavings: isFinite(savings) ? formatPrice(savings) : null,
  };
}

function getTemplates({ tone, E }) {
  // Choix de styles; tous sans liens.
  const base = [
    // 0 — hype punchy
    (d) => [
      `${E("🔥 ")}VRAI DEAL DU JOUR ${E("✅")}`,
      `${d.title}`,
      d.pctRounded != null ? `${E("📉 ")}-${d.pctRounded}% aujourd’hui` : `En forte baisse aujourd’hui`,
      linePrix(d),
      `Profite pendant que ça dure.`
    ].filter(Boolean).join("\n"),

    // 1 — sobre
    (d) => [
      `Vrai deal du jour`,
      `${d.title}`,
      d.pctRounded != null ? `Rabais: -${d.pctRounded}%` : null,
      linePrix(d),
      `Sélection OnCompare.`
    ].filter(Boolean).join("\n"),

    // 2 — pédagogique
    (d) => [
      `${E("🧠 ")}Repère de prix`,
      `${d.title}`,
      linePrix(d),
      d.pctRounded != null ? `Écart vs habituel: ~${d.pctRounded}%` : null,
      `On met en avant les vrais écarts, pas les affichages trompeurs.`
    ].filter(Boolean).join("\n"),

    // 3 — ton complice
    (d) => [
      `${E("👀 ")}Trouvé pour toi`,
      `${d.title}`,
      d.pctRounded != null ? `On parle d’environ -${d.pctRounded}%` : `Prix intéressant aujourd’hui`,
      linePrix(d),
      `Si tu l’avais sur ta liste, c’est le bon moment.`
    ].filter(Boolean).join("\n"),

    // 4 — très court
    (d) => [
      `${E("✅ ")}Vrai deal`,
      `${d.title}`,
      d.pctRounded != null ? `-${d.pctRounded}%` : null,
      d.fmtNow ? `${d.fmtNow}` : null
    ].filter(Boolean).join("\n"),

    // 5 — comparatif concis
    (d) => [
      `${E("📊 ")}Aujourd’hui vs habituel`,
      `${d.title}`,
      linePrix(d),
      d.pctRounded != null ? `Économie estimée: ~${d.pctRounded}%` : null
    ].filter(Boolean).join("\n"),
  ];

  const hypeOnly = [base[0]];
  const sobreOnly = [base[1]];
  const pedagoOnly = [base[2]];
  const courtOnly = [base[4]];

  switch (tone) {
    case "hype": return hypeOnly;
    case "sobre": return sobreOnly;
    case "pedago": return pedagoOnly;
    case "court": return courtOnly;
    default: return base; // auto: mélange
  }
}

function linePrix(d) {
  const parts = [];
  if (d.fmtMedian) parts.push(`Habituel: ${d.fmtMedian}`);
  if (d.fmtNow) parts.push(`Aujourd’hui: ${d.fmtNow}`);
  if (d.fmtSavings && d.savings > 0) parts.push(`Économie: ${d.fmtSavings}`);
  return parts.length ? parts.join(" • ") : null;
}

function pickVariantIndex({ tone, seed, offset = 0 }) {
  // Déterministe par jour + titre, changeable avec "Changer de style"
  const poolSize = tone === "auto" ? 6 : 1;
  const h = hashString(seed);
  return (h % poolSize + poolSize + offset) % poolSize;
}

function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function hashString(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h << 5) - h + s.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

function toNumOrNull(x) {
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
}

function isNum(x) {
  return typeof x === "number" && Number.isFinite(x);
}
function formatPrice(n) {
  try { return Number(n).toLocaleString("fr-CA", { style: "currency", currency: "CAD" }); }
  catch { return `${n} $`; }
}
function formatToday() {
  const now = new Date();
  return now.toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" });
}

/* -------------------- Générateur d'image 1080×1080 -------------------- */
function DealImageComposer({ deal }) {
  const canvasRef = useRef(null);
  const [percent, setPercent] = useState(() =>
    isFinite(deal?.percentOff) ? Math.max(1, Math.round(deal.percentOff)) : 50
  );
  const [imgSrc, setImgSrc] = useState(deal?.imageUrl || "");
  const [imgObj, setImgObj] = useState(null);

  const W = 1080, H = 1080; // format carré FB/IG

  // Charger l'image (URL distante ou fichier local)
  useEffect(() => {
    if (!imgSrc) { setImgObj(null); return; }
    const el = new Image();
    el.crossOrigin = "anonymous";        // tente d’éviter le taint CORS
    el.referrerPolicy = "no-referrer";   // utile pour certaines CDNs
    el.onload = () => setImgObj(el);
    el.onerror = () => setImgObj(null);
    el.src = imgSrc;
  }, [imgSrc]);

  // Dessin
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    c.width = W; c.height = H;
    const ctx = c.getContext("2d");

    // Fond blanc
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    // Image produit (contain + marge)
    const pad = 60;
    if (imgObj) {
      const tw = W - pad * 2;
      const th = H - pad * 2;
      const r = Math.min(tw / imgObj.width, th / imgObj.height);
      const dw = imgObj.width * r;
      const dh = imgObj.height * r;
      const dx = (W - dw) / 2;
      const dy = (H - dh) / 2;

      // ombre légère
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.15)";
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 8;
      ctx.drawImage(imgObj, dx, dy, dw, dh);
      ctx.restore();
    } else {
      // Placeholder si l'image distante bloque le CORS
      ctx.fillStyle = "#f2f2f2";
      ctx.fillRect(pad, pad, W - 2 * pad, H - 2 * pad);
      ctx.fillStyle = "#888";
      ctx.font = "48px Arial, Helvetica, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Image non disponible", W / 2, H / 2);
    }

    // Bande translucide pour lisibilité
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillRect(0, H / 2 - 200, W, 400);

    // Pourcentage en rouge
    const pctText = `-${Math.round(percent)}%`;
    let fontSize = Math.floor(W * 0.22);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // Ajuste la taille pour tenir dans 80% de la largeur
    while (fontSize > 40) {
      ctx.font = `900 ${fontSize}px Arial, Helvetica, sans-serif`;
      if (ctx.measureText(pctText).width <= W * 0.8) break;
      fontSize -= 8;
    }
    // contour blanc pour contraste
    ctx.lineWidth = Math.max(10, Math.round(fontSize * 0.08));
    ctx.strokeStyle = "#ffffff";
    ctx.strokeText(pctText, W / 2, H / 2);
    ctx.fillStyle = "#e60000";
    ctx.fillText(pctText, W / 2, H / 2);

    // Titre (optionnel)
    const title = (deal?.title || "").trim();
    if (title) {
      ctx.font = `700 ${Math.round(W * 0.04)}px Arial, Helvetica, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "#111";
      drawWrapped(ctx, title, W / 2, H - 110, W * 0.85, Math.round(W * 0.05));
    }

    // Branding discret
    ctx.font = `700 ${Math.round(W * 0.035)}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillText("OnCompare", W - 24, H - 24);
  }, [imgObj, percent, deal?.title]);

  function handleFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    setImgSrc(url);
  }

  function downloadPNG() {
    const c = canvasRef.current;
    c.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `oncompare-${Math.round(percent)}.png`;
      a.click();
      URL.revokeObjectURL(a.href);
    }, "image/png", 1.0);
  }

  async function copyPNG() {
    const c = canvasRef.current;
    if (!("clipboard" in navigator) || !window.ClipboardItem) {
      alert("Copie directe non supportée par ce navigateur. Télécharge l’image puis glisse-la dans Facebook.");
      return;
    }
    c.toBlob(async (blob) => {
      try {
        await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
        alert("Image copiée dans le presse-papiers 🎉");
      } catch (e) {
        alert("Impossible de copier l’image. Télécharge-la puis glisse-la dans Facebook.");
      }
    }, "image/png", 1.0);
  }

  return (
    <div className="card" style={{ padding: 16, marginTop: 16 }}>
      <h3 style={{ marginTop: 0 }}>Composer l’image du deal</h3>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
        <label className="q-field">
          <div className="tiny">Pourcentage</div>
          <input
            type="number"
            min={1}
            max={99}
            value={percent}
            onChange={(e) => setPercent(parseInt(e.target.value || "0", 10))}
          />
        </label>

        <label className="q-field">
          <div className="tiny">Image du produit (URL)</div>
          <input
            type="url"
            placeholder="https://…"
            value={imgSrc}
            onChange={(e) => setImgSrc(e.target.value)}
          />
        </label>

        <label className="q-field">
          <div className="tiny">…ou téléverse une image locale (évite les soucis CORS)</div>
          <input type="file" accept="image/*" onChange={handleFile} />
        </label>

        <div />
      </div>

      <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
        <button className="btn" onClick={copyPNG}>📋 Copier l’image</button>
        <button className="btn primary" onClick={downloadPNG}>⬇️ Télécharger PNG</button>
      </div>

      <div style={{ border: "1px solid var(--line)", borderRadius: 12, overflow: "hidden" }}>
        <canvas ref={canvasRef} style={{ width: "100%", height: "auto", display: "block" }} />
      </div>

      <div className="tiny" style={{ marginTop: 8 }}>
        Astuce : si l’image distante ne s’affiche pas (CORS), téléverse le fichier local ou héberge-la sur ton propre Storage (CORS activé).
      </div>
    </div>
  );
}

/* utils dessin */
function drawWrapped(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(/\s+/);
  let line = "", yy = y;
  for (let n = 0; n < words.length; n++) {
    const testLine = line ? line + " " + words[n] : words[n];
    const w = ctx.measureText(testLine).width;
    if (w > maxWidth && n > 0) {
      ctx.fillText(line, x, yy);
      line = words[n];
      yy += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) ctx.fillText(line, x, yy);
}



// Permet de changer manuellement de variante si tu veux un autre style le même jour