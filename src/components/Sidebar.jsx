import Icon from "./Icon.jsx";
export default function Sidebar() {
  return (
    <aside className="sidebar">
      <a className="brand" href="/" aria-label="Kampung Al-Falah">
        <span className="brand-icon">
          <img src="assets/ikmi.png" alt="" />
        </span>
        <span>
          Kampung
          <br />
          <b>
            Al-Falah<span className="brand-dot">.</span>
          </b>
        </span>
        <small>Seoul, Korea Selatan</small>
      </a>
      <div className="intro">
        <div className="eyebrow" data-i="community">
          Kampung Dekat Masjid
        </div>
        <h1 data-i="title">
          Satu kampung.
          <br />
          Banyak cerita.
        </h1>
        <p data-i="intro">
          Jelajahi rumah, tempat, dan kehidupan di sekitar Masjid Al-Falah.
        </p>
      </div>
      <div className="search">
        <Icon name="search" />
        <input
          id="search"
          placeholder="Cari tempat di kampung…"
          aria-label="Search places"
        />
        <kbd>
          <Icon name="enter" />
        </kbd>
      </div>
      <div className="section-label" data-i="explore">
        JELAJAHI KAWASAN
      </div>
      <nav id="areas">
        <button className="area active" data-area="all">
          <span className="navicon">
            <Icon name="map" />
          </span>
          <span data-i="all">Seluruh Yeongdeungpo-gu</span>
          <span className="arrow">
            <Icon name="arrowUpRight" />
          </span>
        </button>
        <button className="area" data-area="singil">
          <span className="navicon">
            <Icon name="home" />
          </span>
          <span>
            Singil-dong<small>신길 1–4동</small>
          </span>
          <span className="arrow">
            <Icon name="arrowUpRight" />
          </span>
        </button>
        <button className="area" data-area="yeong">
          <span className="navicon">
            <Icon name="building" />
          </span>
          <span>
            Yeongdeungpobon-dong<small>영등포본동</small>
          </span>
          <span className="arrow">
            <Icon name="arrowUpRight" />
          </span>
        </button>
        <button className="area" data-area="yeouido">
          <span className="navicon">
            <Icon name="community" />
          </span>
          <span>
            Yeouido<small>여의도</small>
          </span>
          <span className="arrow">
            <Icon name="arrowUpRight" />
          </span>
        </button>
      </nav>
      <div className="section-label layer-title" data-i="layers">
        TAMPILKAN DI PETA
      </div>
      <div id="filters">
        <label>
          <span>
            <i className="dot mosque"></i>
            <span data-i="masjid">Masjid</span>
          </span>
          <input type="checkbox" data-layer="mosque" defaultChecked />
        </label>
        <label>
          <span>
            <i className="dot warga"></i>
            <span data-i="warga">Rumah warga</span>
          </span>
          <input type="checkbox" data-layer="warga" defaultChecked />
        </label>
        <label>
          <span>
            <i className="dot facility"></i>
            <span data-i="facilities">Fasilitas umum</span>
          </span>
          <input type="checkbox" data-layer="facility" defaultChecked />
        </label>
        <label>
          <span>
            <i className="dot park"></i>
            <span data-i="parks">Taman &amp; alam</span>
          </span>
          <input type="checkbox" data-layer="park" defaultChecked />
        </label>
      </div>
      <div className="community-card">
        <div className="avatars">
          <img src="/assets/ikmi.png" alt="IKMI" />
          <img src="/assets/ciss.jpg" alt="CISS" />
          <Icon name="heart" />
        </div>
        <b data-i="together">#kampungdekatmasjid</b>
        <p data-i="waiting">
          Data warga KAF akan segera hadir. Kampung ini tumbuh bersama jamaah.
        </p>
        <button id="data-button">
          <span data-i="data">Tentang data kampung</span>{" "}
          <Icon name="arrowUpRight" />
        </button>
      </div>
      <div className="sidebar-foot">
        <span className="live-dot"></span>
        <span data-i="made">Dibangun untuk silaturahmi</span>
        <span>v1.0</span>
      </div>
    </aside>
  );
}
