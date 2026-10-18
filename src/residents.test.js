import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeResidents, groupHomes, residentStats } from "./residents.js";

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

test("invalid imports are rejected without silently dropping households", () => {
  assert.throws(
    () => normalizeResidents([sample(1), sample(1)]),
    /Duplicate ID/,
  );
  assert.throws(
    () => normalizeResidents([sample(1, { coords: [999, 37] })]),
    /Invalid coordinates/,
  );
  assert.throws(
    () => normalizeResidents([sample(1, { jumlah_anggota: -1 })]),
    /Invalid resident/,
  );
});
