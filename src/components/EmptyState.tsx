import { useState } from 'react';
import { CircleAlert, FileSpreadsheet, History, Link2, Plus, RefreshCw, Search } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import type { EmptyKind, TabCounts } from '../lib/selectors';
import type { ViewId } from '../lib/types';

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const MORPH = { type: 'spring', stiffness: 380, damping: 34 } as const;
const REVEAL_MS = { duration: 0.3, ease: EASE_OUT } as const;

/**
 * Kokonut UI-inspired illustration for the empty database state: two blank cards fanned behind
 * a dashed card, which lifts and spreads while the primary action is hovered/focused.
 */
function DatabaseEmptyArt({ primed }: { primed: boolean }) {
  const spread = primed ? 1.35 : 1;
  return (
    <div className="empty-art" aria-hidden="true">
      {[-1, 1].map((side) => (
        <motion.span
          key={side}
          className="empty-art-back"
          initial={{ rotate: 0, x: 0, y: 0, opacity: 0 }}
          animate={{ rotate: side * 7.5 * spread, x: side * 22 * spread, y: 6, opacity: 1 }}
          transition={MORPH}
        />
      ))}
      <motion.span
        className="empty-art-card"
        initial={{ y: 8, opacity: 0 }}
        animate={{ y: primed ? -5 : 0, opacity: 1 }}
        transition={MORPH}
      >
        <span className="empty-art-tile">
          <FileSpreadsheet size={16} strokeWidth={2.1} aria-hidden="true" />
        </span>
        <span className="empty-art-lines">
          <i style={{ width: 56 }} />
          <i style={{ width: 36 }} />
        </span>
      </motion.span>
    </div>
  );
}

export interface EmptyStateProps {
  kind: Exclude<EmptyKind, null> | 'error';
  view: ViewId;
  /** Kept for callers that still pass verification state. */
  verifying?: boolean;
  onReset: () => void;
  onAdd: () => void;
  onShowAll: () => void;
  onVerify?: () => void;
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
export function EmptyState({ kind, view, onReset, onAdd, onShowAll, onRetry }: EmptyStateProps) {
  const [primed, setPrimed] = useState(false);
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
        <button
          type="button"
          className="empty-btn is-lime"
          onClick={onAdd}
          onFocus={() => setPrimed(true)}
          onBlur={() => setPrimed(false)}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') setPrimed(true);
          }}
          onPointerLeave={() => setPrimed(false)}
        >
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
    if (view === 'frequent') {
      c = {
        icon: <History size={28} strokeWidth={1.7} aria-hidden="true" />,
        tone: 'neutral',
        title: 'Belum ada yang pernah dibuka',
        desc: 'Buka link dari daftar; entri yang paling sering dibuka akan muncul di sini.',
        actions: (
          <>
            {allBtn(true)}
            {addBtn(false)}
          </>
        ),
      };
    } else if (view === 'cloud') {
      c = {
        icon: <Link2 size={28} strokeWidth={1.7} aria-hidden="true" />,
        tone: 'neutral',
        title: 'Belum ada link cloud',
        desc: 'Tambahkan link file/folder Google Drive, OneDrive, SharePoint, atau Dropbox untuk melihatnya di sini. Link spreadsheet/form tetap ada di tab Link.',
        actions: (
          <>
            {addBtn(true)}
            {allBtn(false)}
          </>
        ),
      };
    } else if (view === 'link') {
      c = {
        icon: <Link2 size={28} strokeWidth={1.7} aria-hidden="true" />,
        tone: 'neutral',
        title: 'Belum ada link online',
        desc: 'Tambahkan spreadsheet berupa link publik (Google Drive/Sheets, OneDrive, Dropbox, atau cloud lain) untuk melihatnya di sini.',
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

  const isDatabase = kind === 'database';
  const wrapperClass = `empty empty-${kind}${c.tone === 'error' ? ' is-error' : ''}`;
  if (isDatabase) {
    return (
      <MotionConfig reducedMotion="user">
        <div className={wrapperClass} role="status">
          <div className="empty-icon" aria-hidden="true">
            <DatabaseEmptyArt primed={primed} />
          </div>
          <motion.h2
            className="empty-title"
            initial={{ opacity: 0, y: 6, filter: 'blur(2px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ ...REVEAL_MS, delay: 0.1 }}
          >
            {c.title}
          </motion.h2>
          <motion.p
            className="empty-desc"
            initial={{ opacity: 0, y: 6, filter: 'blur(2px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ ...REVEAL_MS, delay: 0.16 }}
          >
            {c.desc}
          </motion.p>
          <motion.div
            className="empty-actions"
            initial={{ opacity: 0, y: 6, filter: 'blur(2px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ ...REVEAL_MS, delay: 0.22 }}
          >
            {c.actions}
          </motion.div>
        </div>
      </MotionConfig>
    );
  }
  return (
    <div className={wrapperClass} role="status">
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
