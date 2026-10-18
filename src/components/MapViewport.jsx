export default function MapViewport() {
  return (
    <div className="map-shell">
      <div id="map"></div>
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
        <span id="weather-icon">◌</span>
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
      <div className="survey-toolbar">
        <label>
          <input id="demo-models" type="checkbox" />
          <span id="demo-model-label">Model ilustrasi (bukan ukuran asli)</span>
        </label>
        <button id="survey-data-button">Data ukuran</button>
        <span id="survey-model-status" />
      </div>
      <div className="map-badges">
        <span className="view-badge">
          ◈ <b>3D</b> <span data-i="view">Tampilan peta</span>
        </span>
        <span id="load-state">Memuat bangunan…</span>
      </div>
      <section className="detail-card" id="detail">
        <div className="detail-top">
          <span className="mini-label" id="detail-category">
            JANTUNG KAMPUNG KITA
          </span>
          <button id="close-detail" aria-label="Close details">
            ×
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
            <span>◉</span>
            <span data-i="interior">Lihat Masjid</span>
            <span>↗</span>
          </button>
          <div className="detail-note" id="detail-note" data-i="demo">
            Model eksterior &amp; interior berupa ilustrasi demo
          </div>
        </div>
      </section>
      <div className="map-controls">
        <button id="north" aria-label="Reset north">
          <span className="compass">▲</span>
          <small>N</small>
        </button>
        <div>
          <button id="zoom-in" aria-label="Zoom in">
            +
          </button>
          <button id="zoom-out" aria-label="Zoom out">
            −
          </button>
        </div>
        <button id="tilt" aria-label="Toggle 2D 3D">
          2D
        </button>
        <button id="home" aria-label="Focus mosque">
          ⌖
        </button>
      </div>
      <div className="bottom-panel">
        <div className="instructions">
          <span className="mouse-icon">▱</span>
          <span data-i="drag">Drag untuk menjelajah</span>
          <i></i>
          <span>↕</span>
          <span data-i="zoom">Scroll untuk zoom</span>
          <i></i>
          <span>⌘</span>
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
