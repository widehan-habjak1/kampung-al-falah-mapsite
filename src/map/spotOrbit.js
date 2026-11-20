/** Shared by MapLibre and the serialized VWorld frame; no module closures.
 * Screen side biases a random orbit, while the current heading remains the base.
 * Keep rotations bounded so switching spots never forces a full spin.
 */
export function planSpotOrbit({
  bearing = 0,
  screenX = 0.5,
  random = Math.random,
} = {}) {
  const sample = () => {
    const value = Number(random());
    return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0.5;
  };
  const x = Number.isFinite(screenX) ? Math.max(0, Math.min(1, screenX)) : 0.5;
  const heading = Number.isFinite(bearing) ? bearing : 0;
  const direction = sample() < 0.2 + 0.6 * x ? 1 : -1;
  const entryDelta = direction * (18 + 16 * sample());
  const orbitDelta = direction * (32 + 24 * sample());
  return {
    direction,
    entryDelta,
    orbitDelta,
    flyBearing: heading + entryDelta,
    orbitBearing: heading + entryDelta + orbitDelta,
  };
}
