import { useEffect, useMemo, useState } from "react";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import {
  addDoc,
  collection,
  serverTimestamp,
  onSnapshot,
  query,
  orderBy,
  limit,
  doc,
  deleteDoc,
  updateDoc,
} from "firebase/firestore";
import { db } from "./lib/firebase";
import "./Home.css"; // réutilise tes styles (btn, section, card, etc.)
import { Link } from "react-router-dom";

export default function Admin() {
  const auth = getAuth();
  const [user, setUser] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u || null);
      setLoadingAuth(false);
    });
    return () => unsub();
  }, []);

  if (loadingAuth) {
    return (
      <main className="page" style={{ display: "grid", placeItems: "center", minHeight: "60vh" }}>
        <div className="card" style={{ padding: 20 }}>Chargement…</div>
      </main>
    );
  }

  return user
    ? <AdminPanel user={user} onLogout={() => signOut(auth)} />
    : <AdminLogin onLogin={(email, pass) => signInWithEmailAndPassword(auth, email, pass)} />;
}

function AdminLogin({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setErr("");
    if (!email || !password) { setErr("Entre ton courriel et mot de passe."); return; }
    try {
      setLoading(true);
      await onLogin(email, password);
    } catch (e) {
      setErr("Connexion refusée. Vérifie tes accès.");
    } finally { setLoading(false); }
  }

  return (
    <main className="page">
      <header className="nav">
        <div className="brand">OnCompare<span className="dot">.</span></div>
      </header>

      <section className="section" style={{ maxWidth: 640, margin: "40px auto" }}>
        <div className="card" style={{ padding: 24 }}>
          <h2 style={{ marginTop: 0 }}>Espace Admin</h2>
          <p className="muted" style={{ marginTop: 6 }}>Connecte-toi pour publier et gérer les deals.</p>
          {err && <div className="alert error" style={{ marginTop: 12 }}>{err}</div>}
          <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12, marginTop: 12 }}>
            <div className="q-field">
              <label htmlFor="email">Courriel</label>
              <input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="toi@on-compare.com" />
            </div>
            <div className="q-field">
              <label htmlFor="pass">Mot de passe</label>
              <input id="pass" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" />
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn primary" type="submit" disabled={loading}>{loading ? "Connexion…" : "Se connecter"}</button>
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}

function AdminPanel({ user, onLogout }) {
  const [form, setForm] = useState({
    type: "vrai",
    title: "",
    priceNow: "",
    priceMedian90d: "",
    percentOff: "",
    imageUrl: "",
    proofUrl: "",
    affiliateUrl: "",
    description: "",
  });
  const [status, setStatus] = useState({ loading: false, ok: false, err: "" });
  const [editingId, setEditingId] = useState(null);

  // ---- Liste des deals (realtime) ----
  const [deals, setDeals] = useState([]);
  const [search, setSearch] = useState("");
  useEffect(() => {
    const qy = query(collection(db, "deals"), orderBy("createdAt", "desc"), limit(100));
    const unsub = onSnapshot(qy, (snap) => {
      const rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setDeals(rows);
    });
    return () => unsub();
  }, []);

  const filtered = useMemo(() => {
    if (!search.trim()) return deals;
    const s = search.toLowerCase();
    return deals.filter(d => (d.title || "").toLowerCase().includes(s) || (d.type || "").toLowerCase().includes(s));
  }, [deals, search]);

  // ---- Calcul % auto ----
  const computedPercent = useMemo(() => {
    const now = parseFloat(form.priceNow);
    const med = parseFloat(form.priceMedian90d);
    if (!isFinite(now) || !isFinite(med) || med <= 0) return "";
    const pct = Math.round((1 - now / med) * 100);
    return isFinite(pct) ? pct : "";
  }, [form.priceNow, form.priceMedian90d]);

  const canPublish = form.title.trim() && form.type && !status.loading;

  async function handlePublish() {
    if (!canPublish) return;
    try {
      setStatus({ loading: true, ok: false, err: "" });
      const payload = {
        type: form.type,
        title: form.title.trim(),
        priceNow: form.priceNow !== "" ? Number(form.priceNow) : null,
        priceMedian90d: form.priceMedian90d !== "" ? Number(form.priceMedian90d) : null,
        percentOff: form.percentOff !== "" ? Number(form.percentOff) : (computedPercent !== "" ? Number(computedPercent) : null),
        imageUrl: form.imageUrl.trim() || null,
        proofUrl: form.proofUrl.trim() || null,
        affiliateUrl: form.affiliateUrl.trim() || null,
        description: form.description.trim() || null,
      };

      if (editingId) {
        await updateDoc(doc(db, "deals", editingId), payload);
        setStatus({ loading: false, ok: true, err: "" });
        setEditingId(null);
      } else {
        await addDoc(collection(db, "deals"), { ...payload, createdAt: serverTimestamp(), authorUid: user?.uid || null });
        setStatus({ loading: false, ok: true, err: "" });
      }

      setForm({
        type: "vrai",
        title: "",
        priceNow: "",
        priceMedian90d: "",
        percentOff: "",
        imageUrl: "",
        proofUrl: "",
        affiliateUrl: "",
        description: "",
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      console.error(e);
      setStatus({ loading: false, ok: false, err: "Échec de la publication. Vérifie les champs et ta connexion." });
    }
  }

  function loadForEdit(row) {
    setEditingId(row.id);
    setForm({
      type: row.type || "vrai",
      title: row.title || "",
      priceNow: row.priceNow ?? "",
      priceMedian90d: row.priceMedian90d ?? "",
      percentOff: row.percentOff ?? "",
      imageUrl: row.imageUrl || "",
      proofUrl: row.proofUrl || "",
      affiliateUrl: row.affiliateUrl || "",
      description: row.description || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function removeDeal(id) {
    const ok = window.confirm("Supprimer ce deal ? Cette action est irréversible.");
    if (!ok) return;
    try {
      await deleteDoc(doc(db, "deals", id));
      if (editingId === id) {
        setEditingId(null);
        setForm({
          type: "vrai",
          title: "",
          priceNow: "",
          priceMedian90d: "",
          percentOff: "",
          imageUrl: "",
          proofUrl: "",
          affiliateUrl: "",
          description: "",
        });
      }
    } catch (e) {
      console.error(e);
      alert("Suppression échouée. Réessaie.");
    }
  }

  return (
    <main className="page">
      <header className="nav">
        <div className="brand">OnCompare<span className="dot">.</span></div>
        <nav className="nav-links" style={{ gap: 12, alignItems: "center" }}>
          <span className="muted" style={{ fontSize: 14 }}>Connecté : {user?.email}</span>
          <Link to="/admin/social" className="btn small">📝 Générer post FB</Link>
          <button className="btn ghost" onClick={onLogout}>Se déconnecter</button>
        </nav>
      </header>

      <section className="section" style={{ maxWidth: 1000, margin: "20px auto" }}>
        {status.ok && (<div className="alert" style={{ borderColor: "#16a34a", color: "#16a34a" }}>✅ {editingId ? "Modifications enregistrées" : "Deal publié avec succès"}</div>)}
        {status.err && (<div className="alert error">⚠ {status.err}</div>)}

        {/* Formulaire publication / édition */}
        <div className="card" style={{ padding: 24, marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <h2 style={{ marginTop: 0 }}>{editingId ? "Modifier un deal" : "Publier un deal"}</h2>
            {editingId && (
              <button className="btn ghost" onClick={() => {
                setEditingId(null);
                setForm({
                  type: "vrai",
                  title: "",
                  priceNow: "",
                  priceMedian90d: "",
                  percentOff: "",
                  imageUrl: "",
                  proofUrl: "",
                  affiliateUrl: "",
                  description: "",
                });
              }}>Annuler l’édition</button>
            )}
          </div>

          <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(2, minmax(0,1fr))", marginTop: 16 }}>
            <div className="q-field">
              <label>Type</label>
              <select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
                <option value="vrai">VRAI DEAL ✅</option>
                <option value="faux">FAUX DEAL 🚫</option>
              </select>
            </div>

            <div className="q-field" style={{ gridColumn: "1 / -1" }}>
              <label>Titre</label>
              <input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Ex.: Casque Bluetooth XYZ 30% sous la moyenne" />
            </div>

            <div className="q-field">
              <label>Prix habituel ~ (médiane 90j)</label>
              <input type="number" inputMode="decimal" step="0.01" value={form.priceMedian90d} onChange={e => setForm({ ...form, priceMedian90d: e.target.value })} placeholder="99.99" />
            </div>

            <div className="q-field">
              <label>Prix aujourd'hui</label>
              <input type="number" inputMode="decimal" step="0.01" value={form.priceNow} onChange={e => setForm({ ...form, priceNow: e.target.value })} placeholder="69.99" />
            </div>

            <div className="q-field">
              <label>% de rabais (auto si vide)</label>
              <input type="number" inputMode="numeric" step="1" value={form.percentOff} onChange={e => setForm({ ...form, percentOff: e.target.value })} placeholder={computedPercent !== "" ? `≈ ${computedPercent}%` : "30"} />
            </div>

            <div className="q-field" style={{ gridColumn: "1 / -1" }}>
              <label>Description (2–3 phrases)</label>
              <textarea
                rows={4}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Pourquoi c’est un vrai deal? Historique du prix, % réel, points forts…"
              />
            </div>

            <div className="q-field">
              <label>Image (URL)</label>
              <input value={form.imageUrl} onChange={e => setForm({ ...form, imageUrl: e.target.value })} placeholder="https://.../image.jpg" />
            </div>

            <div className="q-field">
              <label>Preuve graphique (URL)</label>
              <input value={form.proofUrl} onChange={e => setForm({ ...form, proofUrl: e.target.value })} placeholder="https://keepa.com/graph?..." />
            </div>

            <div className="q-field">
              <label>Lien du produit (affilié ou non)</label>
              <input value={form.affiliateUrl} onChange={e => setForm({ ...form, affiliateUrl: e.target.value })} placeholder="https://amzn.to/...." />
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, marginTop: 16, flexWrap: "wrap" }}>
            <button className="btn primary" onClick={handlePublish} disabled={!canPublish}>
              {status.loading ? (editingId ? "Enregistrement…" : "Publication…") : (editingId ? "Enregistrer" : "Publier")}
            </button>
          </div>
        </div>

        {/* Liste / gestion des deals */}
        <div className="card" style={{ padding: 16 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
            <h3 style={{ margin: "4px 0" }}>Tes deals (dernier·s en premier)</h3>
            <input
              placeholder="Rechercher par titre ou type…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid var(--line)", minWidth: 260 }}
            />
          </div>

          {filtered.length === 0 ? (
            <div className="muted">Aucun deal trouvé.</div>
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              {filtered.map((d) => (
                <div key={d.id} className="article-card" style={{ display: "grid", gridTemplateColumns: "1fr auto auto", gap: 12, alignItems: "center" }}>
                  <div>
                    <div style={{ fontWeight: 800 }}>{d.title || <em>(sans titre)</em>}</div>
                    <div className="muted" style={{ fontSize: 14, marginTop: 4 }}>
                      {d.type?.toUpperCase()} {typeof d.percentOff === "number" ? `• ${d.percentOff}%` : ""}{" "}
                      {d.priceNow ? ` • Aujourd'hui: ${formatPriceSafe(d.priceNow)}` : ""}
                    </div>
                    {d.description && <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>{d.description}</div>}
                  </div>
                  <button className="btn ghost" onClick={() => loadForEdit(d)}>Modifier</button>
                  <button className="btn" style={{ background: "linear-gradient(135deg, #ef4444, #b91c1c)", color: "#fff" }} onClick={() => removeDeal(d.id)}>Supprimer</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

// ---- Utils ----
function formatPriceSafe(n) {
  try { return Number(n).toLocaleString("fr-CA", { style: "currency", currency: "CAD" }); }
  catch { return `${n} $`; }
}