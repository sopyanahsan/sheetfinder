# SheetFinder — Design Handoff (v2)

Desain dibuat langsung di **FigCraft Desktop** (dokumen `SheetFinder — Workspace UI`) dan menjadi acuan visual untuk implementasi aplikasi.

**Perubahan v2 (revisi terakhir):**
- Panel daftar + kartu detail lama digabung menjadi **satu panel penuh** di bawah filter bar. Panel itu punya toggle **Grid / List**; setiap kartu/baris menampilkan *preview data* (tipe file, nama, pekerjaan, status, lokasi ringkas, tag, 5 pip kelengkapan, terakhir dibuka / jumlah dibuka, tombol aksi).
- Strip **KPI + Kesiapan Koleksi dipadatkan** dari tinggi 196 menjadi 122 px, sehingga panel daftar mendapat tinggi 486 px (3 baris kartu grid / 7 baris list terlihat sekaligus).

**Pembaruan implementasi — v3 (layar penuh & kelola pekerjaan):**
- **Semua yang absolut di dalam bingkai 1360×910 dihapus.** Tidak ada lagi panggung berskala (`stage`), bingkai tablet, atau latar abu; `.app-shell` adalah flex column setinggi `100dvh` dengan latar gelap penuh, padding `20px clamp(18px, 2.8vw, 44px) 22px`, dan dua glow radial di belakang konten. Token warna, tipografi, nav pill, notch tab, panel terang, modal, drawer, dan toast tidak berubah.
- **Alur vertikal**: topbar (brand kiri / nav pill tengah / 4 tombol utilitas kanan) → page header (judul + sort + Tambah spreadsheet) → `.summary-row` (grid 2 kolom `minmax(0, 1.4fr) minmax(0, 1fr)` berisi kartu KPI dan Kesiapan, 122px) → filter bar 36px → panel daftar `flex: 1` dengan gulir internal. Kartu KPI dan Kesiapan memakai flex/grid internal, bukan koordinat absolut.
- **Panel**: `.panel-top` adalah grid 3 kolom `minmax(0,1fr) auto minmax(0,1fr)` setinggi 48px — `.panel-head` (judul + jumlah) kiri, `.notch` di tengah, `.panel-tools` (toggle Grid/List, ekspor, reset) kanan. `.panel-body` mengisi sisa tinggi dan menggulir sendiri.
- **Grid kartu**: flex-wrap terpusat dengan kartu 282px (4 kolom di 1360, 3 di 1024, 2 di 768, 6 di 1920; baris terakhir selalu rata tengah — lihat v4), kartu tetap 138px; isi kartu memakai CSS grid internal (badge+tanda tipe, nama, pekerjaan, badge status, path box, tag, divider) dengan statistik dan tombol aksi tetap di bagian bawah.
- **Baris list**: grid 6 kolom `34px minmax(140px,.7fr) 136px minmax(170px,1.15fr) 92px auto` dengan area `ext main meta loc usage actions` (nama+pekerjaan, status+terakhir dibuka, path+salin+tag, jumlah dibuka+pip, aksi). Tinggi baris 52px.
- **Breakpoint**: ≤1240px label "Active filters" disembunyikan dan kolom baris dirapatkan; ≤1024px filter bar menjadi grid 2 baris (badge + 3 dropdown + tombol kelola di baris 1, pencarian selebar penuh di baris 2) dan kolom jumlah-dibuka baris list disembunyikan; ≤860px nav pill turun ke baris 2 topbar dan `.panel-top` menaruh notch di baris 2; ≤760px baris list menjadi 3 baris (judul+aksi / lokasi+tag / status+waktu); ≤630px kartu grid menjadi satu kolom penuh; ≤560px filter bar menjadi 3 baris dan modal formulir mengikuti lebar viewport (lihat v4); ≤900px atau tinggi ≤680px `.app-shell` memakai gulir halaman dengan panel minimal 360px.
- **Overlay**: `.overlay` dan `.drawer-layer` kini `position: fixed` menutupi viewport (modal & konfirmasi di tengah lewat `margin: auto`, overlay bergulir bila lebih tinggi dari layar); drawer tetap 400px di kanan setinggi viewport; toast `fixed` di bawah tengah.
- **Dialog Kelola Pekerjaan** (520px, radius 28, `max-height: min(680px, calc(100dvh - 36px))`, `.jobs-modal`): header "Kelola Pekerjaan" + subjudul "Tambah, ganti nama, atau hapus pekerjaan / proyek." + tombol tutup; form "Tambah pekerjaan" (input + tombol lime "Tambah"); daftar `.job-row` (nama, badge jumlah "N spreadsheet" lime atau "Belum dipakai" abu, tombol pensil & tempat sampah); baris berubah menjadi input inline + tombol simpan lime + batal saat ganti nama; footer "Perubahan langsung berlaku untuk filter, formulir spreadsheet, dan KPI."; ringkasan "N pekerjaan · M dipakai".
- **Konfirmasi hapus pekerjaan** (`.confirm-modal` 440px di `.overlay-stacked` z-70 di atas dialog): ikon `ArrowRightLeft` amber bila masih dipakai atau `Trash2` merah bila tidak; judul "Hapus pekerjaan ini?"; teks menyebut jumlah spreadsheet; field "Pindahkan ke" (select) untuk pekerjaan terpakai, atau catatan "Belum ada pekerjaan lain…" dengan tombol "Pindahkan & hapus" nonaktif; catatan "Spreadsheet tidak dihapus — hanya pekerjaannya yang dipindahkan." / "Daftar spreadsheet dan file di disk tidak tersentuh."; tombol "Batal" dan "Pindahkan & hapus"/"Hapus pekerjaan". Dialog induk diberi `aria-hidden="true"` selama konfirmasi terbuka.
- **Tombol pemicu**: tombol bulat 36px `.filter-manage` (ikon `Settings2`, label "Kelola daftar pekerjaan") tepat di kanan dropdown pekerjaan.

**Pembaruan implementasi — v4 (dropdown kustom & grid simetris):**
- **Dropdown filter kustom** (`FilterSelect`): ketiga `<select>` bawaan di filter bar diganti tombol `role="combobox"` (`.filter-select`) + popover `role="listbox"` (`.select-menu`: latar `--card`, radius 16, garis dalam 1px `#ffffff1a` + bayangan `0 18px 44px rgba(0,0,0,.5)`, animasi `pop-in`, gulir internal maks `min(300px, 60vh)`). Opsi `.select-option` 34px dengan teks ellipsis, sorotan keyboard/hover `rgba(180,255,41,.11)` + teks putih, centang lime untuk opsi terpilih. Pekerjaan rata kiri; status & tag rata kanan (`.is-end`) agar tidak keluar viewport. Chevron berputar 180° dan berubah lime saat terbuka. Keyboard: panah atas/bawah membuka/menggeser sorotan (melingkar), Home/End, Enter/Spasi memilih, Tab/Esc menutup; klik di luar menutup.
- **Saran pekerjaan kustom di formulir** (`SpreadsheetModal`): `<datalist>` bawaan diganti `role="combobox"` pada input `#sf-job` + popover `.job-suggest` (lebar 432 di modal, latar `#23282b`, radius 16, tinggi maks 286, scroll internal, z-30 di dalam modal). Daftar penuh tampil saat bidang kosong atau sudah berisi nama pekerjaan yang persis ada; ketikan sebagian menyaring daftar; tanpa kecocokan atau nama persis → daftar tertutup otomatis sehingga tidak menutupi kontrol di bawahnya. Tombol chevron `.field-chevron-btn` (24px) membuka/menutup daftar. Keyboard: panah membuka/menggeser sorotan, Home/End, Enter memilih saran tersorot (bila daftar tertutup, Enter mengirim formulir), Tab/Esc menutup daftar.
- **Esc berlapis**: `useEscape` memakai stack lapisan; lapisan yang terakhir aktif (daftar saran di dalam modal) menangani Esc lebih dulu, sehingga Esc pertama hanya menutup daftar saran dan Esc kedua baru menutup modal (atau membuka konfirmasi buang perubahan).
- **Grid kartu simetris**: `.cards` dan `.panel-skeleton.is-grid` memakai `display: flex; flex-wrap: wrap; justify-content: center; gap: 10px 12px` dengan kartu `flex: 0 1 282px` (tinggi 138px). Baris terakhir yang tidak penuh rata tengah (mis. 11 kartu di 1920: 6 + 5 di tengah; di 1360: 4 + 4 + 3 di tengah). Penghitungan kolom untuk navigasi panah (`gridColumnCount`) memakai lebar kontainer, lebar kartu, dan `columnGap` aktual (fallback 4 kolom bila tak terukur).
- **Ponsel (≤560px)**: filter bar menjadi 3 baris — [jumlah][pekerjaan][kelola] / [status][tag] / [cari] — dengan label dropdown tidak terpotong; modal formulir mengikuti lebar viewport (`.modal` maks 420px, bidang absolut `right: 24px`, tombol aksi melebar) dan popover saran ikut menyempit.
- Frame FigCraft dan `design/previews/*.png` tetap menjadi acuan token, komponen, dan state v2; untuk tata letak aktual ikuti spesifikasi v3–v4 di atas.

**Pembaruan implementasi v5 (widget kalender & jam):**
- **Kartu ketiga di `.summary-row`**: `CalendarClockCard` (region "Kalender dan jam") menjadi kartu ketiga setelah KPI dan Jam Kerja. Tinggi tetap 122 px, radius 24, permukaan `--card`, garis dalam `#FFFFFF12`, sehingga sejajar dengan dua kartu lain.
- **Isi**: kalender bulan berjalan (Senin sampai Minggu, 5 atau 6 baris, hari ini blok lime 19×15 dengan `aria-current="date"`, tanggal bulan lain memakai `#808A96`), jam lokal live `HH:MM:SS` (28 px, detik 11,5 px muted), nama hari, dan tanggal lengkap Indonesia (`31 Desember 2026`). Tidak ada tombol; kartu hanya informasi.
- **Grid ringkasan**: `>= 1280px` tiga kolom `1.05fr / 1.3fr / 0.9fr`; `961–1279px` dua kolom (KPI dan Jam Kerja sebaris, kalender melebar penuh di baris kedua; container query `calendar` >= 660px membuat bulan 340px, jam 34px, dan tanggal di kanan); `<= 960px` satu kolom dan halaman menggulir. Pada `961–1279px` footer Jam Kerja dirapatkan agar label `Masuk / Istirahat / Pulang` tidak terpotong; pada `<= 560px` nilai dan label disusun dua baris.
- **Frame FigCraft**: `11 · Widget Kalender & Jam` (x = 14400) memuat baris ringkasan 1360px, mode lebar 925px, detail 2×, token, dan aturan.

| Berkas | Keterangan |
| --- | --- |
| `design/SheetFinder.figcraft` | Dokumen FigCraft (salinan dari `C:\Users\lenovo\Documents\ArtCraft\Agents\FigCraft\SheetFinder.figcraft`) |
| `design/previews/*.png` | Ekspor 2× (2720×1820) setiap frame |
| `scripts/design/*.mjs` | Sumber desain: semua frame dibangun dari kode sehingga angka & label konsisten |
| `scripts/figcraft-mcp.mjs` | Klien MCP stdio untuk jendela FigCraft yang sedang berjalan |

## Cara membuka & membangun ulang

- Buka `design/SheetFinder.figcraft` di FigCraft (atau langsung lihat jendela FigCraft yang sudah berisi 10 frame berjajar di Page 1, x = 0, 1440, 2880, … 12960).
- Bangun ulang frame ke jendela FigCraft yang sedang terbuka:
  ```powershell
  node scripts/design/build-design.mjs                 # semua frame + screenshot 1x ke scripts/out/
  node scripts/design/build-design.mjs all list modal  # hanya frame tertentu
  node scripts/design/build-design.mjs --save          # simpan .figcraft ke folder agen FigCraft
  node scripts/design/export-previews.mjs              # ekspor PNG 2x ke design/previews/ + salin .figcraft ke design/
  ```
  Key frame: `all list local link frequent attention empty modal styleguide drawer calendar`.
- Ubah angka/data di `scripts/design/data.mjs` (fixture 11 entri + selector), tampilan di `scripts/design/screens.mjs`, `styleguide.mjs`, `kit.mjs`.

## Daftar frame (Page 1, kiri → kanan)

| # | Nama frame | Isi |
| --- | --- | --- |
| 01 | Semua — Grid | View default 11 entri, **mode Grid** (4 kolom × 3 baris, 11 kartu), KPI 11 / 7 / 4, Kesiapan 91% Sehat, badge filter 0, toggle Grid aktif |
| 02 | Semua — List | Data yang sama dalam **mode List** (7 baris terlihat, 4 sisanya di-scroll), toggle List aktif |
| 03 | Lokal — Grid | Nav Lokal aktif, KPI Total Lokal 7 / Terverifikasi 5 / File Hilang 2, mini card Lokal disorot, 7 kartu (2 kartu file hilang) |
| 04 | Link — List | Nav Link aktif, KPI Total Link 4 / Google Sheets 3 / Lainnya 1, mini card Link disorot, 4 baris (satu `LINK` OneDrive) |
| 05 | Sering Dibuka — Grid | Urutan terkunci `open_count` menurun, KPI Ditampilkan (maks 10) 9 / Total Dibuka 26 / Rata-rata 2,9×, Kesiapan 96% |
| 06 | Perlu Dicek — Grid | Dataset = file hilang, tab notch "File Hilang · 2" aktif, ring amber 70% "Perlu perhatian", meter merah semua, 2 kartu merah dengan tombol "Perbaiki" |
| 07 | Pencarian Kosong — Grid | Query "stok gudang 2024": semua angka 0, ring 0% "Belum ada data", tab notch 0, badge filter 1, empty state di panel |
| 08 | Modal Tambah Spreadsheet | Overlay + modal radius 28, form terisi contoh "Rekap Cuti 2027", toggle Lokal/Link, tag chips, callout, tombol Batal/Simpan |
| 09 | Design System | 10 swatch warna, skala tipografi, badge status (gelap & terang), badge tipe file, skala radius, tombol/ikon, 3 state ProgressRing, 3 state SegmentedMeter, MilestoneSteps 3/5, aturan gerak |
| 10 | Drawer Aktivitas & Toast | Drawer kanan 400px (tab Aktivitas/Data & Backup/Tentang) berisi 5 terakhir dibuka, 5 paling sering dibuka, file hilang; toast sukses di bawah tengah |
| 11 | Widget Kalender & Jam | Tiga kartu ringkasan 1360px, mode lebar 925px, detail 2× 696×244, token warna, dan aturan perilaku |

Belum dibuat sebagai frame terpisah (ikuti spesifikasi di bagian "State yang belum digambar"): kartu terpilih (state seleksi), modal Edit, dialog konfirmasi Hapus, tab Data & Backup & tab Tentang di drawer, toast error/info, menu sort terbuka, state loading/error API, dan varian "database masih kosong".

## Layout & ukuran (frame 1360×910)

- Latar layar: gradien radial `#ECEEF2 → #D5D8DE → #BCC1C9`.
- Tablet frame: `(40,40)`, **1280×830**, radius 40, border 14 `#0B0D0F` (inside), fill `#141718`, dua drop shadow + glow radial lime (`#B4FF291C`) kiri-atas dan putih (`#FFFFFF0D`) kanan-atas, `clip: true`.
- Koordinat konten di dalam tablet frame: margin kiri **42**, kanan **1238** (lebar konten 1196), pusat 640.

### Pita vertikal (y relatif terhadap tablet frame)

| Elemen | Posisi | Ukuran |
| --- | --- | --- |
| Top bar (brand, nav pill, 4 tombol utilitas) | y 38–78 | nav pill 40px, ikon utilitas 32px |
| Judul halaman | x 42, y 90 | Figtree Bold 28, tracking −0.6 |
| Tombol sort (bulat) | (1014, 91) | 36×36 |
| Tombol "Tambah spreadsheet" | (1060, 91) | 178×36 |
| **Kartu KPI** | (42, 136) | **688×122**, radius 24, fill `#1C2022F5`, border `#FFFFFF12` |
| **Kartu Kesiapan Koleksi** | (746, 136) | **492×122**, radius 24, fill `#1C2022`, border `#FFFFFF12` |
| Filter bar | y 266–302 | tinggi 36 |
| **Panel utama** | (42, 310) | **1196×486**, radius 30, fill `#F4F5F7`, clip |

### Kartu KPI (688×122)

- Tiga kolom nilai di x = 18 / 236 / 454: label 10.5 Medium `#9CA3AF` di y=11, angka Figtree Bold 23 (tracking −0.6, tabular) di y=23. Angka "File Hilang" di view Lokal/Perlu Dicek berwarna `#FF8A94`; angka 0 tetap putih.
- Tiga bar pekerjaan teratas: label 10 Medium `#9CA3AF` + jumlah 10 SemiBold `#D1D5DB` rata kanan, di y=57; track bar 8px radius 4 `#2A2F33` di y=72; isi lime = `count / count terbanyak` (lebar kolom: 196 / 246 / 184 di x = 18 / 226 / 486). Bila tidak ada data: label "—", jumlah 0, bar kosong.
- Chip pekerjaan (maks 4): lingkaran 22px (warna dari `JOB_STYLE`, inisial Figtree ExtraBold 8.5 `#141718`) di y=90, jarak 19px mulai x=18; lalu teks 9.5 Medium `#9CA3AF` "+N pekerjaan lain" (atau "N pekerjaan" bila semua muat). Kosong → "Belum ada pekerjaan untuk ditampilkan".

### Kartu Kesiapan Koleksi (492×122)

- ProgressRing 38px di (18,12), stroke 3.5, track `#2A2F33` (fill lime ≥80, amber 50–79, merah <50; 0% tanpa busur, teks angka `#9CA3AF`).
- Label "Kesiapan Koleksi" 11.5 SemiBold `#E5E7EB` di (66,10); angka `91%` Figtree Bold 25 di (66,21).
- Badge status (dot + label 9.5) rata kanan di y=12: Sehat `#B4FF29` / Perlu perhatian `#FFD24D` / Kritis `#FF4D5E` / Belum ada data `#9CA3AF` (bg = warna 12%, border 30%). Tombol info bulat 28px di kanan (READY_W−18−28, 10).
- SegmentedMeter 20 sel di (18,57) **456×8** (celah 3, radius 2.5).
- Mini card di y bawah = 116: **107×36** (14px lebih pendek dari v1), radius 13, x = 18 / 133 / 248. Mode normal: fill `#252A2E`, border `#FFFFFF0D`, angka Figtree Bold 15 putih di kiri (x=10), dot 6px + label 9.5 `#9CA3AF` di kanan. **Aktif** (view Lokal → Lokal; Link → Link; Perlu Dicek → Hilang): fill lime, tinggi 40 (naik 4px), teks `#111415`. Angka 0 → `#6B7280`.
- Tombol "Cek lokasi" pill 108×34 di (366, 78): fill `#F4F5F7`, teks `#111415` Bold 11, ikon refresh.

### Filter bar (y 266, tinggi 36)

- "Active filters" 11.5 Medium `#D1D5DB` di (42, 277); badge angka 22×20 di (126, 274) — lime saat >0, `#F4F5F7` saat 0.
- 3 select + 1 search mulai x=156, celah 10, lebar masing-masing **263**: pill radius 18 fill `#1C2022`, border `#FFFFFF1A` (`#FFFFFF1F` untuk search), teks 11.5 Medium `#D1D5DB`; placeholder "Semua pekerjaan", "Semua status", "Semua tag", "Cari nama, pekerjaan, tag, path…" (`#8A93A0`, ikon search `#9CA3AF`).
- Search terisi teks: border `#B4FF2980`, ikon search lime, teks query 11.5 SemiBold `#F3F4F6`, ikon clear di kanan.

### Panel utama (1196×486)

- **Notch tab**: x 432–764 (lebar 332), tinggi 36, fill `#141718`, radius bawah 22, "telinga" 16×16 di kedua sisi. Tiga tab di dalamnya mulai tx=8, tinggi 24 di y=6, radius 12: Semua (84), Terverifikasi (118), File Hilang (104), jarak 2. Tab aktif = pill lime + teks `#111415`; non-aktif teks `#A7AEB8`. Label: `Semua · 11`, `Terverifikasi · 9`, `File Hilang · 2`.
- **Header panel**: judul 15 Bold `#141718` di (16,13) + badge jumlah (`11 item`, 10.5 SemiBold, bg `#E2E5EA`, teks `#6B7280`, tinggi 22, radius 11) tepat setelah judul. Di kanan: **toggle Grid/List** 128×30 radius 15 fill `#E4E8ED` di (976,11) — dua segmen 61×26 (x=2 dan x=65), segmen aktif pill lime dengan ikon + teks `#111415`, non-aktif teks `#6B7280`; ikon `grid` / `list`; lalu tombol ekspor CSV (30px di 1114,11) dan reset filter (30px di 1150,11), bg putih, border `#E5E7EB`.
- **Area konten** mulai y=48 di bawah header, clip ke panel; scroll vertikal untuk sisa konten.

#### Mode Grid — kartu 282×138

- 4 kolom, x = 16 + col·294, y = 48 + row·147 → 3 baris penuh terlihat (12 slot; fixture 11 kartu, slot ke-12 kosong).
- Kartu: radius 16, fill `#FFFFFF` (file hilang: `#FFF8F8`), border `#0000000F` (hilang: `#FF4D5E59`), shadow `0 2 6 #0000000F`.
- **Baris 1** — badge tipe 34×34 radius 10 di (12,10) (`XLSX`/`XLS`/`CSV`/`GS`/`LINK`); nama 12.5 Bold `#141718` di (54,9), lebar maks 216.
- **Baris 2** — pekerjaan 10 Medium `#6B7280` di (54,28), lebar = 282−54−12−lebarBadge−10; badge status (tinggi 20, teks 9) rata kanan di y=26, x = 282−12−lebarBadge. (Badge sengaja turun ke baris 2 supaya nama panjang seperti "Absensi Karyawan Desember" tidak bertabrakan dengan badge.)
- **Path box** — (12,50) 258×22 radius 7, fill `#EDF0F3` (hilang: `#FFE9EA`), teks lokasi ringkas Consolas 9 `#4B5563` (hilang: `#A82335`) di (7,5) — lihat "Lokasi ringkas".
- **Tag + kelengkapan** — maks 3 chip tag (tinggi 20, radius 10, bg `#EEF1F4`, teks 9.5 Medium `#5B6470`, lebar = max(30, ⌊len·5.2⌋+16)) di y=78 mulai x=12, jarak 4, lalu "+N"; tanpa tag → "Tanpa tag" 9.5 Medium `#9CA3AF`. Di kanan: 5 pip kelengkapan 7px (mulai x = 282−12−61, y=84) + angka "n/5" 9 SemiBold.
- **Divider** y=102 `#0000000F` dari x=12 sampai 270.
- **Footer** — kiri: teks 9.5 Medium `#6B7280` di (12,112): `2 jam lalu · 7×` (atau "Belum dibuka"). Kanan, y=107: pill utama 60×25 (file hilang: 88×25 "Perbaiki") + 3 tombol ikon bulat 24px (Salin, Edit, Hapus) celah 5–6, inset kanan 12. Pill "Buka": lime, ikon `arrowUpRight` + teks Bold 10.5. Pill "Perbaiki": lime, ikon `edit` + teks Bold 10.5. Tombol ikon: bg `#EEF1F4`, ikon `#374151` (Hapus `#C0263A`).

#### Mode List — baris 1164×52

- 7 baris terlihat, x = 16, y = 50 + i·57; radius 14, fill & border sama dengan kartu grid.
- Badge tipe 34×34 di (10,9); nama 12.5 Bold di (54,7) lebar 240; pekerjaan 10 Medium di (54,24) lebar 240.
- Kolom status: badge tinggi 20 di (306,8); teks terakhir dibuka 9.5 Medium `#6B7280` di (306,31).
- Kolom lokasi: path ringkas Consolas 10 di (470,9) lebar 300 + ikon copy (`#6B7280`, merah untuk file hilang) di (776,9); baris tag (maks 4 chip tinggi 18 radius 9, lebar = max(28, ⌊len·5.0⌋+14), jarak 4) di (470,27), "+N" atau "Tanpa tag".
- Kolom pemakaian: `Dibuka 7×` 10 SemiBold `#141718` di (820,8) (0 → "Belum dibuka" `#6B7280`); 5 pip kelengkapan + `n/5` di (820,31).
- Aksi di y=13 rata kanan (inset 12): pill "Buka" 60×25 / "Perbaiki" 88×25 + Salin, Edit, Hapus 24px.

#### Lokasi ringkas (`shortLocation`)

Path/URL penuh tetap disimpan di database dan yang disalin oleh tombol Salin; preview memakai bentuk ringkas agar muat satu baris:
- Lokal: buang awalan `C:\Users\<user>\Documents\Kerja\` → `…\Penjualan\rekap-penjualan-q4.xlsx` (path lain, mis. `D:\Arsip\…`, tampil utuh).
- Google Sheets: `docs.google.com/spreadsheets/d/<6 char pertama>…<4 char terakhir>/edit`.
- Link lain: tanpa `https://`; bila > 46 karakter, `host/…/<segmen terakhir>` (mis. `onedrive.live.com/…/produksi-bulanan.xlsx`, `docs.google.com/…/edit`).
- Di React: atribut `title` = lokasi penuh (tooltip) pada teks path; tombol Salin selalu menyalin nilai penuh.

#### 5 pip kelengkapan (adaptasi ringkas MilestoneSteps)

- Lima pip berurutan = kriteria Nama, Pekerjaan, Lokasi, Tag, Catatan (urutan & aturan sama dengan MilestoneSteps di PRD). `done` → lingkaran 7px lime dengan border `#7DB81C`; `error` (hanya Lokasi saat file hilang) → merah `#FF4D5E` border `#D93647`; `todo` → putih border `#BFC7D1`.
- Angka `n/5` 9 SemiBold: `#3E6B0E` bila 5/5, `#C0263A` bila ada error, `#946200` selain itu.
- Versi stepper lengkap (node 18px + label + hint) tetap ada di board **09 Design System**; di aplikasi dipakai bila nanti ada panel detail/ekspansi kartu.

## Token warna

| Token | Hex | Pemakaian |
| --- | --- | --- |
| Lime | `#B4FF29` | Aksen, CTA utama, pill nav/tab/toggle aktif, progress, fokus |
| Ink | `#141718` | Latar tablet, teks di atas lime, latar notch |
| Card | `#1C2022` | Kartu gelap, modal, drawer, input |
| Inner | `#181B1C` | List di drawer, kartu stepper |
| Light | `#F4F5F7` | Panel utama, nav pill, tombol "Cek lokasi" |
| Muted | `#9CA3AF` | Teks sekunder di latar gelap |
| Soft | `#D1D5DB` | Teks nilai di kartu gelap |
| Purple | `#C58BFF` | Status Link |
| Amber | `#FFD24D` | Belum dicek, perhatian 50–79% |
| Red | `#FF4D5E` | File hilang, error, kritis <50% |
| Blue | `#7CC4FF` | Chip pekerjaan, badge CSV |
| Teal / Pink | `#5EEAD4` / `#FF9BC2` | Chip pekerjaan (5–6) |

Warna status (`scripts/design/kit.mjs`):

| Status | Label | Teks gelap | Badge lembut (di kartu putih) |
| --- | --- | --- | --- |
| ok | Terverifikasi | `#B4FF29` | bg `#EAF7D2`, teks `#3E6B0E`, dot `#7DB81C`, border `#B4FF2973` |
| link | Link | `#D3ADFF` | bg `#F0E6FF`, teks `#6B3FBF`, dot `#9B6BE0`, border `#C58BFF59` |
| missing | File hilang | `#FF8A94` | bg `#FFE4E6`, teks `#C0263A`, dot `#FF4D5E`, border `#FF4D5E4D` |
| unchecked | Belum dicek | `#FFD24D` | bg `#FFF3D1`, teks `#946200`, dot `#E0A100`, border `#FFD24D66` |

Badge tipe file (34×34 di kartu/baris, 36×36 di board): XLSX/XLS `#DCFCE7`/`#166534` · CSV `#DBEAFE`/`#1D4ED8` · GS `#D7F5E4`/`#0B7A43` · LINK `#EDE4FF`/`#6D3FD1`.

## Tipografi

- Produksi: **Plus Jakarta Sans** (judul, angka besar, label tombol) + **Inter** (isi, label kecil) + monospace sistem/Consolas untuk path. Keduanya di-bundle via `@fontsource-variable`; angka memakai `tabular-nums`.
- Di FigCraft, Plus Jakarta Sans belum terpasang sehingga digambar dengan **Figtree**; Inter dan Consolas tersedia.
- Skala v2: judul halaman 28 Bold (−0.6) · KPI 23 Bold (−0.6) · persentase 25 Bold (−0.8) · judul modal/drawer 20–21 Bold · judul panel 15 Bold · judul kartu/baris 12.5 Bold · nama di drawer 11.5 Bold · isi/catatan 11.5–12.5 Regular (lh 150%) · label kecil 10–11.5 Medium/SemiBold · mikro 9–9.5 SemiBold (+0.6–0.8 uppercase) · path kartu Consolas 9, path baris Consolas 10.
- Di kode: Figtree → `'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', sans-serif`; Inter → `'Inter Variable', Inter, sans-serif`; mono → `Consolas, 'Cascadia Mono', monospace`.

## Widget gerak (W-01…W-04, dari PRD)

Frame statis menunjukkan nilai akhir. Perilaku saat implementasi — tetap hanya dipicu perubahan nilai, tanpa loop:

1. **OdometerNumber** (angka KPI, persentase kesiapan, `n item`, jumlah baris/bar, angka `n/5` opsional): digit bergulir `spring` 0.5–0.7 dtk, stagger 0.035 dtk/digit dari kanan, lebar digit tetap (`tabular-nums`); nilai awal mount tanpa animasi.
2. **ProgressRing** (38px di kartu ringkas; 40px di produksi, stroke 3.5, round cap): busur mengisi `soft` ±0.7 dtk; warna lime ≥80%, amber 50–79%, merah <50%; 0% tanpa busur dengan track `#2A2F33`.
3. **SegmentedMeter** (20 sel, 456×8, celah 3, radius 2.5): proporsi sel = `ok+link` / `unchecked` / `missing` pada dataset terfilter, pembulatan sisa terbesar, tiap status yang ada minimal 1 sel; warna `hexmix(base → aksen)` 0.32→1.0 per kelompok (base `#1E2622`/`#2A281F`/`#2A1C1F`, aksen `#B4FF29`/`#FFD24D`/`#FF4D5E`); kosong = 20 sel `#202528`; sel muncul berurutan 18 ms saat dataset berubah.
4. **MilestoneSteps** (5 kriteria) → di layar utama dipadatkan menjadi **5 pip + n/5** di setiap kartu/baris (warna & status sama: `done` lime, `error` merah hanya untuk Lokasi bila file hilang, `todo` kosong; transisi `spring`, warna 0.35 dtk). Stepper lengkap 18px dengan konektor & hint tersedia untuk panel detail bila diperlukan.
5. `prefers-reduced-motion` → semua nilai akhir tampil seketika.

## Interaksi layar utama (semantik yang perlu diimplementasikan)

- **Nav pill** (Semua / Lokal / Link / Sering Dibuka / Perlu Dicek): ganti view; pill lime bergeser (`spring`). Judul halaman ikut berubah: "Semua Spreadsheet", "File Lokal", "Link Online", "Sering Dibuka", "Perlu Dicek".
- **Toggle Grid/List**: hanya mengubah cara panel menampilkan dataset terfilter; pilihan disimpan di `localStorage`.
- **Klik kartu/baris**: memilih entri (state terpilih: border lime 1.5px + shadow `#7DB81C40`, belum digambar). `Enter` pada entri terpilih atau klik "Buka" → buka file/link. Klik ganda kartu = buka. Panah kiri/kanan/atas/bawah memindah seleksi di grid, atas/bawah di list.
- **Tombol aksi di kartu/baris** (stopPropagation): Salin = salin lokasi penuh + toast "Lokasi disalin"; Edit = modal edit; Hapus = dialog konfirmasi; "Buka" = buka file/link (server memeriksa ulang file lokal; bila hilang → status jadi `missing`, toast error, kartu berubah merah); "Perbaiki" (file hilang) = modal edit fokus ke field lokasi (atau "Perbarui lokasi").
- **Notch tab**: filter status (Semua / Terverifikasi = ok+link / File Hilang = missing). Hitungan dihitung dari dataset setelah view + pencarian + dropdown, sebelum filter notch. Default "Semua", kecuali view Perlu Dicek → "File Hilang".
- **Sort** (tombol 36px): default Terakhir dibuka (terbaru dulu; belum pernah di bawah; lalu nama A–Z); Sering Dibuka terkunci `open_count` menurun lalu terakhir dibuka, maks 10. Menu sort terbuka belum digambar (popover gelap radius 16, 4 opsi, centang lime).
- **Ekspor CSV** (ikon download di header panel): ekspor dataset terfilter saat ini; **Reset** (ikon refresh): kosongkan pencarian, dropdown, notch ke default, sort ke default.
- **Scroll**: area konten panel (mulai y=48) scroll vertikal; header panel & notch tetap.

## Data fixture desain (11 entri — sama dengan yang akan dipakai `npm run seed`)

| # | Nama | Pekerjaan | Tipe | Status | Tag | Catatan | Buka | Terakhir | Kriteria |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Rekap Penjualan Q4 | Laporan Penjualan Q4 | lokal XLSX | ok | penjualan, q4, final | ada | 7 | 2 jam lalu | 5/5 |
| 2 | Anggaran Operasional 2027 | Anggaran 2027 | link GS | link | anggaran, 2027 | ada | 5 | Kemarin | 5/5 |
| 3 | Rekap Biaya Perjalanan | Reimbursement | lokal XLSX | ok | — | ada | 2 | 3 hari lalu | 4/5 (Tag) |
| 4 | Rencana Capex 2027 | Anggaran 2027 | link GS | link | capex, 2027 | kosong | 1 | 4 hari lalu | 4/5 (Catatan) |
| 5 | Target vs Realisasi | Laporan Penjualan Q4 | lokal XLSX | ok | penjualan, target | ada | 3 | 5 hari lalu | 5/5 |
| 6 | Checklist Onboarding | Administrasi HR | link GS | link | hr, onboarding | ada | 2 | 1 minggu lalu | 5/5 |
| 7 | Absensi Karyawan Desember | Administrasi HR | lokal XLSX | ok | hr, absensi, desember | ada | 4 | 2 minggu lalu | 5/5 |
| 8 | Produksi Bulanan | Produksi & HPP | link LINK (OneDrive) | link | produksi, bulanan | ada | 1 | 3 minggu lalu | 5/5 |
| 9 | Stok Opname Oktober | Manajemen Stok | lokal XLSX | ok | stok, opname | ada | 1 | 1 bulan lalu | 5/5 |
| 10 | Rekap Lembur November | Administrasi HR | lokal XLSX | missing | hr, lembur, november | ada | 0 | belum pernah | 4/5 (Lokasi) |
| 11 | Stok Gudang 2025 | Manajemen Stok | lokal XLSX | missing | stok, arsip | kosong | 0 | belum pernah | 3/5 (Lokasi, Catatan) |

Path/URL lengkap, tanggal dibuat/diperbarui, dan `lastLabel` ada di `scripts/design/data.mjs`; "hari ini" untuk label relatif = 29 Des 2026. Path lokal #1–#9 dan #10–#11 tidak harus ada di disk saat seed (seed membuat dataset yang sama; status ok/link/missing tersimpan di DB, verifikasi berikutnya memeriksa disk).

### Angka yang dihasilkan per view (harus cocok dengan implementasi `selectors.ts`)

| View | Dataset | KPI | 3 bar teratas | Chip | Kesiapan | Tab notch (Semua/Terverifikasi/File hilang) |
| --- | --- | --- | --- | --- | --- | --- |
| Semua | 11 | 11 · 7 · 4 | Administrasi HR 3 (100%), Anggaran 2027 2 (67%), Laporan Penjualan Q4 2 (67%) | AH, A2, LP, MS +2 | 50/55 = **91%** Sehat, 16 lime + 4 merah | 11 / 9 / 2 |
| Lokal | 7 | 7 · 5 · 2 | Administrasi HR 2, Laporan Penjualan Q4 2, Manajemen Stok 2 (100%) | AH, LP, MS, RE · "4 pekerjaan" | 31/35 = **89%** Sehat, 14 lime + 6 merah | 7 / 5 / 2 |
| Link | 4 | 4 · 3 · 1 | Anggaran 2027 2 (100%), Administrasi HR 1 (50%), Produksi & HPP 1 (50%) | A2, AH, PH · "3 pekerjaan" | 19/20 = **95%** Sehat, 20 lime | 4 / 4 / 0 |
| Sering Dibuka | 9 (entri dengan open_count > 0) | 9 · 26 · 2,9× | Administrasi HR 2, Anggaran 2027 2, Laporan Penjualan Q4 2 (100%) | AH, A2, LP, MS +2 | 43/45 = **96%** Sehat, 20 lime | 9 / 9 / 0 |
| Perlu Dicek | 2 | 2 · 2 · 2 | Administrasi HR 1, Manajemen Stok 1, — 0 | AH, MS · "2 pekerjaan" | 7/10 = **70%** Perlu perhatian, 20 merah | 2 / 0 / 2 |

Aturan turunan yang dipakai desain (tiru di `src/lib/selectors.ts`):

- **Tab notch**: Semua = jumlah dataset; Terverifikasi = status `ok` atau `link`; File Hilang = status `missing`.
- **Persentase Kesiapan**: `round(Σ kriteria terpenuhi / (5 × jumlah entri) × 100)`, 0% bila kosong. Ambang badge: ≥80 Sehat (lime), 50–79 Perlu perhatian (amber), <50 Kritis (merah); kosong → "Belum ada data" abu.
- **Bar pekerjaan**: hitung jumlah entri per pekerjaan pada dataset terfilter; urut jumlah menurun lalu nama A–Z; ambil 3; isi bar = jumlah / jumlah terbanyak (0 entri → label "—", 0).
- **Chip pekerjaan**: 4 teratas dengan urutan yang sama; inisial = huruf pertama dua kata pertama (atau 2 huruf pertama bila satu kata); "N pekerjaan" bila semua muat, "+N pekerjaan lain" bila sisa.
- **Rata-rata Dibuka** = total `open_count` / jumlah entri yang ditampilkan, 1 desimal dengan koma (mis. `2,9×`), `0×` bila kosong.
- **Urutan**: default Terakhir dibuka (terbaru dulu; belum pernah di bawah; lalu nama A–Z). Sering Dibuka: `open_count` menurun lalu terakhir dibuka, maks 10.
- **Filter aktif**: badge hanya menghitung pencarian + dropdown pekerjaan/status/tag (bukan view, sort, atau tab notch).
- **Lokasi ringkas**: lihat `shortLocation()` di atas; jangan pernah memotong nilai yang disalin/di-export.

## Salinan / teks penting

- Judul halaman = judul panel: Semua → "Semua Spreadsheet"; Lokal → "File Lokal"; Link → "Link Online"; Sering Dibuka → "Sering Dibuka"; Perlu Dicek → "Perlu Dicek". Badge jumlah: `11 item`, `0 item`, dst.
- Label KPI per view sesuai PRD FR-02 (lihat tabel di atas).
- Filter bar: "Active filters" + badge; dropdown "Semua pekerjaan", "Semua status", "Semua tag"; search placeholder "Cari nama, pekerjaan, tag, path…".
- Kartu/baris: "Terakhir dibuka" → `2 jam lalu · 7×`, "Belum dibuka"; "Dibuka 7×" (list); aksi "Buka" / "Perbaiki"; tombol ikon dengan `aria-label`: "Salin lokasi", "Edit spreadsheet", "Hapus spreadsheet".
- Empty state pencarian (frame 07): ikon search dalam lingkaran 68px `#E6E9EE`, judul "Tidak ada spreadsheet yang cocok" (Figtree Bold 19), deskripsi "Coba kata kunci lain, atau reset filter untuk melihat semua spreadsheet yang tercatat.", tombol gelap "Reset filter" (144×36, ikon refresh lime) + tombol putih "Tambah spreadsheet" (188×34, border `#1417181F`).
- Empty state database kosong (FR-13, belum ada frame): susunan sama, judul "Belum ada spreadsheet tercatat", deskripsi "Tambahkan spreadsheet pertama Anda untuk mulai mengelola dan mengakses semua link kerja dalam satu tempat.", tombol lime "Tambah spreadsheet pertama".
- Modal tambah/edit: judul "Tambah Spreadsheet" / "Edit Spreadsheet", subjudul "Catat lokasi spreadsheet untuk pekerjaan ini."; field Nama spreadsheet, Pekerjaan / proyek (`wajib`), Tipe lokasi (toggle Lokal/Link), Path file (`Path absolut Windows`; untuk Link: "URL lengkap (http/https)"), Tag (`Pisahkan dengan koma`), Catatan (`Opsional`); callout "Setelah disimpan, entri langsung terpilih dan siap dibuka."; tombol "Batal" & "Simpan Spreadsheet" (edit: "Simpan Perubahan").
- Drawer (frame 10): judul "Aktivitas", subjudul "Jejak nyata dari data yang tersimpan di database lokal.", tab pill "Aktivitas / Data & Backup / Tentang", seksi "5 TERAKHIR DIBUKA", "5 PALING SERING DIBUKA", "PERLU DICEK · FILE HILANG"; footer "Dihitung langsung dari database lokal · 11 entri".
- Toast sukses: fill `#1C2022`, border lime 40%, ikon centang dalam lingkaran lime 10%, teks 11.5 SemiBold, tombol tutup; contoh "Verifikasi selesai · 9 lokasi sehat, 2 file hilang." Error: border `#FF4D5E`, ikon alert `#FF8A94`; Info: border `#FFFFFF26`, ikon info. Posisi bawah tengah, radius 22, lebar mengikuti isi (maks ±420).

## State yang belum digambar (ikuti pola frame yang ada)

- **Kartu/baris terpilih**: border lime 1.5px + shadow `0 6 16 #7DB81C40` (kartu putih tetap); di mode list baris terpilih memakai perlakuan sama. Kartu/baris hover: shadow naik sedikit + border `#0000001F`.
- **Modal Edit**: sama seperti frame 08, judul "Edit Spreadsheet", field terisi dari entri yang dipilih, tombol "Simpan Perubahan".
- **Konfirmasi hapus**: modal 440px, radius 24, ikon tempat sampah dalam lingkaran `#FF4D5E1F`, judul "Hapus spreadsheet ini?", teks menyebut nama + pekerjaan, catatan "File asli di disk/link tidak tersentuh.", tombol "Batal" (ghost) dan "Hapus permanen" (fill `#FF4D5E`, teks putih). Setelah dihapus: entri berikutnya/sebelumnya terpilih, atau empty state; toast "Spreadsheet dihapus".
- **Drawer tab Data & Backup**: dua tombol pill "Ekspor JSON" (lime) & "Impor JSON" (ghost), info jumlah entri dan lokasi penyimpanan `Postgres · Supabase · per workspace` (dulu `data/sheetfinder.db` di era SQLite) dalam blok monospace. **Tab Tentang**: versi, atribusi UI referensi (MIT) & widget (live-activity-widgets), daftar pintasan.
- **Toast error/info** dan **menu sort terbuka** (popover gelap radius 16 di bawah tombol sort, 4 opsi, opsi aktif bercentang lime).
- **Loading**: skeleton abu `#1C2022`/`#252A2E` pada kartu/baris; **error API**: panel "Tidak dapat terhubung ke server lokal" + tombol "Coba lagi".
- **Badge status `unchecked`** ("Belum dicek"): sudah ada di Design System; dipakai saat file lokal belum diverifikasi (mis. setelah impor JSON).

## Catatan & keputusan yang perlu dikonfirmasi

1. **Seed 11 entri**, bukan 10 seperti catatan FR-13 di PRD, supaya view Perlu Dicek menampilkan kesiapan 70% (amber) dan kedua jenis error terlihat. Bila tetap ingin 10, hapus entri #9 (Stok Opname Oktober) dan hitung ulang angka.
2. **"Terverifikasi"** di tab notch mencakup entri link (status `link`), sesuai tab "Terverifikasi · 9".
3. **Rata-rata Dibuka** memakai total dibuka ÷ entri yang ditampilkan (bukan ÷ semua entri).
4. **Kartu detail lama dihapus** dari layar utama. Semua data penting ada di preview kartu/baris; field Catatan dan tanggal Dibuat/Diperbarui hanya terlihat di modal Edit (atau tooltip). Kalau ingin catatan juga bisa dibaca cepat tanpa membuka modal, opsi termurah adalah popover detail saat klik kanan / tombol info — belum digambar.
5. Tombol "Pilih file…" (dialog Windows) belum ada di desain — tetap fase 2 sesuai PRD.
6. Nama produk masih "SheetFinder" (lihat pertanyaan terbuka PRD).
7. **Backend (pasca-desain)**: data tidak lagi di SQLite lokal, melainkan Supabase Postgres per workspace tanpa akun (`X-Workspace-Id`); drawer menampilkan "Dihitung langsung dari database · 11 entri" dan "Postgres · Supabase · per workspace". Tombol "Salin Link Workspace" dan "Reset workspace" ditambahkan di header. Lihat README untuk detail.
