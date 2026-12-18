// Light-hearted lines for buildings that are not KAF spots. They are guesses
// in a playful voice, never facts about the building or who lives there.
const QUIPS = {
  station: {
    id: ["Apa jangan-jangan ini stasiun juga ya? 🚉", "Kayaknya dari sini enak buat naik kereta…"],
    ko: ["혹시 여기도 역일까요? 🚉", "여기서 기차 타기 좋아 보이네요…"],
    en: ["Could this be a station too? 🚉", "Looks like a handy spot to catch a train…"],
  },
  home: {
    id: ["Hmmm… sepertinya boleh nih pindah ke sini 🏠", "Kelihatannya rumah yang nyaman, siapa ya tetangganya?", "Tempat tinggal yang tenang, cocok buat istirahat habis kerja."],
    ko: ["음… 여기로 이사 와도 괜찮겠는데요? 🏠", "아늑한 집 같아요. 이웃은 누구일까요?", "퇴근 후 쉬기 좋은 조용한 동네 같아요."],
    en: ["Hmmm… might be a nice place to move into 🏠", "Looks cosy. Wonder who the neighbours are?", "A quiet place to rest after work."],
  },
  shop: {
    id: ["Sepertinya di sini ada warung atau toko, mampir dulu ah 🛍️", "Bisa jadi ini tempat jajan favorit warga sekitar…"],
    ko: ["여기 가게가 있을 것 같아요. 잠깐 들러볼까요? 🛍️", "동네 사람들 단골 가게일지도…"],
    en: ["Feels like there's a shop here, let's drop by 🛍️", "Could be the locals' favourite snack stop…"],
  },
  office: {
    id: ["Kayaknya ini gedung kantor, semangat yang lagi lembur! 💼", "Banyak orang sibuk kerja di sini sepertinya."],
    ko: ["사무실 건물 같아요. 야근하는 분들 힘내세요! 💼", "바쁘게 일하는 사람들이 많을 것 같아요."],
    en: ["Looks like offices. Hang in there, overtime crew! 💼", "Probably full of busy people at work."],
  },
  public: {
    id: ["Sepertinya ini fasilitas umum 🏛️", "Mungkin tempat ini sering dipakai warga sekitar."],
    ko: ["공공시설 같아요 🏛️", "동네 사람들이 자주 이용하는 곳일지도요."],
    en: ["Seems like a public facility 🏛️", "Maybe a place locals use a lot."],
  },
  school: {
    id: ["Jangan-jangan ini sekolah? Kedengarannya ramai suara anak-anak 📚", "Tempat belajar, semoga ilmunya berkah."],
    ko: ["혹시 학교일까요? 아이들 소리가 들리는 것 같아요 📚", "배움의 공간 같아요."],
    en: ["A school, maybe? Sounds like kids around 📚", "Looks like a place for learning."],
  },
  worship: {
    id: ["Sepertinya ini tempat ibadah, mari saling menghormati 🤝"],
    ko: ["예배 공간 같아요. 서로 존중해요 🤝"],
    en: ["Looks like a place of worship, let's be respectful 🤝"],
  },
  care: {
    id: ["Mungkin ini tempat layanan kesehatan atau perawatan. Semoga sehat selalu 💚"],
    ko: ["의료나 돌봄 시설 같아요. 늘 건강하세요 💚"],
    en: ["Maybe a clinic or care centre. Stay healthy 💚"],
  },
  hotel: {
    id: ["Kayaknya penginapan, cocok kalau keluarga dari Indonesia datang berkunjung 🧳"],
    ko: ["숙소 같아요. 가족이 방문하면 딱이겠네요 🧳"],
    en: ["Looks like lodging, handy when family visits 🧳"],
  },
  work: {
    id: ["Sepertinya ini bengkel atau gudang, ada yang lagi kerja keras di dalam 🔧"],
    ko: ["공장이나 창고 같아요. 안에서 열심히 일하고 있겠죠 🔧"],
    en: ["Probably a workshop or warehouse, someone's working hard inside 🔧"],
  },
  other: {
    id: ["Hmmm… gedung apa ya ini? Belum ada cerita warga KAF di sini 🤔", "Sepertinya cuma lewat saja, yuk lanjut jelajah!", "Bangunan misterius! Mungkin kamu tahu ini apa?"],
    ko: ["음… 무슨 건물일까요? 아직 KAF 이야기가 없어요 🤔", "그냥 지나가는 길 같아요. 계속 둘러봐요!", "미스터리한 건물! 혹시 아시나요?"],
    en: ["Hmmm… what building is this? No KAF story here yet 🤔", "Just passing by, let's keep exploring!", "A mystery building! Maybe you know what it is?"],
  },
};

const TAGS = {
  station: ["Stasiun?", "역?", "Station?"],
  home: ["Rumah", "주택", "Housing"],
  shop: ["Toko & warung", "가게", "Shops"],
  office: ["Kantor", "사무실", "Offices"],
  public: ["Fasilitas umum", "공공시설", "Public facility"],
  school: ["Sekolah", "학교", "School"],
  worship: ["Tempat ibadah", "종교시설", "Place of worship"],
  care: ["Kesehatan", "의료·돌봄", "Care"],
  hotel: ["Penginapan", "숙소", "Lodging"],
  work: ["Bengkel & gudang", "공장·창고", "Workshop"],
  other: ["Bangunan", "건물", "Building"],
};

export function buildingKind(p) {
  const info = p.properties || {};
  const use = info.mainUseName || "";
  const name = `${p.name || ""} ${p.ko || ""} ${info.name || ""}`;
  if (/역|station|stasiun|운수/i.test(name + use)) return "station";
  if (/주택|아파트|apartment/i.test(use + name)) return "home";
  if (/근린생활|판매|마트|시장|위락/.test(use)) return "shop";
  if (/업무|방송통신/.test(use)) return "office";
  if (/교육|학교|school|수련/i.test(use + name)) return "school";
  if (/종교/.test(use)) return "worship";
  if (/의료|노유자|장례/.test(use)) return "care";
  if (/숙박|관광/.test(use)) return "hotel";
  if (/공장|창고|자동차|위험물|분뇨/.test(use)) return "work";
  if (/문화|집회|운동|교정|공공/.test(use)) return "public";
  return "other";
}

function hash(text) {
  let h = 0;
  for (const ch of String(text)) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(h);
}

/** Stable per building, so switching language keeps the same joke. */
export function buildingQuip(p, lang) {
  const set = QUIPS[buildingKind(p)][lang] || QUIPS[buildingKind(p)].id;
  return set[hash(p.id ?? p.name ?? "") % set.length];
}

export function buildingTag(p, lang) {
  const [id, ko, en] = TAGS[buildingKind(p)];
  return lang === "ko" ? ko : lang === "en" ? en : id;
}
