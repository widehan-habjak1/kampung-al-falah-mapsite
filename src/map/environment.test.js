import { test } from "node:test";
import assert from "node:assert/strict";
import { environmentAt } from "./environment.js";
const daily = {
  time: ["2026-10-23"],
  sunrise: ["2026-10-23T06:50"],
  sunset: ["2026-10-23T17:45"],
};
const at = (time, extra = {}) =>
  environmentAt({ now: new Date(`2026-10-23T${time}+09:00`), daily, ...extra });
test("Seoul night lights turn on independently of a stale API is_day flag", () => {
  const state = at("23:00", {
    weather: { time: "2026-10-23T12:00", is_day: 1, precipitation: 8 },
  });
  assert.equal(state.lamps, 1);
  assert.equal(state.rain, 0);
  assert.equal(state.phase, "night");
  assert.equal(at("12:00").lamps, 0);
});
test("sunset fades continuously and the API schedule uses explicit KST", () => {
  const before = at("17:44"),
    sunset = at("17:45"),
    after = at("17:46");
  assert.equal(sunset.daylight, 0.5);
  assert.ok(before.lamps < sunset.lamps && sunset.lamps < after.lamps);
  assert.ok(after.lamps - before.lamps < 0.1);
  assert.equal(at("06:50").daylight, 0.5);
});
test("weather changes daylight strength without overriding the local night clock", () => {
  const clear = at("12:00"),
    cloudy = at("12:00", {
      weather: { time: "2026-10-23T12:00", cloud_cover: 100, precipitation: 2 },
    });
  assert.ok(cloudy.sun < clear.sun);
  assert.equal(cloudy.wet, 1);
  assert.equal(cloudy.rain, 2);
  assert.equal(cloudy.lamps, 0);
});
test("daytime stays bright even under cloud while night retains dark buildings", () => {
  const day = at("15:00");
  const cloudyDay = at("15:00", {
    weather: { time: "2026-10-23T15:00", cloud_cover: 100, precipitation: 2 },
  });
  const night = at("23:00");
  assert.ok(night.ambient >= 1, "night has readable moon/sky fill");
  assert.ok(day.ambient >= night.ambient * 2);
  assert.ok(cloudyDay.ambient >= day.ambient);
  assert.ok(cloudyDay.sun > night.sun * 3);
  assert.ok(night.raster >= 0.45, "streets remain visible at night");
  assert.ok(day.exposure > night.exposure);
  assert.equal(day.lamps, 0);
  assert.equal(night.lamps, 1);
});
test("preview modes preserve weather and auto resumes the actual clock", () => {
  assert.equal(at("12:00", { mode: "night" }).lamps, 1);
  assert.equal(at("23:00", { mode: "day" }).lamps, 0);
  assert.equal(at("12:00", { mode: "dusk" }).daylight, 0.5);
  assert.equal(at("12:00", { mode: "auto" }).lamps, 0);
});
test("midnight and invalid/missing solar data use today's offline fallback", () => {
  const now = new Date("2026-10-23T15:10Z"); // Seoul: Oct 24, 00:10.
  const state = environmentAt({ now, daily });
  assert.equal(state.phase, "night");
  assert.equal(state.solarSource, false);
  assert.equal(
    at("12:00", { daily: { ...daily, sunrise: ["broken"] } }).phase,
    "day",
  );
});
