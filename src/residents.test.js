import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeResidents,
  groupHomes,
  residentStats,
  publicResidents,
  areaCoordinates,
  residentRoute,
  residentSearchText,
} from "./residents.js";

const sample = (no, overrides = {}) => ({
  no,
  nama_keluarga: `Sample ${no}`,
  alamat_lokasi: "서울특별시 영등포구 예시로 1",
  jumlah_anggota: 2,
  alasan_pindah: null,
  waktu_pindah: null,
  ...overrides,
});

test("Notion records without coordinates retain missing values and population", () => {
  const rows = normalizeResidents({ data_warga: [sample(1), sample(2)] });
  assert.deepEqual(residentStats(rows), {
    families: 2,
    members: 4,
    located: 0,
    issues: 0,
  });
  assert.equal(rows[0].notes, null);
  assert.equal(rows[0].movedAt, null);
  assert.equal(rows[0].coords, null);
  assert.deepEqual(normalizeResidents(rows), rows);
});

test("multiple households at the same building share one location", () => {
  const rows = normalizeResidents({
    data_warga: [
      sample(1, {
        alamat_lokasi: "서울특별시 영등포구 예시로 1 101호",
        coords: [126.91, 37.51],
      }),
      sample(2, { coords: [126.91, 37.51], jumlah_anggota: 3 }),
    ],
  });
  const homes = groupHomes(rows);
  assert.equal(homes.length, 1);
  assert.equal(homes[0].families.length, 2);
  assert.equal(residentStats(rows).members, 5);
});

test("ambiguous addresses do not receive invented coordinates", () => {
  const rows = normalizeResidents({
    data_warga: [
      sample(1, { alamat_lokasi: "Bertetangga dengan masjid" }),
      sample(2, { alamat_lokasi: "서울특별시 영등포구 신림동 1" }),
    ],
  });
  assert.equal(rows[0].issue, "address-needed");
  assert.equal(rows[1].issue, "address-conflict");
  assert.equal(groupHomes(rows).length, 0);
});

test("only the three required fields reject a record; optional mistakes warn without exposing values", (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const base = {
    id: "test-optional",
    nama_tampil: "Contoh",
    kategori: "warga",
  };
  for (const field of ["id", "nama_tampil", "kategori"]) {
    const row = { ...base };
    delete row[field];
    assert.throws(() => normalizeResidents([row]), /required/);
  }
  const [row] = normalizeResidents([
    {
      ...base,
      alamat: 42,
      jumlah_anggota: -1,
      lat: 999,
      lng: 126,
      consent_at: "invalid-secret-date",
      verified_at: "2026-02-30",
      status_data: "invalid",
      visibility: "invalid",
    },
  ]);
  assert.equal(row.address, null);
  assert.equal(row.members, null);
  assert.equal(row.coords, null);
  assert.equal(row.consent_at, null);
  assert.equal(row.verified_at, null);
  assert.equal(row.status_data, "placeholder");
  assert.equal(row.visibility, "area");
  assert.ok(warn.mock.calls.length > 0);
  assert.ok(
    !JSON.stringify(warn.mock.calls.map((c) => c.arguments)).includes(
      "invalid-secret-date",
    ),
  );
  assert.doesNotThrow(() => normalizeResidents([base, base]));
  assert.equal(publicResidents([base, base]).length, 1);
});

// Synthetic records only: never real households, addresses or contact details.
const phase1 = [
  { id: "fixture-1", nama_tampil: "Contoh placeholder", kategori: "warga" },
  {
    id: "fixture-2",
    nama_tampil: "Contoh privat",
    kategori: "warga",
    lat: 37.500456,
    lng: 126.900123,
    visibility: "tepat",
    alamat: "PRIVATE-ADDRESS",
    jumlah_anggota: 3,
    kontak: "PRIVATE-CONTACT",
    nama_lengkap: "PRIVATE-FULL-NAME",
    surveyId: "PRIVATE-BUILDING",
    notes: "PRIVATE-NOTES",
    coordinateSource: { url: "https://example.invalid/PRIVATE-SOURCE" },
    extra: { coords: [126.900123, 37.500456] },
  },
  {
    id: "fixture-3",
    nama_tampil: "Contoh disetujui",
    kategori: "warga",
    lat: 37.501234,
    lng: 126.901234,
    visibility: "tepat",
    consent_at: "2026-11-01",
    status_data: "lengkap",
    jumlah_anggota: 4,
    alamat: "Example 3",
  },
  {
    id: "fixture-4",
    nama_tampil: "Contoh tersembunyi",
    kategori: "warga",
    lat: 37.502,
    lng: 126.902,
    visibility: "tersembunyi",
    consent_at: "2026-11-01",
  },
];
test("four requested cases: missing coordinates, area without consent, exact with consent, hidden", () => {
  const before = JSON.stringify(phase1),
    rows = publicResidents(phase1);
  assert.equal(JSON.stringify(phase1), before);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].coords, null);
  assert.equal(rows[1].visibility, "area");
  assert.notDeepEqual(rows[1].coords, [phase1[1].lng, phase1[1].lat]);
  assert.deepEqual(
    rows[1].coords,
    areaCoordinates([phase1[1].lng, phase1[1].lat]),
  );
  assert.equal(rows[1].surveyId, null);
  assert.equal(rows[1].members, null);
  assert.deepEqual(rows[2].coords, [phase1[2].lng, phase1[2].lat]);
  assert.equal(rows[2].name, phase1[2].nama_tampil);
  assert.equal(rows[2].members, 4);
  assert.ok(!rows.some((p) => p.id === "fixture-4"));
  const serialized = JSON.stringify(rows);
  for (const secret of [
    "PRIVATE-",
    phase1[1].nama_tampil,
    String(phase1[1].lat),
    String(phase1[1].lng),
  ])
    assert.ok(!serialized.includes(secret));
  assert.deepEqual(publicResidents(rows), rows); // repeated load/refresh must not drift
  assert.equal(groupHomes(rows).length, 2);
  assert.doesNotThrow(() =>
    rows.filter((p) => residentSearchText(p).includes("contoh")),
  );
  for (const p of rows)
    assert.equal(
      residentRoute(p, () => null),
      null,
    );
  assert.equal(
    residentRoute(rows[0], () => {
      throw Error("must not call");
    }),
    null,
  );
});
test("area stays private even with consent, invalid consent cannot unlock precise data", (t) => {
  t.mock.method(console, "warn", () => {});
  for (const row of [
    { ...phase1[1], visibility: "area", consent_at: "2026-11-01" },
    { ...phase1[1], consent_at: "2026-02-30" },
    { ...phase1[1], consent_at: { date: "2026-11-01" } },
  ]) {
    const [p] = publicResidents([row]);
    assert.equal(p.visibility, "area");
    assert.equal(p.address, null);
    assert.notDeepEqual(p.coords, [row.lng, row.lat]);
  }
});

test("private households in one area cell get their own spread-out anonymous pins", () => {
  const rows = publicResidents([
    sample(1, { coords: [126.911, 37.511] }),
    sample(2, { coords: [126.912, 37.512] }),
    sample(3, {
      coords: [126.912, 37.512],
      visibility: "tepat",
      consent_at: "2026-11-01",
    }),
  ]);
  const homes = groupHomes(rows);
  assert.equal(homes.length, 3);
  assert.deepEqual(homes.map((h) => h.name), ["Warga KAF 1", "Warga KAF 2", "Sample 3"]);
  // Spread pins stay inside the original ~440 x 550 m cell, apart from each other.
  const [a, b] = rows;
  assert.notDeepEqual(a.coords, b.coords);
  for (const p of [a, b])
    assert.deepEqual(areaCoordinates(p.coords), [126.9125, 37.5125]);
  assert.deepEqual(publicResidents(rows), rows);
});

test("four cases pass the actual Kakao 2D adapter without invalid pins or routes (SDK stub)", async (t) => {
  const placements = [];
  class Element {
    dataset = {};
    children = [];
    style = {};
    setAttribute() {}
    append(...nodes) {
      this.children.push(...nodes);
    }
    replaceChildren() {
      this.children = [];
    }
    querySelector() {
      return null;
    }
  }
  class LatLng {
    constructor(lat, lng) {
      assert.ok(Number.isFinite(lat) && Number.isFinite(lng));
      this.lat = lat;
      this.lng = lng;
    }
    getLng() {
      return this.lng;
    }
    getLat() {
      return this.lat;
    }
  }
  class MapStub {
    setMinLevel() {}
    setMaxLevel() {}
    getLevel() {
      return 4;
    }
  }
  class Overlay {
    constructor(options) {
      placements.push(options.position);
    }
    setMap() {}
    setZIndex() {}
  }
  const original = {
    window: globalThis.window,
    document: globalThis.document,
    ResizeObserver: globalThis.ResizeObserver,
  };
  t.after(() => {
    for (const [k, v] of Object.entries(original))
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
  });
  globalThis.window = {
    kakao: {
      maps: {
        Map: MapStub,
        LatLng,
        CustomOverlay: Overlay,
        event: { addListener() {}, removeListener() {} },
      },
    },
  };
  globalThis.document = { createElement: () => new Element() };
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  const { mountKakaoMap } = await import("./map/kakaoMap.js");
  const container = new Element();
  container.clientWidth = 0;
  const map = await mountKakaoMap(container, {
    center: [126.9, 37.5],
    onSelect() {},
  });
  const rows = publicResidents(phase1);
  for (const p of rows) map.addPlace(p);
  map.addPlace(normalizeResidents([phase1[3]])[0]); // hidden remains invisible even when passed directly
  map.addPlace({ id: "invalid", coords: [null, 37] });
  map.setRoutes([
    null,
    [],
    [
      [null, 37],
      [126, 37],
    ],
  ]);
  map.setVisibility("warga", false);
  map.setVisibility("warga", true);
  map.selectSpot(rows[0]);
  map.selectSpot(null);
  assert.equal(placements.length, 2);
  assert.equal(placements[0].getLng(), rows[1].coords[0]);
  assert.equal(placements[1].getLng(), phase1[2].lng);
  map.destroy();
});

test("four cases pass the Three.js 3D route layer without requiring a building for every resident", async () => {
  const { createDiorama } = await import("./map/diorama.js");
  const rows = publicResidents(phase1),
    homes = groupHomes(rows);
  const d = createDiorama(
    [126.9, 37.5],
    [
      [126.89, 37.49],
      [126.92, 37.52],
    ],
  );
  const paths = homes.map((p) => residentRoute(p, () => null)).filter(Boolean);
  assert.equal(homes.length, 2);
  assert.equal(paths.length, 0);
  await d.rebuild([]);
  assert.doesNotThrow(() => d.setRoutes(paths));
  assert.ok(d.root);
  d.dispose();
});

test("consent accepts a valid timestamp with Seoul timezone", () => {
  const [p] = publicResidents([
    { ...phase1[2], consent_at: "2026-11-01T09:00:00+09:00" },
  ]);
  assert.equal(p.visibility, "tepat");
  assert.deepEqual(p.coords, [phase1[2].lng, phase1[2].lat]);
});
