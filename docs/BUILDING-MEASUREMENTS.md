# 근거 자료로 건물 모델 만들기

> **Cakupan aktif — 1 November 2026:** seluruh batas administrasi resmi Yeongdeungpo-gu (`LT_C_ADSIGG_INFO`, kode `11560`), luas 24,5295 km². Bukan lagi kotak studi Singil–Yeongdeungpobon. Bangunan di luar distrik dikeluarkan; Fahmi di Sillim tetap berupa pin dan rute biru saja. Bagian statistik/cakupan sebelumnya adalah riwayat.
> **Kebijakan aktif — 24 Oktober 2026, pelengkapan tampilan:** tinggi register positif diutamakan, lalu tinggi model native VWorld yang cocok geometri. Jika keduanya kosong, volume memakai estimasi jumlah lantai × 3,1 m (hunian/lainnya) atau 3,5 m (fasilitas/sekolah/masjid). Tanpa lantai, tinggi ilustratif menurut kategori: hunian/lainnya 6,2 m, apartemen 31 m, sekolah/fasilitas 10,5 m, masjid 7 m. Estimasi hanya `renderHeightM`, diberi label, tidak menimpa `heightM`/`modelHeightM` maupun poligon. Struktur <30 m² tetap disaring sesuai permintaan sebelumnya. Bagian berikut memuat riwayat kebijakan lama.

이 앱은 공식 건물 외곽 도형과 높이가 둘 다 있을 때만 데이터 기반 건물 볼륨을 생성합니다. 면적으로 가로·세로 비율을 만들거나 층수에 임의 층고를 곱하지 않습니다. 파일의 출처 기재 자체가 측량 정확성을 보장하는 것은 아니며, 실제 건물과 건물관리번호의 대조가 필요합니다.

## 현재 확보 상태 (2026-10-18)

- 로그인 후 브이월드 서울 SHP(2026-10-09)를 확보했습니다. `.prj`의 EPSG:5186 투영을 확인하고 WGS84로 변환했습니다.
- 주 지도 사각 범위와 신림동 확인 주소 주변에서 공식 외곽 19,701개를 추출했습니다. 행정동 경계로 자른 범위는 아닙니다.
- 양수 높이(A16)가 있는 6,938개는 공식 외곽+대장 높이로 3D 볼륨을 표시합니다. 나머지 12,763개는 높이 없이 평면으로 표시합니다. 0을 층수로 대체하지 않습니다.
- AIM 후보는 신길동 186-247의 A0=15494, 건물명 ‘에이동’, 건축물ID 20449로 구분됩니다. 높이는 0입니다. 다른 동의 9.4m를 가져오지 않습니다.
- Fahmi 확인 지번 신림동 463-10은 관악구이며 A0=13005입니다. 높이는 0입니다.
- 마스지드 좌표가 겹치는 A0=18268(신길동 186-356)도 높이가 0입니다. 같은 필지의 여러 건물 중 도로명 21과의 관리번호 대조는 남아 있습니다. 마스지드 3D 실측 모델은 아직 완성되지 않았습니다.
- 외곽과 대장 높이는 현장 실측 전체를 의미하지 않습니다. 입면·지붕 형태·창문·지형·내부는 복원하지 않았습니다. 설명용 모델과 내부 데모는 별도입니다.
- 주민 이름, 호수, 가구와 GIS의 연결 정보는 공개 파일에 넣지 않습니다.

## 공식 도형 확보

국토교통부 브이월드 GIS건물통합정보:
https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?dsId=18&svcCde=NA

2026-10-18 사용자 로그인 후 서울특별시 전체 SHP(기준일 2026-10-09, 약 129MB)를 다운로드했습니다. 공식 컬럼 정의서(26.08.19)의 AL_D010에서 A16=높이(m), A19=건축물ID, A24=건물명, A25=건물동명을 확인했습니다. 국토교통부 출처, VWorld 배포, CC BY를 각 3D 레코드에 명시했습니다. EPSG:5186 등 원본 CRS를 확인한 뒤 WGS84(EPSG:4326)로 변환해야 합니다. 필지 도형을 건물 외곽으로 사용하면 안 됩니다.

필요한 자료는 건물 외곽 Polygon/MultiPolygon, 건물별 높이, 관리번호, 동 구분, 기준일, 출처입니다. 마스지드의 창문·출입구·입면은 건축 도면이나 치수가 확인되는 자료가 추가로 필요합니다. 항공 영상에서 보이는 윤곽이나 사진의 비례만으로 실측이라고 부르지 않습니다.

## 앱 입력 형식

아래는 필드 설명이며 실제 측량 레코드가 아닙니다. 가짜 치수의 예시 파일을 운영 데이터에 넣지 않습니다.

```text
FeatureCollection
  features[]
    type: Feature
    properties:
      id: 고유 건물관리번호 또는 측량 ID
      address: 검증된 건물 주소 (동이 여러 개면 A동 등 동 구분 포함)
      role: mosque | building
      heightM: 지표 기준 건물 높이(미터), 양수
      footprintSource:
        kind: official-gis | field-survey
        reference: 원본 파일/레이어/관리번호/기준일을 식별할 수 있는 근거
      heightSource:
        kind: official-gis | field-survey
        reference: 높이의 대장/측량 근거
    geometry:
      type: Polygon | MultiPolygon
      coordinates: WGS84 [경도, 위도] 배열, 각 링은 닫혀 있어야 함
```

- `public/data/building-surveys.geojson`: 양수 높이의 공식 외곽과 근거 6,938개. `public/data/building-outlines.geojson`: 높이 미기재 건물 12,763개. `scripts/extract-vworld.py`: 원본 SHP를 변환하는 재현 스크립트 (`pip install pyshp pyproj shapely`). 원본 1.4GB와 전체 감사용 파일은 Git에 넣지 않습니다.
- 화면의 `Data ukuran / 치수 근거 자료`에서 GeoJSON을 가져올 수도 있습니다. 이 경우 브라우저에만 저장하며 서버 업로드는 없습니다.
- 주민 집은 주소를 정규화한 정확한 키로 연결합니다. 가장 가까운 건물에 임의로 붙이지 않습니다. 원본 GIS가 지번 주소이고 주민 데이터가 도로명인 경우, 주소 매핑을 검증한 다음 입력해야 합니다.
- 외곽의 내부 링(중정)과 MultiPolygon은 유지합니다. 외부 3D 모델 파일 대신 Three.js `ExtrudeGeometry`로 미터 단위 볼륨을 만듭니다.
- 이 볼륨은 외곽+높이를 표현하며 실측된 지붕·경사·지형·실내·입면 전체를 복원한 모델은 아닙니다.

## 사용자 가정 모델 (2026-10-18 추가)

사용자의 요청으로 마스지드 5m, 신길동 186-288 건물 10m를 가정했습니다. `public/data/building-assumptions.geojson`에 별도로 저장하며 `heightSource.kind=user-assumption`으로 표시합니다. 공식 높이 검증기는 이 파일을 실측 자료로 받아들이지 않습니다. 외곽은 VWorld 자료이고, 마스지드는 기존 좌표가 포함되는 후보 외곽입니다(도로명 21과 관리번호 대조 미완료). `src/map/assumedModels.js`에서 벽돌 재질, 창문·출입문·간판을 사진에 근거한 기본 도형과 CanvasTexture로 생성합니다. 정면 방향과 세부 치수는 해석이며 내부는 데모입니다. 사진 원본은 공개 폴더에 복사하지 않았습니다.


## Masjid: denah pengguna, 21 Oktober 2026

Model eksterior menggunakan ukuran lantai 1 **14,52 × 5,28 m** dan lantai 2 **14,90 × 5,86 m**, ditranskripsi dari screenshot Planner 5D pengguna. Denah lantai 1 memiliki sisi kiri sekitar 4,97 m (1,16 + 3,81 m); ruang lemari berukuran 3,87 × 1,16 m. Lantai 2 memiliki area layanan kanan 1,05 m dan bagian dapur 4,22 m pada dimensi atas. Bagian dalam ditata ulang mengikuti screenshot: salat/lemari/tangga di lantai 1, kantor/kamar/ruang komunitas/dapur/toilet/balkon di lantai 2.

`src/map/mosqueModel.js` menyimpan ukuran dan geometri interior; `src/map/assumedModels.js` menyimpan eksterior foto. Ini rekonstruksi dari gambar, bukan impor model 3D atau file CAD. Tebal dinding, furnitur, bukaan, dan sebagian partisi merupakan interpretasi visual. **Tinggi total tetap asumsi pengguna 5 m**, dibagi dua lantai 2,5 m untuk visualisasi; gambar tidak memberikan ukuran tinggi. Kandidat GIS lama hanya menentukan titik dan orientasi perkiraan pada peta, bukan ukuran model baru. Detail di peta dan dialog telah diperbarui agar membedakan sumber ini.


## Kebijakan tampilan 3D (22 Oktober 2026)

Semua 19.701 denah resmi kini memiliki volume tampilan. Nilai `heightM` resmi tetap utuh; `renderHeightM` terpisah memakai tinggi resmi, lalu jumlah lantai × 3,1 m, lalu fallback 6 m. Masjid 5 m dan Rizal 10 m tetap asumsi pengguna. Tinggi perkiraan tidak diklaim sebagai hasil ukur dan dijelaskan pada detail. Ini menggantikan kebijakan tampilan datar untuk tinggi kosong yang dijelaskan pada catatan historis di atas. Pengayaan kolom penggunaan/lantai: `scripts/enrich-vworld.py`; kebijakan warna/tinggi: `src/map/buildingStyle.js`.

## Pengayaan VWorld API — 23 Oktober 2026

`fetch-vworld-buildings.py` mengambil 22.607 fitur publik dari Data API 2.0 `LT_C_BLDGINFO`, seluruh halaman pada batas KAF dan area Fahmi. Key dibaca dari `.env.local`; hanya batas geografis dikirim, tanpa nama/alamat penghuni. Cache lengkap disimpan di `local-data/`, diabaikan Git. `merge-vworld-buildings.py` menggabungkan cache dengan atribut sumber AL_D010 ZIP yang sudah diunduh. Kolom diverifikasi terhadap `국가중점데이터_컬럼정의서(26.08.19)_배포용.xlsx`: A12 건축물면적, A14 연면적, A15 대지면적, A16 높이, A26 지상층, A27 지하층. Luas tapak bukan total luas lantai dan bukan luas bidang poligon.

Pencocokan memakai IoU poligon minimal 90%, bukan PNU saja. Sebanyak 1.883 fitur API dengan overlap ambigu dilewati untuk menghindari volume dobel; 582 bentuk yang belum ada ditambahkan. Total 20.283 bangunan, 6.938 tinggi positif resmi, 16.038 bangunan memiliki luas bangunan positif dan 16.173 memiliki 연면적 positif. Nilai positif dari sumber lokal dipertahankan. API mengisi atribut kosong dan menambahkan bentuk; tidak memberikan tinggi resmi baru pada snapshot ini. Blok apartemen baru dengan lantai resmi tetapi tinggi nol memakai estimasi lantai × 3,1 m. Jenis, luas, jumlah lantai, struktur dan asal data ditampilkan pada kartu jika tersedia. Alamat tambahan yang tidak dikembalikan API ditandai belum tersedia; tidak dikarang.

Untuk memperbarui (Python dengan shapely, curl terverifikasi TLS):

```sh
python3 scripts/fetch-vworld-buildings.py
python3 scripts/merge-vworld-buildings.py /path/to/AL_D010_11_20261009.zip
```

Jangan menjalankan ekstraksi lama setelah merge tanpa menjalankan merge lagi. Ringkasan audit publik: `public/data/building-enrichment.json`. Data API adalah snapshot saat diperbarui, bukan permintaan baru setiap gerakan kamera. Rentang geografis tetap sama.

## Perluasan sampai Yeouido — 23 Oktober 2026

Cakupan kini `[[126.895,37.495],[126.944,37.54]]`, meliputi KAF, area penghubung dan seluruh Yeouido. Batas, area tambahan Fahmi dan kamera Yeouido dipusatkan di `src/mapCoverage.json`; ekstraksi dan pengambilan API memakai konfigurasi yang sama. Dataset API lengkap 37.544 fitur, digabung dengan 32.778 denah AL_D010 menjadi **33.704 bangunan**. Sebanyak **828** denah beralamat 여의도동; contoh 63한화생명빌딩 memakai tinggi resmi **249,58 m**. Tersedia 11.053 tinggi positif resmi; tinggi kosong mengikuti kebijakan estimasi sebelumnya. Nama dan angka cakupan sebelumnya di atas merupakan riwayat snapshot.

Sumber ZIP dapat langsung dibaca oleh `extract-vworld.py`. ZIP didekompres sekali ke file sementara agar akses acak DBF tidak mengulang dekompresi setiap bangunan. Urutan pembaruan cakupan: ubah konfigurasi, jalankan ekstraksi ZIP, fetch API, lalu merge. Tombol **Yeouido / 여의도** membuka kawasan tambahan; pusat dan tampilan awal KAF tetap sama. Batas kamera yang ada sudah mencakup seluruh pulau.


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


## Perluasan administrasi Yeongdeungpo-gu — 1 November 2026

Batas resmi VWorld disimpan di `public/data/yeongdeungpo-boundary.geojson`; kamera dan status lokasi memakai poligon yang sama melalui `src/map/districtCoverage.js`. Source bbox hanya dipakai untuk mengambil data; pemilihan bangunan memakai titik representatif interior dalam batas distrik, tanpa mengubah bentuk bangunan. Snapshot sebelum perluasan tersedia di `local-data/before-district-expansion/`.

Data distrik: 28.566 fitur sumber; 6.779 tambahan SHP dan 291 tambahan API; 12.208 fitur lama di luar batas dikeluarkan. Dari fitur sumber, 9.123 mempunyai tinggi resmi, 9.654 tambahan mempunyai tinggi model VWorld, dan 9.789 memakai estimasi tampilan yang ditandai. Setelah penyaringan ukuran dan satu duplikat registri identik, 25.704 bangunan ditampilkan, tanpa denah datar karena tinggi kosong. Fasad warna tekstur VWorld kini cocok ke 10.210 poligon dalam cakupan baru.

`korean-roads.geojson` berisi 3.179 segmen jalan yang dipotong mengikuti batas distrik; `korean-routing-roads.geojson` memuat jaringan 8.972 fitur jalan publik yang bisa melewati luar distrik. Jaringan luar tidak dipakai untuk model lingkungan atau lampu. Lampu juga dibatasi poligon administratif. Rute biru memakai jaringan lokal; akses pejalan kaki dan pemisahan elevasi tetap belum diverifikasi. Geometri rute biru tidak dipotong batas lingkungan agar rute Fahmi sampai ke Sillim. Rute Fahmi diverifikasi secara lokal: 215 titik, jarak endpoint sekitar 3 m dari titik rumah, tanpa mengirim koordinat warga ke API. Data warga tidak diedit.

Skrip: `scripts/fetch-district-data.py`, lalu `scripts/expand-district-coverage.py /path/to/AL_D010_11_20261009.zip`. Jangan menjalankan ekstraksi generik lama untuk menimpa hasil pencocokan/enrichment. Audit aktif: `district-coverage-audit.json`, `building-display-audit.json`, `building-model-height-audit.json`, `building-facade-audit.json`.
