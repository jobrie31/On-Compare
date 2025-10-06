import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  collection,
  getDocs,
  orderBy,
  query,
  where,
  limit,
  startAfter,
  Timestamp,
} from "firebase/firestore";
import { db } from "./lib/firebase";
import "./Home.css"; // réutilise le style (btn, cards, grid)

/**
 * Page d'archives :
 * - Filtres : Type (Tous/Vrai/Faux), Mois, Recherche
 * - Résultats groupés par jour, avec deux colonnes : VRAI (gauche) / FAUX (droite)
 * - Pagination: bouton "Charger plus" (cursor Firestore)
 * - EXCLUT les deals du jour si on consulte le mois courant
 */
export default function Anciens() {
  // ---- Filtres ----
  const today = new Date();
  const [filterType, setFilterType] = useState("all"); // all | vrai | faux
  const [month, setMonth] = useState({ year: today.getFullYear(), month: today.getMonth() + 1 }); // 1-12
  const [search, setSearch] = useState("");

  // ---- Résultats & pagination ----
  const [items, setItems] = useState([]); // deals cumulés
  const [cursor, setCursor] = useState(null); // QueryDocumentSnapshot
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const pageSize = 20;

  // Calcule l'intervalle de mois [>= firstOfMonth, < firstOfNextMonth]
  const monthRange = useMemo(() => getMonthRange(month.year, month.month), [month]);

  // Recharge quand filtres changent
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setError("");
        setLoading(true);
        setHasMore(true);
        setCursor(null);
        const { data, nextCursor, done } = await fetchPage({
          filterType,
          monthRange,
          cursor: null,
          pageSize,
        });
        if (!mounted) return;
        setItems(data);
        setCursor(nextCursor);
        setHasMore(!done);
      } catch (e) {
        console.error(e);
        setError("Impossible de charger les archives.");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [filterType, monthRange.year, monthRange.month]);

  // Charger plus
  async function loadMore() {
    if (!hasMore || loading) return;
    try {
      setLoading(true);
      const { data, nextCursor, done } = await fetchPage({
        filterType,
        monthRange,
        cursor,
        pageSize,
      });
      setItems(prev => [...prev, ...data]);
      setCursor(nextCursor);
      setHasMore(!done);
    } catch (e) {
      console.error(e);
      setError("Erreur lors du chargement supplémentaire.");
    } finally {
      setLoading(false);
    }
  }

  // Filtre recherche (côté client) sur le titre
  const searched = useMemo(() => {
    if (!search.trim()) return items;
    const s = search.toLowerCase();
    return items.filter(d => (d.title || "").toLowerCase().includes(s));
  }, [items, search]);

  // Groupement par jour, puis séparation vrai/faux
  const groupedByDay = useMemo(() => {
    const byDay = new Map();
    for (const d of searched) {
      const ts = d.createdAt?.toDate ? d.createdAt.toDate() : null;
      const key = ts ? ts.toLocaleDateString("fr-CA") : "Date inconnue"; // YYYY-MM-DD
      if (!byDay.has(key)) byDay.set(key, []);
      byDay.get(key).push(d);
    }
    const ordered = Array.from(byDay.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
    return ordered; // [ [yyyy-mm-dd, Deal[]], ...]
  }, [searched]);

  return (
    <main className="page">
      <header className="nav">
        <div className="brand">OnCompare<span className="dot">.</span></div>
        <nav className="nav-links">
          <Link to="/">Accueil</Link>
        </nav>
      </header>

      <section className="section" style={{ maxWidth: 1100, margin: "0 auto" }}>
        <h1 style={{ marginTop: 0 }}>Anciens rabais</h1>

        {/* Filtres */}
        <div className="card" style={{ padding: 16, marginBottom: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 12 }}>
            {/* Type */}
            <div className="q-field">
              <label>Type</label>
              <select value={filterType} onChange={(e) => setFilterType(e.target.value)}>
                <option value="all">Tous</option>
                <option value="vrai">VRAI ✅</option>
                <option value="faux">FAUX 🚫</option>
              </select>
            </div>

            {/* Mois */}
            <div className="q-field">
              <label>Mois</label>
              <MonthPicker value={month} onChange={setMonth} />
            </div>

            {/* Recherche */}
            <div className="q-field" style={{ gridColumn: "span 2" }}>
              <label>Recherche</label>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Chercher un produit…"
              />
            </div>
          </div>
          <div className="tiny" style={{ marginTop: 8 }}>
            Astuce : si vous filtrez par <strong>Type</strong>, Firestore peut exiger un index composite (type + createdAt).
          </div>
        </div>

        {/* Résultats */}
        {error && <div className="alert error">{error}</div>}

        {groupedByDay.length === 0 && !loading && !error && (
          <div className="article-card">Aucun résultat pour ce mois/filtre.</div>
        )}

        <div className="history-list">
          {groupedByDay.map(([day, rows]) => {
            const vrais = rows.filter(r => r.type === "vrai");
            const faux = rows.filter(r => r.type === "faux");
            return (
              <div key={day} className="history-day">
                <div className="history-date">{formatDateTitle(day)}</div>
                <div className="deals-grid">
                  {/* VRAI colonne */}
                  <div className="deal-col">
                    {vrais.length === 0 && (
                      <div className="deal-empty">Aucun vrai deal ce jour-là.</div>
                    )}
                    {vrais.map((d) => (
                      <article key={d.id} className="deal-card good">
                        <div className="deal-badge good">VRAI DEAL ✅</div>
                        <div className="deal-media" style={{ background: "#fff" }}>
                          {d.imageUrl ? (
                            <img src={d.imageUrl} alt={d.title} referrerPolicy="no-referrer" />
                          ) : (
                            <div className="deal-placeholder">Image</div>
                          )}
                        </div>
                        <div className="deal-content">
                          <h3>{d.title}</h3>
                          {d.description && (
                            <p className="muted" style={{ margin: "6px 0 8px" }}>{d.description}</p>
                          )}
                          <p className="deal-metrics">
                            {isNum(d.priceMedian90d) && (
                              <span className="metric">Prix habituel&nbsp;≈&nbsp;<strong>{formatPrice(d.priceMedian90d)}</strong></span>
                            )}
                            {isNum(d.priceNow) && (
                              <span className="metric">Aujourd’hui&nbsp;:&nbsp;<strong>{formatPrice(d.priceNow)}</strong></span>
                            )}
                            {isNum(d.percentOff) && (
                              <span className="metric badge">−{Math.round(d.percentOff)}%</span>
                            )}
                          </p>
                          <div className="proof-row">
                            {d.proofUrl ? (
                              <a className="link" href={d.proofUrl} target="_blank" rel="noreferrer">Voir la preuve</a>
                            ) : <span className="muted">Preuve non fournie</span>}
                          </div>
                          <div className="deal-actions">
                            {d.affiliateUrl ? (
                              <a className="btn primary" href={d.affiliateUrl} target="_blank" rel="noreferrer">Voir le produit</a>
                            ) : <span className="muted">Lien à venir</span>}
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>

                  {/* FAUX colonne */}
                  <div className="deal-col">
                    {faux.length === 0 && (
                      <div className="deal-empty">Aucun faux deal ce jour-là.</div>
                    )}
                    {faux.map((d) => (
                      <article key={d.id} className="deal-card bad">
                        <div className="deal-badge bad">FAUX DEAL 🚫</div>
                        <div className="deal-media" style={{ background: "#fff" }}>
                          {d.imageUrl ? (
                            <img src={d.imageUrl} alt={d.title} referrerPolicy="no-referrer" />
                          ) : (
                            <div className="deal-placeholder">Image</div>
                          )}
                        </div>
                        <div className="deal-content">
                          <h3>{d.title}</h3>
                          {d.description && (
                            <p className="muted" style={{ margin: "6px 0 8px" }}>{d.description}</p>
                          )}
                          <p className="deal-metrics">
                            {isNum(d.priceMedian90d) && (
                              <span className="metric">Prix habituel&nbsp;≈&nbsp;<strong>{formatPrice(d.priceMedian90d)}</strong></span>
                            )}
                            {isNum(d.priceNow) && (
                              <span className="metric">Affiché&nbsp;:&nbsp;<strong>{formatPrice(d.priceNow)}</strong></span>
                            )}
                            {isNum(d.percentOff) && (
                              <span className="metric badge danger">“−{Math.round(d.percentOff)}%”</span>
                            )}
                          </p>
                          <div className="proof-row">
                            {d.proofUrl ? (
                              <a className="link" href={d.proofUrl} target="_blank" rel="noreferrer">Voir la preuve</a>
                            ) : <span className="muted">Preuve non fournie</span>}
                          </div>
                          <div className="deal-actions">
                            {d.affiliateUrl ? (
                              <a className="btn primary" href={d.affiliateUrl} target="_blank" rel="noreferrer">
                                Voir le produit
                              </a>
                            ) : (
                              <span className="muted">On vous avertit quand ça devient un vrai deal 🔔</span>
                            )}
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Pagination */}
        <div className="cta-row" style={{ marginTop: 16 }}>
          {hasMore ? (
            <button className="btn ghost" onClick={loadMore} disabled={loading}>
              {loading ? "Chargement…" : "Charger plus"}
            </button>
          ) : (
            <span className="muted">Fin des résultats pour ce mois.</span>
          )}
        </div>
      </section>

      <footer className="footer">
        <div>© {new Date().getFullYear()} OnCompare — Fait au Québec.</div>
        <div className="footer-links">
          <Link to="/">Accueil</Link>
        </div>
      </footer>
    </main>
  );
}

/* ----------------- Helpers & data ----------------- */
async function fetchPage({ filterType, monthRange, cursor, pageSize }) {
  const col = collection(db, "deals");

  // Si on consulte le mois courant, on coupe à "début d’aujourd’hui"
  const now = new Date();
  const today0 = startOfToday();
  const viewingCurrentMonth = now >= monthRange.first && now < monthRange.next;

  // Upper bound : soit fin du mois, soit début d’aujourd’hui (exclut le jour courant)
  const upperBound = viewingCurrentMonth ? today0 : monthRange.next;

  const constraints = [
    where("createdAt", ">=", Timestamp.fromDate(monthRange.first)),
    where("createdAt", "<", Timestamp.fromDate(upperBound)),
    orderBy("createdAt", "desc"),
  ];
  if (filterType !== "all") {
    // Besoin d'un index composite: (type asc, createdAt desc)
    constraints.unshift(where("type", "==", filterType));
  }
  if (cursor) constraints.push(startAfter(cursor));
  constraints.push(limit(pageSize));

  const snap = await getDocs(query(col, ...constraints));
  const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  const nextCursor = snap.docs.length ? snap.docs[snap.docs.length - 1] : null;
  const done = snap.docs.length < pageSize;
  return { data, nextCursor, done };
}

function getMonthRange(year, month) {
  // month: 1..12
  const first = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const next = new Date(year, month, 1, 0, 0, 0, 0);
  return { year, month, first, next };
}

function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

function isNum(x) {
  return typeof x === "number" && Number.isFinite(x);
}
function formatPrice(n) {
  try { return n.toLocaleString("fr-CA", { style: "currency", currency: "CAD" }); }
  catch { return `${n} $`; }
}
function formatDateTitle(yyyy_mm_dd) {
  try {
    const [y, m, d] = yyyy_mm_dd.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" });
  } catch { return yyyy_mm_dd; }
}

/* ----------------- UI sous-composants ----------------- */
function MonthPicker({ value, onChange }) {
  const months = [
    "janvier","février","mars","avril","mai","juin",
    "juillet","août","septembre","octobre","novembre","décembre"
  ];
  const years = useMemo(() => {
    const y = new Date().getFullYear();
    const arr = [];
    for (let i = 0; i < 6; i++) arr.push(y - i); // 6 dernières années
    return arr;
  }, []);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
      <select
        value={value.month}
        onChange={(e) => onChange({ year: value.year, month: Number(e.target.value) })}
      >
        {months.map((label, idx) => (
          <option key={label} value={idx + 1}>{label}</option>
        ))}
      </select>
      <select
        value={value.year}
        onChange={(e) => onChange({ year: Number(e.target.value), month: value.month })}
      >
        {years.map((y) => (
          <option key={y} value={y}>{y}</option>
        ))}
      </select>
    </div>
  );
}