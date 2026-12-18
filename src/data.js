import coverage from "./mapCoverage.json";
export const CENTER = [126.9147442, 37.5131264];
export const BOUNDS = coverage.bounds;
export const neighborhoodFacilities = [
  {
    id: "daesin-market",
    // Pin lies inside this registry outline; LoD4 model 53190001 matches it (IoU 0.91).
    surveyId: "11560-21877-507546",
    type: "facility",
    localizedName: true,
    name: "Pasar Daesin",
    ko: "대신시장",
    en: "Daesin Market",
    coords: [126.917586, 37.511071],
    address: "서울특별시 영등포구 도신로60길 7",
  },
  {
    id: "times-square",
    surveyId: "11560-18422-411497",
    type: "facility",
    localizedName: true,
    name: "Times Square",
    ko: "타임스퀘어",
    coords: [126.9042788, 37.5176343],
    address: "서울특별시 영등포구 영중로 15",
  },
  {
    id: "singil-station",
    surveyId: "11560-18456-506892",
    type: "facility",
    localizedName: true,
    name: "Stasiun Singil",
    ko: "신길역",
    en: "Singil Station",
    coords: [126.9172249, 37.5170318],
    address: "서울특별시 영등포구 영등포로 327",
    description: {
      id: "Stasiun transit Jalur 1 dan 5. Pin berada di sisi Jalur 1.",
      ko: "1·5호선 환승역입니다. 지도 표시는 1호선 쪽입니다.",
      en: "Transfer station for lines 1 and 5. The pin marks the Line 1 side.",
    },
  },
  {
    id: "daiso-daesin-market",
    type: "facility",
    localizedName: true,
    name: "Daiso Cabang Pasar Daesin",
    ko: "다이소 대신시장점",
    en: "Daiso Daesin Market Branch",
    coords: [126.9169545, 37.5124994],
    address: "서울특별시 영등포구 도신로 235 지하 1층",
  },
  {
    id: "kbri-seoul",
    type: "facility",
    amenity: "embassy",
    localizedName: true,
    name: "KBRI Seoul",
    ko: "주한 인도네시아 대사관",
    en: "Indonesian Embassy in Seoul",
    surveyId: "11560-7434-497384",
    coords: [126.931682, 37.518579],
    address: "서울특별시 영등포구 여의대방로 380",
    description: {
      id: "Kedutaan Besar Republik Indonesia di Seoul, Yeouido. Pin menandai gedung kantor. Untuk informasi layanan konsuler, hubungi 02-2224-9000.",
      ko: "여의도에 있는 주한 인도네시아 대사관입니다. 지도에는 대사관 청사가 표시됩니다. 영사 업무 문의는 02-2224-9000으로 전화해 주세요.",
      en: "Embassy of the Republic of Indonesia in Yeouido, Seoul. The pin marks the office building. For consular inquiries, call 02-2224-9000.",
    },
  },
];
export const mosque = {
  id: "masjid",
  type: "mosque",
  name: "Masjid Al-Falah",
  ko: "알팔라 마스지드",
  coords: CENTER,
  address: "서울특별시 영등포구 신길로60다길 21 · 1, 2층",
  description: {
    id: "Tempat beribadah, bertemu, dan pulang. Pusat kebersamaan warga Kampung Al-Falah di Seoul.",
    ko: "예배와 만남, 공동체의 중심. 서울의 Kampung Al-Falah 주민들을 이어주는 공간입니다.",
    en: "A place to pray, meet, and belong. The heart of the Al-Falah community in Seoul.",
  },
};
export const facilityTips = {
  school: {
    id: "Perhatikan zona sekolah dan kurangi kecepatan di jalan sekitar. Akses pengunjung perlu izin sekolah.",
    ko: "어린이보호구역에서 서행하세요. 학교 방문은 사전 허가가 필요합니다.",
    en: "Watch for school zones. Visitor entry requires school permission.",
  },
  police: {
    id: "Untuk keadaan darurat hubungi 112. Konfirmasi pintu masuk melalui Kakao Map.",
    ko: "긴급 신고는 112입니다. 출입구는 카카오맵에서 확인하세요.",
    en: "For emergencies call 112. Confirm the entrance using Kakao Map.",
  },
  hospital: {
    id: "Periksa jam operasional dan layanan sebelum berkunjung. Untuk darurat medis hubungi 119.",
    ko: "방문 전 진료 시간과 진료 과목을 확인하세요. 응급 상황은 119입니다.",
    en: "Check opening hours and departments before visiting. Medical emergencies: 119.",
  },
  default: {
    id: "Cari nama Korea di Naver Maps untuk jam buka dan pintu masuk terbaru. Detail layanan perlu dikonfirmasi.",
    ko: "네이버 지도에서 한국어 이름으로 최신 운영 시간과 출입구를 확인하세요.",
    en: "Search the Korean name in Naver Maps for current hours and entrances.",
  },
};
