// Raw resident records stay in ignored local-data or the user's own import.
// Never import a private JSON file into application source or public assets.
export function validCoordinates(value) {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every(Number.isFinite) &&
    Math.abs(value[0]) <= 180 &&
    Math.abs(value[1]) <= 85
  );
}
const text = (value) =>
  typeof value === "string" && value.trim() ? value.trim() : null;
export function buildingKey(address) {
  return (text(address) || "")
    .normalize("NFKC")
    .replace(/\b\d+호/g, "")
    .replace(/서울특별시|서울시|서울|영등포구/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/[\s,]/g, "");
}
const statuses = new Set(["placeholder", "sebagian", "lengkap"]);
const visibilities = new Set(["tersembunyi", "area", "tepat"]);
function date(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value))
    return null;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) &&
    new Date(value.slice(0, 10) + "T00:00:00Z").toISOString().slice(0, 10) ===
      value.slice(0, 10)
    ? value
    : null;
}
function warn(index, field) {
  // Log field names and row numbers only, never addresses/coordinates/names.
  console.warn(
    `[KAF residents] Row ${index + 1}: optional ${field} is invalid; ignored.`,
  );
}
export function normalizeResidents(input) {
  const records = Array.isArray(input) ? input : input?.data_warga;
  if (!Array.isArray(records)) throw Error("Expected data_warga or an array.");
  const used = new Set();
  return records.map((value, i) => {
    const r = value && typeof value === "object" ? value : {};
    // Reversible adapter for existing Notion records: no is their existing ID.
    const legacy =
      r.nama_keluarga != null || r.type === "resident" || r.type === "home";
    const id =
      text(typeof r.id === "number" ? String(r.id) : r.id) ||
      (legacy && (typeof r.no === "number" || text(r.no))
        ? `kaf-${r.no}`
        : null);
    const name = text(r.nama_tampil ?? r.nama_keluarga ?? r.name);
    const category = text(r.kategori) || (legacy ? "warga" : null);
    if (!id || !name || !category)
      throw Error(
        `Resident row ${i + 1}: id, nama_tampil and kategori are required.`,
      );
    if (used.has(id)) warn(i, "duplicate id");
    used.add(id);
    const addressValue = r.alamat ?? r.alamat_lokasi ?? r.address;
    const address = text(addressValue);
    if (addressValue != null && !address) warn(i, "alamat");
    const memberValue = r.jumlah_anggota ?? r.members;
    const members =
      Number.isInteger(memberValue) && memberValue > 0 ? memberValue : null;
    if (memberValue != null && members == null) warn(i, "jumlah_anggota");
    const coordsValue =
      r.lat != null || r.lng != null ? [r.lng, r.lat] : r.coords;
    const coords = validCoordinates(coordsValue) ? [...coordsValue] : null;
    if (coordsValue != null && !coords) warn(i, "coordinates");
    const consent = date(r.consent_at),
      verified = date(r.verified_at);
    if (r.consent_at && !consent) warn(i, "consent_at");
    if (r.verified_at && !verified) warn(i, "verified_at");
    const status = statuses.has(r.status_data) ? r.status_data : "placeholder";
    const visibility = visibilities.has(r.visibility) ? r.visibility : "area";
    if (r.status_data != null && !statuses.has(r.status_data))
      warn(i, "status_data");
    if (r.visibility != null && !visibilities.has(r.visibility))
      warn(i, "visibility");
    return {
      id,
      nama_tampil: name,
      kategori: category,
      status_data: status,
      visibility,
      consent_at: consent,
      sumber: text(r.sumber),
      verified_at: verified,
      lat: coords?.[1] ?? null,
      lng: coords?.[0] ?? null,
      alamat: address,
      jumlah_anggota: members,
      kontak: text(r.kontak),
      no: r.no ?? i + 1,
      type: "resident",
      name,
      address,
      members,
      notes: text(r.alasan_pindah ?? r.notes),
      movedAt: text(r.waktu_pindah ?? r.movedAt),
      coords,
      coordinateSource: r.coordinateSource || null,
      buildingId: buildingKey(address) || `resident-${id}`,
      issue:
        address && /영등포구\s*신림동/.test(address)
          ? "address-conflict"
          : address && !/\d/.test(address)
            ? "address-needed"
            : null,
      originalAddress: text(r.originalAddress),
      roadAddress: text(r.roadAddress),
      addressVerifiedByUser: Boolean(r.addressVerifiedByUser),
      block: text(r.block),
      buildingMeasurements:
        r.buildingMeasurements && typeof r.buildingMeasurements === "object"
          ? r.buildingMeasurements
          : null,
      surveyId: text(r.surveyId),
      // Optional area key for homes without a street address (singil, yeong, yeouido).
      kawasan: ["singil", "yeong", "yeouido"].includes(r.kawasan)
        ? r.kawasan
        : null,
    };
  });
}
export function canShowExactResident(p) {
  return p?.visibility === "tepat" && Boolean(date(p.consent_at));
}
// A fixed ~440 x 550 m cell in Seoul. The client never receives its input point.
export function areaCoordinates(coords) {
  if (!validCoordinates(coords)) return null;
  return coords.map((v) =>
    Number(((Math.floor(v / 0.005) + 0.5) * 0.005).toFixed(4)),
  );
}
/** Whitelist BEFORE HTTP serialization, and after imports or manual overrides.
 * Defaults never imply consent. Unknown fields are never copied to the client.
 */
/** Spread the anonymous pins of one area cell in rings around its centre, so
 * each household gets its own pin. Offsets depend only on the order within
 * the cell, never on real positions, and stay inside the cell. */
export function spreadAreaPins(rows) {
  const cells = new Map();
  for (const row of rows) {
    if (row.visibility !== "area" || !row.coords) continue;
    const key = row.coords.join(",");
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(row);
  }
  for (const [key, list] of cells) {
    if (list.length < 2) continue;
    const [lng, lat] = key.split(",").map(Number);
    let ring = 0,
      placed = 0;
    while (placed < list.length) {
      ring++;
      const slots = Math.min(6 * ring, list.length - placed);
      const radius = 75 * ring;
      for (let i = 0; i < slots; i++, placed++) {
        const angle = (2 * Math.PI * i) / slots + ring * 0.5;
        const coords = [
          Number((lng + (radius * Math.cos(angle)) / (111320 * Math.cos((lat * Math.PI) / 180))).toFixed(6)),
          Number((lat + (radius * Math.sin(angle)) / 111320).toFixed(6)),
        ];
        Object.assign(list[placed], {
          coords,
          lng: coords[0],
          lat: coords[1],
          buildingId: `area-cell:${key}:${placed}`,
        });
      }
    }
  }
  return rows;
}
export function publicResidents(input) {
  return spreadAreaPins(publicAreaRows(input));
}
function publicAreaRows(input) {
  const seen = new Set();
  return normalizeResidents(input).flatMap((p) => {
    if (p.visibility === "tersembunyi" || seen.has(p.id)) return [];
    seen.add(p.id);
    if (canShowExactResident(p)) return [p];
    const coords = areaCoordinates(p.coords);
    const number = seen.size;
    const name = `Warga KAF ${number}`;
    return [
      {
        id: p.id,
        nama_tampil: name,
        kategori: p.kategori,
        status_data: p.status_data,
        visibility: "area",
        consent_at: null,
        sumber: null,
        verified_at: p.verified_at,
        lat: coords?.[1] ?? null,
        lng: coords?.[0] ?? null,
        alamat: null,
        jumlah_anggota: null,
        kontak: null,
        no: number,
        type: "resident",
        name,
        address: null,
        members: null,
        notes: null,
        movedAt: null,
        coords,
        coordinateSource: coords ? { kind: "area", precision: "area" } : null,
        buildingId: coords ? `area-cell:${coords.join(",")}` : `area-${p.id}`,
        issue: null,
        originalAddress: null,
        roadAddress: null,
        addressVerifiedByUser: false,
        block: null,
        buildingMeasurements: null,
        surveyId: null,
        // Dong-level only (coarser than the area cell), for per-area counts.
        kawasan: residentKawasan(p),
      },
    ];
  });
}
export function visibleMapSpot(p) {
  return Boolean(
    p && p.visibility !== "tersembunyi" && validCoordinates(p.coords),
  );
}
export function groupHomes(records) {
  const groups = new Map();
  for (const p of records.filter(visibleMapSpot)) {
    const key = p.buildingId || `resident-${p.id}`;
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
        : g.visibility === "area"
          ? `${g.families.length} keluarga di area ini`
          : `${g.families.length} keluarga · ${g.families.map((p) => p.name).join(" / ")}`,
  }));
}
export function residentStats(records) {
  const visible = records.filter((p) => p.visibility !== "tersembunyi");
  return {
    families: visible.length,
    members: visible.reduce(
      (sum, r) =>
        sum + (Number.isInteger(r.members) && r.members > 0 ? r.members : 0),
      0,
    ),
    located: visible.filter(visibleMapSpot).length,
    issues: visible.filter((r) => r.issue).length,
  };
}
export function residentSearchText(p) {
  return [p?.name, p?.ko, p?.address]
    .filter((v) => typeof v === "string")
    .join(" ")
    .toLowerCase();
}
/** An unavailable/disconnected route must not abort the rest of the map. */
export function residentRoute(p, router) {
  if (!visibleMapSpot(p) || typeof router !== "function") return null;
  try {
    const path = router(p.coords);
    return Array.isArray(path) &&
      path.length > 1 &&
      path.every(validCoordinates)
      ? path
      : null;
  } catch {
    console.warn("[KAF residents] Route unavailable; skipped.");
    return null;
  }
}

/** Round each corner of a [lng, lat] path with a short quadratic curve.
 * The route keeps its start and end points and stays within `radiusM` of
 * every original corner, so it still follows the same streets. */
export function smoothPath(path, radiusM = 14, steps = 6) {
  if (!Array.isArray(path) || path.length < 3) return path;
  const lat0 = (path[0][1] * Math.PI) / 180;
  const kx = 111320 * Math.cos(lat0),
    ky = 110540;
  const len = (a, b) => Math.hypot((b[0] - a[0]) * kx, (b[1] - a[1]) * ky);
  const toward = (from, to, metres) => {
    const t = Math.min(1, metres / (len(from, to) || 1));
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  };
  const out = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const prev = path[i - 1],
      corner = path[i],
      next = path[i + 1];
    // Never cut more than 45% of either leg, so short zig-zags stay intact.
    const r = Math.min(radiusM, len(prev, corner) * 0.45, len(corner, next) * 0.45);
    if (r < 0.5) {
      out.push(corner);
      continue;
    }
    const a = toward(corner, prev, r),
      b = toward(corner, next, r);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps,
        u = 1 - t;
      out.push([
        u * u * a[0] + 2 * u * t * corner[0] + t * t * b[0],
        u * u * a[1] + 2 * u * t * corner[1] + t * t * b[1],
      ]);
    }
  }
  out.push(path[path.length - 1]);
  return out;
}

/** Dong key from an explicit kawasan or the address; null when unknown. */
export function residentKawasan(p) {
  if (p?.kawasan) return p.kawasan;
  const address = p?.address || "";
  if (/신길/.test(address)) return "singil";
  if (/여의도/.test(address)) return "yeouido";
  if (/영등포(본)?동/.test(address)) return "yeong";
  return null;
}
