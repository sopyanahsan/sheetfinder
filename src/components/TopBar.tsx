import { Download, History, LoaderCircle, RefreshCw, RotateCcw, Table2, Upload } from 'lucide-react';
import type { ViewId } from '../lib/types';
import { NavPill } from './NavPill';

export interface TopBarProps {
  view: ViewId;
  verifying: boolean;
  onChangeView: (view: ViewId) => void;
  onVerify: () => void;
  onExportJson: () => void;
  onImportJson: () => void;
  onOpenActivity: () => void;
  onOpenAbout: () => void;
  /** Opens the "Reset workspace" confirmation dialog. */
  onResetWorkspace?: () => void;
}

export function TopBar({
  view,
  verifying,
  onChangeView,
  onVerify,
  onExportJson,
  onImportJson,
  onOpenActivity,
  onOpenAbout,
  onResetWorkspace,
}: TopBarProps) {
  return (
    <header className="topbar">
      <button type="button" className="brand" onClick={onOpenAbout} aria-label="SheetFinder — buka Tentang & Pintasan" title="Tentang SheetFinder & pintasan">
        <span className="brand-mark" aria-hidden="true">
          <Table2 size={16} strokeWidth={2.4} />
        </span>
        <span className="brand-name">SheetFinder</span>
      </button>

      <NavPill active={view} onChange={onChangeView} />

      <div className="top-utils" role="toolbar" aria-label="Aksi cepat">
        <button
          type="button"
          className="util-btn"
          onClick={onVerify}
          disabled={verifying}
          aria-label="Verifikasi lokasi"
          title="Verifikasi lokasi file lokal"
          aria-busy={verifying}
        >
          {verifying ? <LoaderCircle size={15} strokeWidth={1.9} className="spin" aria-hidden="true" /> : <RefreshCw size={15} strokeWidth={1.9} aria-hidden="true" />}
        </button>
        <button type="button" className="util-btn" onClick={onExportJson} aria-label="Ekspor JSON" title="Ekspor backup JSON (semua data)">
          <Download size={15} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button type="button" className="util-btn" onClick={onImportJson} aria-label="Impor JSON" title="Impor backup JSON (mode merge)">
          <Upload size={15} strokeWidth={1.9} aria-hidden="true" />
        </button>
        {onResetWorkspace && (
          <button type="button" className="util-btn" onClick={onResetWorkspace} aria-label="Reset workspace" title="Reset workspace: mulai dengan workspace baru yang kosong">
            <RotateCcw size={15} strokeWidth={1.9} aria-hidden="true" />
          </button>
        )}
        <button type="button" className="util-btn" onClick={onOpenActivity} aria-label="Aktivitas & pengaturan" title="Aktivitas, data & backup, tentang">
          <History size={15} strokeWidth={1.9} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
