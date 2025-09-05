import { useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "./lib/firebase";
import { Link } from "react-router-dom";
import "./Home.css";

export default function Home() {
  const [activeCat, setActiveCat] = useState("Chasse");
  const cats = ["Maison", "Chasse", "Sport", "Techno", "Voyage", "Autos"];
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(false);

  async function loadArticles(cat) {
    setLoading(true);
    try {
      const col = collection(db, "articles");
      const q = query(col, where("category", "==", cat));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setArticles(list);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadArticles(activeCat);
  }, [activeCat]);

  return (
    <main className="page">
      <header className="nav">
        <div className="brand">OnCompare<span className="dot">.</span></div>
        <nav className="nav-links">
          <a href="#categories">Catégories</a>
        </nav>
      </header>

      <section className="hero">
        <h1>
          Compare <span>tout</span>. Décide <span>vite</span>.
        </h1>
        <p className="subtitle">
          Clique une catégorie pour voir les comparaisons déjà disponibles !
        </p>
      </section>

      <section id="categories" className="categories">
        <h2>Catégories populaires</h2>
        <div className="cat-bubbles">
          {cats.map((cat) => (
            <button
              key={cat}
              className={`bubble ${activeCat === cat ? "active" : ""}`}
              onClick={() => setActiveCat(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="cat-articles">
          {loading && <div className="article-card">Chargement…</div>}
          {!loading && articles.length === 0 && (
            <div className="article-card">Aucun article dans “{activeCat}”.</div>
          )}
          {!loading &&
            articles.map((a) => (
              <Link
                to={`/article/${a.slug}`}
                key={a.slug}
                className="article-card"
              >
                <strong>{a.title}</strong>
                <div style={{ color: "#64748b", marginTop: 6 }}>{a.excerpt}</div>
              </Link>
            ))}
        </div>
      </section>
    </main>
  );
}