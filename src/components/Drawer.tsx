import { useRef } from 'react';
import { Database, Download, FileJson, Keyboard, LoaderCircle, RefreshCw, ShieldCheck, Upload, X } from 'lucide-react';
import { compareFrequent, compareLastOpened } from '../lib/selectors';
import { formatDateTime, relTime } from '../lib/format';
import { useEscape, useFocusTrap } from '../lib/hooks';
import type { DrawerSection, SpreadsheetItem } from '../lib/types';
import { ExtBadge } from './atoms';

export interface DrawerProps {
  section: DrawerSection;
  items: SpreadsheetItem[];
  total: number;
  lastVerifiedAt?: string | null;
  workspaceId?: string | null;
  verifying: boolean;
  now: number;
  onSection: (section: DrawerSection) => void;
  onClose: () => void;
  onExportJson: () => void;
  onImportJson: () => void;
  onVerify: () => void;
}

const SECTIONS: { id: DrawerSection; label: string; title: string; subtitle: string }[] = [
  { id: 'activity', label: 'Aktivitas', title: 'Aktivitas', subtitle: 'Jejak nyata dari data yang tersimpan di database workspace ini.' },
  { id: 'data', label: 'Data & Backup', title: 'Data & Backup', subtitle: 'Cadangkan katalog ke JSON atau gabungkan backup lama.' },
  { id: 'about', label: 'Tentang', title: 'Tentang', subtitle: 'SheetFinder v1.0.0 — katalog lokal untuk spreadsheet kerja.' },
];

interface ActivityRow {
  item: SpreadsheetItem;
  right: string;
  color?: string;
}

function ActivityList({ rows, empty }: { rows: ActivityRow[]; empty: string }) {
  if (rows.length === 0) {
    return <div className="d-list is-empty"><p>{empty}</p></div>;
  }
  return (
    <div className="d-list">
      {rows.map((r, i) => (
        <div className="d-row" key={r.item.id} title={`${r.item.name} · ${r.item.job}`}>
          <span className="d-row-ext"><ExtBadge ext={r.item.fileExt} size={28} /></span>
          <span className="d-row-name">{r.item.name}</span>
          <span className="d-row-job">{r.item.job}</span>
          <span className="d-row-right" style={r.color ? { color: r.color } : undefined}>{r.right}</span>
          {i > 0 && <span className="d-row-divider" aria-hidden="true" />}
        </div>
      ))}
    </div>
  );
}

/** Right-hand drawer (400×830) with Aktivitas / Data & Backup / Tentang. */
export function Drawer({
  section,
  items,
  total,
  lastVerifiedAt,
  workspaceId,
  verifying,
  now,
  onSection,
  onClose,
  onExportJson,
  onImportJson,
  onVerify,
}: DrawerProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useFocusTrap(panelRef, true, closeRef);
  useEscape(true, onClose);

  const meta = SECTIONS.find((s) => s.id === section) ?? SECTIONS[0];
  const recent = [...items]
    .filter((it) => it.lastOpenedAt)
    .sort(compareLastOpened)
    .slice(0, 5)
    .map((it) => ({ item: it, right: relTime(it.lastOpenedAt, now) }));
  const frequent = [...items]
    .filter((it) => it.openCount > 0)
    .sort(compareFrequent)
    .slice(0, 5)
    .map((it) => ({ item: it, right: `${it.openCount}× dibuka`, color: '#B4FF29' }));
  const missing = [...items]
    .filter((it) => it.locationStatus === 'missing')
    .sort(compareLastOpened)
    .map((it) => ({ item: it, right: 'File hilang', color: '#FF8A94' }));

  return (
    <div className="drawer-layer">
      <div className="drawer-overlay" onMouseDown={onClose} aria-hidden="true" />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="sf-drawer-title" ref={panelRef} tabIndex={-1}>
        <h2 className="drawer-title" id="sf-drawer-title">{meta.title}</h2>
        <p className="drawer-subtitle">{meta.subtitle}</p>
        <button type="button" className="drawer-close" onClick={onClose} aria-label="Tutup panel" title="Tutup (Esc)" ref={closeRef}>
          <X size={15} strokeWidth={1.8} aria-hidden="true" />
        </button>

        <div className="d-tabs" role="tablist" aria-label="Bagian panel">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={section === s.id}
              className={`d-tab${section === s.id ? ' is-active' : ''}`}
              data-section={s.id}
              onClick={() => onSection(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="drawer-body">
          {section === 'activity' && (
            <>
              <h3 className="d-section-title">5 TERAKHIR DIBUKA</h3>
              <ActivityList rows={recent} empty="Belum ada spreadsheet yang pernah dibuka." />

              <h3 className="d-section-title">5 PALING SERING DIBUKA</h3>
              <ActivityList rows={frequent} empty="Belum ada yang dibuka lebih dari sekali." />

              <h3 className="d-section-title">PERLU DICEK · FILE HILANG</h3>
              <ActivityList rows={missing} empty="Tidak ada file hilang. Semua lokasi lokal aman." />

              <p className="drawer-footer">Dihitung langsung dari database · {total} entri</p>
            </>
          )}

          {section === 'data' && (
            <>
              <div className="d-btn-row">
                <button type="button" className="d-btn is-lime" onClick={onExportJson}>
                  <Download size={14} strokeWidth={2} aria-hidden="true" />
                  Ekspor JSON
                </button>
                <button type="button" className="d-btn is-ghost" onClick={onImportJson}>
                  <Upload size={14} strokeWidth={2} aria-hidden="true" />
                  Impor JSON
                </button>
              </div>

              <div className="d-card">
                <div className="d-card-head">
                  <span className="d-card-icon"><Database size={15} strokeWidth={1.8} aria-hidden="true" /></span>
                  <div>
                    <div className="d-card-title">Database Supabase</div>
                    <div className="d-card-sub">Postgres · Supabase · per workspace</div>
                  </div>
                </div>
                <div className="d-kv">
                  <span>Jumlah entri</span>
                  <strong>{total} entri</strong>
                </div>
                <div className="d-kv">
                  <span>Terakhir diverifikasi</span>
                  <strong>{lastVerifiedAt ? formatDateTime(lastVerifiedAt) : 'Belum pernah'}</strong>
                </div>
                {workspaceId && (
                  <div className="d-kv is-block">
                    <span>Workspace</span>
                    <code className="ws-code">{workspaceId}</code>
                  </div>
                )}
                <button type="button" className="d-verify" onClick={onVerify} disabled={verifying}>
                  {verifying ? <LoaderCircle size={13} strokeWidth={2} className="spin" aria-hidden="true" /> : <RefreshCw size={13} strokeWidth={2} aria-hidden="true" />}
                  {verifying ? 'Mengecek lokasi…' : 'Verifikasi ulang lokasi lokal'}
                </button>
              </div>

              <div className="d-card is-soft">
                <div className="d-card-head">
                  <span className="d-card-icon"><FileJson size={15} strokeWidth={1.8} aria-hidden="true" /></span>
                  <div>
                    <div className="d-card-title">Backup JSON</div>
                    <div className="d-card-sub">Format <code>sheetfinder-backup-YYYY-MM-DD.json</code></div>
                  </div>
                </div>
                <p className="d-note">
                  <strong>Ekspor</strong> menulis seluruh koleksi (termasuk todolist, tag, jumlah dibuka, dan waktu terakhir dibuka) ke satu file JSON.
                </p>
                <p className="d-note">
                  <strong>Impor</strong> memakai mode merge: entri dengan lokasi yang sudah tercatat dilewati, entri tidak valid dihitung lalu diabaikan. Tidak ada data yang dihapus atau ditimpa.
                </p>
              </div>

              <p className="d-footnote">
                <ShieldCheck size={12} strokeWidth={1.8} aria-hidden="true" />
                Data tersimpan di Supabase Postgres dan hanya diakses untuk workspace ini lewat header X-Workspace-Id.
              </p>
            </>
          )}

          {section === 'about' && (
            <>
              <div className="d-about-hero">
                <span className="d-about-mark" aria-hidden="true">SF</span>
                <div>
                  <div className="d-about-name">SheetFinder</div>
                  <div className="d-about-ver">Versi 1.0.0 · Supabase Postgres · tanpa akun</div>
                </div>
              </div>
              <p className="d-note">
                Katalog pribadi untuk spreadsheet kerja: catat nama, pekerjaan, link Google Drive/Sheets, OneDrive, SharePoint, Dropbox, atau cloud publik lain, tag, dan todolist; buka langsung dari satu layar.
              </p>

              <h3 className="d-section-title">KALENDER &amp; JAM</h3>
              <div className="d-card is-soft">
                <p className="d-note">
                  Kartu <strong>Kalender &amp; Jam</strong> berjalan otomatis setiap detik mengikuti waktu perangkat: kalender bulan berjalan dengan hari ini disorot lime (Senin sebagai kolom pertama), jam lokal 24 jam <strong>HH:MM:SS</strong>, nama hari, dan tanggal lengkap Indonesia.
                </p>
                <p className="d-note">
                  Tanggal dan jam dihitung dari zona waktu lokal perangkat; tidak ada kalender hari libur atau jadwal kerja khusus.
                </p>
              </div>

              <h3 className="d-section-title">DETEKSI LINK OTOMATIS</h3>
              <div className="d-card is-soft">
                <p className="d-note">
                  Ikon kartu dikenali otomatis dari URL yang ditempel: <strong>Google Sheets</strong>, <strong>Google Drive</strong>, <strong>Google Docs/Slides/Forms</strong>, <strong>Cognito Forms</strong>, <strong>Microsoft Forms</strong>, <strong>Jotform</strong>, <strong>Typeform</strong>, <strong>OneDrive</strong>, <strong>SharePoint</strong>, <strong>Dropbox</strong>, <strong>Airtable</strong>, <strong>Notion</strong>, <strong>Miro</strong>, <strong>Canva</strong>, atau ikon link umum untuk layanan lain. Tab <strong>Cloud</strong> khusus link penyimpanan cloud: Google Drive (file/folder Drive), OneDrive, SharePoint, dan Dropbox; link spreadsheet/Docs/Slides/Forms tetap tampil di tab Semua dan Link.
                </p>
              </div>

              <h3 className="d-section-title">PINTASAN</h3>
              <div className="d-card is-soft is-shortcuts">
                <div className="d-shortcut"><kbd>N</kbd><span>Tambah spreadsheet</span></div>
                <div className="d-shortcut"><kbd>Enter</kbd><span>Buka entri terpilih</span></div>
                <div className="d-shortcut"><kbd>← ↑ → ↓</kbd><span>Pindah pilihan kartu / baris</span></div>
                <div className="d-shortcut"><kbd>Ctrl</kbd><kbd>F</kbd><span>Fokus ke pencarian (atau <kbd>/</kbd>)</span></div>
                <div className="d-shortcut"><kbd>Esc</kbd><span>Tutup dialog, drawer, atau bersihkan pencarian</span></div>
                <div className="d-shortcut"><kbd>?</kbd><span>Buka panel Tentang ini</span></div>
              </div>

              <h3 className="d-section-title"><Keyboard size={11} strokeWidth={2} aria-hidden="true" /> ATRIBUSI</h3>
              <ul className="d-credits">
                <li>Tampilan diadaptasi dari <strong>salesforce_financial_dashboard</strong> (MIT) — nuansa gelap layar penuh, aksen lime, nav pill, dan panel terang.</li>
                <li>Widget gerak diadaptasi dari <strong>live-activity-widgets</strong> (spring, soft, hexmix, roll2) — dipicu perubahan nilai, tanpa loop.</li>
                <li>Ikon dari <strong>Lucide</strong> (ISC). Font <strong>Plus Jakarta Sans</strong> &amp; <strong>Inter</strong> (SIL OFL) di-bundle lewat Fontsource. Logo layanan (Google Drive, OneDrive, Dropbox, dll.) adalah merek masing-masing pemiliknya.</li>
                <li>Data tersimpan per workspace di Supabase Postgres; tidak ada konten fiktif — semua angka dihitung dari database.</li>
              </ul>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
