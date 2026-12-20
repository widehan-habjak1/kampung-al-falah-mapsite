import { forwardRef } from "react";
import Fig from "../components/Fig.jsx";
import { useCopy } from "../i18n.js";

const FEATURES = [
  ["feat-map.svg", "rumah", "peta"],
  ["feat-users.svg", "rumah", "peta"],
  ["feat-calendar.svg", "sekolah", "agenda"],
  ["feat-heart.svg", "fasilitas", "rekomendasi"],
];

/**
 * Figma "Overview". The hero's "Map preview" slot is left empty here: App
 * positions the single live MapLibre/Three.js shell over it (`slotRef`).
 */
const Overview = forwardRef(function Overview({ stats, onNavigate }, slotRef) {
  const { c } = useCopy();
  const counts = stats?.counts ?? {};
  const landmarks =
    (counts.mosque ?? 0) + (counts.school ?? 0) + (counts.facility ?? 0) + (counts.park ?? 0);
  const fmt = (n) => (Number.isFinite(n) ? n.toLocaleString() : "—");
  const statCards = [
    ["stat-house.svg", "rumah", fmt(stats?.families), c.statFamilies],
    ["stat-users.svg", "rumah", fmt(stats?.members), c.statResidents],
    ["stat-pin.svg", "fasilitas", stats ? fmt(landmarks) : "—", c.statPoints],
    ["stat-map.svg", "masjid", stats ? fmt(counts.facility ?? 0) : "—", c.statAreas],
  ];
  return (
    <div className="page overview-page">
      <section className="hero">
        <div className="hero-text">
          <span className="eyebrow-chip">
            <img src="/assets/figma/logo-mark.svg" alt="" width="17" height="19" />
            {c.eyebrow}
          </span>
          <h1 className="display">{c.headline}</h1>
          <p className="lead">{c.lead}</p>
          <div className="hero-actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={() => onNavigate("peta")}>
              <Fig name="hero-btn-map.svg" />
              {c.openMap}
            </button>
            <button type="button" className="btn btn-outline btn-lg" onClick={() => onNavigate("agenda")}>
              <Fig name="hero-btn-calendar.svg" />
              {c.seeAgenda}
            </button>
          </div>
        </div>
        <div
          className="hero-map-slot"
          ref={slotRef}
          role="link"
          tabIndex={0}
          aria-label={c.previewHint}
          onClick={() => onNavigate("peta")}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onNavigate("peta")}
        >
          <span className="preview-tag">
            <Fig name="preview-layers.svg" />
            {c.previewTag}
          </span>
          <span className="preview-hint">{c.previewHint}</span>
        </div>
      </section>

      <section className="stat-row" aria-label={c.eyebrow}>
        {statCards.map(([icon, tone, value, label]) => (
          <div className="stat-card" key={label}>
            <span className={`badge lg tone-${tone}`}>
              <Fig name={icon} />
            </span>
            <span>
              <b>{value}</b>
              <small>{label}</small>
            </span>
          </div>
        ))}
      </section>

      <section className="features">
        <h2 className="h1">{c.featuresTitle}</h2>
        <div className="feature-grid">
          {c.features.map(([title, body, link], i) => (
            <article className="feature-card" key={title}>
              <span className={`badge xl tone-${FEATURES[i][1]}`}>
                <Fig name={FEATURES[i][0]} />
              </span>
              <h3>{title}</h3>
              <p>{body}</p>
              <button type="button" className="text-link arrow-link" onClick={() => onNavigate(FEATURES[i][2])}>
                {link}
                <Fig name="feat-arrow.svg" />
              </button>
            </article>
          ))}
        </div>
      </section>

      <section className="steps">
        <h2 className="h1">{c.stepsTitle}</h2>
        <ol>
          {c.steps.map(([title, body], i) => (
            <li key={title}>
              <span className="step-number">{i + 1}</span>
              <span>
                <b>{title}</b>
                <small>{body}</small>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="partner-band">
        <span className="partner-logo">
          <img src="/assets/figma/logo-mark.svg" alt="" width="45" height="50.5" />
        </span>
        <span>
          <small>{c.managedBy}</small>
          <b>
            {c.partnerNames[0]} <i>×</i> {c.partnerNames[1]}
          </b>
        </span>
      </section>
    </div>
  );
});
export default Overview;
