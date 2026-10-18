export default function Header() {
  return (
    <header>
      <div className="breadcrumb">
        <span>⌂</span> <span>Kampung Al-Falah</span>
        <span>/</span>
        <b data-i="map">Peta interaktif</b>
      </div>
      <div className="header-actions">
        <span className="live-badge">
          <i></i> LIVE MAP
        </span>
        <div id="languages">
          <button className="selected" data-lang="id">
            ID
          </button>
          <button data-lang="ko">한국어</button>
          <button data-lang="en">EN</button>
        </div>
      </div>
    </header>
  );
}
