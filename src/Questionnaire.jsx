import { useState } from "react";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "./lib/firebase";
import emailjs from "@emailjs/browser";
import "./Questionnaire.css";

const SERVICE_ID = import.meta.env.VITE_EMAILJS_SERVICE_ID;
const TEMPLATE_ID = import.meta.env.VITE_EMAILJS_TEMPLATE_ID;
const PUBLIC_KEY  = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;

export default function Questionnaire() {
  const [form, setForm] = useState({
    name: "",
    url: "",
    email: "",
  });
  const [status, setStatus] = useState({ loading: false, ok: false, error: "" });

  // ✅ seulement le nom du produit est obligatoire
  const canSubmit = form.name.trim() && !status.loading;

  function setField(name, value) {
    setForm((f) => ({ ...f, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!canSubmit) return;

    try {
      setStatus({ loading: true, ok: false, error: "" });

      // 1) Sauvegarde Firestore
      await addDoc(collection(db, "deals_pending"), {
        name: form.name.trim(),
        url: form.url.trim() || null,
        email: form.email.trim() || null,
        createdAt: serverTimestamp(),
        source: "web_form",
      });

      // 2) Envoi EmailJS
      const templateParams = {
        product_name: form.name.trim(),
        product_url: form.url.trim() || "—",
        requester_email: form.email.trim() || "—",
        submitted_at: new Date().toLocaleString("fr-CA"),
      };

      await emailjs.send(SERVICE_ID, TEMPLATE_ID, templateParams, { publicKey: PUBLIC_KEY });

      setStatus({ loading: false, ok: true, error: "" });
      setForm({ name: "", url: "", email: "" });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error(err);
      setStatus({
        loading: false,
        ok: false,
        error: "Erreur lors de l’envoi. Vérifie ta connexion et réessaie.",
      });
    }
  }

  return (
    <main className="q-page">
      <header className="q-head">
        <div className="q-brand">
          OnCompare<span className="dot">.</span>
        </div>
        <a className="q-back" href="/">← Accueil</a>
      </header>

      <section className="q-hero">
        <h1>Soumettre un produit à vérifier</h1>
        <p className="q-sub">
          Donne-nous le <strong>nom</strong> d’un produit (et son lien si tu l’as).
          Si tu laisses ton email, on pourra te répondre directement.
        </p>
      </section>

      {status.ok && <div className="q-alert ok">✅ Merci! Ton produit a été soumis.</div>}
      {status.error && <div className="q-alert error">⚠ {status.error}</div>}

      <form className="q-card" onSubmit={handleSubmit} noValidate>
        <div className="q-grid">
          {/* Nom du produit */}
          <div className="q-field q-col-span">
            <label htmlFor="name">Nom du produit *</label>
            <input
              id="name"
              type="text"
              placeholder="Ex. : Casque Bluetooth XYZ"
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              required
            />
          </div>

          {/* Lien du produit (optionnel) */}
          <div className="q-field q-col-span">
            <label htmlFor="url">Lien du produit (si possible)</label>
            <input
              id="url"
              type="url"
              placeholder="https://www.amazon.ca/..."
              value={form.url}
              onChange={(e) => setField("url", e.target.value)}
            />
          </div>

          {/* Email optionnel */}
          <div className="q-field q-col-span">
            <label htmlFor="email">Email (si tu veux me répondre)</label>
            <input
              id="email"
              type="email"
              placeholder="si tu veux me répondre"
              value={form.email}
              onChange={(e) => setField("email", e.target.value)}
            />
          </div>
        </div>

        <div className="q-actions">
          <button
            type="submit"
            className={"q-btn " + (canSubmit ? "primary" : "disabled")}
            disabled={!canSubmit}
          >
            {status.loading ? "Envoi en cours..." : "🔎 Soumettre"}
          </button>
        </div>
      </form>
    </main>
  );
}