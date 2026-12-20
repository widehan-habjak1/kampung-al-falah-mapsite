import { useState } from "react";
import Icon from "./Icon.jsx";
import Fig from "./Fig.jsx";
import ExplorePanel from "./ExplorePanel.jsx";
import { SourcesPanel, SourcesTrigger } from "./SourcesPanel.jsx";
import { useCopy } from "../i18n.js";

const LIGHTING = ["auto", "day", "dusk", "night"];

/**
 * Figma "Peta – Beranda" overlays around the live MapLibre/Three.js canvas.
 * Every id here is read by mountKampungMap(): keep them even when hidden.
 */
export default function MapViewport({ stats, onSourcesMore, onPill }) {
  const { c } = useCopy();
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [lightingOpen, setLightingOpen] = useState(false);
  const counts = stats?.counts ?? {};
  const landmarks =
    (counts.mosque ?? 0) + (counts.school ?? 0) + (counts.facility ?? 0) + (counts.park ?? 0);
  const fmt = (n) => (Number.isFinite(n) ? n.toLocaleString() : "—");
  return (
    <div className="map-shell">
      <div id="map"></div>
      <div id="kakao-map" hidden aria-label="Kakao map"></div>
      <div className="map-shade"></div>

      <div className="peta-overlays">
        <ExplorePanel stats={stats} />

        <div className="stats-pill" role="group" aria-label={c.pillTag}>
          <button type="button" className="stats-pill-tag" onClick={onPill}>
            {c.pillTag}
          </button>
          <span><b>{fmt(stats?.families)}</b> {c.pill[0]}</span>
          <span><b>{fmt(stats?.members)}</b> {c.pill[1]}</span>
          <span><b>{stats ? fmt(landmarks) : "—"}</b> {c.pill[2]}</span>
        </div>

        <div className="coverage-chip" role="note">
          <span className="coverage-swatch" aria-hidden="true"></span>
          {c.coverageNote}
        </div>

        <div className="kaf-weather" id="weather-badge" data-tone="night">
          <span className="weather-badge" id="weather-icon">
            <Fig name="weather-moon.svg" />
          </span>
          <div className="weather-text">
            <b>
              <span id="temperature">—°C</span>
              <span className="weather-dot"> · </span>
              <span id="weather-description">…</span>
            </b>
            <span id="season">Seoul</span>
          </div>
          <div className="weather-separator"></div>
          <div className="weather-text">
            <b id="clock">—:—</b>
            <span>KST · Seoul</span>
          </div>
        </div>

        <div className="kaf-controls">
          <button id="north" className="ctrl" aria-label="Reset north">
            <span className="compass">
              <Fig name="ctrl-compass.svg" />
            </span>
          </button>
          <div className="ctrl-group">
            <button id="zoom-in" className="ctrl" aria-label="Zoom in">
              <Fig name="ctrl-plus.svg" />
            </button>
            <button id="zoom-out" className="ctrl" aria-label="Zoom out">
              <Fig name="ctrl-minus.svg" />
            </button>
          </div>
          <button id="home" className="ctrl" aria-label="Focus mosque">
            <Fig name="ctrl-locate.svg" />
          </button>
          <div className="lighting-anchor">
            <button
              type="button"
              className="ctrl"
              aria-label={c.lighting.auto}
              aria-expanded={lightingOpen}
              onClick={() => setLightingOpen((v) => !v)}
            >
              <Fig name="ctrl-sun.svg" />
            </button>
            <label className="kaf-lighting" hidden={!lightingOpen}>
              <span id="lighting-label">Cahaya diorama</span>
              <select id="lighting-preview" aria-labelledby="lighting-label">
                {LIGHTING.map((key) => (
                  <option key={key} value={key}>
                    {c.lighting[key]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button id="tilt" hidden aria-label="Toggle 2D 3D">2D</button>
        </div>

        <div className="view-bar">
          <div className="segment" aria-label="Map provider">
            <button id="kakao-mode" type="button" aria-pressed="false">
              {c.view2d}
            </button>
            <button id="gis-mode" type="button" aria-pressed="true">
              {c.view3d}
            </button>
          </div>
          <span className="view-hint">{c.hint}</span>
          <span id="kakao-status" className="sr-only" role="status">
            GIS · Three.js
          </span>
        </div>

        <div className="sources-anchor map-sources">
          {sourcesOpen && (
            <SourcesPanel
              className="is-popover"
              onClose={() => setSourcesOpen(false)}
              onMore={() => {
                setSourcesOpen(false);
                onSourcesMore();
              }}
            />
          )}
          <SourcesTrigger
            className="is-floating"
            open={sourcesOpen}
            onToggle={() => setSourcesOpen((v) => !v)}
          />
        </div>

        <div id="placement-banner" hidden>
          <span id="placement-instruction"></span>
          <button id="placement-confirm" hidden>
            Simpan / 저장 / Save
          </button>
          <button id="placement-cancel">Batal / 취소 / Cancel</button>
        </div>

        {/* Controller hooks without a slot in the Figma screen. */}
        <div className="controller-hooks" hidden>
          <span className="view-badge"><b>3D</b></span>
          <span id="load-state">Memuat bangunan…</span>
          <button id="sources">Sumber &amp; akurasi data</button>
          <span id="year"></span>
          <button id="residents-button">Warga KAF</button>
          <span id="resident-count"></span>
          <div className="community-card">
            <p data-i="waiting"></p>
            <button id="data-button">Tentang data kampung</button>
          </div>
        </div>

        <DetailCard />
      </div>

      <div id="toast" role="status"></div>
      <div id="hover-label"></div>
    </div>
  );
}

/** Figma Card/Resident; the same card shows the mosque and other spots. */
function DetailCard() {
  const { c, lang } = useCopy();
  const lockRows = [
    [{ id: "Nama keluarga", en: "Family name", ko: "가족 이름" }],
    [{ id: "Anggota & asal daerah", en: "Members & hometown", ko: "구성원 & 출신 지역" }],
    [{ id: "Kontak", en: "Contact", ko: "연락처" }],
  ];
  const hidden = { id: "Disembunyikan demi privasi", en: "Hidden for privacy", ko: "개인정보 보호로 비공개" }[lang];
  const note = {
    id: "Lokasi ditampilkan untuk memudahkan silaturahmi. Nama dan data pribadi disamarkan — kontak hanya lewat pengurus.",
    en: "Location is shown to help neighbors connect. Names and personal details are hidden — contact goes through admins only.",
    ko: "이웃과의 교류를 위해 위치만 표시해요. 이름과 개인정보는 비공개이며, 연락은 운영진을 통해서만 가능해요.",
  }[lang];
  const more = { id: "Info lokasi & model", en: "Location & model notes", ko: "위치 & 모델 정보" }[lang];
  return (
    <section
      className="detail-card"
      id="detail"
      aria-label="Spot details"
      style={{ display: "none" }}
    >
      <div className="detail-cover">
        <span className="cover-art" aria-hidden="true">
          <Fig name="card-ellipse-1.svg" className="cover-ring ring-1" />
          <Fig name="card-ellipse-2.svg" className="cover-ring ring-2" />
          <Fig name="card-ellipse-3.svg" className="cover-ring ring-3" />
        </span>
        <span className="detail-tag">
          <Fig name="card-house.svg" />
          <span id="detail-tag"></span>
        </span>
        <span className="sr-only" id="detail-category"></span>
        <button id="close-detail" className="detail-close" aria-label={c.close}>
          <Fig name="card-x.svg" />
        </button>
        <span className="detail-avatar" aria-hidden="true">
          <Fig name="card-house.svg" className="avatar-icon" />
        </span>
      </div>
      <div className="mosque-art">
        <div className="art-lines"></div>
        <span className="art-building">
          <i></i>
          <b>AL-FALAH</b>
          <em></em>
        </span>
        <span className="art-badge">MASJID AL-FALAH</span>
        <span className="art-star">✦</span>
      </div>
      <div className="detail-content">
        <h3 id="detail-name">Masjid Al-Falah</h3>
        <p id="detail-ko">알팔라 마스지드</p>
        <p className="detail-address">
          <Fig name="card-pin-muted.svg" />
          <span id="detail-address">21, Singil-ro 60da-gil, Yeongdeungpo-gu</span>
        </p>
        <div className="detail-stats" id="detail-stats"></div>
        <ul className="lock-rows">
          {lockRows.map(([label]) => (
            <li key={label.id}>
              <span className="lock-badge">
                <Fig name="card-lock.svg" />
              </span>
              <span>
                <small>{label[lang]}</small>
                <b>{hidden}</b>
              </span>
            </li>
          ))}
        </ul>
        <p className="privacy-note">
          <Fig name="card-shield.svg" />
          <span>{note}</span>
        </p>
        <p className="detail-description" id="detail-description"></p>
        <details id="detail-more" open>
          <summary>{more}</summary>
          <div id="detail-extra"></div>
        </details>
        <button className="primary" id="interior-button">
          <Icon name="eye" />
          <span data-i="interior">Lihat Masjid</span>
          <Icon name="arrowUpRight" />
        </button>
        <div className="detail-note" id="detail-note" data-i="demo"></div>
        <div className="detail-actions">
          <button type="button" className="btn btn-primary" id="detail-route">
            <Fig name="card-btn-route.svg" />
            {{ id: "Rute dari masjid", en: "Route from mosque", ko: "모스크에서 길찾기" }[lang]}
          </button>
          <button type="button" className="btn btn-outline" id="detail-contact">
            <Fig name="card-btn-message.svg" />
            {{ id: "Hubungi pengurus", en: "Contact admins", ko: "운영진에 문의" }[lang]}
          </button>
        </div>
      </div>
    </section>
  );
}
