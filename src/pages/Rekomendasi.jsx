import { useState } from "react";
import Fig from "../components/Fig.jsx";
import { useCopy, pick } from "../i18n.js";
import { places, PLACE_CATEGORIES, naverSearchUrl } from "../content.js";

/** Figma "Rekomendasi": category chips and a 4-column place grid. */
export default function Rekomendasi() {
  const { c, lang } = useCopy();
  const [filter, setFilter] = useState("all");
  const shown = places.filter((p) => filter === "all" || p.category === filter);
  const order = ["kuliner", "kafe", "keluarga", "publik"];
  return (
    <div className="page content-page rec-page">
      <header className="page-head">
        <div>
          <span className="overline">{c.recOverline}</span>
          <h1 className="h1">{c.recTitle}</h1>
          <p className="lead">{c.recLead}</p>
        </div>
      </header>
      <div className="chips" role="tablist">
        {["all", ...order].map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            className={`chip ${filter === key ? "is-active" : ""}`}
            onClick={() => setFilter(key)}
          >
            {key === "all" ? `${c.all} (${places.length})` : pick(PLACE_CATEGORIES[key].label, lang)}
          </button>
        ))}
      </div>
      <div className="place-grid">
        {shown.map((place) => {
          const cat = PLACE_CATEGORIES[place.category];
          const [title, subtitle] = lang === "ko" ? [place.ko, place.name] : [place.name, place.ko];
          return (
            <article className="place-card" key={place.id}>
              <div className={`place-cover tone-${cat.tone}`}>
                <Fig name="place-ring-1.svg" className="place-ring ring-1" />
                <Fig name="place-ring-2.svg" className="place-ring ring-2" />
                <span className="place-icon">
                  <Fig name={cat.icon} />
                </span>
              </div>
              <div className="place-body">
                <div className="tags">
                  <span className={`tag tone-${cat.tone}`}>{pick(cat.label, lang)}</span>
                  <span className="tag tone-neutral">{pick(place.note, lang)}</span>
                </div>
                <h3 lang={lang === "ko" ? "ko" : undefined}>{title}</h3>
                <small className="place-sub">{subtitle}</small>
                <p>{pick(place.description, lang)}</p>
                <span className="place-address">
                  <Fig name="card-pin-muted.svg" />
                  {pick(place.address, lang)}
                </span>
                <a className="text-link arrow-link" href={naverSearchUrl(place)} target="_blank" rel="noreferrer">
                  {c.openNaver}
                  <Fig name="place-external.svg" />
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
