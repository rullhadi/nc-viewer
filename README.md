# RullLabs NC Viewer

Web viewer G-code berbasis HTML, CSS, dan JavaScript murni. Implementasi baru
berlisensi **MIT**, tanpa library eksternal, CDN, build, atau backend.
Situs referensi hanya digunakan sebagai inspirasi fitur, bukan sumber kode.

## Menjalankan

Buka `index.html` langsung di browser modern (Chrome, Edge, Firefox), atau
unggah seluruh folder ini ke hosting statis. Tidak perlu `npm install`.
Tidak ada file program yang dikirim ke server. Bisa dipakai offline.

## Penggunaan

1. Klik **Tambah file** atau drag-and-drop beberapa file teks G-code.
2. Centang file yang ingin ditampilkan bersamaan. Klik nama untuk memilih
   program aktif; koordinat asli tiap file dipertahankan.
3. Klik **Mulai**, pilih kecepatan, atau geser slider simulasi.
4. Klik baris gerak pada panel kode untuk melompat ke posisi tersebut.
5. Pilih **XY** atau **3D Iso**, scroll/tombol untuk zoom, seret untuk pan,
   dan **Fit** untuk menyesuaikan semua file yang terlihat.
6. **Muat contoh** menambahkan dua program untuk mencoba fitur.
7. Tombol **Light mode / Dark mode** di header mengganti tema seluruh UI
   dan kanvas tanpa mereset file atau playback. Pilihan tersimpan lokal
   di browser; default mengikuti preferensi browser/sistem dan perubahan
   tema sistem secara langsung selama pengguna belum memilih tema manual.
   Pilihan manual diprioritaskan pada kunjungan berikutnya. Jika penyimpanan
   browser diblokir, tombol tetap berfungsi untuk sesi saat ini.

Tampilan menggunakan gaya **Liquid Glass** orisinal: panel translucent,
backdrop blur, tepi reflektif, dan kontrol membulat. Light/Dark tersedia;
browser tanpa dukungan backdrop blur memakai panel solid sebagai fallback.

## Sequence pemotongan, marking, dan burning

- **Mark**: oranye, garis putus-putus. Default ON `M09`, OFF `M10`.
- **Burn**: merah, garis penuh. Default ON `M07`, OFF `M08`.
- **Rapid G0**: abu-abu putus-putus, tidak termasuk sequence.
- **Feed tanpa status**: warna file, tidak otomatis dianggap mark/burn.
- **No. sequence** menampilkan label angka `1`, `2`, dst. tanpa tanda mark/burn pada awal jalur
  file aktif. Nomor global per file mengikuti urutan eksekusi mark dan burn,
  bukan nomor N pada G-code dan bukan hasil optimasi urutan potong.
- Satu sequence adalah rangkaian feed saat mark/burn aktif. OFF, ON baru
  (termasuk ON berulang), pergantian proses, atau rapid memutus sequence.
  ON tanpa gerakan tidak menghasilkan sequence kosong. Segmen interpolasi
  satu busur tetap berada dalam sequence yang sama.
- Pilih sequence atau tombol panah untuk melompat ke awal sequence.
  Status proses dan sequence aktif ditampilkan selama playback.
- Buka **Pengaturan kode M · Mark / Burn** untuk menyesuaikan empat kode
  ON/OFF, lalu **Terapkan & proses ulang**. Semua file diklasifikasi ulang
  tanpa mengubah isi G-code; playback kembali ke awal. Pengaturan berlaku
  pada sesi halaman, tidak disimpan setelah reload.
- Empat kode harus berbeda, berupa M0–M999, selain M2/M30/M98/M99.
  Kode OFF hanya mematikan proses yang sesuai. Perintah proses diterapkan
  sebelum gerak pada baris yang sama.
- M11/M12 tidak otomatis dianggap ON. Arti kode M bergantung pada mesin:
  M7/M8/M9 misalnya juga umum dipakai sebagai coolant. Pastikan pengaturan
  sesuai dokumentasi controller; warna bukan verifikasi proses fisik.

## Dukungan dan batasan

- G0/G1: gerak linear XYZ; G2/G3: busur XY dengan I/J atau R, termasuk
  lingkaran penuh I/J dan interpolasi Z (helix).
- G20/G21: inch/mm, dikonversi ke mm.
- G90/G91: koordinat absolut/incremental. Default G90.
- G90.1/G91.1: pusat busur absolut/incremental. Default incremental,
  terpisah dari mode koordinat endpoint.
- Feed G94 dalam unit/menit, default 300 mm/menit. Rapid 3.000 mm/menit.
- M2/M30 mengakhiri parsing. Hanya empat kode M yang dikonfigurasi untuk
  mark/burn yang memengaruhi klasifikasi warna; kode M lainnya diabaikan
  kecuali subprogram yang menghentikan parsing. Geometri tidak diubah.
- G-code yang tidak dikenal, makro, dan subprogram menghentikan parsing
  dengan catatan; viewer hanya menampilkan bagian yang berhasil diproses.
- Busur G18/G19, canned cycle, offset G54–G59/G92, kompensasi G41/G42,
  kompensasi panjang tool, G93/G95, dan transformasi mesin tidak didukung.
- Tampilan 3D adalah proyeksi isometrik tetap, bukan model mesin 3D.
- Estimasi waktu hanya berdasarkan jarak dan feed; bukan cycle time aktual.
- Maksimum 20 file, 5 MB/file, 250.000 segmen/file; panel kode dibatasi
  8.000 baris, parsing tetap mencakup semua baris sampai akhir/fitur tak didukung.
- Batas busur memakai pendekatan polyline, maksimum 4.096 segmen/busur.

**Bukan pemeriksaan keselamatan mesin:** tidak ada simulasi pengikisan material,
tabrakan, kinematika, atau validasi postprocessor. Selalu verifikasi pada
simulator/controller yang sesuai sebelum menjalankan mesin CNC.

## Pengujian parser

Dengan Node.js:

```sh
node tests/parser.test.cjs
```

## Lisensi

Seluruh kode asli dalam folder ini tersedia di bawah [MIT License](LICENSE).
Pertahankan teks lisensi dan pemberitahuan hak cipta saat mendistribusikan.

## Source & Credits

| Keterangan | Sumber |
| --- | --- |
| Source code proyek | [rullhadi/nc-viewer](https://github.com/rullhadi/nc-viewer) |
| Lisensi kode proyek | [MIT License — Copyright (c) 2026 RullLabs](https://github.com/rullhadi/nc-viewer/blob/main/LICENSE) |
| Referensi fitur | [ncviewer.rulllabs.my.id](https://ncviewer.rulllabs.my.id/) — inspirasi fitur saja, bukan sumber kode |
| Catatan asal kode | [PROVENANCE.md](PROVENANCE.md) |

Kode HTML/CSS/JavaScript, parser G-code, dan pengujian dibuat sebagai
implementasi baru untuk proyek ini dengan bantuan AI (OpenAI melalui
OpenCode). Proyek ini tidak mengambil atau mem-fork source code viewer
MIT pihak ketiga, serta tidak membundel library/aset pihak ketiga.

Lisensi MIT pada repository ini berlaku untuk kode proyek ini; bukan klaim
bahwa situs referensi juga berlisensi MIT. Tidak ada klaim afiliasi atau
dukungan resmi dari situs referensi.

Jika menggunakan atau mendistribusikan ulang kode ini, sertakan teks lengkap
`LICENSE` beserta pemberitahuan hak ciptanya. Tautan kredit saja tidak
menggantikan kewajiban menyertakan lisensi.
