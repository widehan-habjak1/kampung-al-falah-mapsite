export default function Dialogs() {
  return (
    <>
      <dialog id="info-dialog">
        <button className="dialog-close" aria-label="Close">
          ×
        </button>
        <div id="info-content"></div>
      </dialog>
      <dialog id="interior-dialog">
        <div className="interior-header">
          <div>
            <span className="eyebrow" data-i="interiorDemo">
              INTERIOR · DEMO ILUSTRATIF
            </span>
            <h2>Masjid Al-Falah</h2>
            <p data-i="interiorNote">
              Bukan denah asli. Drag untuk memutar, scroll untuk zoom.
            </p>
          </div>
          <button className="dialog-close" aria-label="Close interior">
            ×
          </button>
        </div>
        <div id="interior-canvas"></div>
        <div className="room-legend">
          <span>01 · Ruang salat</span>
          <span>02 · Wudu</span>
          <span>03 · Pintu masuk</span>
        </div>
      </dialog>
    </>
  );
}
