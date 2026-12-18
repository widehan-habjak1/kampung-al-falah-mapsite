import Fig from "./Fig.jsx";
import { useCopy } from "../i18n.js";

const ROWS = [
  ["src-layers.svg", "apartemen"],
  ["src-map.svg", "taman"],
  ["src-sun.svg", "fasilitas"],
  ["src-heart.svg", "sekolah"],
  ["src-users.svg", "rumah"],
];

/** Figma Sources/Trigger. */
export function SourcesTrigger({ open, onToggle, className = "" }) {
  const { c } = useCopy();
  return (
    <button
      type="button"
      className={`sources-trigger ${className}`}
      aria-expanded={open}
      onClick={onToggle}
    >
      <Fig name="src-database.svg" />
      <span>{c.sources}</span>
      <Fig name="src-expand.svg" className={open ? "is-flipped" : ""} />
    </button>
  );
}

/** Figma Sources/Panel — one place for every data source & accuracy note. */
export function SourcesPanel({ onClose, onMore, className = "" }) {
  const { c } = useCopy();
  return (
    <section className={`sources-panel ${className}`} aria-label={c.sourcesTitle}>
      <header>
        <h2>{c.sourcesTitle}</h2>
        <button type="button" className="icon-button" aria-label={c.close} onClick={onClose}>
          <Fig name="src-x.svg" />
        </button>
      </header>
      <ul>
        {c.sourceRows.map(([title, detail], i) => (
          <li key={title}>
            <span className={`badge tone-${ROWS[i][1]}`}>
              <Fig name={ROWS[i][0]} />
            </span>
            <span>
              <b>{title}</b>
              <small>{detail}</small>
            </span>
          </li>
        ))}
      </ul>
      <div className="sources-note">
        <Fig name="src-info.svg" />
        <p>
          {c.sourcesNote}{" "}
          <button type="button" className="text-link" onClick={onMore}>
            {c.sourcesMore}
          </button>
        </p>
      </div>
    </section>
  );
}
