const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const kstDate = (value) => new Date(`${value}+09:00`).getTime();

/** Lighting is illustrative; the clock and sunrise/sunset use Seoul time. */
export function environmentAt({
  now = new Date(),
  weather,
  daily,
  mode = "auto",
} = {}) {
  const stamp = now.getTime();
  const local = new Date(stamp + 9 * 3600000);
  const date = local.toISOString().slice(0, 10);
  const index = daily?.time?.indexOf(date) ?? -1;
  let rise = index >= 0 ? kstDate(daily.sunrise?.[index]) : NaN;
  let set = index >= 0 ? kstDate(daily.sunset?.[index]) : NaN;
  const solarSource =
    Number.isFinite(rise) && Number.isFinite(set) && set > rise;
  // Offline fallback, never reuse yesterday's sunrise or a stale is_day flag.
  if (!solarSource) {
    rise = kstDate(`${date}T06:00`);
    set = kstDate(`${date}T18:00`);
  }
  let time = stamp;
  if (mode === "day") time = (rise + set) / 2;
  if (mode === "dusk") time = set;
  if (mode === "night") time = set + 3 * 3600000;
  const twilight = 35 * 60000;
  const daylight =
    smooth(rise - twilight, rise + twilight, time) *
    (1 - smooth(set - twilight, set + twilight, time));
  const progress = clamp((time - rise) / (set - rise));
  // Ignore stale weather after 90 minutes, while keeping the local clock running.
  const measured = weather?.time ? kstDate(weather.time) : NaN;
  const fresh =
    Number.isFinite(measured) && Math.abs(stamp - measured) < 90 * 60000;
  const cloud = fresh ? clamp((Number(weather.cloud_cover) || 0) / 100) : 0;
  const rain = fresh ? Math.max(0, Number(weather.precipitation) || 0) : 0;
  const wet = clamp(rain / 2);
  const night = 1 - daylight;
  return {
    daylight,
    night,
    cloud,
    rain,
    wet,
    solarSource,
    phase: daylight > 0.97 ? "day" : daylight < 0.03 ? "night" : "twilight",
    // Daytime has a bright diffuse floor even on cloudy days. Darkness follows
    // sunset, rather than being baked into the palette or daytime shadow fill.
    ambient: 1.0 + daylight * 1.0 + cloud * daylight * 0.15,
    sun: 0.6 + daylight * 2.62 * (1 - cloud * 0.35) * (1 - wet * 0.15),
    warmth: daylight * (1 - Math.sin(progress * Math.PI)) * (1 - cloud),
    sunX: -Math.cos(progress * Math.PI) * 700,
    sunY: 260 + Math.sin(progress * Math.PI) * 400,
    sunZ: -450,
    exposure: 0.98 + daylight * 0.02,
    raster: 0.46 + daylight * 0.54 - cloud * daylight * 0.1,
    lamps: smooth(0.08, 0.8, night),
  };
}
