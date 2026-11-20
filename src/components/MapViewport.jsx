import Icon from "./Icon.jsx";
import MapLegend from "./MapLegend.jsx";
export default function MapViewport() {
  return (
    <div className="map-shell">
      <div id="map"></div>
      <div id="kakao-map" hidden aria-label="Kakao map"></div>
      <div id="vworld-map" hidden aria-label="VWorld KAF map"></div>
      <div className="provider-switch" aria-label="Map provider">
        <button id="kakao-mode" type="button" aria-pressed="false">
          Peta 2D
        </button>
        <button id="gis-mode" type="button" aria-pressed="false">
          Peta 3D
        </button>
        <button id="three-mode" type="button" aria-pressed="true">
          Peta 3D (Vworld)
        </button>
        <button id="vworld-theme" type="button" hidden aria-pressed="true">
          Outline aktif
        </button>
        <span id="kakao-status" role="status">
          Kakao 연결 중…
        </span>
      </div>
      <div className="map-shade"></div>
      <div className="map-heading">
        <span className="eyebrow">KAMPUNG AL-FALAH · 3D EXPLORER</span>
        <h2 data-i="welcome">Selamat datang di kampung kita.</h2>
        <p>
          <span className="live-dot"></span> Singil-dong &amp;
          Yeongdeungpobon-dong, Seoul
        </p>
      </div>
      <div className="weather-card">
        <span id="weather-icon">
          <Icon name="loading" />
        </span>
        <div>
          <b id="temperature">— °C</b>
          <span id="weather-description">Menghubungkan cuaca…</span>
        </div>
        <div className="weather-separator"></div>
        <div>
          <b id="clock">—:—</b>
          <span id="season">Seoul · KST</span>
        </div>
      </div>
      <label className="lighting-control">
        <span id="lighting-label">Cahaya diorama</span>
        <select id="lighting-preview" aria-labelledby="lighting-label">
          <option value="auto">Otomatis · Seoul</option>
          <option value="day">Pratinjau siang</option>
          <option value="dusk">Pratinjau senja</option>
          <option value="night">Pratinjau malam</option>
        </select>
      </label>
      <div className="residents-toolbar">
        <button id="residents-button">Warga KAF</button>
        <span id="resident-count"></span>
      </div>
      <div id="placement-banner" hidden>
        <span id="placement-instruction"></span>
        <button id="placement-confirm" hidden>
          Simpan / 저장 / Save
        </button>
        <button id="placement-cancel">Batal / 취소 / Cancel</button>
      </div>
      <div className="map-badges">
        <span className="view-badge">
          <Icon name="map" /> <b>3D</b> <span data-i="view">Tampilan peta</span>
        </span>
        <span id="load-state">Memuat bangunan…</span>
      </div>
      <MapLegend />
      <section
        className="detail-card"
        id="detail"
        aria-label="Spot details"
        style={{ display: "none" }}
      >
        <div className="detail-top">
          <span className="mini-label" id="detail-category">
            JANTUNG KAMPUNG KITA
          </span>
          <button id="close-detail" aria-label="Close details">
            <Icon name="close" />
          </button>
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
          <span className="location-tag" id="detail-tag">
            ● MASJID &amp; KOMUNITAS
          </span>
          <h3 id="detail-name">Masjid Al-Falah</h3>
          <p id="detail-ko">알팔라 마스지드</p>
          <p className="detail-address" id="detail-address">
            ⌖ 21, Singil-ro 60da-gil, Yeongdeungpo-gu
          </p>
          <p className="detail-description" id="detail-description">
            Tempat beribadah, bertemu, dan pulang. Pusat kebersamaan warga
            Kampung Al-Falah di Seoul.
          </p>
          <div id="detail-extra"></div>
          <button className="primary" id="interior-button">
            <Icon name="eye" />
            <span data-i="interior">Lihat Masjid</span>
            <Icon name="arrowUpRight" />
          </button>
          <div className="detail-note" id="detail-note" data-i="demo">
            Model eksterior &amp; interior berupa ilustrasi demo
          </div>
        </div>
      </section>
      <div className="map-controls">
        <button id="north" aria-label="Reset north">
          <span className="compass">
            <Icon name="navigation" />
          </span>
          <small>N</small>
        </button>
        <div>
          <button id="zoom-in" aria-label="Zoom in">
            <Icon name="add" />
          </button>
          <button id="zoom-out" aria-label="Zoom out">
            <Icon name="subtract" />
          </button>
        </div>
        <button id="tilt" aria-label="Toggle 2D 3D">
          2D
        </button>
        <button id="home" aria-label="Focus mosque">
          <Icon name="focus" />
        </button>
      </div>
      <div className="bottom-panel">
        <div className="instructions">
          <Icon name="mouse" className="mouse-icon" />
          <span data-i="drag">Drag untuk menjelajah</span>
          <i></i>
          <Icon name="scroll" />
          <span data-i="zoom">Scroll untuk zoom</span>
          <i></i>
          <Icon name="rotate" />
          <span data-i="rotate">Klik kanan + drag untuk putar</span>
        </div>
        <div className="legend">
          <span>
            <i className="dot mosque"></i>
            <span data-i="masjid">Masjid</span>
          </span>
          <span>
            <i className="dot warga"></i>
            <span data-i="warga">Warga</span>
          </span>
          <span>
            <i className="dot facility"></i>
            <span data-i="facilities">Fasilitas</span>
          </span>
          <span>
            <i className="dot park"></i>
            <span data-i="parks">Taman</span>
          </span>
        </div>
      </div>
      <div id="toast" role="status"></div>
      <div id="hover-label"></div>
    </div>
  );
}
