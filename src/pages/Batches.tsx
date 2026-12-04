import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { nexusBatches, type NexusBatch } from "../data/nexusBatches";
import { DashboardLayout } from "../components/Layout";

const CHIPS = [
  "All",
  "Online",
  "Offline",
  "JEE",
  "NEET",
  "Class 11",
  "Class 12",
  "UPSC",
  "GATE",
  "Olympiad",
];

const WORD_RULES: Record<string, string[]> = {
  "Class 11": ["11th", "class 11", "class-11", "inter 1st", "1st puc", "arjuna", "uday"],
  "Class 12": [
    "12th",
    "class 12",
    "class-12",
    "inter 2nd",
    "2 puc",
    "plus two",
    "hsc",
    "lakshya",
    "parishram",
  ],
  UPSC: ["upsc", "csat", "ias", "prelims", "mppsc", "mpsc"],
  GATE: ["gate", "ese"],
  Olympiad: [
    "olympiad",
    "ioqm",
    "rmo",
    "inmo",
    "nsep",
    "nsec",
    "nseb",
    "nsejs",
    "injso",
    "inpho",
    "incho",
    "inbo",
  ],
};

function matchChip(b: NexusBatch, chip: string) {
  if (chip === "All") return true;
  if (chip === "Online") return !b.isOffline;
  if (chip === "Offline") return b.isOffline;
  if (b.exam === chip) return true;
  const hay = `${b.title} ${b.byName}`.toLowerCase();
  const words = WORD_RULES[chip];
  return Boolean(words) && words.some((w) => hay.includes(w));
}

function BatchCard({ b }: { b: NexusBatch }) {
  const category = b.exam === "Academic & Competitive" ? "Competitive" : b.exam;
  return (
    <article className="batch-card">
      <div className="card-banner" style={{ background: "linear-gradient(135deg,#1e293b,#0f172a)" }}>
        {b.image && (
          <img
            className="banner-img"
            src={b.image}
            alt={b.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => (e.currentTarget.style.display = "none")}
          />
        )}
        <div className="banner-top-pill">
          <span>👑</span>
          <span>Multiple plans inside</span>
        </div>
      </div>

      <div className="card-content">
        <div className="card-meta-top">
          <span className="category-label">{category}</span>
          <span className="lang-badge">{b.language}</span>
        </div>

        <h2 className="batch-title" title={b.title}>
          {b.title}
        </h2>

        <div className="details-row">
          <span>📖</span>
          <span>{b.exam}</span>
        </div>

        <div className="status-row">
          <span className="status-dot" />
          <span>
            {b.status} · Started {b.startedOn}
          </span>
        </div>

        <div className="card-footer">
          <div className="price-col">
            <div className="price-main">
              <span>{b.price}</span>
              <span className="price-original">{b.mrp}</span>
            </div>
            <span className="price-discount">{b.discount}</span>
          </div>

          <div className="action-group">
            <Link to={`/batch/${b.id}`} className="buy-btn">
              Enroll Now
            </Link>
            <Link to={`/batch/${b.id}`} className="arrow-btn" aria-label="View details">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

const PAGE_SIZE = 24;

export function Batches() {
  const [params, setParams] = useSearchParams();
  const active = params.get("tab") || "All";
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return nexusBatches.filter(
      (b) =>
        matchChip(b, active) &&
        (!q ||
          b.title.toLowerCase().includes(q) ||
          b.exam.toLowerCase().includes(q) ||
          b.language.toLowerCase().includes(q) ||
          b.byName.toLowerCase().includes(q))
    );
  }, [query, active]);

  // Reset pagination whenever the search or filter changes.
  useEffect(() => setVisible(PAGE_SIZE), [query, active]);

  const shown = filtered.slice(0, visible);
  const hasMore = visible < filtered.length;

  const setTab = (t: string) => {
    if (t === "All") setParams({});
    else setParams({ tab: t });
  };

  return (
    <DashboardLayout>
      <div className="nx-main">
        <div className="search-wrapper">
          <div className="search-bar">
            <svg className="s-ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              className="nx-search"
              placeholder="Search batches by name, exam (JEE, NEET), class..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button className="clear-search-btn active" onClick={() => setQuery("")} aria-label="Clear">
                ✕
              </button>
            )}
          </div>
        </div>

        <div className="heading-bar">
          <h1 className="page-heading">All Batches</h1>
          <span style={{ color: "var(--nx-muted)", fontSize: 13 }}>
            {filtered.length} batch{filtered.length === 1 ? "" : "es"}
          </span>
        </div>

        <div className="chips-row">
          {CHIPS.map((t) => (
            <button key={t} className={"filter-chip" + (active === t ? " active" : "")} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">
            <h3>No Batches Found</h3>
            <p>Try searching for other terms like "Arjuna", "Lakshya", "JEE", or "NEET".</p>
            <button className="reset-btn" onClick={() => { setQuery(""); setTab("All"); }}>
              Reset Search
            </button>
          </div>
        ) : (
          <>
            <div className="batches-grid">
              {shown.map((b) => (
                <BatchCard key={b.id} b={b} />
              ))}
            </div>
            {hasMore ? (
              <div className="load-more-wrap">
                <button className="load-more-btn" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                  Load More (+{PAGE_SIZE} Batches)
                </button>
              </div>
            ) : (
              <div className="load-more-wrap">
                <div className="end-message">✨ All batches loaded</div>
              </div>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
