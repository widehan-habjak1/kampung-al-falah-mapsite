import Fig from "./Fig.jsx";
import { LANGS, useCopy } from "../i18n.js";

const PAGES = ["peta", "overview", "agenda", "rekomendasi"];
const LANG_LABELS = { id: "ID", en: "EN", ko: "한국어" };

/** Figma Nav/TopBar: brand, page tabs, partner credit, language switch. */
export default function TopBar({ page, onNavigate, onLanguage }) {
  const { lang, c } = useCopy();
  return (
    <header className="topbar">
      <a
        className="topbar-brand"
        href="#peta"
        onClick={(e) => {
          e.preventDefault();
          onNavigate("peta");
        }}
      >
        <span className="topbar-logo">
          <img src="/assets/figma/logo-mark.svg" alt="" width="38" height="42.6" />
        </span>
        <span className="topbar-wordmark">
          <b>{lang === "ko" ? "캄풍 알팔라" : "Kampung Al-Falah"}</b>
          <small>{c.brandSub}</small>
        </span>
      </a>
      <nav className="topbar-tabs" aria-label="Halaman">
        {PAGES.map((key) => (
          <a
            key={key}
            href={`#${key}`}
            className="nav-tab"
            aria-current={page === key ? "page" : undefined}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(key);
            }}
          >
            {c.tabs[key]}
          </a>
        ))}
      </nav>
      <div className="topbar-right">
        <span className="topbar-partners">{c.partners}</span>
        <div className="lang-switch" id="languages" aria-label="Bahasa / Language / 언어">
          <Fig name="nav-globe.svg" />
          {LANGS.map((code) => (
            <button
              key={code}
              type="button"
              data-lang={code}
              className={lang === code ? "selected" : ""}
              aria-pressed={lang === code}
              lang={code}
              onClick={() => onLanguage(code)}
            >
              {LANG_LABELS[code]}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
