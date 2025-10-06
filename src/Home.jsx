// Home.jsx
import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  collection,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  Timestamp,
} from "firebase/firestore";
import { db } from "./lib/firebase";
import "./Home.css";

export default function Home() {
  // === Deals d'aujourd'hui (peut être 0, 1, ou plusieurs) ===
  const [todayDeals, setTodayDeals] = useState([]);
  const [loadingToday, setLoadingToday] = useState(false);
  const [todayErr, setTodayErr] = useState("");

  // === Historique 7 jours EXCLUANT AUJOURD’HUI — seulement "vrai" ===
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyErr, setHistoryErr] = useState("");

  // === Récupère tous les "vrai" deals d'aujourd'hui ===
  async function fetchTodayVraiDeals() {
    const col = collection(db, "deals");
    const start = startOfToday();
    const tomorrow = new Date(start.getTime() + 24 * 60 * 60 * 1000);

    // Filtre: type == 'vrai' + createdAt entre aujourd'hui 00:00 et demain 00:00
    // Tri du plus récent au plus ancien. Limit large par sécurité.
    const qy = query(
      col,
      where("type", "==", "vrai"),
      where("createdAt", ">=", Timestamp.fromDate(start)),
      where("createdAt", "<", Timestamp.fromDate(tomorrow)),
      orderBy("createdAt", "desc"),
      limit(100)
    );
    const snap = await getDocs(qy);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  // === Historique 7 jours EXCLUANT AUJOURD’HUI — seulement "vrai" ===
  async function fetchLast7DaysVraisExcludingToday() {
    const col = collection(db, "deals");
    const today0 = startOfToday();
    const sevenDaysAgo = new Date(today0.getTime() - 7 * 24 * 60 * 60 * 1000);

    const qy = query(
      col,
      where("type", "==", "vrai"),
      where("createdAt", ">=", Timestamp.fromDate(sevenDaysAgo)),
      where("createdAt", "<", Timestamp.fromDate(today0)),
      orderBy("createdAt", "desc"),
      limit(200)
    );
    const snap = await getDocs(qy);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  // Charger deals du jour
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setTodayErr("");
        setLoadingToday(true);
        const rows = await fetchTodayVraiDeals();
        if (!mounted) return;
        setTodayDeals(rows);
      } catch (e) {
        console.error(e);
        setTodayErr("Impossible de charger les deals d’aujourd’hui pour le moment.");
      } finally {
        if (mounted) setLoadingToday(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Charger historique (hors aujourd’hui)
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setHistoryErr("");
        setLoadingHistory(true);
        const rows = await fetchLast7DaysVraisExcludingToday();
        if (!mounted) return;
        setHistory(rows);
      } catch (e) {
        console.error(e);
        setHistoryErr("Historique temporairement indisponible.");
      } finally {
        if (mounted) setLoadingHistory(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const groupedHistory = useMemo(() => {
    const byDay = new Map();
    for (const d of history) {
      const ts = d.createdAt?.toDate ? d.createdAt.toDate() : null;
      const key = ts ? ts.toLocaleDateString("fr-CA") : "Date inconnue";
      if (!byDay.has(key)) byDay.set(key, []);
      byDay.get(key).push(d);
    }
    const ordered = Array.from(byDay.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
    return ordered;
  }, [history]);

  return (
    <main className="page">
      {/* NAV */}
      <header className="nav">
        <div className="brand">
          OnCompare<span className="dot">.</span>
        </div>
        <nav className="nav-links">
          <a href="#deals">Deal du jour</a>
          <a href="#soumettre">Soumettre</a>
        </nav>
      </header>

      {/* HERO */}
      <section className="hero">
        <h1>
          <span>OnCompare</span> ,de l'idée à la réalité
        </h1>
        <div
          className="subtitle"
          style={{ fontSize: "22px", fontWeight: 500, maxWidth: 800, marginTop: 12 }}
        >
          OnCompare trouve pour toi un <strong>vrai rabais</strong> par jour — clair, rapide, avec
          le <em>contexte de prix</em> pour décider en confiance.
        </div>

        <div className="cta-row">
          <a className="btn primary" href="#deals">
            Voir le deal du jour
          </a>
          <Link className="btn ghost" to="/anciens">
            Anciens deals
          </Link>
        </div>
      </section>

      {/* DEALS DU JOUR (plusieurs possibles) */}
      <section id="deals" className="section">
        <h2>Deal(s) du jour — {formatToday()}</h2>
        {todayErr && <div className="alert error">{todayErr}</div>}

        {loadingToday && <div className="deal-loading">Chargement…</div>}

        {!loadingToday && todayDeals.length === 0 && (
          <article className="deal-card">
            <div className="deal-empty">Aucun deal publié pour le moment. Reviens plus tard!</div>
          </article>
        )}

        {!loadingToday && todayDeals.length > 0 && (
          <div className="deals-grid">
            {todayDeals.map((deal) => (
              <article key={deal.id} className="deal-card good">
                <div className="deal-badge good">VRAI DEAL ✅</div>

                <div className="deal-media" style={{ background: "#fff" }}>
                  {deal.imageUrl ? (
                    <img
                      src={deal.imageUrl}
                      alt={deal.title}
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="deal-placeholder">Image</div>
                  )}
                </div>

                <div className="deal-content">
                  <h3>{deal.title}</h3>

                  {deal.description && (
                    <p className="muted" style={{ margin: "6px 0 8px" }}>
                      {deal.description}
                    </p>
                  )}

                  <p className="deal-metrics">
                    {isNum(deal.priceMedian90d) && (
                      <span className="metric">
                        Prix habituel&nbsp;≈&nbsp;
                        <strong>{formatPrice(deal.priceMedian90d)}</strong>
                      </span>
                    )}
                    {isNum(deal.priceNow) && (
                      <span className="metric">
                        Maintenant&nbsp;:&nbsp;<strong>{formatPrice(deal.priceNow)}</strong>
                      </span>
                    )}
                    {isNum(deal.percentOff) && (
                      <span className="metric badge">−{Math.round(deal.percentOff)}%</span>
                    )}
                  </p>

                  <div className="proof-row">
                    {deal.proofUrl ? (
                      <a className="link" href={deal.proofUrl} target="_blank" rel="noreferrer">
                        Voir la preuve (graphique)
                      </a>
                    ) : (
                      <span className="muted">Preuve non fournie</span>
                    )}
                  </div>

                  <div className="deal-actions">
                    {deal.affiliateUrl ? (
                      <a
                        className="btn primary"
                        href={deal.affiliateUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Ouvrir sur Amazon
                      </a>
                    ) : (
                      <span className="muted">Lien à venir</span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* SOUMETTRE */}
      <section id="soumettre" className="section">
        <h2>Soumettre un produit à vérifier</h2>
        <p className="subtitle">
          On surveille pour toi un article et t'envoie une notification lorsqu'il est en rabais!{" "}
        </p>
        <div className="cta-row">
          <Link className="btn primary cta-big glow" to="/soumettre">
            🔎 Soumettre un produit à vérifier
          </Link>
        </div>
      </section>

      {/* HISTORIQUE — 7 derniers jours (hors aujourd’hui) */}
      <section className="section">
        <h2>Historique des 7 derniers jours</h2>

        {loadingHistory && <div className="article-card">Chargement…</div>}
        {historyErr && <div className="alert error">{historyErr}</div>}

        {!loadingHistory && !historyErr && groupedHistory.length === 0 && (
          <div className="article-card">Aucun deal trouvé dans les 7 derniers jours.</div>
        )}

        <div className="history-list">
          {groupedHistory.map(([day, rows]) => (
            <div key={day} className="history-day">
              <div className="history-date">{formatDateTitle(day)}</div>

              <div className="deals-grid">
                {rows.map((d) => (
                  <article key={d.id} className="deal-card good">
                    <div className="deal-badge good">VRAI DEAL ✅</div>

                    <div className="deal-media" style={{ background: "#fff" }}>
                      {d.imageUrl ? (
                        <img
                          src={d.imageUrl}
                          alt={d.title}
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="deal-placeholder">Image</div>
                      )}
                    </div>

                    <div className="deal-content">
                      <h3>{d.title}</h3>

                      {d.description && (
                        <p className="muted" style={{ margin: "6px 0 8px" }}>
                          {d.description}
                        </p>
                      )}

                      <p className="deal-metrics">
                        {isNum(d.priceMedian90d) && (
                          <span className="metric">
                            Prix habituel&nbsp;≈&nbsp;
                            <strong>{formatPrice(d.priceMedian90d)}</strong>
                          </span>
                        )}
                        {isNum(d.priceNow) && (
                          <span className="metric">
                            Maintenant&nbsp;:&nbsp;<strong>{formatPrice(d.priceNow)}</strong>
                          </span>
                        )}
                        {isNum(d.percentOff) && (
                          <span className="metric badge">−{Math.round(d.percentOff)}%</span>
                        )}
                      </p>

                      <div className="proof-row">
                        {d.proofUrl ? (
                          <a className="link" href={d.proofUrl} target="_blank" rel="noreferrer">
                            Voir la preuve
                          </a>
                        ) : (
                          <span className="muted">Preuve non fournie</span>
                        )}
                      </div>

                      <div className="deal-actions">
                        {d.affiliateUrl ? (
                          <a
                            className="btn primary"
                            href={d.affiliateUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Ouvrir sur Amazon
                          </a>
                        ) : (
                          <span className="muted">Lien à venir</span>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="cta-row" style={{ marginTop: 14 }}>
          <Link className="btn ghost" to="/anciens">
            Voir tous les anciens deals →
          </Link>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="footer">
        <div>© {new Date().getFullYear()} OnCompare — Fait au Québec.</div>
      </footer>
    </main>
  );
}

/* Utils */
function isNum(x) {
  return typeof x === "number" && Number.isFinite(x);
}
function formatPrice(n) {
  try {
    return n.toLocaleString("fr-CA", { style: "currency", currency: "CAD" });
  } catch {
    return `${n} $`;
  }
}
function formatDateTitle(yyyy_mm_dd) {
  try {
    const [y, m, d] = yyyy_mm_dd.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString("fr-CA", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return yyyy_mm_dd;
  }
}
function formatToday() {
  const now = new Date();
  return now.toLocaleDateString("fr-CA", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}