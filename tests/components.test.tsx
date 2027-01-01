import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GridCard } from '../src/components/GridCard';
import { ListRow } from '../src/components/ListRow';
import { SpreadsheetModal } from '../src/components/SpreadsheetModal';
import { TodoDetailModal } from '../src/components/TodoDetailModal';
import { JobsModal } from '../src/components/JobsModal';
import { ConfirmJobDeleteModal } from '../src/components/ConfirmJobDeleteModal';
import { EmptyState, PanelSkeleton } from '../src/components/EmptyState';
import { FilterBar } from '../src/components/FilterBar';
import { ApiError } from '../src/lib/api';
import type { EntryProps } from '../src/components/GridCard';
import type { Job, SpreadsheetItem } from '../src/lib/types';
import { FIXTURE, NOW } from './fixtures';

const api = vi.hoisted(() => ({
  createSpreadsheet: vi.fn(),
  updateSpreadsheet: vi.fn(),
  createJob: vi.fn(),
  renameJob: vi.fn(),
  deleteJob: vi.fn(),
}));

vi.mock('../src/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/api')>();
  return { ...actual, ...api };
});

const byId = (id: number): SpreadsheetItem => FIXTURE.find((it) => it.id === id)!;

function entryProps(item: SpreadsheetItem, over: Partial<EntryProps> = {}): EntryProps {
  return {
    item,
    selected: false,
    opening: false,
    now: NOW,
    onSelect: vi.fn(),
    onDetail: vi.fn(),
    onOpen: vi.fn(),
    onFix: vi.fn(),
    onCopy: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    ...over,
  };
}

describe('GridCard & ListRow preview entries', () => {
  it('GridCard shows type badge, name, job, status, short path, tags, pips and open stats', () => {
    const props = entryProps(byId(1), { selected: true });
    const { container } = render(<GridCard {...props} />);
    const card = screen.getByRole('article', { name: 'Rekap Penjualan Q4 — Laporan Penjualan Q4 — Terverifikasi' });
    expect(card).toHaveClass('card', 'is-selected');
    expect(card).toHaveAttribute('data-selected', 'true');
    expect(card).toHaveAttribute('tabindex', '0');
    expect(within(card).getByLabelText('Tipe XLSX')).toHaveTextContent('XLSX');
    expect(within(card).getByText('Rekap Penjualan Q4')).toHaveClass('card-name');
    expect(within(card).getByText('Laporan Penjualan Q4')).toHaveClass('card-job');
    expect(within(card).getByText('Terverifikasi')).toBeInTheDocument();
    expect(container.querySelector('.path-text')?.textContent).toBe('…\\Penjualan\\rekap-penjualan-q4.xlsx');
    expect(container.querySelector('.path-box')?.getAttribute('title')).toBe(byId(1).locationPath);
    expect([...container.querySelectorAll('.card-tags .tag-chip')].map((t) => t.textContent)).toEqual(['penjualan', 'q4', 'final']);
    expect(container.querySelector('.pips-count')?.textContent).toBe('5/5');
    expect(container.querySelector('.card-stat')?.textContent).toBe('2 jam lalu · 7×');
  });

  it('GridCard marks missing files, shows Perbaiki, and hides overflow tags behind +N', () => {
    const withTags: SpreadsheetItem = { ...byId(10), tags: ['administrasi', 'hr', 'lembur', 'november', 'final'] };
    const props = entryProps(withTags);
    const { container } = render(<GridCard {...props} />);
    const card = screen.getByRole('article', { name: /Rekap Lembur November/ });
    expect(card).toHaveClass('is-missing');
    expect(container.querySelector('.path-box')).toHaveClass('is-missing');
    expect(screen.getByRole('button', { name: 'Perbaiki lokasi Rekap Lembur November' })).toHaveClass('primary-pill', 'is-fix');
    expect(screen.queryByRole('button', { name: /^Buka/ })).toBeNull();
    expect(container.querySelector('.tags-more')?.textContent).toMatch(/^\+\d$/);
    expect(container.querySelector('.card-stat')?.textContent).toBe('Belum dibuka');
  });

  it('card actions call their handlers without selecting the card', () => {
    const props = entryProps(byId(2));
    render(<GridCard {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Buka Anggaran Operasional 2027' }));
    expect(props.onOpen).toHaveBeenCalledWith(byId(2));
    expect(props.onSelect).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Salin lokasi' }));
    expect(props.onCopy).toHaveBeenCalledWith(byId(2));
    fireEvent.click(screen.getByRole('button', { name: 'Edit spreadsheet' }));
    expect(props.onEdit).toHaveBeenCalledWith(byId(2));
    fireEvent.click(screen.getByRole('button', { name: 'Hapus spreadsheet' }));
    expect(props.onDelete).toHaveBeenCalledWith(byId(2));
  });

  it('clicking or pressing Enter on the card selects it and opens the todolist popup; Buka still opens the link', () => {
    const props = entryProps(byId(2));
    const { rerender } = render(<GridCard {...props} />);
    fireEvent.click(screen.getByRole('article'));
    expect(props.onSelect).toHaveBeenCalledWith(2);
    expect(props.onDetail).toHaveBeenCalledWith(byId(2));
    expect(props.onOpen).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Buka Anggaran Operasional 2027' }));
    expect(props.onOpen).toHaveBeenCalledWith(byId(2));

    // Only the selected card is in the tab order and responds to Enter on itself.
    rerender(<GridCard {...props} selected item={byId(10)} />);
    const missingCard = screen.getByRole('article', { name: new RegExp(byId(10).name) });
    expect(missingCard).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(missingCard, { key: 'Enter' });
    expect(props.onDetail).toHaveBeenCalledWith(byId(10));
    expect(props.onFix).not.toHaveBeenCalled();
  });

  it('opening state disables the primary button and shows a spinner', () => {
    const props = entryProps(byId(1), { opening: true });
    render(<GridCard {...props} />);
    const btn = screen.getByRole('button', { name: 'Buka Rekap Penjualan Q4' });
    expect(btn).toBeDisabled();
    expect(btn.querySelector('.spin')).not.toBeNull();
  });

  it('ListRow renders the compact row layout with relative last-opened and opens count', () => {
    const props = entryProps(byId(1), { selected: true });
    const { container } = render(<ListRow {...props} />);
    const row = screen.getByRole('article', { name: 'Rekap Penjualan Q4 — Laporan Penjualan Q4 — Terverifikasi' });
    expect(row).toHaveClass('row', 'is-selected');
    expect(container.querySelector('.row-name')?.textContent).toBe('Rekap Penjualan Q4');
    expect(container.querySelector('.row-job')?.textContent).toBe('Laporan Penjualan Q4');
    expect(container.querySelector('.row-last')?.textContent).toBe('2 jam lalu');
    expect(container.querySelector('.row-opens')?.textContent).toBe('Dibuka 7×');
    expect(container.querySelector('.row-copy')).toHaveAttribute('aria-label', 'Salin lokasi');
    expect(container.querySelector('.pips-count')?.textContent).toBe('5/5');

    // Never-opened rows use the "Belum dibuka" label.
    const { container: c2 } = render(<ListRow {...entryProps(byId(10))} />);
    expect(c2.querySelector('.row-last')?.textContent).toBe('Belum dibuka');
    expect(c2.querySelector('.row-opens')?.textContent).toBe('Belum dibuka');
    expect(c2.querySelector('.row')).toHaveClass('is-missing');
  });

  it('shows the four priority badge levels on cards and rows', () => {
    const levels = [
      ['urgent', 'Urgent'],
      ['penting', 'Penting'],
      ['biasa', 'B aja'],
      ['nanti', 'Ntar lagi'],
    ] as const;
    for (const [priority, label] of levels) {
      const item = { ...byId(1), priority };
      const card = render(<GridCard {...entryProps(item)} />);
      const badge = card.container.querySelector('.card .priority-badge');
      expect(badge).toHaveTextContent(label);
      expect(badge).toHaveClass(`is-${priority}`);
      expect(badge).toHaveAttribute('data-priority', priority);
      expect(card.container.querySelector('.card-sub-line .card-priority')).toBe(badge);
      card.unmount();

      const row = render(<ListRow {...entryProps(item)} />);
      const rowBadge = row.container.querySelector('.row .priority-badge');
      expect(rowBadge).toHaveTextContent(label);
      expect(rowBadge).toHaveClass(`is-${priority}`);
      expect(rowBadge).toHaveAttribute('data-priority', priority);
      row.unmount();
    }
  });
});

describe('EmptyState & skeleton', () => {
  const baseEmpty = { onReset: vi.fn(), onAdd: vi.fn(), onShowAll: vi.fn(), onVerify: vi.fn(), onRetry: vi.fn() };

  it('renders the filter-empty message with reset and add actions', () => {
    const onReset = vi.fn();
    const onAdd = vi.fn();
    render(<EmptyState kind="filter" view="all" {...baseEmpty} onReset={onReset} onAdd={onAdd} />);
    expect(screen.getByText('Tidak ada spreadsheet yang cocok')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset filter' }));
    expect(onReset).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Tambah spreadsheet' }));
    expect(onAdd).toHaveBeenCalled();
  });

  it('renders the empty-database onboarding and the per-view empty states', () => {
    const onAdd = vi.fn();
    const onShowAll = vi.fn();
    const { rerender } = render(<EmptyState kind="database" view="all" {...baseEmpty} onAdd={onAdd} />);
    expect(screen.getByText('Belum ada spreadsheet tercatat')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tambah spreadsheet pertama' }));
    expect(onAdd).toHaveBeenCalled();

    rerender(<EmptyState kind="view" view="cloud" {...baseEmpty} onShowAll={onShowAll} />);
    expect(screen.getByText('Belum ada link cloud')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lihat semua spreadsheet' }));
    expect(onShowAll).toHaveBeenCalled();

    rerender(<EmptyState kind="view" view="link" {...baseEmpty} />);
    expect(screen.getByText('Belum ada link online')).toBeInTheDocument();
    rerender(<EmptyState kind="view" view="frequent" {...baseEmpty} />);
    expect(screen.getByText('Belum ada yang pernah dibuka')).toBeInTheDocument();
  });

  it('GridCard auto-detects the service logo for every link URL', () => {
    const cases: Array<[string, string, string]> = [
      ['https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit', 'gs', 'Google Sheets'],
      ['https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view', 'gdrive', 'Google Drive'],
      ['https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit', 'gdoc', 'Google Docs'],
      ['https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit', 'gslides', 'Google Slides'],
      ['https://docs.google.com/forms/d/e/1FAIpQLSf-FormId/viewform', 'gforms', 'Google Forms'],
      ['https://forms.gle/AbCdEf123456', 'gforms', 'Google Forms'],
      ['https://www.cognitoforms.com/MyOrg/MyForm', 'cognitoforms', 'Cognito Forms'],
      ['https://forms.office.com/Pages/ResponsePage.aspx?id=abc', 'msforms', 'Microsoft Forms'],
      ['https://form.jotform.com/240000000000000', 'jotform', 'Jotform'],
      ['https://myform.typeform.com/to/abc123', 'typeform', 'Typeform'],
      ['https://airtable.com/appAbc/shrXyz', 'airtable', 'Airtable'],
      ['https://www.notion.so/My-Page-1234', 'notion', 'Notion'],
      ['https://miro.com/app/board/uXjV-abc/', 'miro', 'Miro'],
      ['https://www.canva.com/design/DAF123/view', 'canva', 'Canva'],
      ['https://onedrive.live.com/x/Produksi/produksi-bulanan.xlsx', 'onedrive', 'OneDrive'],
      ['https://contoso.sharepoint.com/sites/hr/absensi.xlsx', 'sharepoint', 'SharePoint'],
      ['https://www.dropbox.com/s/abcdefgh/stok.xlsx', 'dropbox', 'Dropbox'],
      ['https://example.com/files/budget.xlsx', 'link', 'Link'],
    ];
    for (const [url, kind, label] of cases) {
      const item: SpreadsheetItem = { ...byId(2), id: 300, locationPath: url, fileExt: kind === 'gs' ? 'gs' : 'link' };
      const { container, unmount } = render(<GridCard {...entryProps(item)} />);
      const badge = screen.getByLabelText(`Tipe ${label}`);
      expect(badge).toHaveAttribute('data-link-kind', kind);
      expect(badge).toHaveClass('link-badge', `is-${kind}`);
      expect(badge.querySelector('svg')).not.toBeNull();
      expect(container.querySelector('.card-ext .link-badge')).toBe(badge);
      unmount();
    }
  });

  it('renders the connection error state with a retry action', () => {
    const onRetry = vi.fn();
    render(<EmptyState kind="error" view="all" {...baseEmpty} onRetry={onRetry} />);
    expect(screen.getByText('Tidak dapat terhubung ke server')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('shows loading skeletons for grid and list layouts', () => {
    const { container, rerender } = render(<PanelSkeleton layout="grid" />);
    expect(container.querySelectorAll('.sk-card')).toHaveLength(8);
    expect(container.querySelectorAll('.sk-card')).toHaveLength(8);
    rerender(<PanelSkeleton layout="grid" count={6} />);
    expect(container.querySelectorAll('.sk-card')).toHaveLength(6);
    rerender(<PanelSkeleton layout="list" count={20} />);
    expect(container.querySelectorAll('.sk-row')).toHaveLength(7);
    expect(container.querySelector('.panel-skeleton')).toHaveClass('is-list');
  });
});

describe('FilterBar custom dropdowns', () => {
  const baseFilters = { query: '', job: '', status: '' as const, tag: '' };
  const renderBar = (over: Partial<React.ComponentProps<typeof FilterBar>> = {}) => {
    const props: React.ComponentProps<typeof FilterBar> = {
      filters: baseFilters,
      activeFilters: 0,
      jobs: ['Administrasi HR', 'Anggaran 2027', 'Manajemen Stok'],
      tags: ['anggaran', 'hr'],
      onQueryChange: vi.fn(),
      onJobChange: vi.fn(),
      onStatusChange: vi.fn(),
      onTagChange: vi.fn(),
      onManageJobs: vi.fn(),
      ...over,
    };
    return { props, ...render(<FilterBar {...props} />) };
  };

  it('opens a themed listbox on click, selects an option and closes', async () => {
    const user = userEvent.setup();
    const { props } = renderBar();
    const job = screen.getByRole('combobox', { name: 'Filter pekerjaan' });
    expect(job).toHaveTextContent('Semua pekerjaan');
    expect(job).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).toBeNull();

    await user.click(job);
    expect(job).toHaveAttribute('aria-expanded', 'true');
    const list = screen.getByRole('listbox', { name: 'Filter pekerjaan' });
    expect(list).toHaveClass('select-menu');
    expect(within(list).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Semua pekerjaan', 'Administrasi HR', 'Anggaran 2027', 'Manajemen Stok',
    ]);
    expect(within(list).getByRole('option', { name: 'Semua pekerjaan' })).toHaveAttribute('aria-selected', 'true');

    await user.click(within(list).getByRole('option', { name: 'Manajemen Stok' }));
    expect(props.onJobChange).toHaveBeenCalledWith('Manajemen Stok');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(job).toHaveAttribute('aria-expanded', 'false');
  });

  it('supports keyboard navigation and Escape/outside-click dismissal', async () => {
    const user = userEvent.setup();
    const { props } = renderBar();
    const status = screen.getByRole('combobox', { name: 'Filter status' });
    status.focus();

    await user.keyboard('{ArrowDown}');
    const list = screen.getByRole('listbox', { name: 'Filter status' });
    expect(within(list).getByRole('option', { name: 'Semua status' })).toHaveClass('is-active');
    await user.keyboard('{ArrowDown}');
    const verified = within(list).getByRole('option', { name: 'Terverifikasi' });
    expect(verified).toHaveClass('is-active');
    expect(status).toHaveAttribute('aria-activedescendant', verified.id);
    await user.keyboard('{End}');
    expect(within(list).getByRole('option', { name: 'Belum dicek' })).toHaveClass('is-active');
    await user.keyboard('{Enter}');
    expect(props.onStatusChange).toHaveBeenLastCalledWith('unchecked');
    expect(screen.queryByRole('listbox')).toBeNull();

    // Escape closes without changing the value.
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('listbox', { name: 'Filter status' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(props.onStatusChange).toHaveBeenCalledTimes(1);

    // Outside click closes; re-selecting the current value does not call onChange again.
    await user.click(status);
    await user.click(document.body);
    expect(screen.queryByRole('listbox')).toBeNull();
    await user.click(status);
    await user.click(within(screen.getByRole('listbox', { name: 'Filter status' })).getByRole('option', { name: 'Semua status' }));
    expect(props.onStatusChange).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('listbox')).toBeNull();

    // Tag dropdown lists tags and reports selections.
    await user.click(screen.getByRole('combobox', { name: 'Filter tag' }));
    const tagList = screen.getByRole('listbox', { name: 'Filter tag' });
    expect(within(tagList).getAllByRole('option').map((o) => o.textContent)).toEqual(['Semua tag', 'anggaran', 'hr']);
    await user.click(within(tagList).getByRole('option', { name: 'hr' }));
    expect(props.onTagChange).toHaveBeenCalledWith('hr');
  });
});

describe('SpreadsheetModal', () => {
  beforeEach(() => {
    api.createSpreadsheet.mockReset();
    api.updateSpreadsheet.mockReset();
  });

  const jobs = ['Administrasi HR', 'Anggaran 2027', 'Laporan Penjualan Q4'];

  it('validates required fields client-side, focuses the first error and does not call the API', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<SpreadsheetModal mode="add" jobs={jobs} onClose={vi.fn()} onSaved={onSaved} />);
    expect(screen.getByRole('dialog', { name: 'Tambah Spreadsheet' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Nama spreadsheet')).toHaveFocus());

    await user.click(screen.getByRole('button', { name: 'Simpan Spreadsheet' }));
    expect(api.createSpreadsheet).not.toHaveBeenCalled();
    expect(screen.getByText('Nama spreadsheet wajib diisi.')).toBeInTheDocument();
    expect(screen.getByText('Pekerjaan / proyek wajib diisi.')).toBeInTheDocument();
    expect(screen.getByText('URL wajib diisi.')).toBeInTheDocument();
    expect(screen.getByLabelText('Nama spreadsheet')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Nama spreadsheet')).toHaveFocus();
  });

  it('only accepts a public link URL — there is no local path option', async () => {
    const user = userEvent.setup();
    render(<SpreadsheetModal mode="add" jobs={jobs} onClose={vi.fn()} onSaved={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Lokal' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Link' })).toBeNull();
    expect(screen.getByText('Link Online')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Nama spreadsheet'), 'Anggaran');
    await user.type(screen.getByLabelText('Pekerjaan / proyek'), 'Anggaran 2027');
    // A Windows path is rejected in the URL field.
    await user.type(screen.getByLabelText('Link spreadsheet'), 'C:\\Data\\anggaran.xlsx');
    await user.click(screen.getByRole('button', { name: 'Simpan Spreadsheet' }));
    expect(screen.getByText('URL harus diawali http:// atau https:// dan valid.')).toBeInTheDocument();
    expect(api.createSpreadsheet).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('Link spreadsheet'));
    await user.type(screen.getByLabelText('Link spreadsheet'), 'ftp://salah');
    await user.click(screen.getByRole('button', { name: 'Simpan Spreadsheet' }));
    expect(screen.getByText('URL harus diawali http:// atau https:// dan valid.')).toBeInTheDocument();
    expect(api.createSpreadsheet).not.toHaveBeenCalled();
  });

  it('collects tags as chips, adds/starts a todolist in the form, and submits the normalized draft', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const saved = { ...byId(1), name: 'Rekap Baru', job: 'Anggaran 2027', sourceType: 'link' as const, locationPath: 'https://example.com/sheet', tags: ['anggaran', 'q1'], todos: [] };
    api.createSpreadsheet.mockResolvedValue(saved);

    render(<SpreadsheetModal mode="add" jobs={jobs} onClose={vi.fn()} onSaved={onSaved} />);
    await user.type(screen.getByLabelText('Nama spreadsheet'), '  Rekap Baru  ');
    await user.type(screen.getByLabelText('Pekerjaan / proyek'), 'Anggaran 2027');
    await user.type(screen.getByLabelText('Link spreadsheet'), '  https://example.com/sheet  ');

    const tagInput = screen.getByLabelText('Tag');
    await user.type(tagInput, 'Anggaran,');
    expect(screen.getByRole('button', { name: 'Hapus tag anggaran' })).toBeInTheDocument();
    await user.type(tagInput, 'q1{Enter}');
    expect(screen.getByRole('button', { name: 'Hapus tag q1' })).toBeInTheDocument();
    await user.type(tagInput, 'salah');
    await user.keyboard('{Backspace}{Backspace}{Backspace}{Backspace}{Backspace}');
    expect(tagInput).toHaveValue('');
    await user.keyboard('{Backspace}'); // empty draft → removes the last chip (q1)
    expect(screen.queryByRole('button', { name: 'Hapus tag q1' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Hapus tag anggaran' })).toBeInTheDocument();

    await user.type(tagInput, '  Q1  ,  anggaran  ');
    expect(screen.getByRole('button', { name: 'Hapus tag q1' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Hapus tag anggaran' })).toHaveLength(1);

    // Todolist (replaces Catatan): add via Enter and via the + button, toggle done, edit inline.
    expect(screen.queryByLabelText('Catatan')).toBeNull();
    expect(screen.getByText('Belum ada todo.')).toBeInTheDocument();
    const todoInput = screen.getByLabelText('Tambah todo');
    await user.type(todoInput, '  Cek angka  {Enter}');
    expect(todoInput).toHaveValue('');
    await user.type(todoInput, 'Kirim laporan');
    await user.click(screen.getByRole('button', { name: 'Tambahkan todo' }));
    expect(screen.getAllByLabelText(/^Teks todo \d+$/)).toHaveLength(2);
    await user.click(screen.getByLabelText('Tandai selesai: Cek angka'));
    const secondTodo = screen.getByLabelText('Teks todo 2');
    await user.clear(secondTodo);
    await user.type(secondTodo, 'Kirim laporan final');

    await user.click(screen.getByRole('button', { name: 'Simpan Spreadsheet' }));
    await waitFor(() => expect(api.createSpreadsheet).toHaveBeenCalledTimes(1));
    expect(api.createSpreadsheet).toHaveBeenCalledWith({
      name: 'Rekap Baru',
      job: 'Anggaran 2027',
      location_type: 'link',
      location: 'https://example.com/sheet',
      tags: ['anggaran', 'q1'],
      priority: 'biasa',
      todos: [
        { id: expect.any(String), text: 'Cek angka', done: true },
        { id: expect.any(String), text: 'Kirim laporan final', done: false },
      ],
    });
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved, 'add'));
  });

  it('lets the add form mark the file as Urgent and sends the priority', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const saved = { ...byId(1), name: 'Penting', priority: 'urgent' as const };
    api.createSpreadsheet.mockResolvedValue(saved);

    render(<SpreadsheetModal mode="add" jobs={jobs} onClose={vi.fn()} onSaved={onSaved} />);
    const urgentBtn = screen.getByRole('button', { name: 'Urgent' });
    const pentingBtn = screen.getByRole('button', { name: 'Penting' });
    const biasaBtn = screen.getByRole('button', { name: 'B aja' });
    const nantiBtn = screen.getByRole('button', { name: 'Ntar lagi' });
    expect(urgentBtn).toHaveClass('priority-pick', 'is-urgent');
    expect(pentingBtn).toHaveClass('priority-pick', 'is-penting');
    expect(biasaBtn).toHaveClass('priority-pick', 'is-biasa');
    expect(nantiBtn).toHaveClass('priority-pick', 'is-nanti');
    expect(biasaBtn).toHaveAttribute('aria-pressed', 'true');
    expect(urgentBtn).toHaveAttribute('aria-pressed', 'false');
    await user.click(urgentBtn);
    expect(urgentBtn).toHaveAttribute('aria-pressed', 'true');
    expect(urgentBtn).toHaveClass('is-active');
    expect(biasaBtn).toHaveAttribute('aria-pressed', 'false');

    await user.type(screen.getByLabelText('Nama spreadsheet'), 'Penting');
    await user.type(screen.getByLabelText('Pekerjaan / proyek'), 'Anggaran 2027');
    await user.type(screen.getByLabelText('Link spreadsheet'), 'https://example.com/penting');
    await user.click(screen.getByRole('button', { name: 'Simpan Spreadsheet' }));
    await waitFor(() => expect(api.createSpreadsheet).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Penting', priority: 'urgent',
    })));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved, 'add'));
  });

  it('prefills the priority toggle when editing an urgent entry', () => {
    const item = { ...byId(1), priority: 'urgent' as const };
    render(<SpreadsheetModal mode="edit" item={item} jobs={jobs} onClose={vi.fn()} onSaved={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Urgent' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'B aja' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Penting' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Ntar lagi' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('turns a duplicate-location 409 into an inline confirmation and retries with allow_duplicate', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const existing = byId(1);
    const created = { ...byId(3), name: 'Duplikat' };
    api.createSpreadsheet
      .mockRejectedValueOnce(new ApiError('DUPLICATE_LOCATION', 'Sudah tercatat untuk pekerjaan Laporan Penjualan Q4.', 409, { existing }))
      .mockResolvedValueOnce(created);

    render(<SpreadsheetModal mode="add" jobs={jobs} onClose={vi.fn()} onSaved={onSaved} />);
    await user.type(screen.getByLabelText('Nama spreadsheet'), 'Duplikat');
    await user.type(screen.getByLabelText('Pekerjaan / proyek'), 'Lain');
    await user.type(screen.getByLabelText('Link spreadsheet'), 'https://example.com/sama');
    await user.click(screen.getByRole('button', { name: 'Simpan Spreadsheet' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Sudah tercatat sebagai Rekap Penjualan Q4 untuk pekerjaan Laporan Penjualan Q4.');
    expect(api.createSpreadsheet).toHaveBeenLastCalledWith(expect.not.objectContaining({ allow_duplicate: true }));
    expect(alert.querySelector('.slot-btn.is-warn')).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Tetap simpan' }));
    await waitFor(() => expect(api.createSpreadsheet).toHaveBeenCalledTimes(2));
    expect(api.createSpreadsheet).toHaveBeenLastCalledWith(expect.objectContaining({
      name: 'Duplikat', allow_duplicate: true,
    }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(created, 'add'));
  });

  it('Batal on the duplicate warning dismisses it without saving', async () => {
    const user = userEvent.setup();
    api.createSpreadsheet.mockRejectedValueOnce(new ApiError('DUPLICATE_LOCATION', 'dup', 409, { existing: byId(1) }));
    render(<SpreadsheetModal mode="add" jobs={jobs} onClose={vi.fn()} onSaved={vi.fn()} />);
    await user.type(screen.getByLabelText('Nama spreadsheet'), 'Duplikat');
    await user.type(screen.getByLabelText('Pekerjaan / proyek'), 'Lain');
    await user.type(screen.getByLabelText('Link spreadsheet'), 'https://example.com/sama');
    await user.click(screen.getByRole('button', { name: 'Simpan Spreadsheet' }));
    const alert = await screen.findByRole('alert');
    await user.click(within(alert).getByRole('button', { name: 'Batal' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(api.createSpreadsheet).toHaveBeenCalledTimes(1);
    // The regular callout is back.
    expect(screen.getByText('Setelah disimpan, entri langsung terpilih dan siap dibuka.')).toBeInTheDocument();
  });

  it('turns FILE_NOT_FOUND into a save-anyway confirmation', async () => {
    const user = userEvent.setup();
    const created = { ...byId(11), name: 'Belum ada' };
    api.createSpreadsheet.mockImplementation(async (payload: { allow_missing?: boolean }) => {
      if (!payload.allow_missing) {
        throw new ApiError('FILE_NOT_FOUND', 'File tidak ditemukan saat ini. Tetap simpan?', 409, { status: 'missing' });
      }
      return created;
    });

    render(<SpreadsheetModal mode="add" jobs={jobs} defaultJob="Manajemen Stok" onClose={vi.fn()} onSaved={vi.fn()} />);
    expect(screen.getByLabelText('Pekerjaan / proyek')).toHaveValue('Manajemen Stok');
    await user.type(screen.getByLabelText('Nama spreadsheet'), 'Belum ada');
    await user.type(screen.getByLabelText('Link spreadsheet'), 'https://example.com/belum-ada');
    await user.click(screen.getByRole('button', { name: 'Simpan Spreadsheet' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('File tidak ditemukan di path ini. Tetap simpan walaupun belum ada di disk?');
    await user.click(screen.getByRole('button', { name: 'Ubah link' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByLabelText('Link spreadsheet')).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Simpan Spreadsheet' }));
    await user.click(await screen.findByRole('button', { name: 'Tetap simpan' }));
    await waitFor(() => expect(api.createSpreadsheet).toHaveBeenLastCalledWith(expect.objectContaining({ allow_missing: true })));
  });

  it('edit mode prefills every field, shows created/updated/opens metadata and saves via PUT', async () => {
    const user = userEvent.setup();
    const item = byId(2);
    const updated = { ...item, name: 'Anggaran Operasional 2027 (revisi)' };
    api.updateSpreadsheet.mockResolvedValue(updated);
    const onSaved = vi.fn();
    const { container } = render(
      <SpreadsheetModal mode="edit" item={item} jobs={jobs} focusLocation onClose={vi.fn()} onSaved={onSaved} />,
    );
    expect(screen.getByRole('dialog', { name: 'Edit Spreadsheet' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nama spreadsheet')).toHaveValue(item.name);
    expect(screen.getByLabelText('Pekerjaan / proyek')).toHaveValue(item.job);
    expect(screen.getByLabelText('Link spreadsheet')).toHaveValue(item.locationPath);
    expect(screen.getByLabelText('Teks todo 1')).toHaveValue(item.todos[0].text);
    expect([...container.querySelectorAll('.tag-chip-text')].map((t) => t.textContent)).toEqual(item.tags);
    expect(screen.getByText(/Dibuat .* · Diperbarui .* · Dibuka 5×/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Link spreadsheet')).toHaveFocus());

    await user.clear(screen.getByLabelText('Nama spreadsheet'));
    await user.type(screen.getByLabelText('Nama spreadsheet'), 'Anggaran Operasional 2027 (revisi)');
    await user.click(screen.getByRole('button', { name: 'Simpan Perubahan' }));
    await waitFor(() => expect(api.updateSpreadsheet).toHaveBeenCalledWith(2, expect.objectContaining({
      name: 'Anggaran Operasional 2027 (revisi)',
      job: item.job,
      location_type: 'link',
      location: item.locationPath,
      tags: item.tags,
      todos: item.todos,
      priority: item.priority,
    })));
    expect(api.updateSpreadsheet.mock.calls[0][1]).not.toHaveProperty('allow_duplicate');
    expect(api.updateSpreadsheet.mock.calls[0][1]).not.toHaveProperty('allow_missing');
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated, 'edit'));
  });

  it('legacy local entries must be replaced with a public link before saving', async () => {
    const user = userEvent.setup();
    const local = byId(1);
    const updated = { ...local, sourceType: 'link' as const, locationPath: 'https://example.com/rekap-baru' };
    api.updateSpreadsheet.mockResolvedValue(updated);
    const onSaved = vi.fn();
    render(<SpreadsheetModal mode="edit" item={local} jobs={jobs} focusLocation onClose={vi.fn()} onSaved={onSaved} />);
    expect(screen.getByText('Path lokal tidak bisa dibuka online. Ganti dengan link publik.')).toBeInTheDocument();
    const loc = screen.getByLabelText('Link spreadsheet');
    expect(loc).toHaveValue(local.locationPath);
    await waitFor(() => expect(loc).toHaveFocus());

    // The old Windows path is rejected as a URL.
    await user.click(screen.getByRole('button', { name: 'Simpan Perubahan' }));
    expect(screen.getByText('URL harus diawali http:// atau https:// dan valid.')).toBeInTheDocument();
    expect(api.updateSpreadsheet).not.toHaveBeenCalled();

    await user.clear(loc);
    await user.type(loc, 'https://example.com/rekap-baru');
    await user.click(screen.getByRole('button', { name: 'Simpan Perubahan' }));
    await waitFor(() => expect(api.updateSpreadsheet).toHaveBeenCalledWith(1, expect.objectContaining({
      location_type: 'link',
      location: 'https://example.com/rekap-baru',
    })));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated, 'edit'));
  });

  it('shows a general API error and 404 hint inside the slot', async () => {
    const user = userEvent.setup();
    api.createSpreadsheet.mockRejectedValueOnce(new ApiError('OPEN_FAILED', 'Server sedang sibuk.', 500));
    render(<SpreadsheetModal mode="add" jobs={jobs} onClose={vi.fn()} onSaved={vi.fn()} />);
    await user.type(screen.getByLabelText('Nama spreadsheet'), 'A');
    await user.type(screen.getByLabelText('Pekerjaan / proyek'), 'B');
    await user.type(screen.getByLabelText('Link spreadsheet'), 'https://example.com/a');
    await user.click(screen.getByRole('button', { name: 'Simpan Spreadsheet' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Server sedang sibuk.');
    expect(screen.getByRole('button', { name: 'Simpan Spreadsheet' })).toBeEnabled();

    api.createSpreadsheet.mockRejectedValueOnce(new ApiError('NOT_FOUND', 'Tidak ditemukan', 404));
    await user.click(screen.getByRole('button', { name: 'Simpan Spreadsheet' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Spreadsheet ini sudah tidak ada di database. Tutup modal lalu muat ulang daftar.');
  });

  it('closes via Batal, the X button, Escape (when not saving) and backdrop click', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { container, rerender } = render(<SpreadsheetModal mode="add" jobs={jobs} onClose={onClose} onSaved={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Batal' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Tutup formulir' }));
    expect(onClose).toHaveBeenCalledTimes(2);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(3);

    fireEvent.mouseDown(container.querySelector('.overlay')!);
    expect(onClose).toHaveBeenCalledTimes(4);

    // Clicks inside the dialog do not close it.
    fireEvent.mouseDown(screen.getByRole('dialog'));
    expect(onClose).toHaveBeenCalledTimes(4);
    rerender(<SpreadsheetModal mode="add" jobs={jobs} onClose={onClose} onSaved={vi.fn()} />);
  });

  it('asks for confirmation in-app before discarding a dirty form (never window.confirm)', async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const onClose = vi.fn();
    render(<SpreadsheetModal mode="add" jobs={jobs} onClose={onClose} onSaved={vi.fn()} />);
    await waitFor(() => expect(screen.getByLabelText('Nama spreadsheet')).toHaveFocus());

    await user.type(screen.getByLabelText('Nama spreadsheet'), 'Draf belum disimpan');
    await user.click(screen.getByRole('button', { name: 'Batal' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(confirmSpy).not.toHaveBeenCalled();

    // The stacked alertdialog takes focus on the safe action and hides the form from AT.
    const dialog = await screen.findByRole('alertdialog', { name: 'Tutup formulir?' });
    expect(within(dialog).getByText(/Isian formulir belum disimpan/)).toBeInTheDocument();
    expect(within(dialog).getByText('Data yang sudah tersimpan di katalog tidak terpengaruh.')).toBeInTheDocument();
    const keepBtn = within(dialog).getByRole('button', { name: 'Kembali mengedit' });
    await waitFor(() => expect(keepBtn).toHaveFocus());
    expect(document.querySelector('.modal')).toHaveAttribute('aria-hidden', 'true');

    // "Kembali mengedit" returns to the form and keeps the typed value.
    await user.click(keepBtn);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(document.querySelector('.modal')).not.toHaveAttribute('aria-hidden');
    expect(screen.getByLabelText('Nama spreadsheet')).toHaveValue('Draf belum disimpan');
    await waitFor(() => expect(screen.getByLabelText('Nama spreadsheet')).toHaveFocus());

    // Escape with the confirmation open only dismisses the confirmation, not the form.
    await user.keyboard('{Escape}');
    const dialog2 = await screen.findByRole('alertdialog', { name: 'Tutup formulir?' });
    await waitFor(() => expect(within(dialog2).getByRole('button', { name: 'Kembali mengedit' })).toHaveFocus());
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Tambah Spreadsheet' })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // Reopen via Batal: a backdrop click on the confirmation cancels it without closing the form.
    await user.click(screen.getByRole('button', { name: 'Batal' }));
    expect(await screen.findByRole('alertdialog', { name: 'Tutup formulir?' })).toBeInTheDocument();
    fireEvent.mouseDown(document.querySelector('.overlay-stacked')!);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    // The X button opens the same confirmation; clicking inside the dialog does not dismiss it.
    await user.click(screen.getByRole('button', { name: 'Tutup formulir' }));
    const reopened = await screen.findByRole('alertdialog', { name: 'Tutup formulir?' });
    fireEvent.mouseDown(within(reopened).getByRole('heading', { name: 'Tutup formulir?' }));
    expect(screen.getByRole('alertdialog', { name: 'Tutup formulir?' })).toBeInTheDocument();

    // "Buang perubahan" finally closes the form.
    const dialog3 = await screen.findByRole('alertdialog', { name: 'Tutup formulir?' });
    await user.click(within(dialog3).getByRole('button', { name: 'Buang perubahan' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('names the edited entry in the discard confirmation, but closes a pristine edit form immediately', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const item = FIXTURE[0];
    const { unmount } = render(<SpreadsheetModal mode="edit" item={item} jobs={jobs} onClose={onClose} onSaved={vi.fn()} />);
    await waitFor(() => expect(screen.getByLabelText('Nama spreadsheet')).toHaveFocus());
    // Nothing changed yet → Batal closes right away without a confirmation.
    await user.click(screen.getByRole('button', { name: 'Batal' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    unmount();

    render(<SpreadsheetModal mode="edit" item={item} jobs={jobs} focusLocation onClose={onClose} onSaved={vi.fn()} />);
    await waitFor(() => expect(screen.getByLabelText('Link spreadsheet')).toHaveFocus());
    await user.type(screen.getByLabelText('Link spreadsheet'), 'x');
    await user.keyboard('{Escape}');
    const dialog = await screen.findByRole('alertdialog', { name: 'Tutup formulir?' });
    expect(dialog).toHaveTextContent(`Perubahan pada ${item.name} belum disimpan dan akan hilang kalau formulir ditutup.`);
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(within(dialog).getByRole('button', { name: 'Buang perubahan' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('opens a themed job suggestion list, filters while typing, and picks an option', async () => {
    const user = userEvent.setup();
    render(<SpreadsheetModal mode="add" jobs={jobs} onClose={vi.fn()} onSaved={vi.fn()} />);
    const job = screen.getByRole('combobox', { name: 'Pekerjaan / proyek' });
    expect(job).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).toBeNull();

    // The chevron opens the full list; picking fills the field and closes the popover.
    await user.click(screen.getByRole('button', { name: 'Tampilkan saran pekerjaan' }));
    const list = screen.getByRole('listbox', { name: 'Saran pekerjaan' });
    expect(list).toHaveClass('job-suggest');
    expect(within(list).getAllByRole('option').map((o) => o.textContent)).toEqual(jobs);
    await user.click(within(list).getByRole('option', { name: 'Laporan Penjualan Q4' }));
    expect(job).toHaveValue('Laporan Penjualan Q4');
    expect(job).toHaveFocus();
    expect(screen.queryByRole('listbox')).toBeNull();

    // A partial name filters the list; the full existing name or an unknown one hides it.
    await user.clear(job);
    await user.type(job, 'angg');
    const filtered = screen.getByRole('listbox', { name: 'Saran pekerjaan' });
    expect(within(filtered).getAllByRole('option').map((o) => o.textContent)).toEqual(['Anggaran 2027']);
    await user.type(job, 'aran 2027');
    expect(job).toHaveValue('anggaran 2027');
    expect(screen.queryByRole('listbox')).toBeNull();
    await user.type(job, ' x');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('navigates job suggestions with the keyboard and Escape closes only the list', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SpreadsheetModal mode="edit" item={byId(1)} jobs={jobs} onClose={onClose} onSaved={vi.fn()} />);
    const job = screen.getByRole('combobox', { name: 'Pekerjaan / proyek' });
    expect(job).toHaveValue('Laporan Penjualan Q4');
    await waitFor(() => expect(screen.getByLabelText('Nama spreadsheet')).toHaveFocus());

    job.focus();
    await user.keyboard('{ArrowDown}');
    const list = screen.getByRole('listbox', { name: 'Saran pekerjaan' });
    // The full list opens with the current job highlighted; ArrowDown wraps to the first option.
    expect(within(list).getByRole('option', { name: 'Laporan Penjualan Q4' })).toHaveClass('is-active');
    await user.keyboard('{ArrowDown}');
    const first = within(list).getByRole('option', { name: 'Administrasi HR' });
    expect(first).toHaveClass('is-active');
    expect(job).toHaveAttribute('aria-activedescendant', first.id);
    await user.keyboard('{Enter}');
    expect(job).toHaveValue('Administrasi HR');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Edit Spreadsheet' })).toBeInTheDocument();

    // Escape closes the list first; the modal stays open and nothing is discarded.
    await user.click(job);
    expect(screen.getByRole('listbox', { name: 'Saran pekerjaan' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Edit Spreadsheet' })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('JobsModal & ConfirmJobDeleteModal', () => {
  const jobs: Job[] = [
    { id: 1, name: 'Administrasi HR', createdAt: '2026-01-01T00:00:00.000Z', count: 3 },
    { id: 2, name: 'Anggaran 2027', createdAt: '2026-01-01T00:00:00.000Z', count: 2 },
    { id: 3, name: 'Proyek Baru', createdAt: '2026-01-01T00:00:00.000Z', count: 0 },
  ];

  beforeEach(() => {
    api.createJob.mockReset();
    api.renameJob.mockReset();
    api.deleteJob.mockReset();
  });

  it('adds a job, reports it via onChanged, and surfaces server validation errors inline', async () => {
    const user = userEvent.setup();
    const onChanged = vi.fn();
    const onClose = vi.fn();
    render(<JobsModal jobs={jobs} onClose={onClose} onChanged={onChanged} />);
    const dialog = screen.getByRole('dialog', { name: 'Kelola Pekerjaan' });
    expect(within(dialog).getByText('3 pekerjaan · 2 dipakai')).toBeInTheDocument();
    expect(within(dialog).getByText('3 spreadsheet')).toBeInTheDocument();
    expect(within(dialog).getByText('Belum dipakai')).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByLabelText('Tambah pekerjaan')).toHaveFocus());

    // Client-side duplicate check never calls the API.
    await user.type(within(dialog).getByLabelText('Tambah pekerjaan'), 'anggaran 2027');
    await user.click(within(dialog).getByRole('button', { name: 'Tambah' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Pekerjaan “Anggaran 2027” sudah ada.');
    expect(api.createJob).not.toHaveBeenCalled();

    // A server-side validation error is shown inline (message from details.name).
    await user.clear(within(dialog).getByLabelText('Tambah pekerjaan'));
    await user.type(within(dialog).getByLabelText('Tambah pekerjaan'), 'Proyek Server');
    api.createJob.mockRejectedValueOnce(
      new ApiError('VALIDATION_ERROR', 'Nama pekerjaan maksimal 80 karakter.', 422, { name: 'Nama pekerjaan maksimal 80 karakter.' }),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Tambah' }));
    await waitFor(() =>
      expect(within(dialog).getByRole('alert')).toHaveTextContent('Nama pekerjaan maksimal 80 karakter.'),
    );
    expect(onChanged).not.toHaveBeenCalled();

    // Success clears the input and hands the message to the parent.
    api.createJob.mockResolvedValueOnce({ id: 9, name: 'Proyek Server', createdAt: '2026-01-02T00:00:00.000Z', count: 0 });
    await user.click(within(dialog).getByRole('button', { name: 'Tambah' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Pekerjaan “Proyek Server” ditambahkan'));
    expect(api.createJob).toHaveBeenLastCalledWith('Proyek Server');
    expect(within(dialog).getByLabelText('Tambah pekerjaan')).toHaveValue('');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('renames inline with Enter, Esc cancelling only the rename, and reports old → new names', async () => {
    const user = userEvent.setup();
    const onChanged = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    const onJobRenamed = vi.fn();
    render(<JobsModal jobs={jobs} onClose={onClose} onChanged={onChanged} onJobRenamed={onJobRenamed} />);
    const dialog = screen.getByRole('dialog', { name: 'Kelola Pekerjaan' });

    await user.click(within(dialog).getByRole('button', { name: 'Ganti nama Administrasi HR' }));
    const input = within(dialog).getByLabelText('Nama baru untuk Administrasi HR');
    expect(input).toHaveValue('Administrasi HR');
    expect(input).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(within(dialog).queryByLabelText('Nama baru untuk Administrasi HR')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    // Saving an unchanged name just exits rename mode.
    await user.click(within(dialog).getByRole('button', { name: 'Ganti nama Administrasi HR' }));
    await user.keyboard('{Enter}');
    expect(within(dialog).queryByLabelText('Nama baru untuk Administrasi HR')).toBeNull();
    expect(api.renameJob).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Ganti nama Administrasi HR' }));
    const input3 = within(dialog).getByLabelText('Nama baru untuk Administrasi HR');
    await user.clear(input3);
    await user.type(input3, 'People Ops');
    api.renameJob.mockResolvedValueOnce({
      job: { id: 1, name: 'People Ops', createdAt: '2026-01-01T00:00:00.000Z', count: 3 },
      updated: 3,
    });
    await user.keyboard('{Enter}');
    await waitFor(() =>
      expect(onChanged).toHaveBeenCalledWith(
        'Pekerjaan “Administrasi HR” diganti nama menjadi “People Ops” · 3 spreadsheet ikut diperbarui',
      ),
    );
    expect(api.renameJob).toHaveBeenCalledWith(1, 'People Ops');
    expect(onJobRenamed).toHaveBeenCalledWith('Administrasi HR', 'People Ops');
    expect(within(dialog).queryByLabelText('Nama baru untuk Administrasi HR')).toBeNull();
  });

  it('stacks an in-app confirmation for delete, moves entries to the chosen job, and locks the dialog while busy', async () => {
    const user = userEvent.setup();
    const onChanged = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(<JobsModal jobs={jobs} onClose={onClose} onChanged={onChanged} />);
    const dialog = screen.getByRole('dialog', { name: 'Kelola Pekerjaan' });

    await user.click(within(dialog).getByRole('button', { name: 'Hapus Administrasi HR' }));
    const confirm = screen.getByRole('alertdialog', { name: 'Hapus pekerjaan ini?' });
    expect(dialog).toHaveAttribute('aria-hidden', 'true');
    expect(confirm).toHaveTextContent('masih dipakai 3 spreadsheet');
    const select = within(confirm).getByLabelText('Pindahkan ke');
    expect([...select.querySelectorAll('option')].map((o) => o.value)).toEqual(['Anggaran 2027', 'Proyek Baru']);
    expect(within(confirm).getByRole('button', { name: 'Batal' })).toHaveFocus();

    // Escape dismisses only the confirmation.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(dialog).not.toHaveAttribute('aria-hidden', 'true');
    expect(onClose).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Hapus Administrasi HR' }));
    const confirm2 = screen.getByRole('alertdialog', { name: 'Hapus pekerjaan ini?' });
    await user.selectOptions(within(confirm2).getByLabelText('Pindahkan ke'), 'Proyek Baru');
    let resolveDelete!: (v: { ok: true; moved: number }) => void;
    api.deleteJob.mockReturnValueOnce(new Promise((resolve) => { resolveDelete = resolve; }));
    await user.click(within(confirm2).getByRole('button', { name: 'Pindahkan & hapus' }));
    expect(api.deleteJob).toHaveBeenCalledWith(1, 'Proyek Baru');
    // While the request is in flight the dialog stays open and every action is locked.
    expect(within(confirm2).getByRole('button', { name: 'Memindahkan…' })).toBeDisabled();
    expect(within(confirm2).getByRole('button', { name: 'Batal' })).toBeDisabled();
    resolveDelete({ ok: true, moved: 3 });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(onChanged).toHaveBeenCalledWith(
      'Pekerjaan “Administrasi HR” dihapus · 3 spreadsheet dipindahkan ke “Proyek Baru”',
    );
  });

  it('confirms deletion of an unused job without a target picker', async () => {
    const user = userEvent.setup();
    const onChanged = vi.fn().mockResolvedValue(undefined);
    api.deleteJob.mockResolvedValueOnce({ ok: true, moved: 0 });
    render(<JobsModal jobs={jobs} onClose={vi.fn()} onChanged={onChanged} />);
    const dialog = screen.getByRole('dialog', { name: 'Kelola Pekerjaan' });

    await user.click(within(dialog).getByRole('button', { name: 'Hapus Proyek Baru' }));
    const confirm = screen.getByRole('alertdialog', { name: 'Hapus pekerjaan ini?' });
    expect(confirm).toHaveTextContent('tidak dipakai spreadsheet mana pun');
    expect(within(confirm).queryByLabelText('Pindahkan ke')).toBeNull();
    await user.click(within(confirm).getByRole('button', { name: 'Hapus pekerjaan' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Pekerjaan “Proyek Baru” dihapus'));
    expect(api.deleteJob).toHaveBeenCalledWith(3, undefined);
  });

  it('shows the API error inside the confirmation when a delete is rejected', async () => {
    const user = userEvent.setup();
    const onChanged = vi.fn();
    api.deleteJob.mockRejectedValueOnce(
      new ApiError('JOB_IN_USE', 'Pekerjaan “Proyek Baru” masih dipakai.', 409, { count: 1 }),
    );
    render(<JobsModal jobs={jobs} onClose={vi.fn()} onChanged={onChanged} />);
    const dialog = screen.getByRole('dialog', { name: 'Kelola Pekerjaan' });
    await user.click(within(dialog).getByRole('button', { name: 'Hapus Proyek Baru' }));
    const confirm = screen.getByRole('alertdialog', { name: 'Hapus pekerjaan ini?' });
    await user.click(within(confirm).getByRole('button', { name: 'Hapus pekerjaan' }));
    expect(await within(confirm).findByRole('alert')).toHaveTextContent(
      'Pekerjaan ini masih dipakai spreadsheet. Pilih pekerjaan tujuan lalu coba lagi.',
    );
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('disables the in-use confirmation when no other job exists to move entries to', () => {
    render(
      <ConfirmJobDeleteModal
        job={{ id: 1, name: 'Satu-satunya', createdAt: '2026-01-01T00:00:00.000Z', count: 2 }}
        otherJobs={[]}
        busy={false}
        error={null}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    const dialog = screen.getByRole('alertdialog', { name: 'Hapus pekerjaan ini?' });
    expect(dialog).toHaveTextContent('Belum ada pekerjaan lain');
    expect(within(dialog).getByRole('button', { name: 'Pindahkan & hapus' })).toBeDisabled();
  });
});

describe('TodoDetailModal — popup todolist', () => {
  it('shows the entry summary and supports toggling, editing, adding and deleting todos before saving', async () => {
    const user = userEvent.setup();
    const item = byId(2);
    const updated = { ...item, todos: [{ id: item.todos[0].id, text: 'Bagikan ke finance', done: true }] };
    api.updateSpreadsheet.mockResolvedValue(updated);
    const onSaved = vi.fn();
    const onOpenLink = vi.fn();
    render(<TodoDetailModal item={item} onClose={vi.fn()} onSaved={onSaved} onOpenLink={onOpenLink} />);

    const dialog = screen.getByRole('dialog', { name: item.name });
    expect(within(dialog).getByText('Anggaran 2027')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Tipe Google Sheets')).toBeInTheDocument();
    expect(within(dialog).getByText('Todolist')).toBeInTheDocument();
    expect(within(dialog).getByText('0/1 selesai')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Simpan Perubahan' })).toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: 'Buka link' }));
    expect(onOpenLink).toHaveBeenCalledWith(item);
    expect(api.updateSpreadsheet).not.toHaveBeenCalled();

    await user.click(within(dialog).getByLabelText(`Tandai selesai: ${item.todos[0].text}`));
    expect(within(dialog).getByText('1/1 selesai')).toBeInTheDocument();

    const firstText = within(dialog).getByLabelText('Teks todo 1');
    await user.clear(firstText);
    await user.type(firstText, 'Bagikan ke finance');

    await user.type(within(dialog).getByLabelText('Tambah todo'), 'Cek ulang angka{Enter}');
    expect(within(dialog).getByText('1/2 selesai')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Hapus todo: Cek ulang angka' }));
    expect(within(dialog).getByText('1/1 selesai')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Simpan Perubahan' }));
    await waitFor(() => expect(api.updateSpreadsheet).toHaveBeenCalledWith(item.id, {
      name: item.name,
      job: item.job,
      location_type: 'link',
      location: item.locationPath,
      tags: item.tags,
      todos: [{ id: item.todos[0].id, text: 'Bagikan ke finance', done: true }],
      priority: item.priority,
    }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
  });

  it('marks an urgent file as B aja from the detail popup and saves the priority', async () => {
    const user = userEvent.setup();
    const item = { ...byId(2), priority: 'urgent' as const };
    const updated = { ...item, priority: 'biasa' as const };
    api.updateSpreadsheet.mockResolvedValue(updated);
    const onSaved = vi.fn();
    render(<TodoDetailModal item={item} onClose={vi.fn()} onSaved={onSaved} />);

    const dialog = screen.getByRole('dialog', { name: item.name });
    expect(dialog.querySelectorAll('.detail-head .priority-badge[data-priority="urgent"]')).toHaveLength(1);
    expect(within(dialog).getByRole('button', { name: 'Urgent' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(dialog).getByRole('button', { name: 'Penting' })).toHaveAttribute('aria-pressed', 'false');
    expect(within(dialog).getByRole('button', { name: 'B aja' })).toHaveAttribute('aria-pressed', 'false');
    expect(within(dialog).getByRole('button', { name: 'Ntar lagi' })).toHaveAttribute('aria-pressed', 'false');
    expect(within(dialog).getByRole('button', { name: 'Simpan Perubahan' })).toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: 'B aja' }));
    expect(within(dialog).getByRole('button', { name: 'B aja' })).toHaveAttribute('aria-pressed', 'true');
    expect(dialog.querySelectorAll('.detail-head .priority-badge[data-priority="urgent"]')).toHaveLength(0);
    expect(dialog.querySelector('.detail-head .priority-badge')).toHaveTextContent('B aja');
    expect(dialog.querySelector('.detail-head .priority-badge')).toHaveAttribute('data-priority', 'biasa');
    expect(dialog.querySelectorAll('.priority-badge[data-priority="biasa"]')).toHaveLength(2);
    expect(within(dialog).getByRole('button', { name: 'Simpan Perubahan' })).toBeEnabled();

    await user.click(within(dialog).getByRole('button', { name: 'Simpan Perubahan' }));
    await waitFor(() => expect(api.updateSpreadsheet).toHaveBeenCalledWith(item.id, expect.objectContaining({
      priority: 'biasa', todos: item.todos,
    })));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
  });

  it('shows an inline error and stays open when saving fails', async () => {
    const user = userEvent.setup();
    const item = byId(2);
    api.updateSpreadsheet.mockRejectedValueOnce(new ApiError('VALIDATION_ERROR', 'Teks todolist wajib diisi.', 422));
    render(<TodoDetailModal item={item} onClose={vi.fn()} onSaved={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: item.name });
    await user.type(within(dialog).getByLabelText('Tambah todo'), 'Todo baru{Enter}');
    await user.click(within(dialog).getByRole('button', { name: 'Simpan Perubahan' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Teks todolist wajib diisi.');
    expect(screen.getByRole('dialog', { name: item.name })).toBeInTheDocument();
  });

  it('closes immediately when pristine and asks in-app before discarding unsaved edits', async () => {
    const user = userEvent.setup();
    const item = byId(2);
    const onClose = vi.fn();
    const { rerender } = render(<TodoDetailModal item={item} onClose={onClose} onSaved={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Tutup' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    onClose.mockClear();
    rerender(<TodoDetailModal item={item} onClose={onClose} onSaved={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: item.name });
    await user.type(within(dialog).getByLabelText('Tambah todo'), 'Belum disimpan{Enter}');
    await user.click(within(dialog).getByRole('button', { name: 'Tutup' }));
    expect(onClose).not.toHaveBeenCalled();
    const confirm = screen.getByRole('alertdialog', { name: 'Tutup formulir?' });
    expect(confirm).toHaveTextContent(item.name);
    await user.click(within(confirm).getByRole('button', { name: 'Kembali mengedit' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('dialog', { name: item.name })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Tutup' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Buang perubahan' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
