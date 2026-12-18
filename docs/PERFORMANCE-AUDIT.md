# Fase 7 — Optimasi dan validasi kualitas (17 Desember 2026)

Angka statis berasal dari `node scripts/audit-performance.mjs` setelah `npm run build`. Jalankan ulang skrip itu setiap kali aset Blender atau data GIS berubah.

## 7A · Audit

| Komponen | Sebelum | Sesudah | Catatan |
|---|---:|---:|---|
| Bundle JS aplikasi (`index-*.js`) | 6.054 kB (gzip 1.362 kB) | 1.488 kB (gzip 361 kB) | Vendor dipecah, observasi fasad dipindah ke fetch |
| Vendor maplibre / three / react | dalam bundle utama | 1.027 / 615 / 218 kB | Chunk terpisah, cache lintas deploy |
| Total GLB landmark & lingkungan | 10,5 MB | 12,8 MB (gzip 3,3 MB) | +Daesin 2,2 MB, +furnitur 87 kB |
| Segitiga GLB | 124 rb | 150 rb | |
| Primitive GLB (≈ draw call) | 531 | 664 | Furnitur 571 objek = 30 draw call (instancing) |
| Data GIS saat start (gzip) | 8,1 MB | 8,1 MB | `building-outlines` 33 MB mentah adalah beban terbesar |

Per GLB: `singil-blocks` 425 mesh / 82,5 rb segitiga, `daesin-blocks` 103 mesh / 24,6 rb, `singil-paving` 8 / 32,7 rb, `al-falah` 56 primitive / 4,3 rb, `singil-lane` 42 / 4,6 rb, `singil-streetscape` 30 / 952 (prototipe).

## 7B · Optimasi aset

- `facadeNativeObservations.json` (2,8 MB) dipindah ke `public/data/facade-native-observations.json` dan dimuat paralel dengan GeoJSON. Sebelum data datang, gedung memakai warna tipologi; render pertama menunggu data ini.
- Vendor dipecah lewat `build.rollupOptions.output.manualChunks` di `vite.config.js`.
- Furnitur jalan hanya mengirim satu prototipe per jenis; 571 penempatan dirender sebagai `InstancedMesh`.

## 7C / 7D · LOD dan pemuatan

- Di bawah zoom 15,5 (`DETAIL_MIN_ZOOM` di `src/map/singilStreetscape.js`), paving dan furnitur disembunyikan, dan blok Blender berhenti memberi bayangan. Status hanya diubah saat ambang dilewati.
- Blok gedung tidak ikut disembunyikan karena gedung GIS yang digantikannya sudah dimatikan. Menyembunyikannya akan meninggalkan lubang di peta.
- Setiap set blok (Singil, Daesin) dimuat dan jatuh ke GIS secara terpisah.
- Saat peta dilepas, buffer `InstancedMesh` dan semua slot tekstur (termasuk `emissiveMap`) ikut dibebaskan.

## 7E · Akurasi GIS

- Tidak ada tumpang-tindih tapak di atas 2 m² antara set Singil dan Daesin, maupun di dalam set Daesin (pemeriksaan Shapely).
- Test memastikan ID Daesin tidak menduplikasi Singil maupun landmark, tinggi GLB sama dengan LoD4, dan spot Pasar Daesin terhubung ke tapak hasil pencocokan.
- Pipeline `scripts/neighborhood/*` menghasilkan ulang `blocks.json` dan data model Singil secara identik byte per byte.

## 7F · Lintas perangkat

Tata letak diperiksa lewat posisi elemen pada 375×812, 610×900, 768×1024 dan 1280×800. Di ponsel, panel pencarian menutupi pemilih cahaya, tombol "Warga KAF" dan kartu cuaca. Petunjuk mouse juga bertumpuk dengan atribusi. Kini tidak ada kontrol yang tumpang-tindih di keempat ukuran.

Pengecekan browser berikutnya menemukan masalah di layar pendek: pada 375×667 (iPhone SE) dan 499×605, legenda bertumpuk menutupi tombol zoom, 2D, dan fokus masjid sehingga tidak bisa diklik. Pada lebar ≤ 600 px dan tinggi ≤ 800 px, legenda kini menjadi satu baris ikon di atas tombol Peta 2D/3D. Teks label tetap dibacakan pembaca layar.

Di browser, sudah terlihat langsung: masjid, blok bata Singil, pohon dan tiang jalan (pratinjau siang), blok Daesin di sekitar spot Pasar Daesin, serta panel detail di ponsel. Tidak ada error konsol dan tidak ada fallback ke GIS.

## Belum diverifikasi

- FPS, memori GPU dan waktu muat nyata belum diukur. Selama pengujian, panel browser tersembunyi sehingga render dan timer diperlambat. Angka dari kondisi itu tidak dipakai.
- Belum diuji di perangkat fisik (iPhone/Android).
- Pastikan di Vercel bahwa `.geojson` dan `.glb` dikirim terkompresi (cek header `content-encoding`). GeoJSON 33 MB menjadi 3,7 MB setelah gzip, dan `singil-blocks.glb` 7,1 MB menjadi 1,5 MB.
- `singil-blocks` (425 mesh) dan `daesin-blocks` (103 mesh) masih satu draw call per gedung. Penggabungan ke `BatchedMesh` dapat mengurangi draw call, tetapi memerlukan perubahan pada klik, sorotan dan visibilitas per gedung.
