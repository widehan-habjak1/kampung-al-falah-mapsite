# Audit lokasi bangunan — 23 Oktober 2026

Referensi utama: pencarian langsung situs **Naver Map**. Kakao Map dapat menjadi pembanding. Tidak membutuhkan API key Naver. Atribut registrasi VWorld tetap dipertahankan sebagai data sumber, bukan diganti dengan titik POI.

## Cakupan yang selesai

- Seluruh **33.704 rekaman** diperiksa untuk geometri kosong/tidak valid, keterkaitan dengan cakupan render, alamat dan duplikasi poligon.
- Tidak ditemukan geometri tidak valid atau di luar seluruh cakupan render yang dikonfigurasi.
- Ada **26.949 alamat**. Banyak gedung dapat berbagi satu alamat; satu hasil pencarian tidak memverifikasi semuanya.
- Dua pasang mempunyai poligon, GIS ID, register ID, tinggi dan lantai identik. Render sekarang hanya menampilkan satu volume per pasangan: **33.702 volume sumber unik**. File sumber tidak dihapus; model khusus tetap menggantikan volume terkait seperti sebelumnya.

| ID yang dirender | ID sumber duplikat | Alamat |
| --- | --- | --- |
| 11560-121907-496012 | 11560-121905-514711 | 신길동 189-35 |
| 11590-80021-524500 | 11590-80022-524509 | 상도동 299-80 |

## Hasil pencarian situs yang benar-benar diamati

| Pencarian | Hasil Naver | Batas verifikasi |
| --- | --- | --- |
| 영등포역 | 영등포역 (고속철도), 경인로 846, 3층; place 19546238 | Identitas kompleks stasiun ditemukan. Tidak memverifikasi sudut atau setiap volume retail/stasiun. |
| 서울 영등포구 신길동 189-35 | 희희낙락MAISON, 신길동 189-35, 신길로60다길 9 | Nama/alamat cocok dengan dua rekaman duplikat. Sudut poligon belum diverifikasi. |
| 서울 동작구 상도동 299-80 | 상도동 299-80, 국사봉길 86-7 | Alamat cocok dengan dua rekaman duplikat. Sudut poligon belum diverifikasi. |

Tautan hasil dan status per ID dicatat di `src/map/locationReviews.json`. Screenshot dua pencarian alamat disimpan di `local-data/location-references/`.

## Pekerjaan yang belum terverifikasi

**Belum ada poligon yang diberi status verifikasi sudut visual Naver/Kakao dalam audit ini.** Tiga pencarian mencakup lima rekaman sumber; 33.699 rekaman lainnya belum diperiksa satu per satu di situs tersebut. Ini bukan klaim bahwa semua bangunan telah cocok dengan Naver.

Saat pencarian berikutnya (`장훈고등학교`), Naver Place menampilkan pembatasan akses layanan karena permintaan berlebihan. Pemeriksaan Naver dihentikan. Tidak ada pergeseran poligon ke pin alamat, penyamaan gedung dalam satu kompleks, atau koreksi koordinat tanpa bukti baru.

Untuk melanjutkan: cocokkan identitas/alamat, lalu orientasi jalan, batas tapak, posisi setiap volume dalam kompleks dan referensi satelit. Catat sumber/hasil per ID. Titik pintu masuk tidak boleh dipakai sebagai pusat semua gedung pada alamat itu. Bentuk fasad dari foto VWorld tetap merupakan bukti terpisah dari ketelitian lokasi.

## Berkas hasil

- Ringkasan: `public/data/building-location-audit-summary.json`.
- Laporan seluruh ID dan masalah: `local-data/building-location-audit-report.json`.
- Antrean alamat: `local-data/building-location-audit-input.json`.
- Jalankan ulang audit: `python3 scripts/audit-building-locations.py` (memerlukan Shapely).
- Kartu bangunan publik menampilkan tautan Naver/Kakao dan status belum diperiksa atau identitas/alamat ditemukan. Data rumah/nama warga tidak dikirim ke pencarian otomatis.
