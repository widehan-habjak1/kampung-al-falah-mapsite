import { test } from "node:test";
import assert from "node:assert/strict";
import { createSpotCamera } from "./spotCamera.js";
import { planSpotOrbit } from "./spotOrbit.js";
function fixture({ bearing = 30, screenX = 750 } = {}) {
  const events = new Map(),
    calls = [];
  const map = {
    getBearing: () => bearing,
    getCanvas: () => ({ clientWidth: 1000 }),
    project: () => ({ x: screenX, y: 500 }),
    on(k, fn) {
      if (!events.has(k)) events.set(k, new Set());
      events.get(k).add(fn);
    },
    off(k, fn) {
      events.get(k)?.delete(fn);
    },
    stop(allowGestures) {
      calls.push(["stop", allowGestures]);
    },
    flyTo(v) {
      calls.push(["fly", v]);
    },
    easeTo(v) {
      calls.push(["orbit", v]);
    },
    jumpTo(v) {
      calls.push(["jump", v]);
    },
  };
  return {
    map,
    calls,
    emit(k, e = {}) {
      for (const fn of [...(events.get(k) || [])]) fn(e);
    },
  };
}
const view = { center: [126.91, 37.51], bearing: 30, pitch: 55, zoom: 18 };
test("each spot click flies in then orbits; a new click cancels the previous arrival", () => {
  const f = fixture(),
    camera = createSpotCamera(
      f.map,
      () => false,
      () => 0.5,
    );
  camera.focus(view);
  camera.focus(view);
  f.emit("moveend");
  const orbit = f.calls.filter(([k]) => k === "orbit");
  assert.equal(orbit.length, 1);
  assert.equal(orbit[0][1].bearing, 100);
  camera.focus(view);
  camera.cancel();
  f.emit("moveend");
  assert.equal(f.calls.filter(([k]) => k === "orbit").length, 1);
  camera.destroy();
});
test("manual gestures cancel pending orbit; reduced motion never orbits", () => {
  const f = fixture(),
    camera = createSpotCamera(f.map);
  camera.focus(view);
  const stops = f.calls.filter(([kind]) => kind === "stop").length;
  f.emit("mousedown", { originalEvent: {} });
  f.emit("movestart", { originalEvent: {} });
  assert.equal(
    f.calls.filter(([kind]) => kind === "stop").length,
    stops,
    "manual input must never call public Map.stop()",
  );
  f.emit("moveend");
  assert.equal(
    f.calls.some(([k]) => k === "orbit"),
    false,
  );
  camera.destroy();
  const reduced = createSpotCamera(f.map, () => true);
  reduced.focus(view);
  f.emit("moveend");
  assert.equal(f.calls.at(-1)[0], "jump");
  reduced.destroy();
});

test("dragging with no selected spot still preserves handlers, including after close", () => {
  const f = fixture(),
    camera = createSpotCamera(f.map);
  f.emit("movestart", { originalEvent: {} });
  assert.equal(f.calls.length, 0);
  camera.focus(view);
  camera.cancel();
  const before = f.calls.length;
  f.emit("movestart", { originalEvent: {} });
  assert.equal(f.calls.length, before);
  f.emit("moveend");
  assert.equal(
    f.calls.some(([kind]) => kind === "orbit"),
    false,
  );
  camera.destroy();
});

test("click position biases the random direction and current camera heading is preserved", () => {
  for (const [screenX, direction] of [
    [100, -1],
    [900, 1],
  ]) {
    const f = fixture({ bearing: 125, screenX });
    const camera = createSpotCamera(
      f.map,
      () => false,
      () => 0.5,
    );
    camera.focus({ ...view, bearing: -25 });
    f.emit("moveend");
    const fly = f.calls.find(([kind]) => kind === "fly")[1];
    const orbit = f.calls.find(([kind]) => kind === "orbit")[1];
    assert.equal(Math.sign(fly.bearing - 125), direction);
    assert.equal(Math.sign(orbit.bearing - fly.bearing), direction);
    assert.ok(Math.abs(orbit.bearing - 125) < 100);
    camera.destroy();
  }
});
test("repeat selections can turn either way and use different bounded sweep angles", () => {
  const low = planSpotOrbit({ bearing: 179, screenX: 0.5, random: () => 0.1 });
  const high = planSpotOrbit({ bearing: 179, screenX: 0.5, random: () => 0.9 });
  assert.equal(low.direction, 1);
  assert.equal(high.direction, -1);
  assert.notEqual(Math.abs(low.orbitDelta), Math.abs(high.orbitDelta));
  for (const heading of [-179, 179, 359])
    for (const x of [0, 0.5, 1])
      for (const value of [0, 0.5, 1]) {
        const p = planSpotOrbit({
          bearing: heading,
          screenX: x,
          random: () => value,
        });
        assert.ok(Math.abs(p.entryDelta) >= 18 && Math.abs(p.entryDelta) <= 34);
        assert.ok(Math.abs(p.orbitDelta) >= 32 && Math.abs(p.orbitDelta) <= 56);
        assert.ok(Math.abs(p.orbitBearing - heading) <= 90);
      }
});
test("the VWorld serialized planner is self-contained and gives the same direction", () => {
  const nativePlanner = new Function(`return (${planSpotOrbit.toString()})`)();
  const input = { bearing: 240, screenX: 0.2, random: () => 0.75 };
  assert.deepEqual(nativePlanner(input), planSpotOrbit(input));
});
test("reduced motion keeps the user's current heading even if the requested view has a preset", () => {
  const f = fixture({ bearing: 155 });
  const camera = createSpotCamera(
    f.map,
    () => true,
    () => {
      throw Error("No random orbit in reduced motion");
    },
  );
  camera.focus({ ...view, bearing: -25 });
  assert.equal(f.calls.at(-1)[0], "jump");
  assert.equal(f.calls.at(-1)[1].bearing, 155);
  camera.destroy();
});
