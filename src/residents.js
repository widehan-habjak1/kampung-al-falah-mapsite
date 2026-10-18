// No resident records belong in this module. Records load locally or via user import.
export function validCoordinates(value) {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every(Number.isFinite) &&
    Math.abs(value[0]) <= 180 &&
    Math.abs(value[1]) <= 85
  );
}
export function buildingKey(address) {
  return address
    .normalize("NFKC")
    .replace(/\b\d+호/g, "")
    .replace(/서울특별시|서울시|서울|영등포구/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/[\s,]/g, "");
}
export function normalizeResidents(input) {
  const records = Array.isArray(input) ? input : input?.data_warga;
  if (!Array.isArray(records) || records.length > 500)
    throw Error("Expected data_warga or an array (maximum 500 records).");
  const used = new Set();
  return records.map((r, i) => {
    const id = String(r.id ?? `kaf-${r.no ?? i + 1}`),
      name = r.nama_keluarga ?? r.name,
      address = r.alamat_lokasi ?? r.address,
      members = r.jumlah_anggota ?? r.members;
    if (used.has(id)) throw Error(`Duplicate ID: ${id}`);
    used.add(id);
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof address !== "string" ||
      !address.trim() ||
      !Number.isInteger(members) ||
      members < 1
    )
      throw Error(`Invalid resident record #${i + 1}`);
    if (r.coords != null && !validCoordinates(r.coords))
      throw Error(`Invalid coordinates #${i + 1}`);
    const issue = /영등포구\s*신림동/.test(address)
      ? "address-conflict"
      : !/\d/.test(address)
        ? "address-needed"
        : null;
    return {
      id,
      no: r.no ?? i + 1,
      type: "resident",
      name,
      address,
      members,
      notes: r.alasan_pindah ?? r.notes ?? null,
      movedAt: r.waktu_pindah ?? r.movedAt ?? null,
      coords: r.coords || null,
      coordinateSource: r.coordinateSource || null,
      buildingId: buildingKey(address),
      issue,
      originalAddress: r.originalAddress || null,
      roadAddress: r.roadAddress || null,
      addressVerifiedByUser: Boolean(r.addressVerifiedByUser),
      block: r.block || null,
      buildingMeasurements: r.buildingMeasurements || null,
      surveyId: r.surveyId || null,
    };
  });
}
export function groupHomes(records) {
  const groups = new Map();
  for (const p of records.filter((p) => validCoordinates(p.coords))) {
    const key = p.buildingId;
    let group = groups.get(key);
    if (!group) {
      group = {
        ...p,
        id: `home-${p.id}`,
        type: "home",
        families: [],
        name: p.name,
      };
      groups.set(key, group);
    }
    group.families.push(p);
  }
  return [...groups.values()].map((g) => ({
    ...g,
    name:
      g.families.length === 1
        ? g.families[0].name
        : `${g.families.length} keluarga · ${g.families.map((p) => p.name).join(" / ")}`,
  }));
}
export function residentStats(records) {
  return {
    families: records.length,
    members: records.reduce((sum, r) => sum + r.members, 0),
    located: records.filter((r) => validCoordinates(r.coords)).length,
    issues: records.filter((r) => r.issue).length,
  };
}
