import { CircleAlert, FileSpreadsheet, History, Link2, Plus, RefreshCw, Search, ShieldCheck, Folder } from 'lucide-react';
import type { EmptyKind, TabCounts } from '../lib/selectors';
import type { ViewId } from '../lib/types';

export interface EmptyStateProps {
  kind: Exclude<EmptyKind, null> | 'error';
  view: ViewId;
  verifying?: boolean;
  onReset: () => void;
  onAdd: () => void;
  onShowAll: () => void;
  onVerify: () => void;
  onRetry: () => void;
}

interface Content {
  icon: React.ReactNode;
  tone: 'neutral' | 'error';
  title: string;
  desc: React.ReactNode;
  actions: React.ReactNode;
}

/** Empty / error panel states (search-empty frame 07, database-empty, per-view empty, API error). */
export function EmptyState({ kind, view, verifying, onReset, onAdd, onShowAll, onVerify, onRetry }: EmptyStateProps) {
  const darkBtn = (label: string, icon: React.ReactNode, onClick: () => void, disabled = false) => (
    <button type="button" className="empty-btn is-dark" onClick={onClick} disabled={disabled}>
      {icon}
      {label}
    </button>
  );
  const lightBtn = (label: string, icon: React.ReactNode, onClick: () => void) => (
    <button type="button" className="empty-btn is-light" onClick={onClick}>
      {icon}
      {label}
    </button>
  );
  const resetIcon = <RefreshCw size={13} strokeWidth={2.1} className={verifying ? 'spin' : undefined} aria-hidden="true" />;

  let c: Content;
  if (kind === 'error') {
    c = {
      icon: <CircleAlert size={28} strokeWidth={1.7} aria-hidden="true" />,
      tone: 'error',
      title: 'Tidak dapat terhubung ke server',
      desc: 'Periksa koneksi internet lalu coba lagi. Bila menjalankan SheetFinder di komputer ini, pastikan server masih berjalan (npm run dev atau npm start).',
      actions: darkBtn('Coba lagi', <RefreshCw size={13} strokeWidth={2.2} aria-hidden="true" />, onRetry),
    };
  } else if (kind === 'database') {
    c = {
      icon: <FileSpreadsheet size={28} strokeWidth={1.7} aria-hidden="true" />,
      tone: 'neutral',
      title: 'Belum ada spreadsheet tercatat',
      desc: (
        <>
          Jalankan <code className="empty-code">npm run seed</code> untuk mengisi data contoh, atau tambah spreadsheet pertama kamu.
        </>
      ),
      actions: (
        <button type="button" className="empty-btn is-lime" onClick={onAdd}>
          <Plus size={14} strokeWidth={2.4} aria-hidden="true" />
          Tambah spreadsheet pertama
        </button>
      ),
    };
  } else if (kind === 'view') {
    const addBtn = (dark: boolean) => (dark
      ? darkBtn('Tambah spreadsheet', <Plus size={13} strokeWidth={2.4} aria-hidden="true" />, onAdd)
      : lightBtn('Tambah spreadsheet', <Plus size={13} strokeWidth={2.3} aria-hidden="true" />, onAdd));
    const allBtn = (dark: boolean) => (dark
      ? darkBtn('Lihat semua spreadsheet', <Search size={13} strokeWidth={2} aria-hidden="true" />, onShowAll)
      : lightBtn('Lihat semua spreadsheet', <Search size={13} strokeWidth={2} aria-hidden="true" />, onShowAll));
    if (view === 'attention') {
      c = {
        icon: <ShieldCheck size={28} strokeWidth={1.7} aria-hidden="true" />,
        tone: 'neutral',
        title: 'Semua file lokal aman',
        desc: 'Tidak ada file hilang pada koleksi ini. Verifikasi ulang kapan saja untuk memastikan lokasinya masih ada.',
        actions: (
          <>
            {darkBtn(verifying ? 'Mengecek…' : 'Verifikasi lokasi', resetIcon, onVerify, verifying)}
            {lightBtn('Lihat semua spreadsheet', <Search size={13} strokeWidth={2} aria-hidden="true" />, onShowAll)}
          </>
        ),
      };
    } else if (view === 'frequent') {
      c = {
        icon: <History size={28} strokeWidth={1.7} aria-hidden="true" />,
        tone: 'neutral',
        title: 'Belum ada yang pernah dibuka',
        desc: 'Buka file atau link dari daftar; entri yang paling sering dibuka akan muncul di sini.',
        actions: (
          <>
            {allBtn(true)}
            {addBtn(false)}
          </>
        ),
      };
    } else if (view === 'link') {
      c = {
        icon: <Link2 size={28} strokeWidth={1.7} aria-hidden="true" />,
        tone: 'neutral',
        title: 'Belum ada link online',
        desc: 'Tambahkan spreadsheet berupa link (Google Sheets atau lainnya) untuk melihatnya di sini.',
        actions: (
          <>
            {addBtn(true)}
            {allBtn(false)}
          </>
        ),
      };
    } else if (view === 'local') {
      c = {
        icon: <Folder size={28} strokeWidth={1.7} aria-hidden="true" />,
        tone: 'neutral',
        title: 'Belum ada file lokal',
        desc: 'Tambahkan spreadsheet berupa file di komputer ini (xlsx, xls, csv) untuk melihatnya di sini.',
        actions: (
          <>
            {addBtn(true)}
            {allBtn(false)}
          </>
        ),
      };
    } else {
      c = {
        icon: <Search size={28} strokeWidth={1.7} aria-hidden="true" />,
        tone: 'neutral',
        title: 'Tidak ada spreadsheet yang cocok',
        desc: 'Coba kata kunci lain, atau reset filter untuk melihat semua spreadsheet yang tercatat.',
        actions: (
          <>
            {darkBtn('Reset filter', <RefreshCw size={13} strokeWidth={2.2} aria-hidden="true" />, onReset)}
            {lightBtn('Tambah spreadsheet', <Plus size={13} strokeWidth={2.3} aria-hidden="true" />, onAdd)}
          </>
        ),
      };
    }
  } else {
    c = {
      icon: <Search size={28} strokeWidth={1.7} aria-hidden="true" />,
      tone: 'neutral',
      title: 'Tidak ada spreadsheet yang cocok',
      desc: 'Coba kata kunci lain, atau reset filter untuk melihat semua spreadsheet yang tercatat.',
      actions: (
        <>
          {darkBtn('Reset filter', <RefreshCw size={13} strokeWidth={2.2} aria-hidden="true" />, onReset)}
          {lightBtn('Tambah spreadsheet', <Plus size={13} strokeWidth={2.3} aria-hidden="true" />, onAdd)}
        </>
      ),
    };
  }

  return (
    <div className={`empty empty-${kind}${c.tone === 'error' ? ' is-error' : ''}`} role="status">
      <div className="empty-icon" aria-hidden="true">{c.icon}</div>
      <h2 className="empty-title">{c.title}</h2>
      <p className="empty-desc">{c.desc}</p>
      <div className="empty-actions">{c.actions}</div>
    </div>
  );
}

/** Loading placeholder for the panel body (cards or rows, matching the current layout). */
export function PanelSkeleton({ layout, count = 8 }: { layout: 'grid' | 'list'; count?: number }) {
  if (layout === 'list') {
    return (
      <div className="panel-skeleton is-list" aria-hidden="true">
        {Array.from({ length: Math.min(count, 7) }, (_, i) => (
          <div key={i} className="sk-row">
            <span className="sk sk-badge" />
            <span className="sk-lines">
              <span className="sk sk-line" style={{ width: 150 }} />
              <span className="sk sk-line is-short" style={{ width: 96 }} />
            </span>
            <span className="sk sk-pill" />
            <span className="sk-lines is-wide">
              <span className="sk sk-line" style={{ width: 230 }} />
              <span className="sk sk-line is-short" style={{ width: 120 }} />
            </span>
            <span className="sk sk-pill is-action" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="panel-skeleton is-grid" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="sk-card">
          <span className="sk sk-badge" />
          <span className="sk-lines">
            <span className="sk sk-line" style={{ width: 140 }} />
            <span className="sk sk-line is-short" style={{ width: 88 }} />
          </span>
          <span className="sk sk-path" />
          <span className="sk-lines is-row">
            <span className="sk sk-chip" style={{ width: 58 }} />
            <span className="sk sk-chip" style={{ width: 40 }} />
            <span className="sk sk-chip" style={{ width: 48 }} />
          </span>
          <span className="sk sk-pill is-action" />
        </div>
      ))}
    </div>
  );
}

/** Kept for callers that want just the tab counts type. */
export type { TabCounts };
