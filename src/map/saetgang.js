import layout from "./saetgangLayout.json" with { type: "json" };

// 샛강 (Yeouido Saetgang): water and riverside green from VWorld river
// datasets (see layout.source). Tree placement is illustrative.
export const SAETGANG_SOURCE = layout.source;
export const SAETGANG_WATER = layout.water;
export const SAETGANG_PARK = {
  ...layout.park,
  properties: { ...layout.park.properties, treeSpacing: 19 },
};

export const SAETGANG_SPOT = {
  id: "saetgang-park",
  type: "park",
  amenity: "park",
  name: "Yeouido Saetgang Ecological Park",
  ko: "여의도샛강생태공원",
  coords: [126.9205, 37.5183],
  address: "서울 영등포구 여의도동",
  description: {
    id: "Sungai Saetgang dan taman ekologi di tepinya. Batas air dan bantaran dari data sungai resmi VWorld (하천망·하천구역); posisi pohon bersifat ilustratif.",
    ko: "샛강 물길과 둔치 생태공원. 물길·둔치 경계는 VWorld 공식 하천 데이터(하천망·하천구역) 기반이며, 나무 배치는 예시입니다.",
    en: "The Saetgang channel and its riverside ecological park. Water and bank outlines come from VWorld river datasets; tree placement is illustrative.",
  },
};

export function withSaetgang(parks) {
  const ids = new Set([SAETGANG_WATER.id, SAETGANG_PARK.id]);
  return [...parks.filter((f) => !ids.has(f.id)), SAETGANG_PARK, SAETGANG_WATER];
}
