import { useMemo, useState } from "react";
import Fig from "../components/Fig.jsx";
import { useCopy, pick, LOCALES } from "../i18n.js";
import { events, EVENT_CATEGORIES, eventIcs } from "../content.js";

const DOT = { sekolah: "cal-dot-1.svg", rumah: "cal-dot-2.svg", masjid: "cal-dot-4.svg", fasilitas: "cal-dot-5.svg" };
const pad = (n) => String(n).padStart(2, "0");
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (iso) => new Date(`${iso}T00:00:00`);
/** Today's date in Seoul, where every event takes place. */
const seoulToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());

/** Figma "Agenda Kampung": filters, next-up hero, monthly list, calendar, tip card. */
export default function Agenda({ onNavigate, onSuggest, onFocusMosque }) {
  const { c, lang } = useCopy();
  const locale = LOCALES[lang];
  const today = seoulToday();
  const [month, setMonth] = useState(() => {
    const first = parse(events.map((e) => e.date).sort()[0]);
    return new Date(first.getFullYear(), first.getMonth(), 1);
  });
  const [filter, setFilter] = useState("all");
  const [joined, setJoined] = useState(() => new Set());

  const monthKey = `${month.getFullYear()}-${pad(month.getMonth() + 1)}`;
  const monthEvents = useMemo(
    () =>
      events
        .filter((e) => e.date.startsWith(monthKey))
        .filter((e) => filter === "all" || e.category === filter)
        .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)),
    [monthKey, filter],
  );
  const featured =
    monthEvents.find((e) => e.featured && e.date >= today) ??
    monthEvents.find((e) => e.date >= today) ??
    null;

  const monthLabel = month.toLocaleDateString(locale, { month: "long", year: "numeric" });
  const weekday = (iso, style) => parse(iso).toLocaleDateString(locale, { weekday: style });
  const shortDay = (iso) =>
    lang === "id"
      ? weekday(iso, "short").slice(0, 3).toUpperCase()
      : lang === "ko"
        ? weekday(iso, "short")
        : weekday(iso, "short").toUpperCase();
  const longDate = (iso) =>
    parse(iso).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });

  const addToCalendar = (event) => {
    const blob = new Blob([eventIcs(event, lang)], { type: "text/calendar" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${event.id}-${event.date}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  // Monday-first calendar grid.
  const cells = [];
  const lead = (month.getDay() + 6) % 7;
  for (let i = 0; i < lead; i++) cells.push(null);
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  for (let d = 1; d <= days; d++) cells.push(new Date(month.getFullYear(), month.getMonth(), d));
  const tonesOn = (iso) => [
    ...new Set(events.filter((e) => e.date === iso).map((e) => EVENT_CATEGORIES[e.category].tone)),
  ];
  const shiftMonth = (n) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  return (
    <div className="page content-page agenda-page">
      <header className="page-head">
        <div>
          <span className="overline">{c.agendaOverline}</span>
          <h1 className="h1">{c.agendaTitle}</h1>
          <p className="lead">{c.agendaLead}</p>
        </div>
        <div className="month-switch">
          <button type="button" aria-label="‹" onClick={() => shiftMonth(-1)}>
            <Fig name="agenda-chevron-prev.svg" />
          </button>
          <b>{monthLabel}</b>
          <button type="button" aria-label="›" onClick={() => shiftMonth(1)}>
            <Fig name="agenda-chevron-next.svg" />
          </button>
        </div>
      </header>

      <div className="chips" role="tablist">
        {["all", ...Object.keys(EVENT_CATEGORIES)].map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            className={`chip ${filter === key ? "is-active" : ""}`}
            onClick={() => setFilter(key)}
          >
            {key === "all" ? c.all : pick(EVENT_CATEGORIES[key].label, lang)}
          </button>
        ))}
      </div>

      <div className="agenda-grid">
        <div className="agenda-main">
          {featured && (
            <article className="featured-event">
              <div>
                <span className="featured-chip">
                  <Fig name="feat-ev-calendar.svg" />
                  {c.nextUp} · {longDate(featured.date)}
                </span>
                <h2>{pick(featured.title, lang)}</h2>
                {featured.description && <p>{pick(featured.description, lang)}</p>}
                <ul className="featured-meta">
                  <li><Fig name="feat-ev-clock.svg" />{pick(featured.time, lang)} KST</li>
                  <li><Fig name="feat-ev-pin.svg" />{pick(featured.place, lang)}</li>
                  <li><Fig name="feat-ev-users.svg" />{pick(featured.going, lang)}</li>
                </ul>
                <div className="featured-actions">
                  <button type="button" className="btn btn-white" onClick={() => addToCalendar(featured)}>
                    <Fig name="hero-btn-calendar.svg" />
                    {c.addCalendar}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost-light"
                    onClick={() => {
                      onNavigate("peta");
                      if (featured.mapTarget === "mosque") onFocusMosque();
                    }}
                  >
                    <img src="/assets/figma/hero-btn-map.svg" alt="" />
                    {c.viewOnMap}
                  </button>
                </div>
              </div>
              <div className="date-tile">
                <small>{shortDay(featured.date)}</small>
                <b>{parse(featured.date).getDate()}</b>
                <span>{weekday(featured.date, "long")}</span>
              </div>
            </article>
          )}

          <h2 className="h2">{c.listTitle}</h2>
          {monthEvents.length === 0 && <p className="empty-state">{c.noEvents}</p>}
          <ul className="event-list">
            {monthEvents.map((event) => {
              const tone = EVENT_CATEGORIES[event.category].tone;
              const isJoined = joined.has(event.id);
              return (
                <li className="event-row" key={event.id}>
                  <span className={`date-badge tone-${tone}`}>
                    <small>{shortDay(event.date)}</small>
                    <b>{parse(event.date).getDate()}</b>
                  </span>
                  <span className="event-body">
                    <span className={`tag tone-${tone}`}>{pick(EVENT_CATEGORIES[event.category].label, lang)}</span>
                    <b>{pick(event.title, lang)}</b>
                    <span className="event-meta">
                      <span><Fig name="ev-clock.svg" />{pick(event.time, lang)}</span>
                      <span><Fig name="card-pin-muted.svg" />{pick(event.place, lang)}</span>
                      <span><Fig name="ev-users.svg" />{pick(event.going, lang)}</span>
                    </span>
                  </span>
                  <button
                    type="button"
                    className={`btn btn-outline join ${isJoined ? "is-joined" : ""}`}
                    aria-pressed={isJoined}
                    onClick={() =>
                      setJoined((set) => {
                        const next = new Set(set);
                        next.has(event.id) ? next.delete(event.id) : next.add(event.id);
                        return next;
                      })
                    }
                  >
                    {!isJoined && <Fig name="ev-plus.svg" />}
                    {isJoined ? c.joined : c.join}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <aside className="agenda-side">
          <section className="calendar-card">
            <h3>{monthLabel}</h3>
            <div className="calendar-grid">
              {c.weekdaysShort.map((d, i) => (
                <span className="cal-head" key={i}>{d}</span>
              ))}
              {cells.map((date, i) => {
                if (!date) return <span key={`b${i}`} />;
                const iso = isoDay(date);
                const isFeatured = featured?.date === iso;
                const tones = tonesOn(iso);
                return (
                  <span
                    key={iso}
                    className={`cal-day ${iso === today ? "is-today" : ""} ${isFeatured ? "is-selected" : ""}`}
                  >
                    {date.getDate()}
                    <span className="cal-dots">
                      {isFeatured && tones.length ? (
                        <Fig name="cal-dot-3.svg" />
                      ) : (
                        tones.slice(0, 3).map((tone) => <Fig key={tone} name={DOT[tone]} />)
                      )}
                    </span>
                  </span>
                );
              })}
            </div>
            <p className="cal-legend">
              <i /> {c.today} · {parse(today).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "short" })}
            </p>
          </section>
          <section className="tip-card">
            <Fig name="tip-message.svg" />
            <h3>{c.tipTitle}</h3>
            <p>{c.tipBody}</p>
            <button type="button" className="btn btn-primary" onClick={onSuggest}>
              <Fig name="tip-plus.svg" />
              {c.tipButton}
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}
