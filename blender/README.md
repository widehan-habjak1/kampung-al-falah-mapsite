# Blender untuk PKAF

## Menjalankan uji lokal di macOS

Server Codex bernama `blender` memakai [Blender Lab](https://www.blender.org/lab/mcp-server/) melalui stdio.
Server 1.0.2 dan ekstensi 1.0.0 berasal dari [sumber resmi](https://projects.blender.org/lab/blender_mcp/commit/dbbf836ad4b1025f14a2b3b504c43903f39e0b04).
Pembaruan dilakukan manual.
Add-on bl_ext.user_default.mcp untuk Blender 5.3 terpasang di direktori pengguna. Untuk membuka sesi
khusus tanpa menyimpan perubahan preferensi, dari root proyek jalankan
`sh blender/start-mcp.sh`. Skrip membuka probe.blend dengan akses jaringan untuk sesi itu dan server lokal pada 127.0.0.1:9876. Tutup sesi itu setelah selesai. Add-on dapat
menjalankan Python dengan hak pengguna. Gunakan hanya untuk perintah tepercaya.

1. Cek `codex mcp get blender`, lalu gunakan `get_objects_summary` untuk memastikan
   Blender yang terhubung adalah sesi pengujian. Pastikan scene bernama PKAF Calibration.
2. Untuk membuat ulang aset dari nol, mulai dari file kosong di sesi MCP. Lewat `execute_blender_code` tetapkan
   `PKAF_ROOT` ke path absolut checkout, lalu jalankan isi `blender/scripts/probe.py`.
   Ini menulis ulang `blender/scenes/probe.blend` dan `blender/probe.glb`.
   Simpan suntingan manual dengan nama lain. Hanya scene aktif dan objek terpilih diekspor.
3. Buka http://127.0.0.1:5175/?blenderProbe=1 di Vite. Cek pesan
   `PKAF probe rendered` pada konsol. Tanpa parameter, pemuat tidak dijalankan.
   Objek kecil ini sengaja berada 30 m di atas bidang peta untuk uji.
   Tidak mewakili bangunan atau pengukuran dunia nyata.

## Transformasi dan integrasi

Pivot di tengah alas. Satuan meter. Blender (timur, utara, atas)
menjadi glTF dan Three.js (timur, atas, minus utara) lewat export_yup.
Gunakan GLTFLoader tanpa rotasi tambahan atau skala koreksi kedua.
Bidang emas menghadap utara. Ukuran Three.js X/Y/Z adalah 2/3/4 meter.
Untuk aset berarah, putar di Blender sesuai utara atau terapkan yaw
negatif dari azimut searah jarum jam di Three.js, sekali saja.

Posisi WGS84 [lon, lat] diproyeksikan dengan localProject(CENTER) dari
diorama.js. Tempatkan di (x, elevasi lokal, -y). Lapisan mosque-three
di mountKampungMap.js menerapkan transformasi Mercator dan kamera setiap
frame. Objek uji terpasang ke diorama.root agar tetap ada selama rebuild
gedung dan dibersihkan saat dispose. Tidak ada tekstur eksternal.

Eksterior masjid di Peta 3D dimuat oleh src/map/mosqueBlender.js.
Saat GLB siap, mosqueSurveyGroup menampilkan satu model dan
mosqueAnnex.js memotong bagian deretan toko yang ditempati pintu kanan.
Klik langsung pada mesh utama maupun pintu membuka panel masjid yang sama.
Jika GLB gagal dimuat, createPhotoMosque menangani eksterior dan denah
toko tetap utuh. createMosqueFloor menangani interior ilustratif secara terpisah.
Pengunjung cukup memakai browser. Skill lokal Codex ada di
.agents/skills/pkaf-blender dan MCP hanya diperlukan saat mengolah aset.

Simpan sumber .blend di blender/scenes, skrip di blender/scripts, dan GLB
produksi yang sudah diverifikasi di public/models/<kategori>/<id>.glb.
Catat ID, nama, kategori, titik acuan, orientasi, sumber, tingkat akurasi,
serta pengaturan ekspor per aset. Jangan sertakan data pribadi warga.

## Masjid Al-Falah · eksterior

- ID spot `masjid`, tapak GIS `11560-18268-507451`. Model 41920581 dari [tile LoD4 VWorld](https://cdn.vworld.kr/TDServer/services/map4/TG9ENA/Seoul/Yeongdeungpo-gu/B_4_55_73.b3dm), dicocokkan dengan lokasi dan bentuk tapak. Koordinat dan 64 segitiga asli ada di `src/map/mosqueLod4.json`. Tinggi relatif dari titik minimum model, atap utama sekitar 8,56 m, puncak 9,24 m. Ini bukan tinggi register. Tanggal perekaman tile belum diketahui.
- Pivot WGS84 [126.9147442, 37.5131264], sama dengan CENTER. Proyeksi Mercator lokal dalam meter, X timur, Y utara, Z atas. Model sudah berorientasi geografis. Jangan pusatkan ulang mesh. Sorotan memakai geometri dasar yang sama. Pergeseran CENTER di masa depan memerlukan ekspor ulang untuk menyesuaikan faktor lintang.
- [Foto CIS Seoul](https://www.cisseoul.com/images/falah-even-poster-1.jpg) memperlihatkan bata, beberapa kusen, teralis dan papan nama.
- [Naver Street View, Agustus 2025](https://map.naver.com/p?c=19.00,0,0,2,adh&p=Niz3C79u9fuvigAPxn_png,4.94,17.44,80,Float) dan [Kakao Roadview, Agustus 2026](https://map.kakao.com/?panoid=1213093707&pan=47&map_type=TYPE_MAP&map_attribute=ROADVIEW) memperlihatkan tangga baja, pagar, lis putih, gerbang berteralis, kanopi dan papan CIS pada sayap kanan nomor 21. Logo dari public/assets/ciss.jpg. Pintu putih di kanan juga bagian masjid. Objek Annex mengikuti Roadview dengan batas ilustratif pada deretan GIS 11560-20869-509359. Model VWorld 41920798 mencakup seluruh deretan, sehingga tinggi 5,12 m dan lebar 3,31 m pada objek ini adalah interpretasi visual. Sisa deretan memakai GIS saat model gang tidak tersedia. Dimensi detail ditafsirkan dari foto. Sisi samping hanya terlihat sebagian. Dinding belakang mengikuti LoD4 dengan bata dan lis lanjutan, tanpa informasi bukaan yang terverifikasi. Interior terpisah.
- Edit `blender/scenes/al-falah.blend` secara langsung atau bangun ulang dalam sesi baru lewat MCP resmi. Isi PKAF_ROOT dengan path absolut proyek kemudian jalankan `blender/scripts/mosque.py` melalui execute_blender_code. Proses ini menulis ulang .blend dan GLB. Tekstur PNG disimpan di blender/references/mosque dan dikemas ke aset. Sumber canvas di blender/scripts/mosqueTextures.js memakai logo proyek.
- Ekspor scene aktif saja, delapan objek, GLB Y-up, skala 1, extras aktif, ke `public/models/mosque/al-falah.glb`. Jalankan npm test dan npm run build, lalu periksa sorotan, siang dan malam. Model GIS lama dipakai hanya jika GLB tidak dapat dimuat.
- Setelah regenerasi dari MCP, ubah pustaka sementara menjadi dokumen kerja standar dengan menjalankan perintah berikut dari root proyek. Langkah ini hanya untuk file hasil generator, sebelum penyuntingan manual.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup "$PWD/blender/scenes/al-falah.blend" --python-exit-code 1 -P "$PWD/blender/scripts/finish_mosque.py"
```

## Fase 6 · Gang Masjid Al-Falah

Aset terpisah `public/models/mosque/singil-lane.glb` memakai titik acuan dan satuan meter yang sama dengan masjid. Edit `blender/scenes/singil-lane.blend` atau buat ulang dari sumber dengan menetapkan `PKAF_ROOT` ke folder proyek dan menjalankan `blender/scripts/singil_lane.py` lewat MCP Blender resmi. Pembuatan ulang menimpa GLB dan berkas Blender. Setelahnya jalankan dari root proyek untuk merapikan ruang kerja Blender.

```sh
blender -b blender/scenes/singil-lane.blend --python blender/scripts/finish_lane.py
```

- West dan South memakai geometri VWorld LoD4 41920990 dan 41920213 dari tile B_4_55_73, disimpan di `blender/references/lane`. Berkas JSON juga dipakai untuk sorotan pilihan di web.
- East meneruskan atap biru di sebelah pintu putih. Tinggi 5,12 m mengikuti interpretasi visual sayap masjid karena model 41920798 mencakup seluruh deretan.
- Lane memuat tepi jalan, marka, drainase dan pot. Bentuk, tulisan, warna, detail sisi yang tidak terlihat dan posisi aksesori disederhanakan untuk diorama.
- Referensi [Naver, Agustus 2025](https://map.naver.com/p?c=19.00,0,0,0,adh&p=2odKquUYmJSt-4faaWI7uQ,103.06,8.63,80,Float), [Kakao seberang, Agustus 2026](https://map.kakao.com/?panoid=1213093705&pan=221&map_type=TYPE_MAP&map_attribute=ROADVIEW) dan [Kakao kanan](https://map.kakao.com/?panoid=1213093707&pan=100&map_type=TYPE_MAP&map_attribute=ROADVIEW).

### Perluasan Singil hingga 200 m

`references/singil/blocks.json` menyimpan segitiga VWorld relatif terhadap origin Masjid Al-Falah dalam meter timur, utara, atas. Ketinggian tiap gedung dihitung dari selisih titik tertinggi dan terendah. Model berasal dari 61 tile B_4 di direktori VWorld TG9ENA/Seoul/Yeongdeungpo-gu. Setiap entri memuat nama tile, ID LoD4, ID GIS, jarak pusat tapak, rasio luas irisan terhadap gabungan tapak (IoU) dan sampel warna. Ambang IoU 0,62 dengan pemeriksaan tambahan irisan tetangga. Pencocokan otomatis menghasilkan 90 bangunan hingga 100 m dan 334 hingga 200 m di luar 100 m. Masjid dan tiga model gang terdahulu tetap terpisah. GIS tetap digunakan untuk tapak lain atau jika aset gagal dimuat.

Acuan suasana jalan berupa [Naver Street View 2025](https://map.naver.com/p?c=19.00,0,0,0,adh&p=2odKquUYmJSt-4faaWI7uQ,-50,5,80,Float), [Kakao barat laut](https://map.kakao.com/?panoid=1213093622&pan=85.7&map_type=TYPE_MAP&map_attribute=ROADVIEW) dan [Kakao timur laut](https://map.kakao.com/?panoid=1213093275&pan=305.8&map_type=TYPE_MAP&map_attribute=ROADVIEW). Tampilan bata, bukaan, kanopi, pencahayaan, 50 pot dan 86 segmen marka pada jalur LT_L_SPRD adalah interpretasi. Geometri dinding menentukan ruang untuk panel dan tidak semua bidang mendapat bukaan. Foto jalan belum diperiksa per rumah.

Untuk membuat ulang, gunakan MCP Blender resmi dengan PKAF_ROOT dan jalankan `blender/scripts/singil_blocks.py`. Ini menimpa aset singil-blocks.blend dan GLB. Tekstur siang dan masker emisi PNG sudah tersedia, dibuat dengan fungsi canvas singilAtlas(false) dan singilAtlas(true). Setelah ekspor jalankan dari folder proyek.

```sh
blender -b blender/scenes/singil-blocks.blend --python-exit-code 1 --python blender/scripts/finish_blocks.py
```

Pertahankan urutan segitiga asli sebelum panel tambahan saat ekspor. Sorotan web memakai shellTriangles dan posisi induk singil-lane. Pratinjau singil-*.png menampilkan aset Blender saja, tanpa model GIS pelengkap.

### Fase 6 · Permukaan jalan Singil

Aset singil-paving.glb mengikuti origin singil-lane. Sumber garis tengah adalah 100 fitur VWorld LT_L_SPRD di korean-roads.geojson. Lebar jalan, sambungan, tepian beton, kisi dan tutup utilitas merupakan interpretasi visual dari contoh [Kakao](https://map.kakao.com/?panoid=1213093275&pan=305.8&map_type=TYPE_MAP&map_attribute=ROADVIEW) dan [Naver](https://map.naver.com/p?c=19.00,0,0,0,adh&p=2odKquUYmJSt-4faaWI7uQ,-50,5,80,Float). Detail utilitas bersifat dekoratif. Jalur biru berada di atas lapisan ini dan klik diteruskan ke gedung.

Jalankan python3 blender/scripts/prepare_paving.py dengan Shapely 2.1+ untuk membuat ulang paving.json dari tapak GIS dan segitiga LoD4. Lewati langkah ini jika hanya memperbarui material. Jalankan blender/scripts/singil_paving.py dengan PKAF_ROOT melalui MCP resmi, lalu buka hasil ekspor perpustakaan dengan perintah berikut untuk menyiapkan workspace. Proses ini menimpa berkas singil-paving.blend dan GLB.

```sh
blender -b blender/scenes/singil-paving.blend --python-exit-code 1 --python blender/scripts/finish_paving.py
```

### Fase 6 · Vegetasi dan furnitur jalan Singil

`public/models/mosque/singil-streetscape.glb` (87 kB) memuat satu prototipe per jenis: pohon, semak, pot bunga, tiang listrik bercorak kuning-hitam, panel pagar lapangan sekolah, papan nama jalan biru dan cermin cembung. Tata letak 571 penempatan dibuat oleh `prepare_streetscape.py` di `references/singil/streetscape.json` dan disalin ke *scene extras* GLB sebagai `[jenis, timur, utara, yaw]`. Di web, `src/map/singilStreetscape.js` merender setiap material per jenis sebagai `InstancedMesh`. Lapisan ini tidak bisa diklik dan hanya tampil saat zoom ≥ 15,5.

Prototipe menghadap jalan ke arah −Y lokal, dengan alas di z = 0, sama dengan yaw di JSON. Bentuk, warna dan posisi adalah interpretasi KAF dari [Kakao Roadview Agustus 2026](https://map.kakao.com/?panoid=1213093275&pan=305.8&map_type=TYPE_MAP&map_attribute=ROADVIEW) dan Naver Street View Agustus 2025. Posisi ini bukan inventaris survei. Koleksi `Layout` di `.blend` berisi duplikat tertaut untuk ditinjau dan tidak diekspor.

```sh
PKAF_ROOT="$PWD" /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python blender/scripts/singil_streetscape.py
```

### Fase 6 · Pasar Daesin (대신시장)

`public/models/mosque/daesin-blocks.glb` memuat 102 gedung LoD4 dalam radius 110 m dari Pasar Daesin. Masjid tetap menjadi origin, jadi GLB ini ikut induk `singil-lane`. Gedung pasar sendiri adalah model VWorld 53190001 (IoU 0,91 terhadap tapak 11560-21877-507546, tinggi 23 m), dan spot "Pasar Daesin" kini terhubung ke tapak itu. Bata, bukaan dan kanopi memakai atlas Singil sebagai interpretasi. Lantai dasar pasar belum dimodelkan sebagai deretan kios. Gedung yang sudah ada di set Singil dikecualikan menurut ID, dan tidak ada tumpang-tindih tapak di atas 2 m².

Pipeline lengkap yang bisa diulang, untuk lingkungan mana pun:

```sh
python3 scripts/neighborhood/find_tiles.py --name daesin --center 126.917586 37.511071 --radius 110
node scripts/neighborhood/decode_tiles.mjs daesin
python3 scripts/neighborhood/match_blocks.py --name daesin --center 126.917586 37.511071 --radius 110 \
  --edge-road 도신로60 --exclude blender/references/singil/blocks.json --out blender/references/daesin/blocks.json
PKAF_ROOT="$PWD" PKAF_BLOCKS=daesin /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python blender/scripts/singil_blocks.py
```

Skrip `find_tiles`, `decode_tiles` dan `match_blocks` sebelumnya hanya ada di `/tmp` dari sesi Singil. Kini skrip itu ada di repo dan menghasilkan ulang data model serta `references/singil/blocks.json` Singil secara identik byte per byte. Cache tile disimpan di `local-data/` dan tidak di-commit. Tambahkan nama set baru ke `BLOCK_SETS` di `src/map/singilBlocks.js`.
