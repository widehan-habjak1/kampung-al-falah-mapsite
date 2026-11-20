import { placeIcon } from "../map/placeIcons.js";
export default function MapLegend() {
  return (
    <div className="illustrated-legend" aria-label="Legenda peta">
      {[
        ["mosque", "Masjid Al Falah"],
        ["home", "Rumah / warga"],
        ["apartment", "Apartemen"],
        ["school", "Sekolah"],
        ["civic", "Fasilitas umum"],
      ].map(([kind, label]) => (
        <div className={`legend-row legend-${kind}`} key={kind}>
          <span
            className="legend-symbol"
            dangerouslySetInnerHTML={{ __html: placeIcon(kind) }}
          />
          <span className="legend-caption" data-legend={kind}>
            {label}
          </span>
        </div>
      ))}
    </div>
  );
}
