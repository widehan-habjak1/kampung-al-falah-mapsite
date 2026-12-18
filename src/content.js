/**
 * Community content shown on the Agenda and Rekomendasi pages.
 * Copy comes from the Figma "Peta KAF v2" frames (ID / EN / KO). No resident
 * personal data lives here; attendance figures are the admins' public counts.
 */

const MOSQUE = { id: "Masjid Al-Falah", en: "Al-Falah Mosque", ko: "알팔라 모스크" };

/** Event categories reuse the map's category palette, as in the design. */
export const EVENT_CATEGORIES = {
  pengajian: { tone: "masjid", label: { id: "Pengajian", en: "Study circle", ko: "공부모임" } },
  olahraga: { tone: "rumah", label: { id: "Olahraga", en: "Sports", ko: "운동" } },
  sosial: { tone: "sekolah", label: { id: "Sosial", en: "Social", ko: "나눔" } },
  anak: { tone: "fasilitas", label: { id: "Anak & keluarga", en: "Kids & family", ko: "어린이 & 가족" } },
};

export const events = [
  {
    id: "jumat-berkah",
    date: "2026-12-18",
    category: "sosial",
    title: { id: "Sholat Jumat + Geumbab: Jum’at Berkah", en: "Friday prayer + Geumbab: Blessed Friday", ko: "금요 예배 + 금밥: 축복의 금요일" },
    time: { id: "Setiap Jumat 13:30 – 14:00", en: "Every Friday 13:30 – 14:00", ko: "매주 금요일 13:30 – 14:00" },
    start: "13:30",
    end: "14:00",
    place: MOSQUE,
    going: { id: "10 warga ikut + pengunjung luar", en: "10 going + outside visitors", ko: "10명 참여 + 외부 방문객" },
    mapTarget: "mosque",
  },
  {
    id: "futsal-pekanan",
    date: "2026-12-20",
    category: "olahraga",
    title: { id: "Futsal Pekanan", en: "Weekly Futsal", ko: "주간 풋살" },
    time: { id: "20 Desember (Ahad) 08:00 - 10:00", en: "December 20 (Sun) 08:00 - 10:00", ko: "12월 20일 (일) 08:00 - 10:00" },
    start: "08:00",
    end: "10:00",
    place: { id: "Yeongdeungpo Park", en: "Yeongdeungpo Park", ko: "영등포공원" },
    going: { id: "14 warga ikut", en: "14 going", ko: "14명 참여" },
  },
  {
    id: "kajian-ahad-pagi",
    date: "2026-12-27",
    category: "pengajian",
    title: { id: "Kajian Ahad Pagi", en: "Sunday Morning Study", ko: "일요 아침 공부모임" },
    time: { id: "Ba’da Shubuh 06:50 - 07:00", en: "After Fajr 06:50 - 07:00", ko: "새벽 예배 후 06:50 - 07:00" },
    start: "06:50",
    end: "07:00",
    place: MOSQUE,
    going: { id: "21 warga ikut", en: "21 going", ko: "21명 참여" },
    mapTarget: "mosque",
  },
  {
    id: "tpq-singil",
    date: "2026-12-26",
    category: "anak",
    title: { id: "TPQ Singil", en: "TPQ Singil (Qur’an class)", ko: "TPQ 신길 (꾸란 교실)" },
    time: { id: "10:00 – 11:30", en: "10:00 – 11:30", ko: "10:00 – 11:30" },
    start: "10:00",
    end: "11:30",
    place: MOSQUE,
    going: { id: "12 keluarga ikut", en: "12 families going", ko: "12가구 참여" },
    mapTarget: "mosque",
  },
  {
    id: "gathering",
    date: "2026-12-26",
    category: "pengajian",
    featured: true,
    title: { id: "Gathering Kampung Al Falah", en: "Kampung Al-Falah Gathering", ko: "캄풍 알팔라 모임" },
    description: {
      id: "Muhasabah bersama, makan siang, dan sesi kenalan warga baru. Bawa keluarganya ya!",
      en: "Reflection together, lunch, and a meet-the-newcomers session. Bring your family!",
      ko: "함께하는 성찰, 점심 식사, 새 주민 소개 시간. 가족과 함께 오세요!",
    },
    time: { id: "13:00 – 18:30", en: "13:00 – 18:30", ko: "13:00 – 18:30" },
    start: "13:00",
    end: "18:30",
    place: { id: "Masjid Al-Falah, lt. 2", en: "Al-Falah Mosque, 2F", ko: "알팔라 모스크 2층" },
    going: { id: "48 warga ikut", en: "48 going", ko: "48명 참여" },
    mapTarget: "mosque",
  },
];

export const PLACE_CATEGORIES = {
  kuliner: { tone: "fasilitas", icon: "place-utensils.svg", label: { id: "Kuliner", en: "Food", ko: "맛집" } },
  kafe: { tone: "masjid", icon: "place-coffee.svg", label: { id: "Kafe", en: "Café", ko: "카페" } },
  keluarga: { tone: "sekolah", icon: "place-heart.svg", label: { id: "Keluarga & anak", en: "Family & kids", ko: "가족 & 어린이" } },
  publik: { tone: "taman", icon: "place-book.svg", label: { id: "Ruang publik", en: "Public spaces", ko: "공공 공간" } },
};

export const places = [
  {
    id: "chaekmaru",
    category: "publik",
    name: "Singil Chaekmaru Culture Center",
    ko: "신길 책마루 문화센터",
    note: { id: "Perpustakaan", en: "Library", ko: "도서관" },
    description: {
      id: "Perpustakaan, kolam renang, dan ruang belajar baru — buka sejak 2025.",
      en: "A new library, swimming pool, and study space — open since 2025.",
      ko: "도서관, 수영장, 학습 공간을 갖춘 복합문화시설 — 2025년 개관.",
    },
    address: { id: "Singil-ro 131", en: "Singil-ro 131", ko: "신길로 131" },
  },
  {
    id: "book-fit",
    category: "kafe",
    name: "Book & Fit Cafe",
    ko: "북앤핏",
    note: { id: "Ramah anak", en: "Kid-friendly", ko: "아이 친화" },
    description: {
      id: "Kafe buku di lantai 1 Chaekmaru. Jus buah segar, tempatnya luas.",
      en: "Book café on the 1st floor of Chaekmaru. Fresh fruit juice, roomy space.",
      ko: "책마루 1층 북카페. 생과일 주스, 넓은 공간.",
    },
    address: { id: "Singil-ro 131, lt. 1", en: "Singil-ro 131, 1F", ko: "신길로 131, 1층" },
  },
  {
    id: "kids-cafe",
    category: "keluarga",
    name: "Seoul Kids Cafe Singil 4-dong",
    ko: "서울형 키즈카페 신길4동점",
    note: { id: "Murah", en: "Affordable", ko: "저렴함" },
    description: {
      id: "Taman bermain indoor publik. ₩3.000 per anak untuk 2 jam.",
      en: "Public indoor playground. ₩3,000 per child for 2 hours.",
      ko: "공공형 실내 놀이터. 아이 1명 2시간 3,000원.",
    },
    address: { id: "Singil-ro 40-gil 5, lt. 3", en: "Singil-ro 40-gil 5, 3F", ko: "신길로40길 5, 3층" },
  },
  {
    id: "deokcheon-garden",
    category: "publik",
    name: "Deokcheon-gil Village Garden",
    ko: "덕천길마을마당",
    note: { id: "Taman", en: "Park", ko: "공원" },
    description: {
      id: "Taman kecil dengan bangku & meja — enak buat santai sore.",
      en: "A small garden with benches & tables — perfect for a slow afternoon.",
      ko: "벤치와 테이블이 있는 작은 정원 — 오후 휴식에 딱.",
    },
    address: { id: "Singil 4-dong", en: "Singil 4-dong", ko: "신길4동" },
  },
  {
    id: "mangnae",
    category: "kuliner",
    name: "Mangnae Hoe Center",
    ko: "막내회센타",
    note: { id: "Seafood · cek bahan", en: "Seafood · check ingredients", ko: "해산물 · 재료 확인" },
    description: {
      id: "Course seafood segar dari Laut Timur, ramai saat makan malam.",
      en: "Fresh East Sea seafood courses; busy at dinner.",
      ko: "동해에서 공수한 싱싱한 해산물 코스, 저녁엔 붐벼요.",
    },
    address: { id: "Singil-dong", en: "Singil-dong", ko: "신길동" },
  },
  {
    id: "sinmyeonok",
    category: "kuliner",
    name: "Sinmyeonok Naengmyeon",
    ko: "함흥냉면 신면옥",
    note: { id: "Kaldu daging · cek halal", en: "Meat broth · check halal", ko: "고기 육수 · 할랄 확인" },
    description: {
      id: "Naengmyeon legendaris; favorit warga: hoe-naengmyeon pedas.",
      en: "A long-running naengmyeon spot; locals love the spicy hoe-naengmyeon.",
      ko: "오래된 냉면 노포, 매콤한 회냉면이 인기.",
    },
    address: { id: "Yeongdeungpo-ro 363-1", en: "Yeongdeungpo-ro 363-1", ko: "영등포로 363-1" },
  },
  {
    id: "chakhan-jangeo",
    category: "kuliner",
    name: "Chakhan Minmul Jangeo",
    ko: "착한 민물장어",
    note: { id: "Seafood", en: "Seafood", ko: "해산물" },
    description: {
      id: "Belut air tawar bakar dengan harga bersahabat.",
      en: "Grilled freshwater eel at friendly prices.",
      ko: "합리적인 가격의 민물장어구이.",
    },
    address: { id: "Singil-ro 114", en: "Singil-ro 114", ko: "신길로 114" },
  },
  {
    id: "culture-lounge",
    category: "publik",
    name: "Culture Lounge Young",
    ko: "문화라운지 영",
    note: { id: "Pemuda", en: "Youth", ko: "청년" },
    description: {
      id: "Ruang budaya pemuda: dapur bersama, showroom, ruang fokus.",
      en: "Youth culture space: shared kitchen, showroom, focus room.",
      ko: "청년 문화 공간: 공유주방, 쇼룸, 집중 공간.",
    },
    address: { id: "Sinpung-ro 28, lt. 2", en: "Sinpung-ro 28, 2F", ko: "신풍로 28, 2층" },
  },
];

/** Naver Map search URL for a place (Korean name is the most reliable query). */
export const naverSearchUrl = (place) =>
  `https://map.naver.com/p/search/${encodeURIComponent(place.ko)}`;

/** Build a single-event iCalendar file (KST times). */
export function eventIcs(event, lang) {
  const day = event.date.replaceAll("-", "");
  const time = (hhmm) => `${day}T${hhmm.replace(":", "")}00`;
  const esc = (s) => String(s).replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  const title = event.title[lang] ?? event.title.id;
  const place = event.place[lang] ?? event.place.id;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Kampung Al-Falah//Peta KAF//ID",
    "BEGIN:VEVENT",
    `UID:${event.id}-${day}@kampung-al-falah`,
    `DTSTART;TZID=Asia/Seoul:${time(event.start)}`,
    `DTEND;TZID=Asia/Seoul:${time(event.end)}`,
    `SUMMARY:${esc(title)}`,
    `LOCATION:${esc(place)}`,
    event.description ? `DESCRIPTION:${esc(event.description[lang] ?? event.description.id)}` : null,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .join("\r\n");
}
