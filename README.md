# Kampung Al-Falah Mapsite

> **Cakupan aktif — 1 November 2026:** seluruh batas administrasi resmi Yeongdeungpo-gu (`LT_C_ADSIGG_INFO`, kode `11560`), luas 24,5295 km². Bukan lagi kotak studi Singil–Yeongdeungpobon. Bangunan di luar distrik dikeluarkan; Fahmi di Sillim tetap berupa pin dan rute biru saja. Bagian statistik/cakupan sebelumnya adalah riwayat.
> **Kebijakan aktif — 24 Oktober 2026, pelengkapan tampilan:** tinggi register positif diutamakan, lalu tinggi model native VWorld yang cocok geometri. Jika keduanya kosong, volume memakai estimasi jumlah lantai × 3,1 m (hunian/lainnya) atau 3,5 m (fasilitas/sekolah/masjid). Tanpa lantai, tinggi ilustratif menurut kategori: hunian/lainnya 6,2 m, apartemen 31 m, sekolah/fasilitas 10,5 m, masjid 7 m. Estimasi hanya `renderHeightM`, diberi label, tidak menimpa `heightM`/`modelHeightM` maupun poligon. Struktur <30 m² tetap disaring sesuai permintaan sebelumnya. Bagian berikut memuat riwayat kebijakan lama.

React + Vite로 실행하는 Kampung Al-Falah 3D 동네 지도입니다. Three.js와 MapLibre를 사용하며 GPT Sites, ChatGPT 로그인, 외부 3D 모델 파일 없이 실행합니다.

## 실행

Node.js 22 이상을 권장합니다.

```sh
npm install
npm run dev -- --port 5419
```

브라우저에서 http://127.0.0.1:5419 를 엽니다.

```sh
npm test
npm run build
npm run preview
```

`dist/`를 일반 정적 웹 호스팅에 배포할 수 있습니다. 지도 타일과 날씨를 가져오려면 인터넷과 WebGL 지원이 필요합니다. Google Maps 전환은 아직 적용하지 않았습니다.

## 구조

| 파일                         | 역할                                                              |
| ---------------------------- | ----------------------------------------------------------------- |
| `src/main.jsx`               | React 진입점과 StrictMode                                         |
| `src/App.jsx`                | 앱 구성, 지도 엔진 생성·해제 수명주기                             |
| `src/components/`            | 사이드바, 헤더, 지도 화면, 상세창, 대화상자                       |
| `src/map/mountKampungMap.js` | MapLibre·Three.js 어댑터, 마스지드·주택·수목·내부 모델, 지도 조작 |
| `src/data.js`                | 중심 좌표, 범위, 시설 안내                                        |
| `src/residents.js`           | Notion 데이터 정규화, 동일 건물 가구 묶기, 통계                   |
| `src/style.css`              | 로고 기반 청록·녹색·금색 테마와 반응형 화면                       |
| `public/data/map.json`       | 공개 건물 윤곽, 공원, 주요 시설 데이터                            |
| `vite.config.js`             | React 플러그인과 개발 전용 로컬 주민 데이터 로더                  |

React가 화면 구조와 지도 엔진의 수명주기를 관리합니다. 지도 엔진은 WebGL 렌더러와 지도의 동적인 표시 영역을 담당합니다. 컴포넌트가 해제되면 요청·타이머·이벤트·애니메이션·WebGL 자원을 정리합니다.

## 주민 명단

실제 주민 이름·상세 주소는 저장소와 빌드 파일에 포함하지 않습니다. `local-data/`는 Git 제외 대상입니다.

이 컴퓨터에 기존 `local-data/kaf-residents.json`이 있으면 개발 서버에서 자동으로 읽습니다. 새로 클론한 저장소에서는 파일을 직접 추가하거나 지도 상단 `Warga KAF`의 JSON 가져오기를 사용하세요.

지원하는 Notion 형식:

```json
{
  "data_warga": [
    {
      "no": 1,
      "nama_keluarga": "Sample family",
      "alamat_lokasi": "검증된 건물 주소",
      "jumlah_anggota": 2,
      "alasan_pindah": null,
      "waktu_pindah": null,
      "coords": [126.914, 37.512]
    }
  ]
}
```

- `coords`는 선택 사항이며 [경도, 위도] 순서입니다. 좌표가 없는 가구는 목록에 유지하지만 지도 위치를 지어내지 않습니다.
- 같은 건물에 있는 가구는 하나의 핀에서 각각 선택합니다.
- 가구원 수·이주 사유·이주 시기를 표시하며 원본의 미기재 값도 유지합니다.
- 가져온 명단과 수동으로 확정한 위치는 해당 브라우저 localStorage에만 저장됩니다. 서버 업로드는 없습니다. 개발 서버는 새로고침 시 `local-data/kaf-residents.json`이 있으면 파일을 우선 읽습니다. 가져오기는 현재 세션에 적용되며, 지속 편집은 로컬 JSON 파일에서 합니다.
- 개발 전용 `/__local/kaf-residents`는 프로덕션 빌드에 없습니다. 배포된 앱에서 JSON을 가져와도 브라우저 안에서만 읽습니다.
- 실제 자료를 `public/`나 소스 파일에 넣거나 Git에 커밋하지 마세요.

## 지도 정확도

신길 1~4동과 영등포본동 주변을 포함한 사각형 범위를 사용하며 공식 행정 경계는 아닙니다. 도로·기본 지도·건물은 VWorld 공식 자료를 사용합니다. 높이 미기재는 층수 × 3.1 m로 추정하며, 높이와 층수 모두 미기재인 건물 및 30m² 미만 구조물은 검토 전까지 숨깁니다(주민 주택·별도 모형 예외). 입면·지붕·실내는 실측되지 않았으며, 마스지드 설명용 모형과 내부 데모는 실제 도면이 아닙니다. 연결선은 VWorld LT_L_SPRD 도로망을 따라 계산한 참고 경로이며 실제 도보 안내가 아닙니다.

계절과 시간은 서울 기준입니다. Open-Meteo 모델 기반 현재 날씨를 15분마다 갱신하고 연결 실패 시 미연결 상태를 표시합니다. 시설 운영 정보는 네이버 지도 링크에서 확인해야 합니다.

데이터 출처: 국토교통부 브이월드 GIS건물통합정보 (CC BY, 2026-10-09), VWorld LT_L_SPRD 도로 및 WMTS, Open-Meteo (CC BY 4.0). 마스지드 주소·좌표: https://halal-korea.com/place/345/

## 실측 근거 기반 모델

이제 KAF 주택과 마스지드의 임의 크기 모델은 기본적으로 꺼져 있습니다. `설명용 모형 보기 (실측 아님)` 체크박스로 기존 데모만 따로 볼 수 있습니다. 기본 건물은 브이월드 공식 GIS 외곽·대장 높이로 전환했습니다.

`src/map/surveyModels.js`는 공식 높이 자료를 정규화하며 원본 높이를 수정하지 않습니다. `src/map/buildingStyle.js`는 표시용 높이와 용도 색상을 따로 계산합니다. 공식 외곽 19,701개 모두 3D로 표시하며, 6,938개는 대장 높이이고 나머지는 지상층수 × 3.1 m 또는 층수도 없는 경우 6 m 추정값입니다. 마스지드 5 m와 Rizal 10 m는 사용자 가정값을 우선합니다. 개별 상세 정보에서 추정 여부를 확인할 수 있습니다.

주거 건물과 KAF 주택은 초록, 생활·공공시설은 주황, 교육연구시설은 보라, 마스지드는 청록입니다. 미분류 용도는 중립색입니다. 용도는 VWorld A8/A9를 사용하고, 포함 관계가 확인된 시설 및 KAF 주택을 우선합니다. 모든 초록 건물이 KAF 주택은 아닙니다. `scripts/enrich-vworld.py`로 원본 DBF의 용도·층수 열을 다시 반영할 수 있습니다.

마스지드 내부는 사용자 도면을 참고한 2개 층 모델이며 총 높이 5 m는 가정입니다. 필요한 자료와 입력 형식은 [건물 치수 근거 안내](docs/BUILDING-MEASUREMENTS.md)를 참고하세요.

## 카카오 지도 연결

`.env.example`을 `.env.local`로 복사해 `VITE_KAKAO_JAVASCRIPT_KEY`에 카카오 JavaScript 키를 넣고 개발 서버를 재시작합니다. 키는 Git에 커밋하지 않습니다. 브라우저 SDK용 키는 브라우저 요청과 Vite 빌드에 포함되므로 카카오 Developers에서 정확한 허용 도메인을 제한해야 합니다. 현재 미리보기 주소는 `http://127.0.0.1:5422`입니다. localhost를 사용할 경우 `http://localhost:5422`도 별도로 등록합니다. 배포 시 실제 HTTPS 도메인도 추가합니다.

카카오 공식 Web SDK는 2D 지도 모드에 사용합니다. VWorld 키가 없고 SDK 연결에 성공하면 기본 화면이 Kakao 2D로 바뀝니다. 기존 외곽·높이·사진 기반 모델의 기울기와 회전은 별도의 Kampung 3D(MapLibre + Three.js) 모드로 유지합니다. `src/map/kakaoMap.js`가 SDK 로딩과 오버레이를, `src/map/mountKampungMap.js`가 전환·주민 선택·지역 이동을 연결합니다. 카카오 타일을 추출해 3D 배경으로 재사용하지 않습니다. 주민 이름이나 주소를 카카오 검색·지오코딩 API로 전송하지 않고 로컬 DOM 오버레이로 표시합니다.

SDK 실패 시 키를 출력하지 않고 설정 확인 메시지와 재시도 버튼을 표시하며 기존 3D를 사용할 수 있습니다. 2026-10-18 사용자가 SDK 도메인을 등록한 뒤 실제 카카오 지도 타일·드래그·확대축소·지역 이동·주민 클릭·표시 필터·3D 왕복 전환을 브라우저에서 확인했습니다. VWorld 키가 있으면 기본 화면은 VWorld 3D이며, Kakao 2D와 기존 3D GIS는 모드 전환 버튼에서 사용할 수 있습니다.

### Jalur rumah–masjid

Jalur bercahaya (biru pada 3D GIS, hijau pada VWorld native) dihitung lokal oleh `src/map/roadRoutes.js` dari `public/data/korean-roads.geojson` (VWorld LT_L_SPRD, diunduh 24 Oktober 2026). Jalur mengikuti garis tengah jalan publik yang tersambung, dari titik jalan terdekat masjid ke titik jalan terdekat rumah; bukan rute pintu-ke-pintu atau navigasi terverifikasi. Lokasi yang jauh dari jaringan atau tidak tersambung tidak mendapat garis lurus pengganti. Nama dan koordinat warga tidak dikirim ke layanan routing. Lapisan garis dasar diatur di `src/map/mountKampungMap.js`; lima lapisan biru pada miniatur berada di `src/map/diorama.js` (`setRoutes`). Material jalur GIS tidak terpengaruh cahaya/bayangan dan tetap terhalang gedung, serta mengikuti filter Rumah warga.

### Spot terpilih

`src/map/spotSelection.js` menyamakan identitas kartu rumah bersama dan spot fasilitas, serta memutar ulang sparkle setiap kali dipilih. Spot terpilih mendapat prioritas pada deteksi tabrakan label, tetap memakai nama di zoom jauh, dan ditandai emas di mode 3D maupun Kakao. Highlight bertahan sampai memilih spot lain atau menutup kartu dengan X; filter kategori tetap dihormati. Tombol X juga menghapus sparkle aktif dan menghentikan fokus/orbit kamera. Outline kategori normal tetap mengikuti filter peta. Animasi sparkle dinonaktifkan jika pengguna memilih reduced motion.

### VWorld native 3D API

VWorld WebGL 3.0 sekarang menjadi **Peta 3D** utama jika `VITE_VWORLD_API_KEY` tersedia. Tidak ada modal terpisah. `src/map/vworldMap.js` menghubungkan controller KAF dengan frame SDK; `src/map/vworldFrameRuntime.js` menjalankan viewer, kamera, label DOM, sparkle, outline, dan jalur di frame. Detail warga tetap dirender React/controller induk. Pesan divalidasi berdasarkan origin dan source; nama/koordinat warga dipakai lokal dan tidak dikirim ke endpoint pencarian/routing.

Bangunan native mempertahankan seluruh tekstur asli. Lapisan isi warna/klasifikasi sudah dihapus sesuai revisi pengguna. Spot yang cocok dengan denah GIS mendapat outline saja, memakai warna kategori pada garis dan emas saat dipilih. Tidak semua 19.701 bangunan diberi outline: data tersebut menjadi referensi untuk menemukan bangunan spot. Tombol **Outline aktif / Outline nonaktif** hanya mengubah garis; spot dan kartu tetap tersedia. Tanpa denah yang cocok, aplikasi tidak menggambar outline di bangunan tetangga secara sembarang.

Outline memakai geometri GIS dan tinggi acuan resmi/perkiraan; bukan pengukuran mesh VWorld. Kartu warga menandainya sebagai "Acuan outline" pada mode native. Model foto/denah khusus masjid dan seluruh volume fallback tetap tersedia lewat **3D GIS**; **Lihat Masjid** tetap membuka model internal dari denah pengguna. Kelengkapan native VWorld tidak disamakan dengan 19.701 denah acuan; LOD/cakupannya ditentukan layanan VWorld. Mode 2D tetap Kakao.

Simpan `VITE_VWORLD_API_KEY=...` di `.env.local`, daftarkan origin aplikasi di VWorld, lalu restart Vite. Key browser termasuk dalam request SDK dan build, tidak dicetak di log aplikasi. Pada 22 Oktober 2026 koneksi native, klik spot/kartu, sparkle, kamera, zoom, dan pilihan outline diperiksa di browser lokal.

Referensi resmi: https://cesium.com/learn/cesiumjs/ref-doc/ClassificationPrimitive.html dan https://github.com/V-world/V-world_API_sample .

API 건축HUB 건축물대장정보 sudah diperiksa: https://www.data.go.kr/data/15134735/openapi.do (`getBrTitleInfo`, layanan BldRgstHubService). Akses langsung membutuhkan serviceKey tersendiri (`MOLIT_SERVICE_KEY`, server saja), belum dikonfigurasi. Metadata bangunan saat ini berasal dari unduhan resmi VWorld, bukan respons live 건축HUB.

Apartemen yang teridentifikasi lewat nama 아파트 / apartment atau tag `building=apartments` memakai biru muda `#67bed9`, termasuk apartemen dengan spot warga. Kode 공동주택 saja tidak cukup untuk membedakannya dari vila/asrama; bangunan tersebut tetap hijau sampai jenisnya terkonfirmasi.


### Fokus kamera saat memilih spot

Setiap pilihan spot melalui marker, pencarian, atau daftar warga memakai satu jalur seleksi. Pada VWorld, `src/map/vworldFrameRuntime.js` mendekat selama 1,4 detik ke pusat spot dan tinggi tengah bangunan, lalu mengorbit 45° selama 6 detik. Jarak menyesuaikan ukuran denah dan tinggi acuan. Klik ulang spot yang sama hanya mengulang sparkle tanpa memulai ulang kamera; klik spot lain melanjutkan fokus dari posisi kamera saat ini. Drag, scroll, zoom, reset arah, perpindahan kawasan, atau perpindahan mode membatalkan orbit dan mengembalikan kontrol kamera. Preferensi reduced motion meniadakan orbit. Mode GIS mendapat fokus dengan perubahan arah halus; Kakao 2D memusatkan lokasi tanpa rotasi 3D.

Penyegaran bahasa/data (`sparkle: false`) tidak menggerakkan kamera. Drag dan scroll manual menghentikan orbit agar kontrol langsung kembali ke pengguna.

`src/map/spotMotion.js` mengatur transisi kartu yang dapat dibatalkan dan menyimpan tampilan sebelum sesi pemilihan. Kartu masuk dengan fade/geser 420 ms dan berganti spot selama 240 ms. Tombol X atau Esc menutup kartu selama 240 ms, menghapus highlight/sparkle, lalu kamera kembali halus selama 1,1 detik ke tampilan sebelum memilih spot pertama, termasuk setelah berpindah antarspot. Perpindahan kawasan/mode menutup kartu tanpa kembali ke kamera lama. VWorld menyimpan posisi dan orientasi native; Kakao memakai `jump` dengan animasi pusat/zoom serentak. Preferensi reduced motion meniadakan transisi seleksi. Tes di `src/map/spotMotion.test.js` mencakup penyimpanan kamera, pergantian cepat, klik ulang, dan reduced motion.

### Diorama pada mode 3D GIS

`src/map/diorama.js` membangun tampilan miniatur dari denah dan `renderHeightM` yang sama: dinding krem dengan bevel kecil, atap pastel per kategori, jendela ilustratif pada seluruh bangunan GIS, jalan dari jaringan OSM, pohon membulat di poligon taman, di atas peta dasar yang berlanjut di luar cakupan bangunan GIS. Bevel, jendela, vegetasi dan bayangan adalah gaya presentasi; bukan data elevasi/fasad atau inventaris pohon hasil survei. Seluruh volume sumber tetap tersedia, termasuk bangunan dengan tinggi perkiraan yang sudah ditandai di detail. Model khusus masjid dan Rizal tetap dipisahkan.

Mesh kota digabung per material dan pohon/jendela memakai instancing; jendela dibagi dalam kelompok spasial 200 m agar kelompok di luar kamera bisa dilewati. Pembuatan miniatur dilakukan saat GIS dibuka, bertahap agar UI tidak diblokir dalam satu proses panjang. Perubahan data mengganti mesh sebelumnya secara aman. Tidak ada file model 3D eksternal. Saat tidak hujan, renderer tidak meminta frame terus-menerus setelah tampilan diam.

Buka `http://127.0.0.1:5422/?view=gis` untuk langsung masuk ke tampilan miniatur. **Seluruh Kampung** menampilkan kawasan pada hamparan peta luas, tanpa alas diorama; klik spot atau scroll untuk melihat detail. Mode VWorld mempertahankan tekstur native dan outline.

### Pembaruan atribut VWorld

Pada 23 Oktober 2026, data GIS dilengkapi dari API VWorld: total **20.283 bangunan**, termasuk **582 bentuk tambahan**. Kartu bangunan memuat luas bangunan, total luas lantai, luas lahan, lantai dan struktur jika tercantum pada sumber. Pencarian juga mencakup nama dan blok bangunan GIS, misalnya `영등포아트자이아파트 101동`. Tinggi resmi yang kosong tetap ditampilkan sebagai estimasi, bukan hasil survei. Pipeline, sumber, kolom dan batas pencocokan dijelaskan di `docs/BUILDING-MEASUREMENTS.md`; statistik snapshot ada di `public/data/building-enrichment.json`.

Cakupan 3D GIS diperluas hingga **seluruh Yeouido**: kini **33.704 bangunan**. Gunakan tombol **Yeouido / 여의도** untuk berpindah kamera. Konfigurasi batas cakupan: `src/mapCoverage.json`. Statistik terkini di `public/data/building-enrichment.json` menggantikan angka snapshot sebelumnya.

### Model khusus Stasiun Yeongdeungpo

`src/map/stationModel.js` mengganti volume datar denah `11560-18550-507350` (영등포 민자역사) di GIS. Denah dan orientasi mengikuti posisi GIS; kanopi lengkung, sayap fasad kaca, taman atap, peron/rel, kereta ilustratif, footbridge dan eskalator disusun dari geometri Three.js. Detail arsitektur serta tinggi sayap atas adalah interpretasi referensi gambar pengguna, bukan ukuran survei atau model VWorld yang diimpor. Nilai sumber `heightM`/lantai tidak diubah, dan kartu menjelaskan perbedaannya. Grup `station-concourse`, `station-platforms`, `station-barrel-canopy`, `station-footbridge`, `station-escalators`, dan `station-train` dapat diedit terpisah. Cari `Stasiun Yeongdeungpo` atau `영등포역` untuk menuju model ini. Model VWorld native tetap memakai aset aslinya.

### Detail Taman Yeongdeungpo

`src/map/parkModel.js` menambah plaza radial, jalur, kolam/paviliun, lapangan olahraga, area bermain, bangku dan lampu pada poligon taman OSM `1524`. Tata ruang menginterpretasikan screenshot VWorld pengguna; bukan hasil survei fasilitas. Rumput dan gaya/palet pohon membulat tetap memakai implementasi sebelumnya. Penempatan pohon menghindari fasilitas dan jalur baru, serta menyisakan area rumput terbuka. Grup detail taman dipisahkan per fungsi; filter **Taman & alam** mengendalikan keseluruhannya. Cari `Yeongdeungpo Park` atau `영등포공원` untuk menuju taman.

Posisi fasilitas Taman Yeongdeungpo kini memakai `src/map/parkLayout.json`, disejajarkan dengan screenshot peta pengguna 23 Oktober 2026 pukul 09:29. Empat sudut GIS 영등포문화원 dan sudut tenggara taman menjadi acuan transformasi affine. Plaza, paviliun area bermain, air mancur sisi timur, badminton/area olahraga utara, dan futsal selatan disimpan sebagai koordinat WGS84; orientasi lapangan juga dipisahkan. Paviliun tidak lagi digabung pada lokasi air mancur. Bentuk pohon dan palet dipertahankan. Posisi merupakan interpretasi gambar terdaftar ke GIS, bukan survei lapangan; residual kontrol bukan akurasi posisi lapangan. Reproduksi: `python scripts/align-park-reference.py` (numpy). File gambar pengguna tidak disalin ke proyek.

### Fasad Masjid Al-Falah pada 3D GIS

`src/map/mosqueExterior.js` mempertahankan keenam sudut poligon GIS masjid, termasuk sayap layanan yang mundur sekitar 1 m dari fasad utama. Fasad menghadap jalur di barat daya: jendela dua lantai, kusen/tirai/teralis, pintu, papan nama IKMI dan CISS, kanopi kecil, lis atap serta parapet. Sisi belakang dan samping juga mendapat jendela saat kamera berputar. `src/map/assumedModels.js` membuat tekstur bata dan papan nama; `src/map/mosqueModel.js` tetap mengatur model interior dari denah pengguna. Rincian fasad/atap adalah interpretasi foto, screenshot VWorld dan model referensi pengguna, bukan mesh hasil unduhan atau pengukuran baru. Tinggi tetap asumsi pengguna 5 m; data poligon sumber tidak diubah. Tes geometri memeriksa lekukan poligon dan memastikan jendela/papan nama berada di luar dinding yang menghadap jalan.

### Percobaan fasad Singil–Yeongdeungpobon (23 Oktober 2026)

`src/map/facadePilot.json` membatasi percobaan pada kotak studi `[[126.899,37.495],[126.926,37.521]]` dan alamat GIS 신길동/영등포동 (alamat kosong tetap dapat masuk jika geometrinya di dalam). Ini bukan batas administrasi resmi. Sekitar 11 ribu bangunan memakai tipe fasad dari `facadeStyle.js`: rumah bata, vila, plester, apartemen, sekolah, fasilitas, kantor, utilitas dan netral untuk atribut yang tidak cukup. Pemilihan memakai penggunaan/struktur/lantai resmi yang tersedia. Struktur bata dapat memberi petunjuk tipe, tetapi tidak membuktikan bahan pelapis aktual.

**Fasad merupakan interpretasi tipologi dari screenshot VWorld yang diberikan pengguna, bukan foto tiap bangunan dan bukan tekstur hasil ekspor VWorld.** Katalog unduhan VWorld yang diperiksa lewat UI pada 23 Oktober 2026 tidak menampilkan data ketika kategori 3차원 dipilih; ini tidak membuktikan semua kanal pengadaan 3D tidak tersedia. Belum ada aset fasad terverifikasi per bangunan di proyek. Tidak ada ekstraksi endpoint internal viewer, nama penghuni dikirim keluar, atau klaim bahwa tekstur ilustratif adalah hasil survei.

`src/map/facadeTextures.js` menggambar tekstur original dengan bata, kusen, kaca, balkon/teralis, detail lantai dasar dan panel. `facadePilot.js` menempatkan fasad pada semua sisi termasuk dinding halaman dalam, mengulang UV sesuai jumlah lantai dan membagi mesh per material/area 200 m. Jumlah lantai yang kosong diilustrasikan dari tinggi tampilan; tidak menimpa nilai sumber. Apartemen mendapat lis lantai berdimensi kecil, dengan aksen tema `#67bed9`; fungsi lain memakai aksen tema secukupnya. Poligon dan `renderHeightM` tetap sama, dan jendela tidak lagi berhenti pada tujuh lantai di area percobaan. Masjid/Rizal/stasiun mempertahankan model khusus; Yeouido serta luar batas percobaan mempertahankan gaya sebelumnya. Catatan bangunan menjelaskan keterbatasan fasad. Tes memeriksa batas cakupan, model khusus, data sumber dan fasad apartemen di atas tujuh lantai.

### Perbandingan citra per gedung — 23 Oktober 2026

`src/map/facadeMatches.json` mencatat hasil **perbandingan visual manual**, terpisah dari tipe generik. Saat ini baru dua rekaman: `11560-8007-44437` (삼환아파트 102동) dan `11560-21999-507842` (학교법인 장훈학원 3동). Ini bukan hasil pencocokan foto otomatis untuk seluruh kawasan.

Samhwan 102 terlihat berlabel 102동 dan berada pada footprint yang dipilih di VWorld: putih, jalur jendela/balkon vertikal gelap, sisi ujung dominan tertutup, serta bagian atap cokelat kemerahan. GIS menerapkan warna/pola dan membedakan sisi ujung dari sisi panjang. Bentuk atap miring belum direkonstruksi. Blok sekolah dipilih berdasarkan ID dan posisi footprint; atap abu-krem/elemen merah terlihat, tetapi elevasinya gelap. Jumlah/detail jendelanya masih tipologi dan tidak diklaim cocok dengan foto. Lantai dan tinggi tetap dari GIS.

Bukti layar viewer resmi dengan atribusi disimpan lokal dalam `local-data/facade-references/` (diabaikan Git). Sumber merupakan **citra model VWorld yang dirender**, bukan foto lapangan baru atau tekstur UV asli yang diunduh. Metadata mencatat bagian terlihat, keterbatasan, tanggal tinjauan dan bukti. Gaya khusus hanya berlaku pada ID itu; tetangga tidak otomatis dianggap cocok. Cari ID GIS melalui kolom pencarian untuk memeriksa gedung tepatnya. Detail GIS menunjukkan status perbandingan citra.

Pemeriksaan dokumentasi WebGL 3.0: contoh resmi LoD4 **텍스쳐 On/Off** hanya menjelaskan shader/toggle tekstur viewer (`https://www.vworld.kr/dev/v4dv_opnws3dmap3exam_s002.do?exaIde=EXAID_00000000000143`). Belum ditemukan alur ekspor resmi foto/UV tiap bangunan untuk batch matching pada proyek ini. Menampilkan model native tidak disamakan dengan mempunyai aset foto per bangunan untuk GIS. Kandidat POI 신양치안센터 tidak diberi status cocok: koordinat POI berada pada poligon `영등포본동 제2공영주차장`, sehingga penetapan fasad fasilitas itu masih perlu pemeriksaan.


### Lampu jalan dan suasana waktu/cuaca — 23 Oktober 2026

`src/map/streetLights.js` menempatkan lampu ilustratif pada tepi jalan OSM di cakupan GIS. Jarak sekitar 30 m untuk jalan kecil dan 42 m dua sisi untuk jalan utama; duplikasi dekat simpang, jalan privat, jembatan/terowongan, serta kandidat yang masuk footprint bangunan dilewati. Ini bukan inventaris posisi tiang nyata. Tiang, lengan, kepala LED dan pendar tanah memakai lima instanced mesh, tanpa ribuan PointLight atau shadow map tambahan. Pendar adalah ilustrasi cahaya, bukan simulasi fotometrik.

`src/map/environment.js` menghitung peralihan siang/senja/malam dari jam Seoul dan jadwal sunrise/sunset harian [Open-Meteo](https://open-meteo.com/en/docs). API cuaca yang sudah ada kini juga mengambil jadwal matahari untuk dua hari, diperbarui setiap 15 menit dan saat tab aktif kembali. Awan/hujan meredupkan sinar langsung, hujan mengurangi kekasaran jalan; arah, warna, intensitas sinar, warna ambient, basemap dan lampu berubah dengan waktu. Data cuaca lebih dari 90 menit diabaikan untuk rendering; jam lokal tetap berjalan. Tanpa jadwal matahari hari ini dipakai perkiraan 06:00–18:00 KST, dijelaskan di tooltip/sumber data. Ini efek visual, bukan akurasi pencahayaan astronomis.

Kontrol **Cahaya diorama** di bawah kartu cuaca menyediakan Otomatis · Seoul / Pratinjau siang / Pratinjau senja / Pratinjau malam. Jam dan informasi cuaca tetap aktual saat pratinjau. Mode otomatis adalah default setiap membuka halaman. Transisi cahaya 1,2 detik, langsung untuk preferensi reduced motion. Fitur berlaku pada Peta 3D GIS Three.js; viewer native VWorld tetap memakai pencahayaan penyedianya. Tes mencakup zona waktu/midnight, jadwal API/offline, data cuaca kedaluwarsa, transisi, collision footprint dan lampu instanced.


### Pencahayaan GIS dengan warna lebih tegas

Mengikuti referensi miniatur pengguna, viewer Three.js memakai Neutral tone mapping, sinar utama hangat, sky fill terang saat siang dan warna material/vegetasi cerah dengan saturasi kuat. Bayangan tanah kini diterima oleh ShadowMaterial transparan yang mengikuti arah sinar, menggantikan proyeksi bayangan statis; tidak ada alas pulau baru. Awan tetap mengurangi sinar langsung, malam dan lampu jalan tetap mengikuti waktu/cuaca. Palet tipologi menjadi lebih kaya; override fasad hasil observasi per gedung tetap dipertahankan. Ini perubahan presentasi, tanpa mengubah poligon, tinggi atau atribut GIS.

Koreksi pencahayaan siang: cahaya diffuse siang memiliki ambang terang meskipun berawan, dengan fill netral terang untuk fasad. Awan menurunkan sinar langsung tanpa membuat seluruh bangunan menyerupai malam. Atap dan kaca tipologi menggunakan warna cerah; material tidak diberi warna gelap permanen. Penurunan cahaya saat senja/malam dan penyalaan lampu tetap mengikuti waktu Seoul.

Fasad terang siang: `src/map/facadeMaterial.js` memberi fill berwarna sesuai albedo/tekstur khusus dinding dan lis fasad. Material dinding biasa memakai krem cerah; tipologi fasad memakai plester putih hangat, apartemen putih, kantor biru muda dan bata terang. Fill ikut `daylight`, sehingga sisi yang terbayang tetap cerah saat siang dan fill benar-benar padam malam hari. Atap tidak mendapat fill ini. Rekonstruksi mesh saat malam mempertahankan kondisi pencahayaan saat itu.


### Taman Yeouido dan acuan fasilitas umum

`src/map/yeouidoParkLayout.json` menyimpan batas dan posisi detail hasil digitasi visual Kakao Map/Skyview untuk **여의도공원**, place ID `11358098`, alamat 여의공원로 68. Tautan publik Kakao, parameter pusat/skala, tanggal dan metode dicatat dalam data. Referensi bentuk 3D memakai screenshot VWorld yang diberikan pengguna. Ini interpretasi geografis visual, bukan hasil pengukuran atau ekspor geometri provider. Peta taman lama terpotong di batas tile; `withYeouidoPark` mengganti fragmen itu satu kali dengan batas penuh yang dicocokkan dari Kakao. Tidak memakai poligon baru OSM sebagai acuan model ini.

`src/map/yeouidoPark.js` membuat plaza budaya di barat daya, area ekologis, jalur keliling/percabangan, rumput terbuka, kolam Jidang, paviliun Yeouijeong, patung Sejong dan penanda memorial. Detail bentuk, dimensi dan pohon adalah ilustrasi; posisi fasilitas mengikuti pembacaan referensi Kakao dan dapat disempurnakan dengan referensi pengguna berikutnya. Tidak ada klaim ketelitian survei. Pohon dijauhkan dari plaza, kolam, jalur dan fasilitas. Anggaran pohon sekarang per taman, sehingga taman terakhir tidak kosong akibat batas 2.300 pohon global.

**Preferensi pengguna untuk pekerjaan fasilitas umum berikutnya:** ketika pengguna menyebut nama fasilitas, lanjutkan memperbaiki fasad dan poligonnya dalam GIS. Utamakan pencarian langsung situs Kakao Map/Skyview, dengan Naver Map sebagai pembanding, untuk identitas, posisi dan tata letak lokal Korea; gunakan foto/model VWorld pengguna sebagai referensi bentuk visual. Konfirmasi nama/alamat di peta terlebih dahulu, simpan koordinat/acuan dan bedakan interpretasi visual dari data ukur. Jangan menganggap bentuk atau posisi OSM lebih akurat daripada referensi Kakao/Naver.


### Audit lokasi Naver/Kakao

Lihat [docs/LOCATION-AUDIT.md](docs/LOCATION-AUDIT.md). `src/map/locationReviews.json` mencatat hasil pencarian situs Naver yang benar-benar dibaca; API key Naver tidak diperlukan. `scripts/audit-building-locations.py` memeriksa seluruh rekaman sumber dan menghasilkan laporan lengkap di `local-data/building-location-audit-report.json` serta ringkasan publik. Status alamat/identitas berbeda dari verifikasi sudut poligon. Kartu bangunan publik kini menyediakan Naver Map terlebih dahulu dan Kakao Map sebagai pembanding, serta status pemeriksaan. Pencarian otomatis tidak mengirim nama/alamat warga.

`src/map/locationAudit.js` menghilangkan dua volume registrasi yang persis duplikat dari render GIS/outline VWorld; data sumber dan ID untuk seleksi tetap dipertahankan. Pembandingan mengharuskan GIS ID, register ID, tinggi, lantai dan poligon yang sama (termasuk lubang). Satu alamat atau poligon yang sama saja tidak cukup.

Alamat warga di file lokal diprioritaskan saat membuka ulang server pengembangan, agar perubahan koordinat/gedung tidak tertimpa impor lama di browser. Pencocokan ulang 2026-10-23 memindahkan dua spot berdasarkan padanan alamat Kakao dan poligon VWorld; cadangan serta riwayat perpindahan berada di `local-data/`, tidak ikut build.

### Night view yang terbaca

Pencahayaan malam GIS memakai sky/moon fill biru lembut, exposure 0,98 dan brightness basemap 0,46 agar bentuk gedung/jalan tetap terbaca. Siang tetap memakai diffuse fill fasad sebelumnya. Tekstur fasad memiliki mask emisi yang hanya mencakup kaca, dengan pola hunian deterministik per baris/kolom. Jendela sederhana di luar pilot dibagi menjadi batch menyala/padam dengan hash posisi yang tetap; tidak menambahkan PointLight per jendela. Cahaya hangat mengikuti `lamps` dan meredup saat fajar; dinding/atap tidak diberi emisi lampu. Lampu jalan memakai pool cahaya aditif sedikit lebih kuat. Ini visualisasi suasana, bukan data hunian/lampu aktual tiap gedung. Viewer VWorld native tetap mengikuti pencahayaan penyedia.


### Loading saat masuk/refresh

`index.html` menampilkan penutup layar sejak HTML pertama dengan teks **Membentang Peta....**; `src/loading.css` mengatur animasi peta terbentang, pin dan indikator tanpa persentase palsu. `src/map/mapLoading.js` membuka interaksi dan melakukan fade setelah data serta renderer aktif siap (GIS menunggu build versi terakhir, VWorld menunggu ready, Kakao menunggu bridge). Mode reduced motion menonaktifkan animasi. Setelah 30 detik tanpa siap, pengguna dapat mencoba ulang atau membuka tampilan sementara; aplikasi tidak menganggap timeout sebagai sukses. Timer dan listener dibersihkan agar remount React StrictMode tidak menutup loading milik mount berikutnya.


### Interaksi spot GIS

`src/map/spotCamera.js` menjalankan fly-in dan orbit singkat 42° setiap klik, termasuk spot yang sama. Pergantian spot, X, Escape, klik peta kosong, tombol navigasi atau gestur manual membatalkan perjalanan kamera yang tertunda. Reduced motion langsung memusatkan tanpa orbit. `src/map/spotLight.js` menambahkan shell cahaya aditif, outline emas dan burst bintang pada poligon/tinggi gedung terpilih; fasad asli tetap terlihat dan tidak dimutasi. Hanya satu gedung disorot pada satu waktu; X menghapus efek dan mengembalikan view awal. Model tanpa poligon bangunan yang cocok tetap mendapat sparkle marker tanpa menebak gedung di sebelahnya. Highlight statis bertahan saat zoom out, burst memicu repaint hanya 1,7 detik.

### Rumah Rizal: satu volume berfasad

Bangunan `11560-18329-519019` menggunakan volume renderer GIS utama dengan tinggi asumsi pengguna 10 m dan empat lantai dari atribut registrasi. Model balok hijau legacy yang digambar tanpa depth test telah dihapus dari jalur rumah asumsi; asumsi tinggi tidak lagi otomatis berarti model terpisah. `hasDedicatedExterior()` hanya mempertahankan eksterior khusus masjid. Rizal mendapatkan fasad plester, kusen/jendela dan pencahayaan jendela malam melalui pipeline lingkungan yang sama. Fasad adalah interpretasi tipologi, bukan hasil verifikasi foto khusus rumah ini. Poligon sumber tetap dipertahankan. Tes regresi memeriksa satu volume, fasad aktif, tinggi 10 m dan sumber tidak berubah.

Perbaikan kontrol mouse 2026-10-24: input `mousedown`, `touchstart`, `wheel` dan `movestart` hanya membatalkan callback orbit yang tertunda. Jangan memanggil public `Map.stop()` dari callback gestur: implementasi MapLibre meneruskannya tanpa flag allowGestures dan mereset drag handlers. Penghentian animasi saat input manual dikelola oleh handler bawaan MapLibre. Drag diuji di browser sebelum memilih spot, saat fokus/orbit, dan setelah X; tidak lagi berubah menjadi klik gedung akibat gestur terputus.


## Migrasi Peta 3D tanpa OSM — 24 Oktober 2026

Runtime tidak lagi meminta `map.json`, `road-network.geojson`, tile OSM atau layer bangunan OSM. Peta tetap Three.js 3D. Peta dasar menggunakan VWorld WMTS (key VWorld wajib untuk tile; tanpa key hanya latar polos, tanpa fallback OSM). Poligon/tinggi bangunan berasal dari VWorld, **belum seluruhnya diverifikasi terhadap Kakao**. Kakao adalah referensi visual dan tautan pencocokan pertama, bukan sumber poligon 3D massal.

- `public/data/korean-roads.geojson`: 3.308 ruas sumber resmi LT_L_SPRD, menjadi 3.314 bagian setelah pemotongan ke cakupan. Lebar jalan/tiang lampu bersifat ilustratif. Router memakai indeks spasial dan binary heap; rute tidak membuktikan akses pejalan kaki atau elevasi persimpangan. Pemeriksaan lokal: 16 dari 17 alamat mendapat rute; lokasi di luar jaringan tidak dibuatkan garis lurus pengganti.
- `public/data/korean-context.json`: enam spot memakai jangkar poligon bangunan resmi / referensi taman pengguna. Yeouido ditambahkan dari digitasi Kakao/Skyview yang sudah ada. POI/taman lama lainnya ditunda. Batas Yeongdeungpo didigitasi ulang dari screenshot pengguna menggunakan empat sudut GIS gedung pusat kebudayaan, bukan poligon OSM. Bukan batas survei.
- `src/map/buildingRenderPolicy.js`: geometri tanpa sumber resmi/ukur ditolak. Struktur di bawah 30 m² dan data tanpa tinggi sekaligus tanpa jumlah lantai ditunda; spot warga/model khusus dilindungi. Ini penyaringan visual yang dapat dibalik, bukan hasil verifikasi ketidakadaan bangunan di Kakao. Data register mentah tidak dihapus. UI menampilkan jumlah yang menunggu verifikasi; saat diuji 26.204 volume dan 7.498 ditunda (dapat berubah dengan data warga/import).
- Sekolah 우신: identitas/alamat 신길로 190 / 신길동 210 ditemukan di Kakao place 7937912 dan kampus dilihat di Skyview. Sudut poligon per gedung belum diukur atau diverifikasi. Pencarian perpustakaan lama tidak menghasilkan kecocokan yang pasti, sehingga POI tersebut tidak dimigrasikan dengan tebakan.

Ambil ulang jalan: `python3 scripts/fetch-vworld-roads.py` (HTTPS terverifikasi, membaca key lokal, tidak mengirim data warga). Bangun konteks: `python3 scripts/build-korean-context.py`. Data OSM lama yang masih disimpan adalah arsip sumber; tidak dimuat oleh Peta 3D.


## Audit tinggi resmi — 24 Oktober 2026

Fetch ulang `scripts/fetch-vworld-buildings.py` selesai untuk 37.544 objek API pada 2026-10-24 01:29 UTC. API memberi 11.053 tinggi positif, sisanya bernilai nol. `scripts/refresh-building-heights.py` mencocokkan ID API dan poligon IoU ≥ 0,90; tidak pernah menyalin tinggi tetangga atau mengubah nol menjadi hitungan lantai. Dari 33.704 rekaman lokal, 11.053 punya tinggi resmi dan 22.651 belum punya. Tidak ada tinggi baru yang terisi pada fetch ini. Tinggi register positif yang sudah terdokumentasi dipertahankan bila respons API kosong. Rincian publik: `public/data/building-height-audit.json`; pemeriksaan per ID ada di `local-data/building-height-checks.json`.

Renderer hanya mengekstrusi tinggi resmi positif. Denah tanpa tinggi tetap dapat diklik dan ditandai sebagai “tinggi belum tersedia”; highlight tidak membuat volume 6 m pengganti. Penyaringan struktur kecil tetap berlaku. Model fasad masjid dan rumah Rizal tidak diberi tinggi asumsi 5/10 m lagi; pin dan denah tetap ada. Interior masjid adalah demo terpisah, bukan sumber tinggi peta. Detail vertikal model stasiun dibatasi agar puncak model sesuai tinggi resmi poligonnya; dimensinya tetap interpretasi visual, bukan geometri survei.

Pencarian dokumentasi resmi Kakao Web API dan pemeriksaan menu Skyview pada 영등포아트자이아파트 (도영로 66 / 도림동 821) belum menemukan angka tinggi per gedung yang dapat diambil. Referensi Skyview tidak diubah menjadi angka meter perkiraan. Dokumen: https://apis.map.kakao.com/web/documentation/ dan https://devtalk.kakao.com/t/3d-api/117128 .


## Properti nasional VWorld — 24 Oktober 2026

`getBuildingUse` berhasil diambil dengan domain yang sama persis dengan URL layanan terdaftar (termasuk HTTPS dan port). Key properti dibaca server-side dari `VWORLD_BUILDINGPROPS_API_KEY`; domain dari `VWORLD_BUILDINGPROPS_DOMAIN` di `.env.local`. Jangan menaruh key properti dalam kode frontend atau file publik. Contoh konfigurasi tanpa key: `.env.example`.

Pengambilan lengkap: 43.052 catatan pada 34 kode wilayah. Pencocokan **GIS ID + PNU**, tanpa mengambil tinggi tetangga atau menyamakan semua bangunan satu persil, cocok ke 20.516 dari 33.704 fitur peta. Hanya **1 tinggi baru (12,1 m)** berhasil ditambahkan. Total menjadi **11.054 tinggi resmi positif**, sedangkan **22.650** fitur tetap tanpa tinggi resmi. Sebanyak 12.074 fitur cocok tetapi tinggi API kosong/nol; 13.188 fitur tidak cocok dengan identitas dataset ini. Tiga perbedaan tinggi positif antar-sumber dipertahankan untuk audit, tanpa menimpa nilai lama. Luas sudah tersedia dari sumber sebelumnya; tidak ada kolom luas tambahan yang terisi pada pengambilan ini. Bentuk poligon tetap sama.

Audit terbaru: `public/data/building-properties-audit.json`; audit `building-height-audit.json` adalah snapshot Data API sebelumnya. Cache lengkap dan catatan per bangunan berada di `local-data/` yang tidak masuk Git. Nilai tinggi 0 tidak berarti bangunan setinggi 0 m: tampilannya tetap denah datar sampai tinggi resmi tersedia.

```sh
python3 scripts/fetch-vworld-building-properties.py
python3 scripts/merge-vworld-building-properties.py
python3 -m unittest discover -s scripts -p test_building_properties.py
```

Dokumentasi layanan: https://www.vworld.kr/dtna/dtna_apiSvcFc_s001.do?apiNum=6


## Pemeriksaan 건축HUB — 24 Oktober 2026

Layanan resmi `국토교통부_건축HUB_건축물대장정보 서비스` / `getBrTitleInfo` memakai `MOLIT_SERVICE_KEY` di `.env.local`, hanya di script server. API mengembalikan tinggi dalam meter pada `heit`; jumlah lantai tidak dipakai sebagai pengganti tinggi.

```sh
python3 scripts/fetch-molit-building-register.py --probe
python3 scripts/fetch-molit-building-register.py
python3 scripts/merge-molit-building-register.py
python3 -m unittest discover -s scripts -p test_molit_register.py
```

Fetch melanjutkan checkpoint lokal jika provider timeout. Gunakan `--refresh` untuk mengambil ulang seluruh wilayah. Halaman dibatasi 100 baris, mengikuti batas aktual layanan. Cache lengkap baru diganti setelah seluruh wilayah selesai. Hanya kode wilayah/persil dari GIS publik yang dikirim, tanpa nama maupun file alamat warga.

Pencocokan: **GIS ID + PNU → VWorld `buldIdntfcNo` → 건축HUB `mgmBldrgstPk` + PNU yang sama**. ID register lama di file GIS tidak otomatis dianggap sama dengan PK baru 건축HUB. Tidak memakai tetangga terdekat, tinggi rata-rata, atau tinggi satu bangunan untuk seluruh persil. Hubungan ID ambigu dilewati; perbedaan antar-tinggi resmi dicatat dan tinggi lama positif dipertahankan. Poligon tidak diubah. Pemeriksaan register tampil pada detail bangunan yang berhasil cocok.

Audit hasil: `public/data/building-register-audit.json`. Cache serta perbedaan per bangunan: `local-data/molit-building-register.json` dan `local-data/molit-register-checks.json`, diabaikan Git. Tinggi 0 tetap diperlakukan sebagai tidak tersedia. Sumber baru ini tidak menjamin semua tinggi kosong akan terisi.

Dokumentasi: https://www.data.go.kr/data/15134735/openapi.do

Hasil pemeriksaan: 40,069 catatan register; 20,440 fitur cocok; 12,010 fitur cocok tetapi tinggi register kosong/nol; 76 PK tidak ditemukan pada persil yang sama; 13,188 fitur belum memiliki penghubung identitas register. Tinggi tambahan: **0**. Satu perbedaan tinggi resmi dicatat tanpa menimpa nilai lama. Total tetap 11,054 tinggi resmi positif dan 22,650 tanpa tinggi. Wilayah Sillim hanya mengambil 39 persil yang masuk peta; wilayah lain memakai pengambilan kode legal-dong.


## Tinggi model native VWorld — 24 Oktober 2026

Sumber berikut diambil langsung dari konfigurasi SDK resmi `https://map.vworld.kr/js/ws3dmap/WS3DRelease3/json/vworld.json`, tanpa membuka atau membaca model dari KAF. Indeks LoD1: `https://cdn.vworld.kr/TDServer/services/map4/TG9EMQ.json`; LoD4 bertekstur: `https://cdn.vworld.kr/TDServer/services/map4/TG9ENA.json`.

LoD1 memberi `MODEL_ID`, `PNU_NO`, `BLDH_MN`, `BLDH_BV`, `BLDH_HT`. Sampel dan seluruh atribut tinggi yang dipakai diperiksa terhadap rentang vertikal geometri ECEF setelah transformasi glTF/RTC; elevasi atap absolut tidak dipakai sebagai tinggi bangunan. LoD4 tidak memiliki kolom tinggi pada batch table: tinggi dihitung dari rentang vertikal mesh tiap objek, dengan transformasi koordinat yang sama. Ini **dimensi model VWorld**, bukan klaim tinggi register atau pengukuran lapangan baru. Nilai model bisa disederhanakan oleh penyedia.

Decoder memakai Draco bawaan Three.js yang telah terpasang, juga mendukung accessor GLB tanpa kompresi. Tekstur eksternal tidak diunduh. Data geometri/cache tetap di `local-data/` yang diabaikan Git; hanya hasil tinggi dan provenance per GIS tersimpan di data publik.

Pencocokan memakai poligon hasil proyeksi triangle mesh. Tinggi register positif dipertahankan. Kandidat diterima jika IoU ≥80% dengan PNU sama, ≥90% tanpa PNU sama, atau kedua poligon saling mencakup minimal 80% (IoU minimal 65%). Wajib satu pasangan geometri dominan; kandidat tumpang tindih ambigu dan model dengan tinggi saling bertentangan dilewati. Tidak memakai bangunan terdekat, perkalian lantai, atau pemindahan tinggi satu persil secara massal. Denah GIS asli tidak diubah.

`modelHeightM` dan `modelHeightSource` terpisah dari `heightM` dan `heightSource`. UI menandai tinggi model; tinggi register tetap menjadi prioritas. Audit: `public/data/building-lod1-height-audit.json` dan `building-lod4-height-audit.json`.

```sh
python3 scripts/fetch-vworld-3d-models.py --layer lod1 --finest --download
node scripts/decode-vworld-3d.mjs
python3 scripts/match-vworld-3d-heights.py --apply
python3 scripts/fetch-vworld-3d-models.py --layer lod4 --finest --needed --download
node scripts/decode-vworld-3d.mjs lod4
python3 scripts/match-vworld-3d-heights.py --layer lod4 --apply
```

Acuan format 3D Tiles/glTF: https://docs.ogc.org/cs/22-025r4/22-025r4.html dan https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html . Cache memungkinkan melanjutkan unduhan tanpa mengulang berkas yang sudah didapat.


Hasil penerapan model native: **14.128 denah tambahan** mendapat tinggi model (LoD1: 13.662; LoD4: 466). Dengan 11.054 tinggi register yang dipertahankan, total 25.182 dari 33.704 fitur mempunyai sumber tinggi; 8.522 belum mempunyai pasangan model yang lolos pencocokan. LoD2 dan LoD3 tidak menyediakan tile tambahan untuk cakupan denah tersisa. Jumlah di layar mengikuti penyaringan struktur kecil dan deduplikasi. Contoh: masjid 6 m, bangunan lama Rizal 12 m, 영등포아트자이아파트 contoh 93 m semuanya memakai dimensi model native, bukan tinggi register atau perkalian lantai di aplikasi. Audit gabungan terbaru: `public/data/building-model-height-audit.json`.


## Pelengkapan volume tampilan — 24 Oktober 2026, sore

Audit `public/data/building-display-audit.json`: dari 33.704 fitur sumber, 25.182 memiliki tinggi register/model dan 8.522 memakai estimasi tampilan. Setelah penyaringan struktur kecil dan dua duplikat persis, 29.982 bangunan ditampilkan: 10.907 register, 13.513 model VWorld, 3.082 estimasi lantai, 2.480 estimasi tipologi; **0 denah tampil yang masih datar**. Sebanyak 3.720 struktur kecil tetap ditunda, sesuai kebijakan sebelumnya agar bangunan tambahan kecil tidak muncul sembarangan. Rumah warga/model khusus dapat dikecualikan dari batas ukuran. Contoh screenshot `vworld-api-17244215`: 20 lantai, tinggi register 0, volume tampilan 62 m **estimasi**.


Ikon sidebar dan kontrol antarmuka memakai SVG resmi [Remix Icon](https://github.com/Remix-Design/RemixIcon), dari dependensi npm `remixicon`. Hanya SVG yang dipilih di `src/icons/remix.js` yang dibundel; tidak memakai CDN/font eksternal. Ikon marker kategori khusus tetap dikelola oleh `src/map/placeIcons.js`.


## Fasad seluruh cakupan — 1 November 2026

`src/map/facadeNativeObservations.json` memuat observasi warna tekstur UV VWorld LoD4 yang cocok secara poligon ke 14.653 fitur GIS. Pembacaan 3.752 tile menghasilkan observasi untuk 23.338 model; tujuh pasangan ambigu ditolak. Skrip offline: `scripts/extract-vworld-appearance.mjs` lalu `python3 scripts/match-vworld-appearance.py`. Audit publik: `public/data/building-facade-audit.json`. Poligon, tinggi, dan data warga tidak diubah.

Warna asli hasil sampling disimpan terpisah dari warna tampilan. Warna tampilan dikuantisasi ke palet material bersama dan bidang dinding berbayang dinaikkan luminansinya agar siang tetap terang; atap tidak lagi mengikuti warna kategori yang seragam. Data foto manual dua gedung tetap lebih tinggi prioritasnya. Fasad prosedural sekarang mencakup seluruh cakupan GIS termasuk Yeouido dan extent tambahan, kecuali model khusus. Bangunan tanpa pasangan tetap memakai interpretasi tipologi dari atribut resmi. Detail jendela/sisi tersembunyi/bentuk atap bukan rekonstruksi foto. Pada pekerjaan ini Roadview Kakao dan mode VWorld dalam browser KAF belum diperiksa secara interaktif karena kontrol browser lokal tidak tersedia; pencarian web Kakao tidak menyediakan tampilan Roadview yang bisa dibaca.


## Perluasan administrasi Yeongdeungpo-gu — 1 November 2026

Batas resmi VWorld disimpan di `public/data/yeongdeungpo-boundary.geojson`; kamera dan status lokasi memakai poligon yang sama melalui `src/map/districtCoverage.js`. Source bbox hanya dipakai untuk mengambil data; pemilihan bangunan memakai titik representatif interior dalam batas distrik, tanpa mengubah bentuk bangunan. Snapshot sebelum perluasan tersedia di `local-data/before-district-expansion/`.

Data distrik: 28.566 fitur sumber; 6.779 tambahan SHP dan 291 tambahan API; 12.208 fitur lama di luar batas dikeluarkan. Dari fitur sumber, 9.123 mempunyai tinggi resmi, 9.654 tambahan mempunyai tinggi model VWorld, dan 9.789 memakai estimasi tampilan yang ditandai. Setelah penyaringan ukuran dan satu duplikat registri identik, 25.704 bangunan ditampilkan, tanpa denah datar karena tinggi kosong. Fasad warna tekstur VWorld kini cocok ke 10.210 poligon dalam cakupan baru.

`korean-roads.geojson` berisi 3.179 segmen jalan yang dipotong mengikuti batas distrik; `korean-routing-roads.geojson` memuat jaringan 8.972 fitur jalan publik yang bisa melewati luar distrik. Jaringan luar tidak dipakai untuk model lingkungan atau lampu. Lampu juga dibatasi poligon administratif. Rute biru memakai jaringan lokal; akses pejalan kaki dan pemisahan elevasi tetap belum diverifikasi. Geometri rute biru tidak dipotong batas lingkungan agar rute Fahmi sampai ke Sillim. Rute Fahmi diverifikasi secara lokal: 215 titik, jarak endpoint sekitar 3 m dari titik rumah, tanpa mengirim koordinat warga ke API. Data warga tidak diedit.

Skrip: `scripts/fetch-district-data.py`, lalu `scripts/expand-district-coverage.py /path/to/AL_D010_11_20261009.zip`. Jangan menjalankan ekstraksi generik lama untuk menimpa hasil pencocokan/enrichment. Audit aktif: `district-coverage-audit.json`, `building-display-audit.json`, `building-model-height-audit.json`, `building-facade-audit.json`.


## Fasad Yeongdeungpo Station — 1 November 2026

Model khusus kini memakai dua volume GIS yang berbeda: podium/concourse `11560-18550-507350` dan blok komersial `11560-22889-454581` (tinggi register 60,1 m; 10 lantai). Poligon dan tinggi tampilan masing-masing dipertahankan. Rel, peron, kereta mini, eskalator atap, serta footbridge di atap dihapus. Tidak ada lagi penskalaan vertikal global yang memipihkan kedua bangunan.

Fasad batu terang, pita kaca horizontal, atrium vertikal, pintu masuk berkaca, kanopi lengkung, taman atap dan skylight rendah menginterpretasikan foto KTO serta referensi VWorld pengguna. Tata letak detail tetap interpretasi visual, bukan rekonstruksi survei 1:1. Tinggi podium yang tidak tersedia tetap estimasi berlabel; tinggi bangunan komersial tidak dipinjam untuk podium. Warna kaca siang dipertahankan saat transisi malam/siang. Referensi dan keterbatasan tersimpan di `public/data/station-facade-audit.json`.

### Yeongdeungpo Station — native LoD4 replacement (2026-11-04)

The earlier photo-interpreted station has been replaced by the actual VWorld LoD4 complex `B001DS47644643_00` from `B_4_60_58.b3dm`: 4,238 vertices, 2,276 triangles and its embedded 2048² KTX2 facade atlas (transcoded to PNG with original UVs). Three overlapping GIS records share this single model. Source coordinates and vertical scale are preserved; only the common minimum elevation is translated to map ground. The 65.176 m mesh extent is separate from the commercial block’s registered 60.1 m; source registry fields are unchanged. No procedural rooftop rails or platforms are added.

Reproduce with `node scripts/export-station-lod4.mjs` using the ignored official tile cache. Provenance and limitations: `public/data/station-facade-audit.json`. Native imagery includes capture-time shadows; offline textured geometry was checked, live browser interaction was not. This section supersedes the earlier procedural station description.

### Station LoD4 geometry with KAF facade style (2026-11-04)

The latest station rendering keeps the native LoD4 vertex positions and 65.176 m extent, but replaces its photographic atlas with the existing KAF procedural facade material system: light stone, muted blue-grey glazing, window frames, concrete roofs, terraces and garden areas. `stationSurfaceStyles.json` records per-triangle interpretations from LoD4 normals and UV colour observations; regenerate with `python3 scripts/derive-station-surfaces.py`. Windows and nameplate placement are interpretations, not new facade measurements. Exterior photos published in LOTTE-credited September 2026 articles were found; capture dates remain unverified.

The additional same-parcel record `11560-22128-508292` (no measured height; 747 m² intersects the native complex) now shares station renderer ownership, eliminating its separate estimated shell. Four source GIS records render one station complex. Source records and neighbouring buildings remain in the data. Geometry and source UV correspondence, renderer ownership and the absence of generic station extrusions are tested. This section supersedes the earlier photographic rendering description.

### Station east / LaR Park and railway corridor (2026-11-04)

Two missing towers beside Yeongdeungpo Park now render their actual VWorld LoD4 meshes (`11901873`, `11901919`), with native spans 59.986 m / 54.662 m, source-derived footprint unions, and KAF apartment materials. Raw registry data is unchanged. The two overlapping historical records listed in `station-east-audit.json` are suppressed from display. New contextual features enter the regular building view/interaction layer and use native-height provenance rather than estimates.

Ground-level railway paths are visually digitized from georeferenced VWorld Satellite z18 tiles (223484–223486, 101561–101562). Sleepers and catenary details are illustrative; tracks do not sit on station roofs or cross either tower. Kakao Skyview could not be accessed through the web tool. Exterior references were available via indexed imagery; capture dates are unverified. Native heights and positions are tested.

Reproduce: `node scripts/export-station-east-lod4.mjs`, then `python3 scripts/derive-station-east-context.py`. The original atlas is retained as evidence; the rendered facades use procedural KAF materials. Public provenance: `public/data/station-east-audit.json`.

### National Assembly landmark and spot (2026-11-04)

`국회의사당` now has a permanently registered facility spot, linked to the complete VWorld LoD4 main-building mesh `B001DS48234822_00`. Original dome, colonnades, coordinates and 66.524 m vertical extent are retained with KAF stone/glass/verdigris materials. The source registry block `11560-26160-512847` (28 m) is preserved in the raw dataset and suppressed from renderer ownership to avoid duplicates. The native footprint is derived from the same mesh, not borrowed from an adjacent building.

The spot address is `서울특별시 영등포구 의사당대로 1`, verified with KTO/VisitSeoul. Dome-centre coordinates are a building anchor, not an entrance. Native footprint/height feed the existing selection, camera and highlight flow; the marker is explicitly pinned outside the nearest-facility cap. VWorld Satellite imagery confirms roof/dome orientation; Kakao Skyview was inaccessible. Facade window pattern is an interpretation; capture dates are not assumed current.

Reproduce: `python3 scripts/fetch-assembly-tiles.py`, `node scripts/export-assembly-lod4.mjs`, then `python3 scripts/derive-assembly-context.py`. Provenance: `public/data/assembly-landmark-audit.json`. Tests verify exact native positions, unchanged registry height, duplicate suppression, dome material boundary and spot/footprint identity.

Halaman depan 국회의사당: `assemblyForecourtLayout.json` menyimpan koordinat lawn, jalur silang, plaza dan air mancur yang ditafsirkan dari citra satelit VWorld WMTS z18 (origin tile 223488/101547), dibandingkan foto udara Seoul Institute 06T00305Da82000 (Februari 2020). Tanggal tangkapan WMTS belum terverifikasi. Gedung tetap menggunakan mesh native LoD4; elemen halaman bukan mesh LoD4. Pohon, bollard dan pancaran air merupakan penyederhanaan visual KAF, bukan inventaris survei atau replika patung. Percobaan tile Skyview dari SDK Kakao menghasilkan tile kosong dan tidak dipakai sebagai bukti. Layout tidak mengubah data tinggi atau outline gedung.
