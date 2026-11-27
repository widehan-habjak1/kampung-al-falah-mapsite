import { visibleMapSpot, validCoordinates } from "../residents.js";
import { sameSpot, sparkleSpot } from "./spotSelection.js";
import { setLabelVisible, setLabelCompact } from "./labelVisibility.js";
import { placeCategory, placeIcon } from "./placeIcons.js";
import { facilityDisplayName } from "../data.js";
let sdkPromise;

// Browser JavaScript key: restrict allowed origins in Kakao Developers.
function loadKakaoSdk() {
  if (window.kakao?.maps?.Map) return Promise.resolve(window.kakao);
  if (sdkPromise) return sdkPromise;
  const key = import.meta.env.VITE_KAKAO_JAVASCRIPT_KEY;
  if (!key) return Promise.reject(Error("missing-key"));
  sdkPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&autoload=false`;
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      reject(Error("sdk-unavailable"));
    };
    const timer = setTimeout(fail, 15000);
    script.onerror = fail;
    script.onload = () => {
      if (!window.kakao?.maps?.load) {
        fail();
        return;
      }
      window.kakao.maps.load(() => {
        clearTimeout(timer);
        resolve(window.kakao);
      });
    };
    document.head.append(script);
  }).catch((error) => {
    sdkPromise = undefined;
    throw error;
  });
  return sdkPromise;
}

export const zoomToKakaoLevel = (zoom) =>
  Math.max(1, Math.min(9, Math.round(20 - zoom)));
export const kakaoLevelToZoom = (level) =>
  Math.max(12, Math.min(20, 20 - level));

/** Official SDK only; no extracted Kakao tiles or resident geocoding requests. */
export async function mountKakaoMap(container, { center, onSelect, signal }) {
  const kakao = await loadKakaoSdk();
  if (signal?.aborted) throw Error("aborted");
  const latLng = (coords) => new kakao.maps.LatLng(coords[1], coords[0]);
  const map = new kakao.maps.Map(container, {
    center: latLng(center),
    level: 4,
  });
  map.setMinLevel(1);
  map.setMaxLevel(9);
  const overlays = new Map();
  let routeLines = [];
  const homePolygons = new Map();
  let selectedHome = null,
    selectedSpot = null;
  const visible = { mosque: true, warga: true, facility: true, park: true };
  let destroyed = false,
    tilesLoaded = false;
  const markTilesPending = () => {
    tilesLoaded = false;
  };
  const markTilesLoaded = () => {
    tilesLoaded = true;
  };
  kakao.maps.event.addListener(map, "tilesloaded", markTilesLoaded);
  kakao.maps.event.addListener(map, "bounds_changed", markTilesPending);
  const resize = new ResizeObserver(() => {
    if (!destroyed) {
      const center = map.getCenter();
      map.relayout();
      map.setCenter(center);
      declutter();
    }
  });
  resize.observe(container);
  const typeKey = (p) =>
    p.type === "home" || p.type === "resident"
      ? "warga"
      : p.type === "mosque" || p.type === "park"
        ? p.type
        : "facility";
  function declutter() {
    if (destroyed || !container.clientWidth) return;
    const occupied = [];
    const rank = (p) =>
      sameSpot(p, selectedSpot)
        ? -1
        : p.type === "mosque"
          ? 0
          : typeKey(p) === "warga"
            ? 1
            : 2;
    for (const entry of [...overlays.values()].sort(
      (a, b) => rank(a.place) - rank(b.place),
    )) {
      const point = map
        .getProjection()
        .containerPointFromCoords(latLng(entry.place.coords));
      const compact = setLabelCompact(
        entry.button,
        kakaoLevelToZoom(map.getLevel()),
      );
      const w = compact
        ? 42
        : Math.min(
            284,
            (entry.button.querySelector(".place-name")?.scrollWidth || 126) +
              44,
          );
      const rect = { x: point.x - w / 2, y: point.y - 40, w: w + 8, h: 36 };
      const overlap = occupied.some(
        (r) =>
          rect.x < r.x + r.w &&
          rect.x + rect.w > r.x &&
          rect.y < r.y + r.h &&
          rect.y + rect.h > r.y,
      );
      const show =
        Boolean(visible[typeKey(entry.place)]) &&
        !overlap &&
        point.x >= -w &&
        point.x <= container.clientWidth + w &&
        point.y >= 0 &&
        point.y <= container.clientHeight + 40;
      if (show) occupied.push(rect);
      if (entry.shown !== show) {
        setLabelVisible(entry.button, show);
        entry.shown = show;
      }
    }
  }
  for (const event of ["idle", "zoom_changed", "center_changed"])
    kakao.maps.event.addListener(map, event, declutter);
  function removePolygon(id) {
    const entry = homePolygons.get(id);
    if (entry) {
      kakao.maps.event.removeListener(entry.polygon, "click", entry.click);
      entry.polygon.setMap(null);
      homePolygons.delete(id);
    }
  }
  function updateSelection() {
    for (const entry of overlays.values()) {
      const chosen = sameSpot(entry.place, selectedSpot);
      entry.button.dataset.selected = String(chosen);
      entry.overlay.setZIndex(
        chosen ? 100 : entry.place.type === "mosque" ? 20 : 10,
      );
    }
    for (const entry of homePolygons.values()) {
      const chosen = entry.place.buildingId === selectedHome;
      entry.polygon.setOptions({
        fillColor: chosen ? "#ffe36c" : "#13c86f",
        fillOpacity: 0,
        strokeColor: chosen ? "#e6aa18" : "#0aae56",
        strokeWeight: chosen ? 4 : 2,
        strokeOpacity: 0.85,
      });
    }
  }
  let lang = "id";
  function updatePlaceLabel(button, name, place) {
    const label = facilityDisplayName(place, lang);
    name.textContent = label;
    button.setAttribute("aria-label", label);
    button.title = label;
  }
  return {
    setLanguage(language) {
      lang = language;
      for (const { button, name, place } of overlays.values()) {
        if (place.localizedName) updatePlaceLabel(button, name, place);
      }
      declutter();
    },
    addPlace(p) {
      if (destroyed || !visibleMapSpot(p)) return;
      overlays.get(p.id)?.overlay.setMap(null);
      const button = document.createElement("button");
      setLabelVisible(button, false);
      button.type = "button";
      button.className = `kakao-poi ${p.type === "mosque" ? "kakao-mosque" : ""}`;
      button.dataset.category = placeCategory(p);
      const symbol = document.createElement("span");
      symbol.className = "place-symbol";
      symbol.innerHTML = placeIcon(placeCategory(p));
      const name = document.createElement("span");
      name.className = "place-name";
      updatePlaceLabel(button, name, p);
      setLabelCompact(button, kakaoLevelToZoom(map.getLevel()));
      button.append(symbol, name);
      button.onclick = (event) => {
        event.stopPropagation();
        onSelect(p);
      };
      const overlay = new kakao.maps.CustomOverlay({
        position: latLng(p.coords),
        content: button,
        yAnchor: 1.2,
        clickable: true,
        zIndex: p.type === "mosque" ? 20 : 10,
      });
      overlay.setMap(map);
      overlays.set(p.id, {
        overlay,
        place: p,
        button,
        name,
        shown: false,
      });
      updateSelection();
      declutter();
    },
    setRoutes(paths) {
      for (const line of routeLines) line.setMap(null);
      routeLines = (Array.isArray(paths) ? paths : [])
        .filter(
          (path) =>
            Array.isArray(path) &&
            path.length > 1 &&
            path.every(validCoordinates),
        )
        .map(
          (path) =>
            new kakao.maps.Polyline({
              map: visible.warga ? map : null,
              path: path.map(latLng),
              strokeWeight: 3,
              strokeColor: "#2879ff",
              strokeOpacity: 0.9,
              strokeStyle: "solid",
            }),
        );
    },
    setHomeFootprints(features) {
      for (const id of [...homePolygons.keys()]) removePolygon(id);
      for (const feature of features) {
        const polygons =
          feature.geometry.type === "Polygon"
            ? [feature.geometry.coordinates]
            : feature.geometry.coordinates;
        polygons.forEach((rings, index) => {
          const polygon = new kakao.maps.Polygon({
            path: rings.map((ring) => ring.map(latLng)),
            strokeColor: "#08c85f",
            strokeWeight: 3,
            strokeOpacity: 1,
            fillOpacity: 0,
            zIndex: 3,
          });
          polygon.setMap(visible.warga ? map : null);
          const click = () => {
            const home = overlays.get(feature.properties.homeId)?.place;
            if (home) onSelect(home);
          };
          kakao.maps.event.addListener(polygon, "click", click);
          homePolygons.set(`${feature.id}-${index}`, {
            polygon,
            click,
            place: { buildingId: feature.properties.homeKey },
          });
        });
      }
      updateSelection();
    },
    removeHomes() {
      for (const id of [...homePolygons.keys()]) removePolygon(id);
      for (const [id, entry] of overlays)
        if (["home", "resident"].includes(entry.place.type)) {
          entry.overlay.setMap(null);
          overlays.delete(id);
        }
    },
    setVisibility(key, value) {
      visible[key] = value;
      if (key === "warga")
        for (const line of routeLines) line.setMap(value ? map : null);
      if (key === "warga")
        for (const entry of homePolygons.values())
          entry.polygon.setMap(value ? map : null);
      declutter();
    },
    selectSpot(place, { sparkle = false } = {}) {
      selectedSpot = place;
      if (!place)
        for (const entry of overlays.values())
          entry.button.querySelector(".spot-sparkles")?.remove();
      selectedHome = ["resident", "home"].includes(place?.type)
        ? place.buildingId
        : null;
      updateSelection();
      declutter();
      if (sparkle)
        for (const entry of overlays.values())
          if (sameSpot(entry.place, place)) sparkleSpot(entry.button);
    },
    removePlace(id) {
      overlays.get(id)?.overlay.setMap(null);
      overlays.delete(id);
    },
    move({ center, zoom, duration = 900 }) {
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      map.jump(
        center ? latLng(center) : map.getCenter(),
        zoom != null ? zoomToKakaoLevel(zoom) : map.getLevel(),
        {
          animate: !reduced && duration > 0 ? { duration } : false,
        },
      );
    },
    zoom(delta) {
      map.setLevel(Math.max(1, Math.min(9, map.getLevel() - delta)), {
        animate: { duration: 450 },
      });
    },
    view() {
      const p = map.getCenter();
      return {
        center: [p.getLng(), p.getLat()],
        zoom: kakaoLevelToZoom(map.getLevel()),
      };
    },
    whenRendered(callback) {
      let done = false,
        frame;
      const finish = () => {
        if (done || destroyed) return;
        done = true;
        kakao.maps.event.removeListener(map, "tilesloaded", finish);
        callback();
      };
      kakao.maps.event.addListener(map, "tilesloaded", finish);
      // Cached maps can be complete without emitting another tilesloaded event.
      const checkCachedTiles = () => {
        if (done || destroyed) return;
        const images = [...container.querySelectorAll("img")];
        if (
          tilesLoaded ||
          (images.length > 0 && images.every((image) => image.complete))
        )
          finish();
        else frame = requestAnimationFrame(checkCachedTiles);
      };
      frame = requestAnimationFrame(checkCachedTiles);
      return () => {
        done = true;
        cancelAnimationFrame(frame);
        kakao.maps.event.removeListener(map, "tilesloaded", finish);
      };
    },
    relayout() {
      const center = map.getCenter();
      map.relayout();
      map.setCenter(center);
      declutter();
    },
    destroy() {
      destroyed = true;
      resize.disconnect();
      kakao.maps.event.removeListener(map, "tilesloaded", markTilesLoaded);
      kakao.maps.event.removeListener(map, "bounds_changed", markTilesPending);
      for (const event of ["idle", "zoom_changed", "center_changed"])
        kakao.maps.event.removeListener(map, event, declutter);
      for (const entry of overlays.values()) entry.overlay.setMap(null);
      overlays.clear();
      for (const line of routeLines) line.setMap(null);
      routeLines = [];
      for (const id of [...homePolygons.keys()]) removePolygon(id);
      container.replaceChildren();
    },
  };
}
