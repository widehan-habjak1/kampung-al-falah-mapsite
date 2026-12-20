import { useCallback, useEffect, useRef, useState } from "react";
import TopBar from "./components/TopBar.jsx";
import MapViewport from "./components/MapViewport.jsx";
import SiteFooter from "./components/SiteFooter.jsx";
import Dialogs from "./components/Dialogs.jsx";
import Overview from "./pages/Overview.jsx";
import Agenda from "./pages/Agenda.jsx";
import Rekomendasi from "./pages/Rekomendasi.jsx";
import { copy, LangContext } from "./i18n.js";
import { mountKampungMap } from "./map/mountKampungMap.js";

const PAGES = ["peta", "overview", "agenda", "rekomendasi"];
const pageFromHash = () => {
  const key = window.location.hash.slice(1);
  return PAGES.includes(key) ? key : "peta";
};

/**
 * React owns the site shell (Figma "Peta KAF v2"); the WebGL controller owns
 * map interactions. One map is mounted for the whole session: on Overview it
 * is laid over the hero's map slot instead of being re-created.
 */
export default function App() {
  const appRef = useRef(null);
  const hostRef = useRef(null);
  const slotRef = useRef(null);
  const [page, setPage] = useState(pageFromHash);
  const [lang, setLang] = useState("ko");
  const [stats, setStats] = useState(null);
  const [dialog, setDialog] = useState(null);

  useEffect(() => mountKampungMap(appRef.current), []);

  useEffect(() => {
    const root = appRef.current;
    const onStats = (e) => setStats(e.detail);
    const onContact = () => setDialog("contact");
    root.addEventListener("kaf:stats", onStats);
    root.addEventListener("kaf:contact", onContact);
    const onHash = () => setPage(pageFromHash());
    window.addEventListener("hashchange", onHash);
    return () => {
      root.removeEventListener("kaf:stats", onStats);
      root.removeEventListener("kaf:contact", onContact);
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `${lang === "ko" ? "캄풍 알팔라" : "Kampung Al-Falah"} — ${copy[lang].tabs[page]}`;
  }, [lang, page]);

  // Lay the live map over the Overview hero slot; elsewhere CSS places it.
  useEffect(() => {
    const host = hostRef.current;
    if (page !== "overview" || !slotRef.current) {
      host.style.removeProperty("top");
      host.style.removeProperty("left");
      host.style.removeProperty("width");
      host.style.removeProperty("height");
      return;
    }
    const slot = slotRef.current;
    const place = () => {
      const s = slot.getBoundingClientRect();
      const r = appRef.current.getBoundingClientRect();
      host.style.top = `${s.top - r.top}px`;
      host.style.left = `${s.left - r.left}px`;
      host.style.width = `${s.width}px`;
      host.style.height = `${s.height}px`;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(slot);
    observer.observe(appRef.current);
    appRef.current.dispatchEvent(new CustomEvent("kaf:preview"));
    return () => observer.disconnect();
  }, [page]);

  const navigate = useCallback((key) => {
    if (window.location.hash !== `#${key}`) window.history.pushState(null, "", `#${key}`);
    setPage(key);
    window.scrollTo(0, 0);
  }, []);
  const openSources = () => appRef.current.querySelector("#sources").click();
  const focusMosque = () =>
    setTimeout(() => appRef.current.dispatchEvent(new CustomEvent("kaf:focus-mosque")), 60);
  const pillToResidents = () => appRef.current.querySelector("#residents-button").click();

  return (
    <LangContext.Provider value={lang}>
      <div ref={appRef} className="application" data-page={page}>
        <TopBar page={page} onNavigate={navigate} onLanguage={setLang} />
        {page !== "peta" && (
          <main className="site-main">
            {page === "overview" && <Overview ref={slotRef} stats={stats} onNavigate={navigate} />}
            {page === "agenda" && (
              <Agenda
                onNavigate={navigate}
                onSuggest={() => setDialog("suggest")}
                onFocusMosque={focusMosque}
              />
            )}
            {page === "rekomendasi" && <Rekomendasi />}
            <SiteFooter onDialog={setDialog} onSourcesMore={openSources} />
          </main>
        )}
        <div className="map-host" ref={hostRef} aria-hidden={page === "agenda" || page === "rekomendasi" ? "true" : undefined}>
          <MapViewport stats={stats} onSourcesMore={openSources} onPill={pillToResidents} />
        </div>
        <Dialogs />
        <SiteDialog kind={dialog} onClose={() => setDialog(null)} />
      </div>
    </LangContext.Provider>
  );
}

/** Privacy / contact / suggest-an-event notes. No invented contact details. */
function SiteDialog({ kind, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (kind && !el.open) el.showModal();
    if (!kind && el.open) el.close();
  }, [kind]);
  return (
    <LangContext.Consumer>
      {(lang) => {
        const c = copy[lang];
        const title = kind === "privacy" ? c.privacyTitle : kind === "suggest" ? c.tipTitle : c.contactTitle;
        const body = kind === "privacy" ? c.privacyBody : kind === "suggest" ? `${c.tipBody} ${c.contactBody}` : c.contactBody;
        return (
          <dialog ref={ref} className="site-dialog" onClose={onClose}>
            <h2>{title}</h2>
            <p>{body}</p>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              {c.close}
            </button>
          </dialog>
        );
      }}
    </LangContext.Consumer>
  );
}
