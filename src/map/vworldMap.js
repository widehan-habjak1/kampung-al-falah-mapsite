import { visibleMapSpot } from "../residents.js";
import { planSpotOrbit } from "./spotOrbit.js";
import { vworldFrameRuntime } from "./vworldFrameRuntime.js";
import { placeCategory, placeIcon } from "./placeIcons.js";
import { facilityDisplayName } from "../data.js";

const markerCss = `
html,body,#vmap{margin:0;width:100%;height:100%;overflow:hidden;background:#edf2e9;font-family:Arial,sans-serif}
#spots{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:9}
.spot{--color:#1458bb;position:absolute;transform:translate(-50%,-100%) scale(.88);display:flex;align-items:center;gap:9px;height:46px;padding:5px 15px 5px 6px;border:2px solid white;border-radius:25px;background:#fffffff5;color:#244a50;font-size:13px;font-weight:600;cursor:pointer;opacity:0;pointer-events:none;transition:opacity .3s,scale .3s,background .3s,box-shadow .3s,border-color .3s;white-space:nowrap;box-shadow:0 3px 15px #153c3a19}
.spot[data-kind=home]{--color:#20c673;border-color:#62d38e}.spot[data-kind=mosque]{--color:#098da7;background:#098da7;color:white}.spot[data-kind=school]{--color:#8987c6}.spot[data-kind=civic]{--color:#ff9048}.spot[data-kind=park]{--color:#91c347}
.spot i{display:grid;place-items:center;flex-shrink:0;width:30px;height:30px;color:white;background:var(--color);border-radius:50%}.spot svg{width:24px;height:24px}
.spot .name{max-width:230px;overflow:hidden;transition:max-width .35s,opacity .3s}
.spot[data-visible=true]{opacity:1;pointer-events:auto;scale:1}
.spot[data-compact=true]{gap:0;padding:3px;width:40px;height:40px;justify-content:center}.spot[data-compact=true] .name{max-width:0;opacity:0}
.spot[data-selected=true]{background:#fff3ad;color:#4a4a20;border-color:#ffdf64;box-shadow:0 0 0 4px #ffe68155,0 0 25px #ffdf6b;z-index:100}
.sparkles{position:absolute;inset:0;pointer-events:none;overflow:visible}.sparkles span{position:absolute;left:50%;top:50%;color:#ffe36c;font-size:19px;text-shadow:0 0 8px #fff}
@media(prefers-reduced-motion:reduce){.spot,.spot .name{transition:none}}
`;

/** Native SDK + local KAF overlays. All messages stay between same-origin frames. */
export function mountVWorldMap(
  container,
  {
    center,
    signal,
    onReady,
    onSelect,
    onBuildingClick,
    onError,
    onStyled,
    onClose,
  },
) {
  const key = import.meta.env.VITE_VWORLD_API_KEY?.trim();
  if (!key) {
    onError("missing-key");
    return null;
  }
  const frame = document.createElement("iframe");
  frame.title = "Peta 3D VWorld KAF";
  frame.style.cssText = "width:100%;height:100%;border:0;display:block";
  const origin = location.origin;
  let ready = false,
    destroyed = false;
  const pending = new Map();
  let renderRequest = 0;
  const renderCallbacks = new Map();
  const send = (type, data = {}) => {
    if (destroyed) return;
    if (!ready) {
      pending.set(type, { type, ...data });
      return;
    }
    frame.contentWindow?.postMessage(
      { channel: "kaf-vworld", type, ...data },
      origin,
    );
  };
  const timeout = setTimeout(() => {
    if (!ready && !destroyed) onError("timeout");
  }, 45000);
  const listener = (event) => {
    if (
      event.source !== frame.contentWindow ||
      event.origin !== origin ||
      event.data?.channel !== "kaf-vworld" ||
      destroyed
    )
      return;
    const m = event.data;
    if (m.type === "ready") {
      clearTimeout(timeout);
      ready = true;
      for (const { type, ...data } of pending.values()) send(type, data);
      pending.clear();
      onReady();
    }
    if (m.type === "error") {
      clearTimeout(timeout);
      onError("sdk-unavailable");
    }
    if (m.type === "select") onSelect(m.id);
    if (m.type === "close-spot") onClose?.();
    if (m.type === "building-click") onBuildingClick(m);
    if (m.type === "rendered") {
      const callback = renderCallbacks.get(m.request);
      renderCallbacks.delete(m.request);
      callback?.();
    }
    if (m.type === "styled") onStyled?.(m.count);
  };
  window.addEventListener("message", listener);
  const sdk =
    "https://map.vworld.kr/js/webglMapInit.js.do?version=3.0&apiKey=" +
    encodeURIComponent(key);
  // The parser-loaded SDK may document.write its own dependencies.
  // Config contains only the public mosque centre. Key is never included in diagnostics.
  frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><style>${markerCss}</style><script src="${sdk}"></script></head><body><div id="vmap"></div><div id="spots"></div><script>(${vworldFrameRuntime.toString()})(${JSON.stringify({ origin, center })}, ${planSpotOrbit.toString()});</script></body></html>`;
  container.replaceChildren(frame);
  const bridge = {
    setSpots(places, lang = "id") {
      send("spots", {
        spots: places.filter(visibleMapSpot).map((p) => ({
          id: p.id,
          type: p.type,
          coords: p.coords,
          buildingId: p.buildingId,
          surveyId: p.surveyId,
          kind: placeCategory(p),
          icon: placeIcon(placeCategory(p)),
          label: lang === "ko" ? p.ko || p.name : facilityDisplayName(p, lang),
        })),
      });
    },
    setBuildings(features) {
      send("buildings", { features });
    },
    setRoutes(paths) {
      send("routes", { paths });
    },
    selectSpot(place, options = {}) {
      send("select", {
        place: place
          ? {
              id: place.id,
              type: place.type,
              buildingId: place.buildingId,
              surveyId: place.surveyId,
              coords: place.coords,
            }
          : null,
        sparkle: Boolean(options.sparkle),
        focus: Boolean(options.focus),
      });
    },
    setVisibility(visibility) {
      send("visibility", { visibility });
    },
    setTheme(themed) {
      send("theme", { themed });
    },
    move(view) {
      send("move", { view });
    },
    zoom(delta) {
      send("zoom", { delta });
    },
    north() {
      send("north");
    },
    whenRendered(callback) {
      const request = ++renderRequest;
      renderCallbacks.set(request, callback);
      send("render-check", { request });
      return () => renderCallbacks.delete(request);
    },
    activate() {
      send("active", { active: true });
    },
    setActive(active) {
      send("active", { active });
    },
    destroy() {
      destroyed = true;
      clearTimeout(timeout);
      window.removeEventListener("message", listener);
      frame.remove();
      pending.clear();
      renderCallbacks.clear();
    },
  };
  signal?.addEventListener("abort", () => bridge.destroy(), { once: true });
  return bridge;
}
