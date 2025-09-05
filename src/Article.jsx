// src/Article.jsx
import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { collection, getDocs, query, where, limit } from "firebase/firestore";
import { db } from "./lib/firebase";
import "./Home.css";

export default function Article() {
  const { slug } = useParams();
  const [docData, setDocData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const col = collection(db, "articles");
        const q = query(col, where("slug", "==", slug), limit(1));
        const snap = await getDocs(q);
        if (!snap.empty) {
          setDocData({ id: snap.docs[0].id, ...snap.docs[0].data() });
        } else {
          setDocData(null);
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [slug]);

  if (loading)
    return (
      <main className="page">
        <div className="article-card">Chargement…</div>
      </main>
    );

  if (!docData)
    return (
      <main className="page">
        <div className="article-card">Article introuvable.</div>
      </main>
    );

  const content = (docData.content || "").split("\n");

  return (
    <main className="page">
      <div className="compare" style={{ maxWidth: 900 }}>
        <Link to="/" className="ghost">← Retour</Link>

        <h1 style={{ marginTop: 12 }}>{docData.title}</h1>
        <div style={{ color: "#64748b", marginBottom: 12 }}>{docData.category}</div>

        {/* Contenu */}
        <article className="mini-form" style={{ lineHeight: 1.65 }}>
          {content.map((p, i) => (
            <p key={i} style={{ margin: "0 0 10px" }}>{p}</p>
          ))}
        </article>

        {/* Quote (optionnel) */}
        {docData.quote && (
          <blockquote
            style={{
              borderLeft: "4px solid #2563eb",
              paddingLeft: 12,
              margin: "20px 0",
              fontStyle: "italic",
              color: "#334155",
              background: "#f8fafc",
              borderRadius: 4,
            }}
          >
            “{docData.quote}”
          </blockquote>
        )}

        {/* Crédit affilié (optionnel) */}
        {docData.credit && (
          <p style={{ fontSize: 14, color: "#475569", fontStyle: "italic", marginTop: 16 }}>
            {docData.credit}
          </p>
        )}

        {/* Liens affiliés */}
        {Array.isArray(docData.links) && docData.links.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <h3>🔗 Liens utiles</h3>
            <ul style={{ paddingLeft: 18, marginTop: 6 }}>
              {docData.links.map((l, i) => (
                <li key={i} style={{ marginBottom: 6 }}>
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: "#2563eb", fontWeight: 600, textDecoration: "none" }}
                  >
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
            <div style={{ fontSize: 12, color: "#64748b", marginTop: 6 }}>
              * Certains liens peuvent être affiliés. Merci de soutenir OnCompare 🙌
            </div>
          </div>
        )}
      </div>
    </main>
  );
}