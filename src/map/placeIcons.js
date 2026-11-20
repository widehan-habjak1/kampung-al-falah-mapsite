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
export function placeIcon(category) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[category] || paths.civic}</svg>`;
}
