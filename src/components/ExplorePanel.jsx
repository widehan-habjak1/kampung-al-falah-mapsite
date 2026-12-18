import { useEffect, useRef, useState } from "react";
import Fig from "./Fig.jsx";
import { useCopy } from "../i18n.js";

// [key, Korean subtitle, romanized subtitle (KO screen)]
const AREAS = [
  ["all", "영등포구", "Yeongdeungpo-gu"],
  ["singil", "신길 1–4동", "Singil 1–4-dong"],
  ["yeong", "영등포본동", "Yeongdeungpobon-dong"],
  ["yeouido", "여의도", "Yeouido"],
];
const LAYERS = [
  ["mosque", "legend-mosque.svg", "masjid"],
  ["warga", "legend-house.svg", "rumah"],
  ["apartment", "legend-building.svg", "apartemen"],
  ["school", "legend-school.svg", "sekolah"],
  ["facility", "legend-landmark.svg", "fasilitas"],
  ["park", "legend-trees.svg", "taman"],
];

/** Figma Panel/Explore: search, area list, legend & layer toggles. */
export default function ExplorePanel({ stats }) {
  const { c, lang } = useCopy();
  const panelRef = useRef(null);
  const [on, setOn] = useState(() => Object.fromEntries(LAYERS.map(([k]) => [k, true])));
  const anyOn = Object.values(on).some(Boolean);

  // "/" focuses search, as hinted by the kbd chip.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "/" || e.target.closest?.("input, textarea, select")) return;
      const input = document.getElementById("search");
      if (!input || !input.offsetParent) return;
      e.preventDefault();
      input.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const setAll = (value) => {
    panelRef.current.querySelectorAll("[data-layer]").forEach((input) => {
      if (input.checked === value) return;
      input.checked = value;
      input.dispatchEvent(new Event("change"));
    });
    setOn(Object.fromEntries(LAYERS.map(([k]) => [k, value])));
  };

  return (
    <aside className="explore-panel" ref={panelRef}>
      <div className="panel-search">
        <Fig name="panel-search.svg" />
        <input
          id="search"
          placeholder={c.searchPlaceholder}
          aria-label={c.searchPlaceholder}
          autoComplete="off"
        />
        <kbd>/</kbd>
      </div>

      <div className="section-label">{c.exploreAreas}</div>
      <nav className="area-list">
        {AREAS.map(([key, ko, roman]) => {
          const count = stats?.areas?.[key];
          return (
            <button key={key} className={`kaf-area ${key === "singil" ? "active" : ""}`} data-area={key}>
              <span className="area-icon">
                <Fig name="panel-map-white.svg" className="on-active" />
                <Fig name="panel-map.svg" className="on-idle" />
              </span>
              <span className="area-text">
                <b>{c.areas[key]}</b>
                <small>
                  {lang === "ko" ? roman : ko}
                  {Number.isFinite(count) ? ` · ${c.families(count)}` : ""}
                </small>
              </span>
              <Fig name="panel-chevron-active.svg" className="on-active" />
              <Fig name="panel-chevron.svg" className="on-idle" />
            </button>
          );
        })}
      </nav>

      <hr />

      <div className="legend-head">
        <span className="section-label">{c.legendTitle}</span>
        <button type="button" className="text-link" onClick={() => setAll(!anyOn)}>
          {anyOn ? c.hideAll : c.showAll}
        </button>
      </div>
      <div className="layer-list">
        {LAYERS.map(([key, icon, tone]) => (
          <label key={key} className="layer-row">
            <span className={`badge sm tone-${tone}`}>
              <Fig name={icon} />
            </span>
            <span className="layer-name">{c.legend[key]}</span>
            <span className="count-chip">{stats?.counts?.[key] ?? "–"}</span>
            <span className="switch">
              <input
                type="checkbox"
                data-layer={key}
                defaultChecked
                onClick={(e) => setOn((s) => ({ ...s, [key]: e.currentTarget.checked }))}
              />
              {on[key] ? (
                <Fig name="toggle-on.svg" className="switch-on" />
              ) : (
                <span className="switch-off" aria-hidden="true" />
              )}
            </span>
          </label>
        ))}
      </div>
    </aside>
  );
}
