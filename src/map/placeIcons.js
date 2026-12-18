const paths = {
  home: '<path d="m3 11 9-8 9 8M6 10v11h5v-6h3v6h4V10"/>',
  mosque:
    '<path d="M5 20V12c0-4 7-4 7-9 0 5 7 5 7 9v8M3 20h18M12 2V1"/><path d="M9 20v-5h6v5"/>',
  school: '<path d="m2 9 10-5 10 5-10 5-10-5Zm4 3v6c4 3 8 3 12 0v-6M22 9v9"/>',
  civic:
    '<path d="M4 22V3h9v19M13 9h7v13M2 22h20M7 6h3M7 10h3M7 14h3M7 18h3M16 12h1M16 16h1M16 20h1"/>',
  park: '<path d="m12 2-7 9h4l-5 6h7v5h2v-5h7l-5-6h4L12 2Z"/>',
  facility:
    '<path d="M12 22s8-8 8-14a8 8 0 0 0-16 0c0 6 8 14 8 14Z"/><circle cx="12" cy="8" r="2"/>',
};
export function placeCategory(p) {
  if (p.type === "mosque") return "mosque";
  if (["home", "resident"].includes(p.type)) return "home";
  if (p.type === "park") return "park";
  if (
    /school|university|college/.test(p.amenity || "") ||
    /School|학교|SMP|SMAN/.test(p.name || "")
  )
    return "school";
  if (
    /townhall|community_centre/.test(p.amenity || "") ||
    /주민센터|Dong Community Service Center/.test(p.name || "")
  )
    return "civic";
  return "facility";
}
const RESIDENT_LABEL = {
  id: "Warga Al-Falah",
  ko: "알팔라 주민",
  en: "Al-Falah resident",
};
// Resident markers never show family names: the map is public.
export function placeDisplayName(place, lang) {
  if (["home", "resident"].includes(place.type)) {
    const base = RESIDENT_LABEL[lang] || RESIDENT_LABEL.id;
    const count = place.families?.length || 1;
    if (count <= 1) return base;
    if (lang === "ko") return `${base} ${count}가구`;
    if (lang === "en") return `${count} households · ${base}`;
    return `${count} keluarga · ${base}`;
  }
  if (lang === "ko") return place.ko || place.name;
  if (lang === "en") return place.en || place.name;
  return place.name;
}
const hoverCategories = {
  id: {
    home: "Rumah",
    apartment: "Apartemen",
    mosque: "Masjid",
    school: "Sekolah",
    facility: "Fasilitas umum",
    park: "Taman & alam",
    other: "Bangunan",
  },
  ko: {
    home: "주택",
    apartment: "아파트",
    mosque: "모스크",
    school: "학교",
    facility: "생활·공공시설",
    park: "공원·자연",
    other: "건물",
  },
  en: {
    home: "House",
    apartment: "Apartment",
    mosque: "Mosque",
    school: "School",
    facility: "Public facility",
    park: "Park & nature",
    other: "Building",
  },
};

export function placeHoverLabel(place, lang) {
  const labels = hoverCategories[lang] || hoverCategories.id;
  if (place.type === "home" || place.type === "resident")
    return placeDisplayName(place, lang) || labels.home;
  const category =
    place.type === "building"
      ? place.properties?.category
      : placeCategory(place);
  return labels[category === "civic" ? "facility" : category] || labels.other;
}

export function placeIcon(category, place) {
  const count = place?.families?.length || 0;
  const badge =
    place?.visibility === "area" && count > 1
      ? `<span class="area-household-count" aria-hidden="true">${count}</span>`
      : "";
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[category] || paths.civic}</svg>${badge}`;
}
