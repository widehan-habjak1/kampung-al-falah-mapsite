# Fase 1 — data warga fleksibel dan proyeksi publik

Audit 11 November 2026, sebelum perubahan kode:

- Sumber asli: `local-data/kaf-residents.json` (17 record); file dan backup diabaikan Git. Tidak ada consent/visibility pada record lama.
- Field lama: `no`, `nama_keluarga`, `alamat_lokasi`, `jumlah_anggota`, `coords`, sumber koordinat, ID survei gedung, alamat tambahan, catatan/alasan dan waktu pindah.
- `src/residents.js` menormalisasi dan mengelompokkan rumah. `mountKampungMap.js` memakainya untuk marker, pencarian, filter warga, detail, highlight, statistik, dan koneksi jalan. Kakao menerima spot/jalur yang sama; Three.js menerima geometri dan jalur melalui diorama.
- Validator lama mewajibkan alamat dan jumlah anggota; nilai kosong/koordinat tidak valid menggagalkan seluruh impor. `buildingKey` memanggil `.normalize()` langsung pada alamat. Jumlah kosong dapat menjadi teks `null/undefined`, atau merusak total anggota.
- Data keluarga tidak ditemukan tertanam di source/bundle. Namun endpoint development mengirim JSON asli ke browser. File di bawah `local-data` juga perlu diblokir dari static file server, bukan hanya disembunyikan dari Git.
- Satu alamat warga cocok dengan kolom alamat dalam dua salinan data gedung resmi publik; tidak ditemukan nama keluarga atau atribut hubungan warga di sana. Data geografis gedung publik tetap diperlukan peta, tetapi tidak boleh dihubungkan dengan rumah warga tanpa persetujuan.

## Skema input

Hanya tiga field wajib untuk record baru:

```json
{"id":"warga-contoh-001","nama_tampil":"Contoh warga","kategori":"warga"}
```

Gunakan ID stabil yang tidak memuat nama, nomor telepon, atau alamat pribadi.

| Field | Nilai/default |
| --- | --- |
| `id`, `nama_tampil`, `kategori` | String tidak kosong; wajib |
| `lat`, `lng` | Angka WGS84 atau kosong; harus sepasang valid |
| `alamat` | String atau kosong |
| `jumlah_anggota` | Integer positif atau kosong |
| `kontak` | String atau kosong |
| `status_data` | `placeholder` (default), `sebagian`, `lengkap` |
| `visibility` | `area` (default), `tersembunyi`, `tepat` |
| `consent_at` | Tanggal ISO atau timestamp ISO valid; default kosong |
| `sumber`, `verified_at` | Opsional; tanggal verifikasi harus valid |

Field tambahan tetap boleh disimpan pada file asli. Normalizer/proyeksi tidak menyebarkan field tak dikenal ke browser. Optional invalid diabaikan dengan warning nomor baris/nama field, tanpa nilai pribadi. ID duplikat diperingatkan, record pertama digunakan pada proyeksi publik; sumber tidak dihapus. Struktur file harus array atau objek `data_warga` berisi array.

Adapter format lama tetap tersedia: `no` menjadi ID `kaf-{no}`, `nama_keluarga`/`name` menjadi nama internal, kategori lama adalah `warga`; `alamat_lokasi`/`address`, `jumlah_anggota`/`members`, dan `coords: [lng, lat]` tetap terbaca. Alias Inggris dipertahankan pada model internal agar renderer tidak perlu dirombak. Jika field Indonesia baru dan alias lama sama-sama diisi, field Indonesia diprioritaskan. Gunakan pasangan `lat/lng` baru atau `coords` lama, bukan keduanya dengan nilai berbeda.

## Privasi dan perilaku

`normalizeResidents` adalah model internal, bukan payload publik. `publicResidents` membuat proyeksi whitelist:

- `tersembunyi`: tidak dikirim dalam respons publik dan tidak masuk pencarian, statistik, atau peta. Record asli tetap ada.
- `tepat` hanya efektif bila `consent_at` valid. Jika kosong/tidak valid, efektif `area`.
- `area`: koordinat diturunkan ke pusat sel tetap 0,005° (sekitar 440 × 550 m di Seoul); tidak ada koordinat input, alamat, kontak, jumlah anggota, alasan/waktu pindah, sumber URL, ID/poligon gedung, atau metadata bangunan dalam respons area. Nama diganti dengan nomor urut seperti `Warga KAF 1`. Keluarga di sel yang sama berbagi satu pin dengan jumlah keluarga; panel detail bisa membuka setiap entri.
- `tepat` + consent valid: field dikenal yang diizinkan dapat tampil, termasuk nama/alamat/anggota/koordinat. Tanggal consent adalah deklarasi dari pemilik data; fase ini tidak menyediakan mekanisme pembuktian/pengumpulan consent.
- Tanpa koordinat: tetap menjadi record, bisa dicari di daftar publik yang diizinkan, tetapi tidak dibuatkan pin, model rumah atau jalur.
- Jalur kosong, invalid, jaringan terputus, atau router gagal: dilewati. Rute area hanya memakai lokasi area, tidak rumah asli. Tidak ada reverse geocoding.
- Lokasi area tidak dicocokkan ulang ke footprint/ID gedung untuk highlight. Gedung publik tetap dirender sebagai lingkungan biasa.
- Panel detail memakai fallback isian kosong. Jumlah populasi yang seluruhnya belum tersedia/privat ditampilkan sebagai `—`, bukan klaim nol orang.

Penyaringan berjalan pada middleware development **sebelum** JSON dikirim, dan diulang pada browser setelah membaca impor/penempatan lama. `server.fs.deny` memblokir seluruh `local-data`, termasuk backup dan jalur `/@fs`. File privat tidak diimpor oleh entry aplikasi dan tidak disalin ke build.

Untuk meninjau data warga asli di komputer sendiri, atur `KAF_LOCAL_RESIDENT_DETAILS=1` di `.env.local` dan jalankan server development di localhost. Hanya permintaan lokal dari origin yang sama yang menerima data lengkap dari file proyek. Record `tersembunyi` tetap disembunyikan, dan tanggal persetujuan di file asli tidak diubah. Matikan pengaturan ini untuk kembali ke tampilan dengan nama samaran dan pin area.

Impor JSON dan penempatan manual memakai localStorage yang sudah ada. Data impor asli/riwayat penempatan dapat tetap tersimpan pada browser pengimpor; ini bukan autentikasi atau penyimpanan terenkripsi. Proyeksi tampilan tetap diterapkan saat dibaca. Record asli tidak dihapus otomatis. Jangan membagikan profil browser/perangkat yang menyimpan data pribadi. Fase ini tidak mengubah mekanisme penyimpanan tersebut.

## Migrasi dan pembatalan

Tidak ada file warga asli yang diedit, dipindah, dihapus, atau ditambahkan ke Git. Default diterapkan saat membaca data. Seluruh field/nilai lama tetap berada di file asli, sehingga tidak dibutuhkan reverse migration atas file tersebut. Penambahan consent/visibility dilakukan secara sadar pada sumber privat, bukan diasumsikan dari koordinat yang sudah ada. Jangan mengunggah `local-data` ke hosting, Git, atau direktori `public`.

## File implementasi

- `src/residents.js`: skema, adapter lama, proyeksi privasi, grouping/statistik, pencarian dan guard jalur.
- `vite.config.js`: respons endpoint tersaring dan larangan static file privat.
- `src/map/mountKampungMap.js`: konsumsi data tersaring, null fallback, penempatan lama, guard marker, serta tidak mencocokkan gedung untuk area.
- `src/map/kakaoMap.js`: guard spot tanpa koordinat/tersembunyi; Kakao juga menyaring jalur invalid.
- `src/map/roadRoutes.js`: koordinat hilang/invalid menghasilkan `null`.
- `src/residents.test.js`: data sintetis empat kasus dan regresi format lama.

## Verifikasi dan batas

`npm test` dan `npm run build`. Empat kasus: hanya tiga field wajib; koordinat tanpa consent; lengkap dengan consent dan `tepat`; `tersembunyi`. Tes menjalankan adaptor Kakao dengan SDK/DOM stub, serta objek Three.js dan alur jalur 3D asli; ini bukan pengujian visual browser/WebGL atau validasi layanan Kakao live. Pengujian HTTP lokal memeriksa payload tersaring dan akses file privat; pemindaian build mencari nama keluarga dari sumber lokal tanpa mencetak datanya.

Sengaja tidak dikerjakan: admin/CMS/backend/auth, library tambahan, pengumpulan consent, perubahan visual/animasi/mode peta, pembaruan alamat/koordinat warga, enkripsi browser, dan pembersihan otomatis arsip/cache lama milik pengguna. Informasi gedung publik resmi dan data nonwarga tidak disanitasi sebagai data keluarga. Fase ini tidak menjanjikan anonimitas: sel area tetap menunjukkan wilayah kasar.
