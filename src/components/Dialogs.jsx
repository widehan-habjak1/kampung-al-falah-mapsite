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
              Interior · Denah pengguna
            </span>
            <h2>Masjid Al-Falah</h2>
            <p data-i="interiorNote">
              Berdasarkan denah pengguna. Drag untuk memutar, scroll untuk zoom.
            </p>
          </div>
          <button className="dialog-close" aria-label="Close interior">
            ×
          </button>
        </div>
        <div className="mosque-floor-controls" aria-label="Pilih lantai masjid">
          <button data-mosque-floor="1" aria-pressed="true" data-i="interiorFloor1">Lantai 1 · Ruang salat</button>
          <button data-mosque-floor="2" aria-pressed="false" data-i="interiorFloor2">Lantai 2 · Ruang komunitas</button>
          <button id="mosque-top-view" data-i="interiorTop">Lihat denah</button>
          <button id="mosque-orbit-view">3D</button>
          <span id="mosque-floor-size"></span>
        </div>
        <div id="interior-canvas"></div>
        <div className="room-legend" id="mosque-floor-note"></div>
      </dialog>
    </>
  );
}
