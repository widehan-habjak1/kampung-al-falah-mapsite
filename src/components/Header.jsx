export default function Header() {
  return (
    <header className="kampung-banner">
      <img
        className="banner-logo ikmi-logo"
        src="/assets/ikmi.png"
        alt="IKMI Korea"
      />
      <div className="banner-title">
        <h1>Kampung Al-Falah</h1>
      </div>
      <img
        className="banner-logo ciss-logo"
        src="/assets/ciss.jpg"
        alt="Center of Islamic Studies Seoul"
      />
      <div id="languages" aria-label="Bahasa / 언어 / Language">
        <button className="selected" data-lang="id">
          ID
        </button>
        <button data-lang="ko">한국어</button>
        <button data-lang="en">EN</button>
      </div>
    </header>
  );
}
