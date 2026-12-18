import { planSpotOrbit } from "./spotOrbit.js";
/** One cancellable fly-in + short orbit. A manual gesture always takes over. */
export function createSpotCamera(
  map,
  reduced = () => false,
  random = Math.random,
) {
  let arrival = null;
  function cancelArrival() {
    if (arrival) map.off("moveend", arrival);
    arrival = null;
  }
  function cancel() {
    cancelArrival();
    map.stop();
  }
  const gesture = (event) => {
    // MapLibre's own gesture handler stops easing while preserving the drag.
    // Public Map.stop() also resets that handler (and ignores extra arguments).
    if (event.originalEvent) cancelArrival();
  };
  const inputs = ["mousedown", "touchstart", "wheel", "movestart"];
  for (const input of inputs) map.on(input, gesture);
  return {
    focus(view) {
      cancel();
      const bearing = Number(map.getBearing?.() ?? view.bearing) || 0;
      const clear = Number.isFinite(view.viewBearing) ? view.viewBearing : null;
      const { viewBearing, ...camera } = view;
      if (reduced()) return map.jumpTo({ ...camera, bearing: clear ?? bearing });
      const width = map.getCanvas?.().clientWidth;
      const point = map.project?.(view.center);
      const plan = planSpotOrbit({
        bearing,
        screenX: width > 0 && point ? point.x / width : 0.5,
        random,
      });
      // With a clear-view heading, the short orbit ends looking at the
      // building's open side; the orbit direction still varies per click.
      const orbitBearing = clear ?? plan.orbitBearing;
      const flyBearing = clear == null ? plan.flyBearing : clear - plan.orbitDelta;
      arrival = () => {
        map.off("moveend", arrival);
        arrival = null;
        map.easeTo({
          center: view.center,
          bearing: orbitBearing,
          pitch: view.pitch,
          duration: 3200,
          easing: (t) => t * t * (3 - 2 * t),
        });
      };
      map.on("moveend", arrival);
      map.flyTo({
        ...camera,
        bearing: flyBearing,
        duration: 1400,
        easing: (t) => t * t * (3 - 2 * t),
      });
    },
    cancel,
    destroy() {
      cancel();
      for (const input of inputs) map.off(input, gesture);
    },
  };
}
