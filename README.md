# SheetFinder

Katalog spreadsheet kerja — file lokal Windows atau link online — untuk mencatat nama, pekerjaan/proyek, lokasi, kelengkapan data, dan membukanya langsung dari satu layar. Data disimpan di **Supabase Postgres** per workspace tanpa akun: kunjungan pertama otomatis membuat workspace (UUID tersimpan di browser), dan perangkat lain yang membuka link workspace yang sama melihat data yang sama. Backend berjalan lokal di Windows maupun sebagai fungsi serverless di Vercel.

Antarmuka berbahasa Indonesia dan memakai ulang bahasa visual gelap layar penuh + aksen lime dari [`salesforce_financial_dashboard`](https://github.com/LALUARIFTA/salesforce_financial_dashboard) (MIT). Seluruh font, ikon, dan aset di-bundle lokal — tidak ada permintaan ke CDN atau layanan luar.

## Fitur

- **Layar penuh & responsif**: seluruh antarmuka mengisi viewport browser (tanpa bingkai tablet atau panggung berskala tetap). Satu kartu statistik lebar penuh (sejajar bar filter dan panel daftar: tiga baris statistik | Heat Calendar | Kalender & Jam) dengan divider tipis, filter, dan panel daftar melebar mengikuti jendela; panel daftar menggulir di dalam layar, dan pada jendela sempit/pendek halaman beralih ke gulir biasa tanpa ada kontrol yang bertumpuk.
- **Satu layar, empat view**: Semua, Link, Cloud, Sering Dibuka — masing-masing dengan label KPI dan tab notch sendiri. **Link** menampilkan semua entri berupa link online; **Cloud** khusus link penyimpanan cloud: file/folder Google Drive (`drive.google.com` / `docs.google.com/drive`), OneDrive, SharePoint, dan Dropbox (link Google Sheets/Docs/Slides/Forms, form builder, dan tautan lain tetap di Semua dan Link); **Sering Dibuka** menampilkan maksimal 10 entri yang paling sering dibuka.
- **Deteksi link otomatis**: ikon kartu/baris dikenali dari URL tanpa konfigurasi — logo Google Sheets, Google Drive, Google Docs, Google Slides, Google Forms (termasuk `forms.gle`), Cognito Forms, Microsoft Forms, Jotform, Typeform, OneDrive, SharePoint, Dropbox, Airtable, Notion, Miro, Canva, atau ikon link umum; entri file lokal lama tetap memakai badge ekstensi (`XLSX`, `CSV`, …).
- **Grid / List**: panel daftar penuh dengan toggle tampilan (pilihan disimpan di `localStorage`). Setiap kartu/baris menampilkan badge tipe, nama, pekerjaan, status lokasi, lokasi ringkas, tag, 5 pip kelengkapan (`n/5`), terakhir dibuka / jumlah dibuka, dan tombol aksi. Di mode Grid kartu selebar 282px tersusun rapi dan baris terakhir yang tidak penuh selalu rata tengah, jadi tidak ada "slot kosong" yang membuat tampilan timpang.
- **Pencarian & filter**: cari nama/pekerjaan/tag/teks todo/path, dropdown pekerjaan/status/tag berdesain SheetFinder (bukan popup bawaan browser) dengan navigasi keyboard penuh dan tombol kelola di samping filter pekerjaan, tab notch Semua / Terverifikasi / File Hilang, empat urutan (Terakhir dibuka, Nama A–Z, Pekerjaan A–Z, Terbaru ditambahkan), plus reset filter.
- **Kelola pekerjaan / proyek**: tombol roda gigi di samping dropdown pekerjaan membuka dialog **Kelola Pekerjaan** — tambah pekerjaan baru, ganti nama inline (Enter simpan, Esc batal), dan hapus. Pekerjaan yang masih dipakai spreadsheet wajib dipindahkan dulu ke pekerjaan tujuan sebelum dihapus; spreadsheet-nya tidak ikut terhapus. Nama unik tanpa membedakan huruf besar/kecil, dan perubahan langsung berlaku di filter, formulir, KPI, serta saran isian pekerjaan.
- **Aksi**: Buka (file lokal lewat aplikasi default Windows / link di tab baru), Perbaiki untuk file hilang (modal edit fokus ke path), Salin lokasi, Edit, Hapus dengan konfirmasi. Klik kartu/baris (di luar tombol aksi) membuka **popup todolist** entri tersebut.
- **Konfirmasi di dalam UI** (tanpa dialog bawaan browser): hapus entri, hapus pekerjaan (termasuk pilihan "Pindahkan ke" bila masih dipakai), reset workspace, impor backup, dan menutup formulir tambah/edit yang masih punya perubahan belum disimpan ("Tutup formulir?" dengan pilihan "Kembali mengedit" / "Buang perubahan").
- **Workspace tanpa akun**: kunjungan pertama memanggil `POST /api/workspace/init` dan menyimpan UUID workspace di `localStorage` (`sheetfinder.workspace.v1`); setiap panggilan API membawa header `X-Workspace-Id`. Tombol **Salin Link Workspace** menyalin `/?w=<uuid>` untuk membuka workspace yang sama di browser/perangkat lain (toast "Workspace dari link diterapkan" saat link dibuka). Tombol **Reset workspace** di kanan atas (dengan `role="alertdialog"`) melupakan workspace ini di browser lalu membuat workspace baru yang kosong — data workspace lama tidak dihapus dan tetap bisa dibuka lewat link lamanya.
- **Validasi link Google Drive / OneDrive**: URL Google Sheets/Docs/Slides/Drive harus memuat id file yang dikenali (selain form/folder), dan tautan OneDrive/SharePoint harus punya path atau parameter — selain itu formulir menampilkan pesan khusus (mis. "Link Google Drive tidak dikenali…"), bukan sekadar "URL tidak valid".
- **Loader splash (Kokonut UI Loader)**: sebelum masuk ke SheetFinder, layar penuh menampilkan loader 4 ring berputar dengan judul **"Menyiapkan workspace..."** dan subjudul "Mohon tunggu, kami menyiapkan semuanya untuk Anda." selama workspace disiapkan (init workspace / pemuatan data pertama / ganti workspace). Komponen diadaptasi dari Kokonut UI Feedback `loader` (`src/components/kokonutui/loader.tsx`, props `title`, `subtitle`, `size` sm/md/lg) dengan CSS `.sf-loader*` tanpa ketergantungan Tailwind/shadcn; animasi menghormati `prefers-reduced-motion`.
- **Panel statistik 3 kolom dalam satu kartu** (gaya kartu tipis Kokonut UI Activity Terrain, tema gelap lime): ketiga widget digabung dalam **satu body card** `.summary-row` dengan **lebar penuh** (`width: 100%`, tanpa `max-width`, sama lebar dan sejajar dengan bar filter serta grid spreadsheet di bawahnya) dan **tinggi ringkas** (~145px di desktop, turun ~28% dari 201px; padding 6px x 12px, gap rapat). Tiap widget transparan tanpa border/background sendiri; antar bagian dipisahkan **garis divider vertikal tipis** `rgba(255,255,255,0.1)` (`--stats-divider`, border-white/10). Kolom kiri (compact): **3 baris statistik** rapat ke bawah - **Total Spreadsheet** (angka + label pekerjaan terbanyak + chip avatar pekerjaan yang bisa diklik untuk memfilter), **File Cloud** (nama baru dari File Lokal; angka dan konteks pekerjaan tetap sama), **Link Online** (angka + label pekerjaan terbanyak) - tanpa card per baris, ikon 24px dan angka 18px, hanya divider horizontal tipis di antara baris. Kolom tengah (fleksibel): **Heat Calendar** ringkas (lihat poin Heatmap). Kolom kanan (compact): **Waktu lokal** - jam digital 22px + badge tanggal/hari bertumpuk rapat (gap 4px, ikon 22px) sehingga tinggi kolom kanan mengikuti tinggi heatmap. Semua kartu dihitung dari dataset terfilter (`Summary.kpis`), jadi ikut berubah saat view, pencarian, dropdown, atau filter prioritas aktif. Responsif: <=1024px kalender turun ke baris sendiri (divider horizontal), <=760px ketiganya menumpuk vertikal dengan divider horizontal, baris statistik lebih pendek lagi (ikon 22px, chip 15px) sehingga tinggi kartu di ponsel ~322px (turun ~30% dari ~462px) dan area file tetap terlihat, tanpa overflow horizontal.
- **Heatmap Aktivitas (Heat Calendar)**: panel tengah memakai komponen **Heat Calendar** dari [21st.dev/@starc007](https://21st.dev/@starc007/components/heat-calendar) (MIT, beUI) yang disalin ke `src/components/ui/heat-calendar.tsx` + `src/components/ui/heat-calendar-utils/*` (shadcn structure). Grid mingguan ala GitHub: kolom = minggu (Senin-Minggu, minggu terlama di kiri), 7 baris hari, berakhir di hari terakhir data server (UTC); kotak grid diperkecil menjadi 11px dengan gap 1.5px, baris label bulan dipadatkan (8px) dan legenda Sedikit-Banyak dirapatkan (margin 2px, swatch 10px) agar tinggi heatmap turun ke ~96px tanpa scroll. Jumlah minggu menyesuaikan lebar panel (8-48 minggu, ~1 tahun data; 48 di desktop, 27 di ponsel) sehingga lebar penuh kartu terisi rapi. **Tidak ada tanggal/angka di dalam kotak** - setiap kotak hanya warna; tanggal dan jumlah update muncul di tooltip saat hover/fokus, klik pertama memilih hari (tekan lagi/Esc menghapus), klik kedua membentuk rentang dengan total update + jumlah hari, dan legenda Sedikit-Banyak (5 level) bisa diklik untuk menyaring satu level. Skala warna **absolut 0..25 update per hari**: 0 update = kotak gelap/kosong; kurang dari 25 update makin terang proporsional (`intensity = jumlah update / 25`, semua jumlah > 0 tetap menyala minimal level 1); **25 update atau lebih = lime paling terang** (level 4, disaturasi di 25). Satu hue dari token tema `--heat-accent` (lime di tema gelap, hijau tua di `.light`); teks/legenda memakai `--foreground`/`--muted-foreground` tema aktif. **Aturan hitungan**: file dibuka **dan** (a) fingerprint isi terbaca dan hash-nya berbeda dari revisi terakhir -> update valid; atau (b) isi tidak bisa dibaca (link Google Sheets/Drive privat yang mengembalikan halaman login, OneDrive/Dropbox/tautan umum, file lokal di server tanpa akses disk) -> setiap pembukaan dihitung sebagai update aktivitas (fallback, migrasi `006_activity_open_fallback.sql`). Bila fingerprint terbaca dan hash sama (buka tanpa perubahan isi), hanya `open_count` yang naik dan heatmap tidak bertambah. Deteksi perubahan terpisah dari UI di `shared/file-content.js` (`hasContentChanged`, `hashCells`, `diffCells`, pembaca `.xlsx` `shared/xlsx.js`) dan `server/content.js`; bucket per hari disimpan di tabel `activity_days` lewat RPC `sf_record_content_update` dan dibaca `GET /api/activity`, lalu dipetakan ke intensitas 0..1 oleh `src/lib/heatmap.ts` (`buildHeatCalendar`, `HEAT_FULL_BRIGHT_COUNT = 25`).
- **Kalender & Jam**: bagian kanan kartu statistik berisi jam lokal 24 jam `HH:MM:SS` (berjalan tiap detik) dan badge tombol tanggal (nama hari + tanggal lengkap Indonesia) yang tersusun vertikal rapat (gap 4px, jam 22px, badge ringkas) mengikuti tinggi heatmap. Kalender shadcn/ui (`src/components/ui/calendar.tsx`, react-day-picker) tersembunyi sampai tombol tanggal diklik, lalu muncul sebagai popover dengan dropdown bulan/tahun (`captionLayout="dropdown"`), locale Indonesia, Senin sebagai kolom pertama, serta tema gelap lime SheetFinder. **Memilih tanggal di kalender tidak menutup kalender** - tanggal terpilih langsung diperbarui di tombol dan kalender tetap terbuka; kalender baru menutup kembali saat memilih tanggal hari ini (sel hari ini) atau menekan tombol **"Hari ini"** (yang muncul saat bulan/tahun atau tanggal bukan hari ini), klik tombol tanggal, klik di luar, atau Escape. Popover tidak terpotong dan posisinya menempel di bawah kartu.
- **Eye tracker (Bencho, MIT)**: bola mata kecil `src/components/EyeTracker.tsx` (komponen `EyeTracker`, sumber Bencho — bencho.dev/licence) dipasang di tengah bar menu (antara tab **Link** dan **Cloud**) di dalam pill navigasi yang sama, ukuran 64px (lebih tinggi dari baris tab 32px dan pill 40px) sementara pill tetap mengikuti tinggi teks/tab saja (40px) dan bola meluap vertikal keluar pill (overflow visible, tanpa card/latar sendiri); mata mengikuti kursor di seluruh area halaman web, berkedip sendiri, dan bereaksi saat diklik (gelembung obrolan singkat). Indikator lime tab tetap meluncur dengan efek pegas/liquid di belakangnya. Token Bencho dipetakan ke token SheetFinder di root `.eyt` (tidak ada global baru): `--fill-slab` → `--ink` (badan bola hitam), `--fill-on` → `--lime` (mata hijau), `--bg` → `--background` (ground); `--card`, `--font-ui`, dan `--ink` memakai global proyek yang sudah ada. Tanpa dependency tambahan (hanya React).
- **Glyph Ember (background kotak file)**: api ASCII (ember) naik dari dasar panel file; mengisi **seluruh container file** (lebar 100%, tinggi 100% — setinggi container, bukan strip) sebagai layer paling belakang panel (`z-index: 0`, elemen pertama), sehingga kartu spreadsheet (`panel-body` + kartu `z-index: 1`), fade (`2`), dan header/notch/tools (`3`) selalu berada di atasnya dan tidak pernah tertutup. Komponen `src/components/ui/glyph-ember.tsx` adalah salinan proyek yang API-compatible dengan React Bits Pro **Glyph Ember** (30 prop terdokumentasi, canvas 2D, zero dependency) karena registry `@reactbits-starter/glyph-ember-tw` memerlukan license key React Bits Pro yang tidak tersedia. Dipakai dengan konfigurasi persis `<GlyphEmber backgroundColor={"#ffffff"} />` (mode `auto` → `ink` karena latar putih: glyph api ungu/pink `#7B3DFF` → `#FF7AD9` di atas putih, dasar api putih membara); gelombang api, percikan, asap, dan flicker berjalan otomatis; root `pointer-events: none` lewat pembungkus `.file-ember` sehingga tidak menghalangi klik/scroll; anak konten bisa diletakkan di atas canvas lewat `children`.
- **Todolist (menggantikan Catatan)**: setiap entri punya checklist `{id, text, done}`. Klik kartu/baris membuka popup detail berisi ringkasan entri, tombol **Buka link**, dan todolist yang bisa ditambah (Enter / tombol +), dicentang selesai, diedit teksnya inline, dan dihapus; perubahan disimpan lewat tombol **Simpan Perubahan** (PATCH), dengan konfirmasi bila ditutup saat ada perubahan belum disimpan. Formulir Tambah/Edit memakai editor todolist yang sama (menggantikan textarea Catatan). Catatan lama (data lama/backup lama) otomatis dikonversi menjadi todo (satu todo per baris) — di database lewat migrasi `002_todos.sql`, dan saat impor backup lama.
- **Prioritas file (4 level badge)**: setiap entri punya prioritas `urgent` / `penting` / `biasa` / `nanti` dengan label badge shadcn **Urgent**, **Penting**, **B aja**, **Ntar lagi** tanpa ikon/emot. Warna mengikuti logika psikologis dan tema: Urgent merah (destructive, tindakan segera), Penting amber (perhatian), B aja abu-abu netral (secondary), Ntar lagi biru outline (ditunda). Semua kartu/baris menampilkan badge prioritas; formulir Tambah/Edit memakai pemilih pill badge seperti contoh shadcn Badge, dan popup detail (klik kartu/baris) bisa mengubah prioritas lalu **Simpan Perubahan**. Notch di atas panel daftar kini berisi empat tombol badge prioritas (Urgent/Penting/B aja/Ntar lagi) dengan jumlah file masing-masing; klik badge langsung memfilter daftar ke prioritas itu, klik lagi badge yang sama menghapus filter prioritas (kembali menampilkan semua). Data lama `normal` otomatis dipetakan ke `biasa` ("B aja") lewat migrasi `004_priority_levels.sql`.
- **Verifikasi lokasi**: tombol verifikasi di bar (dan di drawer Data & Backup) memeriksa ulang file lokal lama di disk dan memperbarui statusnya.
- **Data & backup**: ekspor CSV dataset terfilter, ekspor JSON seluruh koleksi, impor JSON mode merge (tidak pernah menimpa atau menghapus).
- **Widget gerak** (OdometerNumber, ProgressRing, SegmentedMeter, CompletenessPips, pill nav) hanya dipicu perubahan nilai — tanpa loop; `prefers-reduced-motion` langsung menampilkan nilai akhir.
- **Formulir Tambah/Edit**: hanya menerima **link online** (Google Drive/Sheets, OneDrive/SharePoint, Dropbox, atau cloud lain yang di-share publik); opsi file lokal dihapus dari formulir karena path lokal tidak bisa dibuka dari aplikasi web. Entri lokal lama (mis. dari backup) tetap ditampilkan tetapi wajib diganti dengan link publik sebelum bisa disimpan. Setelah link ada pemilih badge **Prioritas file** (Urgent, Penting, B aja, Ntar lagi), lalu **Tag**, dan **Todolist** (checklist, opsional) menggantikan Catatan. Bidang "Pekerjaan / proyek" punya daftar saran kustom (bukan `<datalist>` bawaan) yang terbuka lewat klik, tombol chevron, atau panah; mengetik sebagian menyaring saran, sedangkan nama yang sudah persis ada atau nama baru menutup daftar agar tidak menutupi bidang link. `Enter` memilih saran tersorot saat daftar terbuka, dan `Esc` pertama hanya menutup daftar saran (modal tetap terbuka).
- **Filter badge prioritas**: notch di panel daftar berisi tombol badge shadcn `Urgent`, `Penting`, `B aja`, `Ntar lagi` lengkap dengan jumlah file; klik memfilter otomatis (toggle klik lagi untuk semua).
- **Pintasan keyboard**: `N` tambah, `/` atau `Ctrl+F` fokus pencarian, panah/`Home`/`End` pindah pilihan, `Enter` buka popup todolist entri terpilih, `Esc` tutup daftar saran/dropdown/popup/modal/drawer atau bersihkan pencarian, `?` buka panel Tentang.

## Prasyarat

- **Node.js ≥ 22.18** (dikembangkan dan diuji di Node 26.14). Server berbagi aturan validasi link dengan frontend lewat `shared/link.js` (JavaScript ESM murni, tipe di `shared/link.d.ts`), sehingga file yang sama dipakai Vite, Node lokal, dan runtime fungsi Vercel tanpa transpile. Tidak ada modul native yang perlu dikompilasi: Postgres lokal untuk pengembangan/pengujian memakai PGlite (WebAssembly), sedangkan produksi memakai `@supabase/supabase-js`.
- **Windows 10/11** untuk fitur "Buka" file lokal dan "Tampilkan di Explorer" (memakai `powershell.exe` `Start-Process -LiteralPath` dan `explorer.exe /select,`). Server dan UI dapat berjalan di OS lain, tetapi jalur peluncuran di luar Windows belum diuji; di Vercel (tanpa akses disk) file lokal tidak bisa diverifikasi maupun diluncurkan dari server.
- **Akun Supabase** (gratis) untuk produksi/Vercel. Tanpa kredensial Supabase, `npm run dev`/`npm start`/`npm run seed`/tes memakai PGlite lokal.
- Browser modern (Chrome/Edge/Firefox) — belum diuji di Safari.

## Menjalankan

```powershell
npm install
Copy-Item .env.example .env   # opsional; isi SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY untuk memakai Supabase
npm run seed                  # mengisi 11 entri contoh ke workspace lokal (PGlite) bila masih kosong
npm run dev                   # server API :3000 (watch) + Vite :5173
```

Buka `http://localhost:5173` saat pengembangan. Untuk mode produksi lokal:

```powershell
npm run build     # menulis dist/ (frontend)
npm start         # http://127.0.0.1:3000 — API + dist/ dari satu proses Express
```

Server lokal hanya mengikat `127.0.0.1` (tidak dapat diakses dari jaringan lain). `server/index.js` membaca `.env` di akar proyek bila ada; variabel lingkungan asli (dari shell) selalu menang. Vite membaca `VITE_*` dari `.env` saat `npm run dev`/`npm run build`.

### Penyimpanan: Supabase atau PGlite lokal

| Kondisi | Database | Keterangan |
| --- | --- | --- |
| `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` terisi | **Supabase Postgres** | Dipakai `server/index.js` dan `api/index.js` (Vercel) lewat `@supabase/supabase-js` dengan service role key — hanya di server. |
| Keduanya kosong | **PGlite lokal** (`data/pglite/`) | Postgres in-process di balik host kecil yang kompatibel dengan PostgREST (`server/local-supabase.js`); migrasi `supabase/migrations/001_sheetfinder.sql` yang sama dijalankan otomatis. Untuk `npm run dev`, `npm start`, `npm run seed`, dan tes. |
| `api/index.js` di Vercel tanpa env Supabase | — | `/api/*` menjawab `503 SUPABASE_NOT_CONFIGURED` (tidak pernah memakai PGlite di Vercel). |

Data workspace **tidak** otomatis pindah dari PGlite lokal ke Supabase. Untuk memindahkan katalog: buka aplikasi lokal → drawer **Data & Backup** → **Ekspor JSON**, lalu di aplikasi yang memakai Supabase buka workspace tujuan → **Impor JSON** (mode merge).

### Menyiapkan Supabase

1. Buat project di [supabase.com](https://supabase.com) (region terdekat, mis. Singapore).
2. Buka **SQL Editor** → jalankan migrasi berurutan [`001_sheetfinder.sql`](supabase/migrations/001_sheetfinder.sql), [`002_todos.sql`](supabase/migrations/002_todos.sql), [`003_priority.sql`](supabase/migrations/003_priority.sql), dan [`004_priority_levels.sql`](supabase/migrations/004_priority_levels.sql) serta [`005_content_activity.sql`](supabase/migrations/005_content_activity.sql) dan [`006_activity_open_fallback.sql`](supabase/migrations/006_activity_open_fallback.sql) → **Run** (idempoten; membuat tabel `workspaces`, `spreadsheets`, `jobs`, `activity_days`, indeks, trigger `updated_at`, RLS tanpa policy, dan RPC `SECURITY DEFINER` yang dibatasi per `p_workspace_id`).
  migrations/005_content_activity.sql  hash isi + activity_days + RPC sf_record_content_update/sf_touch_content_hash
  migrations/006_activity_open_fallback.sql  fallback: buka tanpa fingerprint terbaca ikut dihitung sebagai update aktivitas
3. Buka **Project Settings → API**: salin **Project URL** ke `SUPABASE_URL` dan **`service_role` secret** ke `SUPABASE_SERVICE_ROLE_KEY` (di `.env` lokal atau di Environment Variables Vercel).
4. Jalankan `npm run dev` — log server menampilkan `Database: Supabase (https://…)`.

> `SUPABASE_SERVICE_ROLE_KEY` melewati RLS dan hanya boleh ada di server. Jangan pernah memberinya awalan `VITE_` atau menaruhnya di kode frontend; `vite.config.ts` membatasi `envPrefix` ke `VITE_` sehingga kunci server tidak ikut ter-bundle.

### Deploy ke Vercel

1. Import repositori ini di Vercel (framework Vite terdeteksi otomatis; `vercel.json` menetapkan `buildCommand: npm run build`, `outputDirectory: dist`, dan rewrite `/api/*` → `api/index.js`).
2. Tambahkan Environment Variables untuk Production/Preview:
   - `SUPABASE_URL` — Project URL Supabase.
   - `SUPABASE_SERVICE_ROLE_KEY` — service role secret (server-side saja).
   - `VITE_API_URL` — opsional; kosongkan agar frontend memanggil `/api` di origin yang sama (disarankan). Isi hanya bila API berada di origin lain, mis. `https://api.contoh.com`.
   - `VITE_APP_URL` — opsional; URL publik aplikasi (mis. `https://sheetfinder.vercel.app`) yang dipakai tombol **Salin Link Workspace**. Bila kosong dipakai `window.location.origin`.
3. Deploy. Semua route API (`/api/workspace/init`, `/api/spreadsheets…`, `/api/jobs…`, `/api/verify`, `/api/export`, `/api/import`, `/api/health`) dilayani Express yang sama lewat `api/index.js` (`maxDuration` 30 dtk di `vercel.json`).

Batasan di Vercel (server tidak dapat melihat disk pengguna dan filesystem read-only):

- Formulir Tambah/Edit hanya menerima link publik, jadi entri baru di produksi selalu berupa link online.
- Status file lokal selalu `unchecked` (termasuk setelah **Cek lokasi**); **Buka** untuk file lokal mengembalikan path (`serverOpen: false`) tanpa meluncurkan aplikasi, dan pengguna membuka/menyalin path itu sendiri.
- **Tampilkan di Explorer** (`/reveal`) menjawab `501 NOT_SUPPORTED`.
- Link online (Google Drive/Sheets/OneDrive) tetap dibuka di tab baru seperti biasa; semua data katalog, pekerjaan, ekspor/impor, dan workspace berjalan normal.
- **Heatmap di Vercel (keterbatasan tanpa disk)**: server Vercel tidak bisa membaca byte file lokal, dan browser tidak bisa membuka path disk sembarang tanpa izin pengguna, jadi membuka file lokal di produksi dihitung lewat fallback (setiap pembukaan = 1 update aktivitas). Untuk link online, isi hanya bisa di-fingerprint bila file publik dan bisa diekspor sebagai CSV/unduhan (Google Sheets/Drive publik); link privat (halaman login), OneDrive/Dropbox, atau tautan umum juga memakai fallback sehingga setiap pembukaan menambah hitungan heatmap. Di server lokal (`npm start`/`npm run dev`), file lokal di-fingerprint dari disk sehingga deteksi perubahan isi penuh (buka tanpa perubahan tidak dihitung). Bucket tanggal heatmap memakai tanggal **UTC** dari server (`GET /api/activity` mengembalikan `from`, `to`, `today`), sedangkan kalender memakai tanggal lokal browser.
- **Cache/mock isi cloud**: untuk link online, fingerprint dihitung dari ekspor publik saat file dibuka (tidak ada cache isi jangka panjang selain `content_hash` revisi terakhir per entri). Bila file tidak publik atau formatnya tidak bisa dibaca, sistem memakai hash dari byte yang tersedia atau jatuh ke buka biasa; tidak ada isi file yang disimpan di database, hanya hash 32 karakter.

### Konfigurasi (variabel lingkungan)

| Variabel | Bawaan | Keterangan |
| --- | --- | --- |
| `SUPABASE_URL` | — | Project URL Supabase (server-side). |
| `SUPABASE_SERVICE_ROLE_KEY` | — | Service role secret Supabase (server-side; jangan pernah `VITE_*`). |
| `VITE_API_URL` | `/api` | Basis URL API untuk frontend (tanpa garis miring akhir). Kosongkan untuk origin yang sama. |
| `VITE_APP_URL` | `window.location.origin` | Basis URL publik untuk tautan `?w=<uuid>` dari tombol Salin Link Workspace. |
| `PORT` | `3000` | Port HTTP server lokal. |
| `HOST` | `127.0.0.1` | Alamat bind server lokal. |
| `SHEETFINDER_DATA_DIR` | `data/pglite` | Folder database PGlite lokal (dipakai hanya saat env Supabase kosong). |
| `SHEETFINDER_STATIC_DIR` | `dist` | Folder hasil `npm run build` yang disajikan server lokal. |

Contoh PowerShell: `$env:PORT=3001; npm start`. Lihat [`.env.example`](.env.example) untuk daftar yang sama.

### Workspace (mode tanpa akun)

- **Kunjungan pertama**: belum ada id di `localStorage` → frontend memanggil `POST /api/workspace/init` (tanpa header) → `201 { workspaceId, createdAt }` → id disimpan di `sheetfinder.workspace.v1` sebagai `{ id, createdAt }`.
- **Panggilan berikutnya**: semua route selain `GET /api/health` dan `POST /api/workspace/init` wajib membawa header `X-Workspace-Id: <uuid>`. Header hilang → `400 MISSING_WORKSPACE`; format bukan UUID → `400 INVALID_WORKSPACE`. Nilai `workspace_id`/`workspaceId` di body atau query selalu diabaikan. UUID valid yang belum pernah terdaftar otomatis dibuatkan baris workspace saat pertama diakses (`repo.createWorkspace`).
- **Link workspace**: `https://<app>/?w=<uuid>` — saat dibuka, browser berpindah ke workspace itu, parameter `w` dibersihkan dari address bar, lalu muncul toast "Workspace dari link diterapkan". Nilai `?w=` yang bukan UUID diabaikan.
- **Reset workspace**: konfirmasi dua langkah di UI — langkah 1 meminta mengetik frasa **RESET WORKSPACE** (tombol **Lanjutkan** disabled sampai cocok), lalu langkah 2 memakai **Kokonut UI Hold Button** (tahan 1,2 detik untuk menyelesaikan reset; tap singkat/lepas lebih awal tidak melakukan apa-apa). Setelah itu menghapus id dari `localStorage` lalu memanggil `/api/workspace/init` untuk workspace baru yang kosong. Data workspace lama tetap di database dan dapat dibuka kembali lewat link lamanya. Workspace tidak punya kata sandi — siapa pun yang tahu UUID-nya dapat membuka datanya, jadi perlakukan link workspace seperti tautan berbagi rahasia.
- Tabel `workspaces` dapat dihapus manual di Supabase; `spreadsheets` dan `jobs` ikut terhapus lewat `ON DELETE CASCADE`.

## Data contoh (`npm run seed`)

- `npm run seed` — mengisi 11 entri contoh ke workspace lokal `00000000-0000-4000-8000-000000000000` di PGlite (`data/pglite`) hanya bila workspace itu masih kosong. Untuk melihatnya di browser, buka `http://localhost:5173/?w=00000000-0000-4000-8000-000000000000`.
- `npm run seed -- --force` — mengganti **seluruh** isi workspace tersebut dengan 11 entri contoh.
- `npm run seed -- --data <dir> [--workspace <uuid>] [--force]` — memakai database PGlite lain dan/atau workspace lain (dipakai server e2e dengan `tests/.tmp-e2e/pglite`).
- Seed hanya menulis ke PGlite lokal (tidak pernah menghapus atau mengubah tabel di Supabase). Untuk mengisi Supabase dengan data contoh, ekspor JSON dari aplikasi lokal lalu impor di aplikasi yang memakai Supabase.

Seed juga membuat 5 file `.xlsx` contoh untuk entri lokal berstatus `ok` (agar "Cek lokasi" menemukannya di disk):

- `C:\Users\lenovo\Documents\Kerja\Penjualan\rekap-penjualan-q4.xlsx`
- `C:\Users\lenovo\Documents\Kerja\Keuangan\rekap-biaya-perjalanan.xlsx`
- `C:\Users\lenovo\Documents\Kerja\Penjualan\target-vs-realisasi.xlsx`
- `C:\Users\lenovo\Documents\Kerja\HR\absensi-karyawan-desember.xlsx`
- `C:\Users\lenovo\Documents\Kerja\Gudang\stok-opname-oktober.xlsx`

Dua entri sengaja dibuat **tidak ada** di disk (status `missing`); keduanya tetap terlihat di view Semua dan tab notch "File Hilang":

- `C:\Users\lenovo\Documents\Kerja\HR\rekap-lembur-november.xlsx`
- `D:\Arsip\Stok\stok-gudang-2025.xlsx`

> Fixture memakai path absolut dengan nama pengguna `lenovo` (sesuai mesin pengembangan). Di mesin dengan nama pengguna lain, sesuaikan path di `scripts/design/data.mjs` sebelum menjalankan seed, atau tambahkan/ubah entri lewat aplikasi. Seed tidak pernah menghapus file asli di disk.

| # | Nama | Pekerjaan | Tipe | Status | Dibuka |
| --- | --- | --- | --- | --- | --- |
| 1 | Rekap Penjualan Q4 | Laporan Penjualan Q4 | lokal XLSX | ok | 7× |
| 2 | Anggaran Operasional 2027 | Anggaran 2027 | link Google Sheets | link | 5× |
| 3 | Rekap Biaya Perjalanan | Reimbursement | lokal XLSX | ok | 2× |
| 4 | Rencana Capex 2027 | Anggaran 2027 | link Google Sheets | link | 1× |
| 5 | Target vs Realisasi | Laporan Penjualan Q4 | lokal XLSX | ok | 3× |
| 6 | Checklist Onboarding | Administrasi HR | link Google Sheets | link | 2× |
| 7 | Absensi Karyawan Desember | Administrasi HR | lokal XLSX | ok | 4× |
| 8 | Produksi Bulanan | Produksi & HPP | link (OneDrive) | link | 1× |
| 9 | Stok Opname Oktober | Manajemen Stok | lokal XLSX | ok | 1× |
| 10 | Rekap Lembur November | Administrasi HR | lokal XLSX | missing | 0× |
| 11 | Stok Gudang 2025 | Manajemen Stok | lokal XLSX | missing | 0× |

Angka yang dihasilkan fixture: Semua 11/7/4 · tab 11/9/2; Link 4/3/1; Cloud 1/0/1 (hanya entri OneDrive); Sering Dibuka 9 entri / 26 buka / 2,9×.

## Aturan tampilan & perhitungan

- **Tab notch** dihitung dari dataset setelah view + pencarian + dropdown, sebelum filter notch itu sendiri. `Semua` = jumlah dataset; `Terverifikasi` = status `ok` atau `link`; `File Hilang` = status `missing`. Semua view terbuka pada tab "Semua".
- **Badge filter aktif** hanya menghitung pencarian + dropdown pekerjaan/status/tag (bukan view, sort, atau tab notch).
- **Urutan bawaan**: Terakhir dibuka (terbaru dulu; yang belum pernah dibuka di bawah; lalu nama A–Z). **Sering Dibuka** terkunci pada `open_count` menurun lalu terakhir dibuka, maksimal 10 entri.
- **Label KPI per view**:

| View | KPI 1 | KPI 2 | KPI 3 |
| --- | --- | --- | --- |
| Semua | Total Spreadsheet | File Cloud | Link Online |
| Link | Total Link | Google Sheets | Link Lainnya |
| Cloud | Total Cloud | Google Drive | Cloud Lainnya |
| Sering Dibuka | Ditampilkan (maks 10) | Total Dibuka | Rata-rata Dibuka |

- **Konteks pekerjaan di kartu KPI**: setiap kartu menampilkan nama pekerjaan terbanyak di antara entri yang dihitung kartu itu (mis. File Cloud menghitung entri file, Link Online menghitung entri link); bila tidak ada entri, tampil `-`. Chip avatar pekerjaan hanya ada di kartu Total Spreadsheet dan berfungsi seperti filter pekerjaan.

- **Label status**: `Terverifikasi` (ok), `Link` (link), `File hilang` (missing), `Belum dicek` (unchecked, mis. hasil impor yang belum diverifikasi).
- **Lokasi ringkas** hanya untuk tampilan; nilai penuh yang disimpan, disalin tombol Salin, dan diekspor.

## Mengelola pekerjaan / proyek

- **Sumber daftar pekerjaan**: tabel `jobs` (`id`, `name` unik tanpa membedakan huruf besar/kecil, `created_at`, `workspace_id`). Menambah/mengubah spreadsheet dengan nama pekerjaan baru juga mendaftarkannya lewat RPC atomik. Daftar di UI selalu memuat pekerjaan terkelola beserta jumlah pemakaiannya.
- **Ganti nama**: satu RPC atomik memperbarui `jobs.name` dan semua baris `spreadsheets.job` di workspace yang memakai nama lama, sehingga filter yang sedang aktif ikut menunjuk nama baru. Mengganti hanya huruf besar/kecil diperbolehkan.
- **Hapus**: pekerjaan yang tidak dipakai langsung dihapus. Bila masih dipakai, dialog konfirmasi meminta pekerjaan tujuan (`Pindahkan ke`); semua spreadsheet dipindahkan ke tujuan lalu pekerjaan dihapus. Tanpa tujuan lain, tombol hapus dinonaktifkan dan pengguna diminta menambah pekerjaan dulu.
- **API** (semua wajib header `X-Workspace-Id`): `GET /api/jobs` → `{ jobs: [{ id, name, createdAt, count }] }`; `POST /api/jobs` `{ name }` (201); `PUT /api/jobs/:id` `{ name }` → `{ job, updated }`; `DELETE /api/jobs/:id?moveTo=<nama>` (alias `?move_to=`) → `{ ok, moved }`. Kode galat: 409 `DUPLICATE_JOB`, 409 `JOB_IN_USE`, 404 `NOT_FOUND` / `MOVE_TARGET_NOT_FOUND`, 422 `VALIDATION_ERROR` / `INVALID_MOVE_TARGET`.

## Data & backup

- **Supabase Postgres** — skema di `supabase/migrations/001_sheetfinder.sql` + `002_todos.sql` + `003_priority.sql` + `004_priority_levels.sql` + `005_content_activity.sql` (tabel `workspaces`, `spreadsheets` termasuk kolom `todos jsonb`, `priority`, `content_hash`, `content_kind`, `content_seen_at`, `content_updates`, `jobs`, `activity_days`, RLS aktif tanpa policy, RPC atomik `sf_*` termasuk `sf_record_content_update` (jsonb) dan `sf_touch_content_hash`). Di pengembangan/tes tanpa env Supabase, skema yang sama berjalan di PGlite (`data/pglite/`). File asli di disk/link tidak pernah diubah atau dihapus oleh aplikasi — menghapus entri hanya menghapus catatannya, dan menghapus pekerjaan tidak pernah menghapus spreadsheet.
- **Ekspor CSV** (ikon unduh di header panel): dataset yang sedang terfilter, lengkap dengan lokasi penuh; kolom `todolist` berisi `[x] selesai; [ ] belum`.
- **Ekspor JSON** (drawer → Data & Backup): `{ app: "sheetfinder", version: 1, exported_at, items: [...], jobs: [nama, ...] }` — termasuk pekerjaan yang belum dipakai — tanpa `id` database. Isi `items` tetap memakai nama field snake_case (`source_type`, `location_path`, `todos`, `priority`, `open_count`, …) agar backup lama tetap bisa diimpor; `exported_at`/`created_at`/`updated_at` berformat ISO 8601. Backup lama yang masih memakai `notes` (Catatan) tetap diterima dan otomatis dikonversi menjadi todo.
- **Impor JSON — mode merge saja**: entri valid yang lokasinya belum ada ditambahkan (status lokal diperiksa ulang di disk saat impor bila server lokal bisa mengakses disk; di Vercel menjadi `unchecked`); lokasi yang sudah tercatat (tanpa membedakan huruf besar/kecil) dilewati; entri tidak valid dihitung dan dilewati. `open_count`/`last_opened_at` dari backup dipulihkan untuk entri baru. Nama pekerjaan yang sah di `jobs` (dan yang dipakai entri baru) ikut didaftarkan. Impor menerima field camelCase maupun snake_case, mengabaikan `workspace_id`/`workspaceId`/`id` dari file, dan tidak pernah menimpa atau menghapus data yang ada. File dengan `app`/`version` lain ditolak.

## API

Semua route di bawah `/api`, mengembalikan JSON camelCase. Wajib header `X-Workspace-Id: <uuid>` kecuali `GET /api/health` dan `POST /api/workspace/init`. Error memakai bentuk `{ error: { code, message, details? }, item? }`.

| Method & path | Hasil |
| --- | --- |
| `GET /api/health` | `{ ok: true }` |
| `POST /api/workspace/init` | `201 { workspaceId, createdAt }` — membuat workspace baru (UUID acak). |
| `GET /api/spreadsheets` | `{ items: SpreadsheetItem[], meta: { total, local, link, healthy, missing, unchecked, jobs, tags, lastVerifiedAt } }` |
| `POST /api/spreadsheets` | `201 SpreadsheetItem`; `409 DUPLICATE_LOCATION` / `FILE_NOT_FOUND` kecuali `allowDuplicate` / `allowMissing`; `422 VALIDATION_ERROR` |
| `PATCH /api/spreadsheets/:id` (alias `PUT`) | `200 SpreadsheetItem` |
| `DELETE /api/spreadsheets/:id` | `204` |
| `POST /api/spreadsheets/:id/open` | `{ ok, url, item, contentChanged, activity }` untuk link; `{ ok, item, contentChanged, activity }` untuk file lokal yang diluncurkan; di server tanpa akses disk `{ ok, item, contentChanged, activity, path, serverOpen: false }`; body opsional `{ contentHash, contentKind }` (hash dihitung browser sebelum membuka); `contentChanged`/`activity.valid` hanya `true` bila hash isi berbeda dari revisi terakhir; `409 FILE_NOT_FOUND` untuk file lokal hilang |
| `GET /api/activity?from=YYYY-MM-DD&to=YYYY-MM-DD` | `{ from, to, today, days: [{ date, count }] }` - hitungan update isi valid per hari (default 365 hari berakhir hari ini UTC); `422 INVALID_RANGE` bila `from > to` |
| `POST /api/spreadsheets/:id/reveal` | `{ ok: true }` di Windows lokal; `501 NOT_SUPPORTED` di Vercel |
| `POST /api/verify` | `{ healthy, missing, unchecked, lastVerifiedAt, items }` |
| `GET /api/export` | File backup JSON (v1, snake_case). |
| `POST /api/import` | `{ mode: "merge", items: [...] }` → `{ added, skipped, invalid, items }` |
| `GET/POST /api/jobs`, `PUT /api/jobs/:id`, `DELETE /api/jobs/:id` | Lihat bagian pekerjaan di atas. |

Bentuk `SpreadsheetItem`: `{ id, name, job, sourceType, locationPath, driveFileId, tags, todos, locationStatus, fileExt, completeness, openCount, lastOpenedAt, lastVerifiedAt, createdAt, updatedAt }` dengan `todos: Array<{ id, text, done }>`.

- Input `POST`/`PATCH` menerima camelCase atau snake_case: `sourceType`/`source_type`/`location_type`, `locationPath`/`location_path`/`location`, `tags` (array string), `todos` (array `{id?, text, done?}`), `allowDuplicate`, `allowMissing`; field `workspaceId`/`workspace_id` di body diabaikan. Field lama `notes` masih diterima: bila `todos` tidak dikirim, catatan dipecah per baris menjadi todo (maks. 1000 karakter).
- `driveFileId` dihitung server dengan `extractDriveFileId(locationPath)`: terisi hanya bila `sourceType = "link"` dan URL-nya Google Drive/Sheets/Docs/Slides; untuk `"local"` (dan link non-Drive) selalu `null`. Kolom `drive_file_id` juga dijaga constraint database.
- `fileExt` dan `completeness` (0–5) dihitung di server dari data tersimpan (kriteria kelima = punya minimal satu todo); `locationStatus` adalah `ok` | `missing` | `unchecked` untuk lokal dan `link` untuk URL.

## Keamanan & batasan

- Hanya `http`/`https` yang diterima sebagai link; skema lain (`file:`, `javascript:`, dsb.) ditolak.
- Nilai lokasi file lokal selalu diperlakukan sebagai path di disk (bukan perintah shell). Membuka file lokal memakai `Start-Process -LiteralPath` dengan path dikirim lewat variabel lingkungan `SF_OPEN_TARGET`, sehingga karakter seperti `&`, `|`, kutip, atau spasi tidak ditafsirkan sebagai perintah.
- Body JSON dibatasi 1 MB; input divalidasi di klien dan server (zod): nama ≤ 120, pekerjaan ≤ 80, lokasi ≤ 500, todolist maks. 50 item @ ≤ 200 karakter, maks. 10 tag @ ≤ 24 karakter.
- Lokasi ganda ditolak (409) kecuali pengguna mengonfirmasi "Tetap simpan"; file lokal yang tidak ditemukan saat simpan juga meminta konfirmasi ("Ubah path" / "Tetap simpan").
- **Tanpa login/akun**: identitas hanyalah UUID workspace di `localStorage` yang dikirim sebagai `X-Workspace-Id`; siapa pun yang mengetahui UUID itu bisa membuka workspace tersebut. Setiap query dan RPC selalu difilter `workspace_id`, sehingga workspace berbeda tidak bisa saling membaca/menulis.
- **Service role key hanya di server**: `SUPABASE_SERVICE_ROLE_KEY` dipakai `server/` dan `api/index.js`; RLS aktif tanpa policy dan grant `anon`/`authenticated` dicabut di migrasi, jadi kunci publik Supabase saja tidak bisa membaca tabel. Jangan pernah menaruh kunci ini di variabel `VITE_*`.
- Server lokal mengikat `127.0.0.1`; jangan bind ke `0.0.0.0` di jaringan yang tidak dipercaya. Di hosting, lindungi endpoint dengan autentikasi tambahan bila perlu.
- CORS API mengizinkan origin mana pun untuk `/api/*` karena autentikasi memakai header `X-Workspace-Id` (bukan cookie) dan kredensial tidak pernah dikirim.

## Kokonut UI

Komponen UI tambahan diambil dari [Kokonut UI](https://kokonutui.com) (registry shadcn/ui) dengan Tailwind CSS v4.

- `components.json` — style `radix-nova`, CSS `src/styles/index.css`, alias `@/*` → `src/*`, dan registry `"@kokonutui": "https://kokonutui.com/r/{name}.json"`.
- Tailwind CSS v4 aktif lewat plugin `@tailwindcss/vite` dan `@import "tailwindcss";` di `src/styles/index.css`; `index.html` memakai `<html class="dark">` dan variabel tema `.dark` diselaraskan dengan palet SheetFinder (`--card #1c2022`, `--background #101314`, `--primary #b4ff29`). Token teks redup milik SheetFinder memakai nama `--sf-muted` agar tidak berbenturan dengan `--muted` milik shadcn.
- Helper `cn` ada di `src/lib/utils.ts` (dipasang dari registry `utils` Kokonut: `clsx` + `tailwind-merge`), bersama komponen dasar `src/components/ui/button.tsx`.
- Cara menambah komponen: `npx shadcn@latest add @kokonutui/<name>` (menulis ke `src/components/kokonutui/<name>.tsx` dan memasang dependensinya). Aturan agen ada di `AGENTS.md`.
- MCP server `kokonutui` (`https://kokonutui.com/mcp`, Streamable HTTP tanpa auth) terdaftar di konfigurasi global OpenCode; bisa mencari komponen dengan `search_components` / `get_component`.
- Splash loader yang sedang dipakai (`src/components/kokonutui/loader.tsx` + CSS `.sf-loader*`) adalah port CSS dari komponen `loader` Kokonut agar tidak bergantung pada utility class; registry tetap bisa dipakai untuk komponen berikutnya.
- `src/components/kokonutui/empty-state.tsx` dipasang lewat `npx shadcn@latest add @kokonutui/empty-state` (menambah dependency `motion`). Empty state database di `src/components/EmptyState.tsx` memakai ilustrasi kartu kipas + animasi spring/reveal bergaya komponen tersebut, dengan struktur, teks, `role="status"`, dan aksi yang sama; empty state view/filter/error tidak diubah.
- `src/components/kokonutui/dot-field.tsx` dipasang lewat `npx shadcn@latest add @kokonutui/dot-field` dan dipakai sebagai latar area luar (shell gelap `.app-shell`): kanvas halftone interaktif dengan dot berwarna lime sesuai tema tampil di belakang panel dan kotak file link; panel daftar dan kartu tetap solid seperti semula.
- `src/components/kokonutui/hold-button.tsx` dipasang lewat `npx shadcn@latest add @kokonutui/hold-button` dan dipakai sebagai konfirmasi akhir reset workspace (tekan & tahan 1,2 detik).
- `src/components/kokonutui/activity-terrain.tsx` dipasang lewat `npx shadcn@latest add @kokonutui/activity-terrain` sebagai acuan gaya kartu statistik tipis berbingkai garis rambut dengan aksen lime. Heatmap aktivitas memakai Heat Calendar (21st.dev/@starc007) di `src/components/ui/heat-calendar.tsx` + `heat-calendar-utils/` (context, grid, legend, tooltip, types, messages, utils) beserta pembantu `src/components/motion/{number-ticker,tooltip,tooltip-surface,tooltip/*}` dan `src/lib/{i18n,ease,layers,merge-refs,touch,dev-warn}` + `src/lib/hooks/use-*`; dependency baru `@floating-ui/dom` (posisi tooltip). Warna komponen diarahkan ke token tema SheetFinder, bukan palet teal bawaan demo.
- MCP server resmi shadcn terdaftar di `opencode.json` (dibuat dengan `npx shadcn@latest mcp init --client opencode`) agar agen bisa mencari dan memasang komponen shadcn. `src/components/ui/calendar.tsx` dipasang lewat `npx shadcn@latest add calendar` (react-day-picker + date-fns, tema `.dark` SheetFinder).

### Bencho EyeTracker

- Sumber: [Bencho Eye tracker](https://bencho.dev) (MIT — bencho.dev/licence), disalin ke `src/components/EyeTracker.tsx` dengan nama ekspor `EyeTracker` (default + named) dan komentar asli dipertahankan.
- CSS ada di `src/styles/index.css` (blok `══ Eye tracker ══`): token `--fill-slab`/`--fill-on`/`--bg` didefinisikan lokal di `.eyt`, sedangkan `--card`/`--font-ui`/`--ink` memakai token proyek; aturan `.nav-pill .eyt` mengecilkan root 200px menjadi ukuran intrinsik 64px tanpa card tambahan; pill tetap `height: 40px` mengikuti teks/tab dengan `overflow: visible` sehingga bola 64px meluap 12px di atas dan bawah pill, dan diberi drop-shadow agar terlihat mengambang di atas pill, dan indikator lime tetap di posisi tab.
- Dipasang di `src/components/NavPill.tsx` (setelah tab Link, sebelum Cloud) dengan `size={64}` dan `within="body"` (mata mengikuti kursor di seluruh halaman); tombol navigasi tetap empat (`Semua`, `Link`, `Cloud`, `Sering Dibuka`).

### Glyph Ember

- Sumber: React Bits Pro `Glyph Ember` ([docs](https://pro.reactbits.dev/docs/components/glyph-ember), registry `@reactbits-starter/glyph-ember-tw`). Registry pro memerlukan license key yang tidak ada di proyek ini, jadi dibuat salinan proyek API-compatible di `src/components/ui/glyph-ember.tsx` (zero dependency, hanya React): props `colors`, `backgroundColor`, `mode` (`auto`/`glow`/`ink`), `charset`, `fontFamily`, `glyphSize`, `spacing`, `height`, `fuel`, `turbulence`, `wind`, `flicker`, `sparks`, `smoke`, `pulse`, `speed`, `glow`, `intensity`, `interactive`, `snuff`, `snuffRadius`, `snuffStrength`, `clickStoke`, `stokeStrength`, `paused`, `quality`, `children`, `className`, `style`, dan `ref.stoke(x)`.
- Penempatan: `src/components/ListPanel.tsx` merender `<div className="file-ember" aria-hidden="true"><GlyphEmber backgroundColor={"#ffffff"} /></div>`; CSS `.file-ember` (`position: absolute; inset: 0; z-index: 0; pointer-events: none`) membuat tinggi/lebar ember = 100% container file, dan `.panel-body { z-index: 1 }` menjaga kartu tetap di atas. `.glyph-ember` mengisi parent (min-height 240px, di-reset `min-height: 0` di dalam `.file-ember`), canvas 2D di dalamnya dirender ±30fps, berhenti saat offscreen/tab tersembunyi, dan hanya menggambar satu frame diam untuk `prefers-reduced-motion`.

## Struktur proyek

```
api/index.js       entri serverless Vercel (membungkus Express yang sama)
server/            Express 5 (app.js, repo.js, supabase.js, validate.js, verify.js, launcher.js, export.js, content.js, prompt-guard.js, index.js)
  local-supabase.js  host PGlite kompatibel PostgREST untuk dev/tes/seed (bukan untuk Vercel)
  link.js            shim re-export shared/link.js (validasi link/Drive/workspace yang sama dengan frontend)
shared/            link.js, todos.js, file-content.js (deteksi perubahan isi: hash/diff), xlsx.js + deklarasi .d.ts — logika bersama frontend/server dalam JS ESM murni (aman untuk runtime Vercel)
supabase/
  migrations/001_sheetfinder.sql   skema Postgres + RLS + RPC atomik (jalankan di SQL Editor Supabase)
  migrations/002_todos.sql         kolom todos jsonb + konversi Catatan lama ke todolist
  migrations/003_priority.sql      kolom priority awal (urgent/normal) + RPC dengan p_priority
  migrations/004_priority_levels.sql  4 level prioritas (urgent/penting/biasa/nanti) + normal -> biasa
src/               React 19 + Vite + TypeScript + Tailwind v4
  components/      layar utama, kartu/baris, modal, drawer, widget gerak, EyeTracker.tsx (Bencho, MIT), motion/* (tooltip + number ticker)
  components/ui/   heat-calendar.tsx + heat-calendar-utils/* (21st.dev/@starc007), glyph-ember.tsx (React Bits Pro Glyph Ember API), calendar.tsx, button.tsx, badge.tsx
  lib/             selector murni (filter/sort/KPI/kesiapan), format, validasi, api, workspace, link, motion, hooks (useWorkspace), ease, i18n, touch, layers, merge-refs, hooks/use-* (heat calendar), contentHash.ts, heatmap.ts
  styles/          index.css (layout layar penuh responsif, komponen, modal, drawer)
scripts/           seed.js, make-xlsx.mjs, e2e-server.mjs, design/* (sumber desain FigCraft)
design/            DESIGN.md, SheetFinder.figcraft, previews/*.png (acuan visual 2×)
tests/             api.test.js (node:test), *.test.ts(x) (Vitest), e2e/app.spec.ts (Playwright)
data/              pglite/ (database lokal dibuat saat dev/seed/start; tidak di-commit)
```

## Pengujian

```powershell
npm run typecheck   # tsc --noEmit
npm test            # API (node:test) + unit/komponen (Vitest + Testing Library, jsdom)
npm run test:e2e    # Playwright terhadap Express + Postgres sungguhan (PGlite + migrasi asli)
```

- `npm test` menjalankan `tests/api.test.js` (26 tes: kontrak API spreadsheet & pekerjaan, todolist + konversi Catatan lama, header/isolasi workspace, validasi, duplikat, file hilang, open/reveal, verifikasi + batas waktu, ekspor/impor, 503 tanpa Supabase, error, serta aktivitas heatmap: hash berubah = update valid, hash sama = buka biasa, buka tanpa fingerprint terbaca = fallback update, fingerprint server untuk link/lokal) lalu Vitest (191 tes di 12 berkas: selector, widget, kalender, loader, helper, deteksi perubahan isi + pembaca xlsx + fingerprint server + helper heat-calendar (buildHeatCalendar, weeksForWidth), komponen ActivityHeatmap (grid mingguan tanpa teks tanggal, tooltip, seleksi rentang, legenda), EyeTracker + penempatan di NavPill, GlyphEmber (canvas background), workspace/API client/aturan link Drive–OneDrive + deteksi jenis link, komponen termasuk ikon link otomatis, editor todolist, popup todolist, & dropdown filter kustom, saran pekerjaan di formulir, dialog kelola pekerjaan, integrasi App termasuk alur workspace tanpa akun dan heatmap).
- Tes API dan e2e memakai PGlite (Postgres in-process) di balik host kecil kompatibel PostgREST; aplikasi tetap memanggil `@supabase/supabase-js` seperti ke Supabase asli, dan migrasi `supabase/migrations/001_sheetfinder.sql` + `002_todos.sql` + `003_priority.sql` + `004_priority_levels.sql` + `005_content_activity.sql` + `006_activity_open_fallback.sql` benar-benar dijalankan. Verifikasi dengan project Supabase sungguhan memerlukan `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` di `.env`.
- `npm run test:e2e` menjalankan 22 skenario browser nyata (render awal + widget Kalender & Jam (pilih tanggal tidak menutup kalender, Hari ini menutup) + ikon link otomatis, papan statistik satu kartu lebar penuh dengan divider vertikal + tinggi ringkas + sel heatmap 11px + stacking mobile yang lebih pendek + background Glyph Ember penuh setinggi container file sebagai layer paling belakang (di bawah kartu), empat view Semua/Link/Cloud/Sering Dibuka, deteksi link umum vs Cloud, toggle Grid/List, pencarian/filter/tab/empty state, dropdown kustom, tambah–duplikat–konfirmasi tutup formulir–edit–hapus, popup todolist (tambah/edit/centang/hapus/simpan), Perbaiki, salin, verifikasi lokasi, drawer, ekspor/impor JSON, buka link, heatmap aktivitas Heat Calendar (hanya update isi valid dengan hash berubah yang dihitung; grid mingguan tanpa teks tanggal di kotak, tooltip + tanggal, klik pilih hari, legenda Indonesia), kelola pekerjaan, pintasan keyboard, workspace tanpa akun: init kunjungan pertama + Salin Link Workspace + `?w=` + reset via alertdialog, validasi link Google Drive/OneDrive). `scripts/e2e-server.mjs` menyiapkan database PGlite sekali pakai di `tests/.tmp-e2e/pglite/` berisi 11 entri pada workspace `11111111-1111-4111-8111-111111111111`, membangun ulang `dist/` bila lebih lama dari sumber, lalu melayani di `http://127.0.0.1:3210`. Tidak ada file lokal yang benar-benar diluncurkan (pengujian "Buka" memakai entri link).
- Bila browser Playwright belum terpasang: `npx playwright install chromium`.

## Keputusan yang perlu diketahui

1. **Seed 11 entri** (termasuk 7 file lokal lama dan 2 file hilang) agar tab notch dan data legacy tetap teruji; formulir Tambah/Edit kini hanya menerima link publik sehingga entri baru di produksi selalu berupa link.
2. **"Terverifikasi"** di tab notch mencakup entri link (`link`), sesuai desain.
3. **Rata-rata Dibuka** = total `open_count` ÷ jumlah entri yang ditampilkan pada Sering Dibuka (bukan ÷ seluruh koleksi).
4. **Kartu detail lama dihapus**; Catatan diganti Todolist (checklist) dan tanggal Dibuat/Diperbarui/Dibuka tampil di modal Edit serta popup todolist. Kartu/baris menampilkan ringkasan lengkap tanpa panel detail.
5. **Tombol "Pilih file…"** (dialog file Windows) belum ada sesuai desain — tetap direncanakan untuk fase 2; untuk sekarang path diketik/ditempel.
6. **Ekspor JSON tidak menyertakan status lokasi** — status lokal selalu dihitung ulang saat impor.
7. **Template & aset** dibuat lokal: tidak ada konten keuangan palsu dari UI referensi yang dibawa; seluruh angka pada layar berasal dari database pengguna.

## Atribusi

- Tampilan diadaptasi dari [`salesforce_financial_dashboard`](https://github.com/LALUARIFTA/salesforce_financial_dashboard) (MIT) — nuansa gelap layar penuh, aksen lime `#B4FF29`, nav pill, notch tab, dan panel terang.
- Widget gerak diadaptasi dari `live-activity-widgets-skill` (`spring`, `soft`, `hexmix`, `roll2`, `W.timer`, `W.charge`, `W.pkg`).
- Ikon: [Lucide](https://lucide.dev) (ISC) via `lucide-react`.
- Font: Plus Jakarta Sans dan Inter (SIL OFL 1.1) di-bundle lewat `@fontsource-variable`.
- Stack: Express (MIT), React (MIT), Vite (MIT), Tailwind CSS (MIT), zod (MIT), Supabase (`@supabase/supabase-js`, MIT), PGlite (`@electric-sql/pglite`, Apache-2.0; pengembangan & pengujian lokal), Playwright (Apache-2.0), Vitest (MIT), Testing Library (MIT).

Dokumen desain lengkap (frame, ukuran, token warna, salinan teks) ada di [`design/DESIGN.md`](design/DESIGN.md) dan `design/previews/`.
