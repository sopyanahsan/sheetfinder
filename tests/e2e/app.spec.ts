import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Real browser flows against the real Express + Supabase-schema (PGlite) app (fresh seeded DB per
// run, see scripts/e2e-server.mjs).
// Tests run serially and clean up any entry they created through the API so the 11-entry
// fixture stays intact for the next test.

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TMP_DIR = path.resolve(__dirname, '..', '.tmp-e2e');
const E2E_PREFIX = 'E2E ';
// Keep in sync with scripts/e2e-server.mjs: the 11 seeded entries live in this workspace.
const E2E_WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const WORKSPACE_KEY = 'sheetfinder.workspace.v1';

interface ApiItem {
  id: number;
  name: string;
  job: string;
  locationPath: string;
  sourceType: 'local' | 'link';
  driveFileId: string | null;
  openCount: number;
  lastOpenedAt: string | null;
  locationStatus: string;
  priority: 'urgent' | 'penting' | 'biasa' | 'nanti';
  todos: Array<{ id: string; text: string; done: boolean }>;
}

/** Every API call needs X-Workspace-Id: the e2e fixture workspace. */
const apiHeaders = { 'X-Workspace-Id': E2E_WORKSPACE_ID };

async function listItems(request: APIRequestContext): Promise<ApiItem[]> {
  const res = await request.get('/api/spreadsheets', { headers: apiHeaders });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).items as ApiItem[];
}

/** Removes every entry and job whose name starts with "E2E " so fixture counts stay deterministic. */
async function cleanup(request: APIRequestContext): Promise<void> {
  const items = await listItems(request);
  for (const it of items) {
    if (it.name.startsWith(E2E_PREFIX)) {
      await request.delete(`/api/spreadsheets/${it.id}`, { headers: apiHeaders });
    }
  }
  const res = await request.get('/api/jobs', { headers: apiHeaders });
  if (!res.ok()) return;
  const { jobs } = (await res.json()) as { jobs: Array<{ id: number; name: string; count: number }> };
  for (const job of jobs) {
    if (!job.name.startsWith(E2E_PREFIX)) continue;
    // Entries were removed above, so an E2E job created for an entry is unused by now.
    if (job.count === 0) await request.delete(`/api/jobs/${job.id}`, { headers: apiHeaders });
  }
}

test.afterEach(async ({ request }) => {
  await cleanup(request);
});

/** Opens the seeded e2e workspace directly (skips the first-visit workspace init). */
async function gotoSeeded(page: Page) {
  await page.addInitScript(
    ({ key, id }) => window.localStorage.setItem(key, JSON.stringify({ id, createdAt: '2026-12-30T00:00:00.000Z' })),
    { key: WORKSPACE_KEY, id: E2E_WORKSPACE_ID },
  );
  await page.goto('/');
}

const kpiValue = (page: Page, label: string) =>
  page.locator(`.kpi-value[data-kpi="${label}"] [role="img"]`);

async function waitForReady(page: Page, count = 11) {
  await expect(page.locator('.card')).toHaveCount(count);
  await expect(page.locator('.card.is-selected')).toHaveCount(1);
}

/** Opens a custom filter combobox and clicks one of its themed options. */
async function pickFilter(page: Page, name: string, option: string) {
  const combobox = page.getByRole('combobox', { name, exact: true });
  await combobox.click();
  const list = page.getByRole('listbox', { name, exact: true });
  await expect(list).toBeVisible();
  await list.getByRole('option', { name: option, exact: true }).click();
  await expect(list).toHaveCount(0);
}

async function openDrawerTab(page: Page, tab: 'Aktivitas' | 'Data & Backup' | 'Tentang') {
  await page.getByRole('button', { name: 'Aktivitas & pengaturan' }).click();
  const drawer = page.getByRole('dialog', { name: /Aktivitas|Data & Backup|Tentang/ });
  await expect(drawer).toBeVisible();
  await drawer.getByRole('tab', { name: tab }).click();
  return drawer;
}

test.describe('SheetFinder', () => {
  test('render awal: 11 kartu, KPI, widget Kalender & Jam, ikon link otomatis, kartu pertama terpilih', async ({ page }) => {
    await gotoSeeded(page);
    await waitForReady(page);

    await expect(page.getByRole('heading', { name: 'Semua Spreadsheet', level: 1 })).toBeVisible();
    await expect(kpiValue(page, 'Total Spreadsheet')).toHaveAttribute('aria-label', '11');
    await expect(kpiValue(page, 'File Cloud')).toHaveAttribute('aria-label', '7');
    await expect(kpiValue(page, 'Link Online')).toHaveAttribute('aria-label', '4');

    // The old readiness and Jam Kerja cards are gone; only the calendar & clock card remains.
    await expect(page.getByText('Kesiapan Koleksi')).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Jam Kerja' })).toHaveCount(0);
    await expect(page.locator('.work-card')).toHaveCount(0);

    // Calendar + clock card beside the KPI card: calendar hidden until the date is clicked.
    const calendarCard = page.getByRole('region', { name: 'Kalender dan jam' });
    await expect(calendarCard).toBeVisible();
    await expect(calendarCard.getByText('Waktu lokal')).toBeVisible();
    await expect(calendarCard.locator('time')).toHaveText(/^\d{2}:\d{2}:\d{2}$/);
    await expect(calendarCard.locator('.calendar-full-date')).toHaveText(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    await expect(calendarCard.locator('.calendar-widget')).toHaveCount(0);
    const dateTrigger = calendarCard.getByRole('button', { name: /Buka kalender/ });
    await expect(dateTrigger).toHaveAttribute('aria-expanded', 'false');
    await dateTrigger.click();
    await expect(calendarCard.locator('.calendar-widget')).toBeVisible();
    await expect(calendarCard.getByRole('dialog', { name: 'Pilih tanggal' })).toBeVisible();
    await expect(calendarCard.locator('.rdp-month_grid')).toBeVisible();
    await expect(calendarCard.locator('[data-today="true"]')).toHaveCount(1);
    await expect(calendarCard.locator('[data-selected-single="true"]')).toHaveCount(1);
    await expect(calendarCard.locator('.rdp-months_dropdown')).toHaveCount(1);
    await expect(calendarCard.locator('.rdp-years_dropdown')).toHaveCount(1);
    await expect(calendarCard.getByRole('button', { name: 'Hari ini' })).toHaveCount(0);

    // Picking another day keeps the calendar open (it does not close on date click); the
    // Hari ini shortcut then returns to today and closes the popover.
    const todayLabel = (await calendarCard.locator('.calendar-full-date').textContent()) ?? '';
    const day15 = calendarCard.locator('button[data-day]').filter({ hasText: /^15$/ });
    await day15.click();
    await expect(calendarCard.locator('.calendar-widget')).toBeVisible();
    await expect(calendarCard.getByRole('button', { name: 'Hari ini' })).toBeVisible();
    await expect(calendarCard.locator('.calendar-full-date')).not.toHaveText(todayLabel);
    await calendarCard.getByRole('button', { name: 'Hari ini' }).click();
    await expect(calendarCard.locator('.calendar-widget')).toHaveCount(0);
    await expect(calendarCard.locator('.calendar-full-date')).toHaveText(todayLabel);

    // Reopen: navigate month/year, Hari ini appears and restores today (closing the calendar).
    await dateTrigger.click();
    await expect(calendarCard.locator('.calendar-widget')).toBeVisible();
    const yearSelect = calendarCard.locator('.rdp-years_dropdown');
    const currentYear = await yearSelect.inputValue();
    await yearSelect.selectOption(currentYear === '2027' ? '2028' : '2027');
    const monthSelect = calendarCard.locator('.rdp-months_dropdown');
    const currentMonth = await monthSelect.inputValue();
    await monthSelect.selectOption(currentMonth === '0' ? '1' : '0');
    await expect(calendarCard.getByRole('button', { name: 'Hari ini' })).toBeVisible();
    await calendarCard.getByRole('button', { name: 'Hari ini' }).click();
    await expect(calendarCard.getByRole('button', { name: 'Hari ini' })).toHaveCount(0);
    await expect(calendarCard.locator('.calendar-widget')).toHaveCount(0);
    await expect(calendarCard.locator('.calendar-full-date')).toHaveText(todayLabel);
    await page.keyboard.press('Escape');

    // Link cards show the auto-detected service logo instead of the generic "LNK" badge.
    await expect(page.locator('.card', { hasText: 'Anggaran Operasional 2027' }).locator('.link-badge')).toHaveAttribute('data-link-kind', 'gs');
    await expect(page.locator('.card', { hasText: 'Anggaran Operasional 2027' }).getByLabel('Tipe Google Sheets')).toBeVisible();
    await expect(page.locator('.card', { hasText: 'Produksi Bulanan' }).locator('.link-badge')).toHaveAttribute('data-link-kind', 'onedrive');
    await expect(page.locator('.card', { hasText: 'Produksi Bulanan' }).getByLabel('Tipe OneDrive')).toBeVisible();
    await expect(page.locator('.card', { hasText: 'Rekap Penjualan Q4' }).getByLabel('Tipe XLSX')).toBeVisible();

    await expect(page.getByRole('group', { name: 'Filter prioritas file' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Filter prioritas Urgent (1)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Filter prioritas Penting (2)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Filter prioritas B aja (6)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Filter prioritas Ntar lagi (2)' })).toBeVisible();
    await expect(page.locator('.panel-count')).toHaveText('11 item');

    // First card (most recently opened) is selected, with its preview fields.
    const selected = page.locator('.card.is-selected');
    await expect(selected.locator('.card-name')).toHaveText('Rekap Penjualan Q4');
    await expect(selected.locator('.card-job')).toHaveText('Laporan Penjualan Q4');
    await expect(selected.locator('.card-status')).toHaveText('Terverifikasi');
    await expect(selected.locator('.path-text')).toHaveText('…\\Penjualan\\rekap-penjualan-q4.xlsx');
    await expect(selected.locator('.pips-count')).toHaveText('5/5');
    await expect(selected.locator('.card-stat')).toHaveText('2 jam lalu · 7×');
  });

  test('papan statistik: satu card lebar penuh dengan divider vertikal, tinggi ringkas, sel heatmap rapat, dan stacking mobile', async ({ page }) => {
    await gotoSeeded(page);
    await waitForReady(page);

    const desk = await page.evaluate(() => {
      const board = document.querySelector('.summary-row') as HTMLElement;
      const r = board.getBoundingClientRect();
      const filter = document.querySelector('.filter-bar')!.getBoundingClientRect();
      const kids = [...board.children] as HTMLElement[];
      const cs = kids.map((k) => getComputedStyle(k));
      const panel = document.querySelector('.activity-card')!.getBoundingClientRect();
      const grid = document.querySelector('.activity-card .grid')!.getBoundingClientRect();
      const fill = document.querySelector('.activity-card [data-heat-cell] > span')!.getBoundingClientRect();
      const panelBox = document.querySelector('.panel')!.getBoundingClientRect();
      const emberWrap = document.querySelector('.panel .file-ember')!.getBoundingClientRect();
      const emberCanvas = document.querySelector('.panel .file-ember canvas') as HTMLCanvasElement;
      return {
        width: r.width,
        height: r.height,
        left: r.left,
        right: window.innerWidth - r.right,
        filterWidth: filter.width,
        filterLeft: filter.left,
        ember: {
          w: emberWrap.width,
          h: emberWrap.height,
          panelW: panelBox.width,
          panelH: panelBox.height,
          ratioW: (emberWrap.width / panelBox.width) * 100,
          ratioH: (emberWrap.height / panelBox.height) * 100,
          coversContainer: Math.abs(emberWrap.top - panelBox.top) < 1.5 &&
            Math.abs(emberWrap.bottom - panelBox.bottom) < 1.5 &&
            Math.abs(emberWrap.left - panelBox.left) < 1.5 &&
            Math.abs(emberWrap.right - panelBox.right) < 1.5,
          canvas: Boolean(emberCanvas),
          canvasAriaHidden: emberCanvas?.getAttribute('aria-hidden'),
          canvasW: emberCanvas?.width ?? 0,
          canvasH: emberCanvas?.height ?? 0,
          zIndex: getComputedStyle(document.querySelector('.panel .file-ember')!).zIndex,
          bodyZIndex: getComputedStyle(document.querySelector('.panel .panel-body')!).zIndex,
          topZIndex: getComputedStyle(document.querySelector('.panel .panel-top')!).zIndex,
          firstChild: document.querySelector('.panel')!.firstElementChild?.classList.contains('file-ember'),
        },
        boardBorder: getComputedStyle(board).borderTopWidth,
        boardBg: getComputedStyle(board).backgroundColor,
        kidBgs: cs.map((c) => c.backgroundColor),
        kidBordersLeft: cs.map((c) => c.borderLeftWidth),
        kidBordersRight: cs.map((c) => c.borderRightWidth),
        kidBordersTop: cs.map((c) => c.borderTopWidth),
        kidHeights: kids.map((k) => Math.round(k.getBoundingClientRect().height)),
        dividerColor: cs[1].borderLeftColor,
        tileBgs: [...document.querySelectorAll('.kpi-tile')].map((t) => getComputedStyle(t).backgroundColor),
        tileBorders: [...document.querySelectorAll('.kpi-tile')].map((t) => getComputedStyle(t).borderTopWidth),
        fillW: fill.width,
        fillH: fill.height,
        gridFits: grid.left >= panel.left - 0.5 && grid.right <= panel.right + 0.5 && grid.top >= panel.top - 0.5 && grid.bottom <= panel.bottom + 0.5,
        weeks: Number(document.querySelector('.activity-card')!.getAttribute('data-weeks')),
      };
    });
    // Full-width card aligned with the filter bar and the list panel below (no max-width box).
    expect(desk.width).toBeGreaterThan(1140);
    expect(Math.abs(desk.width - desk.filterWidth)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(desk.left - desk.filterLeft)).toBeLessThanOrEqual(1.5);
    // Compact height: around 25-35% shorter than the old 200px card.
    expect(desk.height).toBeLessThanOrEqual(150);
    expect(desk.height).toBeGreaterThan(110);
    expect(desk.boardBorder).toBe('1px');
    expect(desk.boardBg).not.toBe('rgba(0, 0, 0, 0)');
    // The 3 widgets are transparent inside the single card with vertical white/10 dividers.
    expect(desk.kidBgs.every((c) => c === 'rgba(0, 0, 0, 0)')).toBe(true);
    expect(desk.kidBordersLeft).toEqual(['0px', '1px', '1px']);
    expect(desk.kidBordersRight).toEqual(['0px', '0px', '0px']);
    expect(desk.kidBordersTop).toEqual(['0px', '0px', '0px']);
    expect(desk.dividerColor).toBe('rgba(255, 255, 255, 0.1)');
    // Equal height columns.
    expect(Math.max(...desk.kidHeights) - Math.min(...desk.kidHeights)).toBeLessThanOrEqual(1.5);
    // Left stats: no per-row card, only thin horizontal separators between rows.
    expect(desk.tileBgs.every((c) => c === 'rgba(0, 0, 0, 0)')).toBe(true);
    expect(desk.tileBorders).toEqual(['0px', '1px', '1px']);
    // Heatmap cells are smaller (11px + 1.5px gaps) and the grid fits the middle panel without scroll.
    expect(desk.fillW).toBeGreaterThan(10.5);
    expect(desk.fillW).toBeLessThanOrEqual(11.5);
    expect(desk.fillH).toBeLessThanOrEqual(11.5);
    expect(desk.weeks).toBeLessThanOrEqual(48);
    expect(desk.gridFits).toBe(true);
    // Glyph Ember background: fills the whole file container (width 100%, height 100%) and is the
    // backmost layer (below panel-body/cards and the header) so it never covers a card.
    expect(desk.ember.canvas).toBe(true);
    expect(desk.ember.canvasAriaHidden).toBe('true');
    expect(desk.ember.canvasW).toBeGreaterThan(0);
    expect(desk.ember.canvasH).toBeGreaterThan(0);
    expect(Math.abs(desk.ember.ratioW - 100)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(desk.ember.ratioH - 100)).toBeLessThanOrEqual(0.5);
    expect(desk.ember.coversContainer).toBe(true);
    expect(desk.ember.firstChild).toBe(true);
    expect(Number(desk.ember.zIndex)).toBeLessThan(Number(desk.ember.bodyZIndex));
    expect(Number(desk.ember.bodyZIndex)).toBeLessThan(Number(desk.ember.topZIndex));

    // Mobile: the 3 sections stack vertically with horizontal dividers, no horizontal overflow.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(450);
    const mob = await page.evaluate(() => {
      const board = document.querySelector('.summary-row') as HTMLElement;
      const kids = [...board.children] as HTMLElement[];
      const rects = kids.map((k) => k.getBoundingClientRect());
      const cs = kids.map((k) => getComputedStyle(k));
      const grid = document.querySelector('.activity-card .grid')!.getBoundingClientRect();
      const panel = document.querySelector('.activity-card')!.getBoundingClientRect();
      return {
        stacked: rects[1].top >= rects[0].bottom - 1 && rects[2].top >= rects[1].bottom - 1,
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
        bordersLeft: cs.map((c) => c.borderLeftWidth),
        bordersTop: cs.map((c) => c.borderTopWidth),
        gridFits: grid.left >= panel.left - 0.5 && grid.right <= panel.right + 0.5,
        boardW: board.getBoundingClientRect().width,
        boardH: board.getBoundingClientRect().height,
        innerW: window.innerWidth,
      };
    });
    expect(mob.stacked).toBe(true);
    expect(mob.overflowX).toBe(false);
    expect(mob.bordersLeft).toEqual(['0px', '0px', '0px']);
    expect(mob.bordersTop).toEqual(['0px', '1px', '1px']);
    expect(mob.gridFits).toBe(true);
    expect(mob.boardW).toBeLessThanOrEqual(mob.innerW);
    // Mobile card is shorter too (old stacked card was ~460px tall).
    expect(mob.boardH).toBeLessThanOrEqual(340);
  });

  test('navigasi empat view: Semua, Link, Cloud, Sering Dibuka dengan label KPI masing-masing', async ({ page }) => {
    await gotoSeeded(page);
    await waitForReady(page);

    const nav = page.getByRole('navigation', { name: 'Tampilan utama' });
    await expect(nav.getByRole('button')).toHaveText(['Semua', 'Link', 'Cloud', 'Sering Dibuka']);
    // Eye tracker sits in the middle of the pill between Link and Cloud (no extra button).
    const eye = nav.locator('.eyt');
    await expect(eye).toBeVisible();
    const linkBox = await nav.getByRole('button', { name: 'Link' }).boundingBox();
    const cloudBox = await nav.getByRole('button', { name: 'Cloud' }).boundingBox();
    const eyeBox = await eye.boundingBox();
    expect(linkBox && cloudBox && eyeBox).toBeTruthy();
    expect(eyeBox!.x).toBeGreaterThanOrEqual(linkBox!.x + linkBox!.width - 1);
    expect(eyeBox!.x + eyeBox!.width).toBeLessThanOrEqual(cloudBox!.x + 1);
    expect(Math.round(eyeBox!.width)).toBe(64);
    // The enlarged eye is taller than the tab row (32px) and the pill itself: the pill is
    // sized by the text only (40px) while the ball overflows it vertically.
    const navBox = await nav.boundingBox();
    expect(eyeBox!.height).toBe(64);
    expect(navBox!.height).toBe(40);
    expect(eyeBox!.height).toBeGreaterThan(navBox!.height);
    expect(eyeBox!.y).toBeLessThan(navBox!.y);
    expect(eyeBox!.y + eyeBox!.height).toBeGreaterThan(navBox!.y + navBox!.height);
    // A drop shadow lifts the ball above the pill.
    const ballFilter = await nav.locator('.eyt-ball').evaluate((el) => getComputedStyle(el).filter);
    expect(ballFilter).toContain('drop-shadow');
    // Horizontally the pill still spans behind the eye.
    expect(eyeBox!.x).toBeGreaterThanOrEqual(navBox!.x);
    expect(eyeBox!.x + eyeBox!.width).toBeLessThanOrEqual(navBox!.x + navBox!.width);
    await expect(nav.getByRole('button', { name: 'Lokal' })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'Perlu Dicek' })).toHaveCount(0);

    await nav.getByRole('button', { name: 'Link', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Link Online', level: 1 })).toBeVisible();
    await expect(page.locator('.card')).toHaveCount(4);
    await expect(page.locator('.card.is-selected')).toHaveCount(0);
    await expect(kpiValue(page, 'Total Link')).toHaveAttribute('aria-label', '4');
    await expect(kpiValue(page, 'Google Sheets')).toHaveAttribute('aria-label', '3');
    await expect(kpiValue(page, 'Link Lainnya')).toHaveAttribute('aria-label', '1');

    await nav.getByRole('button', { name: 'Cloud', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Cloud Drive', level: 1 })).toBeVisible();
    // Cloud = cloud storage links only: the fixture's single OneDrive link; Google Sheets links stay out.
    await expect(page.locator('.card')).toHaveCount(1);
    await expect(page.locator('.card-name')).toHaveText('Produksi Bulanan');
    await expect(page.locator('.card .link-badge')).toHaveAttribute('data-link-kind', 'onedrive');
    await expect(kpiValue(page, 'Total Cloud')).toHaveAttribute('aria-label', '1');
    await expect(kpiValue(page, 'Google Drive')).toHaveAttribute('aria-label', '0');
    await expect(kpiValue(page, 'Cloud Lainnya')).toHaveAttribute('aria-label', '1');

    await nav.getByRole('button', { name: 'Sering Dibuka' }).click();
    await expect(page.locator('.card')).toHaveCount(9);
    await expect(kpiValue(page, 'Ditampilkan (maks 10)')).toHaveAttribute('aria-label', '9');
    await expect(kpiValue(page, 'Total Dibuka')).toHaveAttribute('aria-label', '26');
    await expect(kpiValue(page, 'Rata-rata Dibuka')).toHaveAttribute('aria-label', '2,9×');
    // Sort control is locked in this view.
    await page.locator('.sort-btn').click();
    await expect(page.getByRole('menu', { name: 'Urutkan daftar' })).toBeVisible();
    for (const opt of await page.getByRole('menuitemradio').all()) await expect(opt).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);

    await nav.getByRole('button', { name: 'Semua', exact: true }).click();
    await expect(page.locator('.card')).toHaveCount(11);
    await expect(page.getByRole('heading', { name: 'Semua Spreadsheet', level: 1 })).toBeVisible();
  });

  test('deteksi link otomatis: link umum dapat ikon Link dan hanya muncul di tab Link, bukan Cloud', async ({ page, request }) => {
    const created = await request.post('/api/spreadsheets', {
      headers: apiHeaders,
      data: {
        name: 'E2E Link Umum', job: 'Anggaran 2027', sourceType: 'link',
        locationPath: 'https://example.com/e2e-link-umum', tags: [], todos: [],
      },
    });
    expect(created.status()).toBe(201);
    const form = await request.post('/api/spreadsheets', {
      headers: apiHeaders,
      data: {
        name: 'E2E Form Cognito', job: 'Anggaran 2027', sourceType: 'link',
        locationPath: 'https://www.cognitoforms.com/MyOrg/MyForm', tags: [], todos: [],
      },
    });
    expect(form.status()).toBe(201);
    const drive = await request.post('/api/spreadsheets', {
      headers: apiHeaders,
      data: {
        name: 'E2E Drive File', job: 'Anggaran 2027', sourceType: 'link',
        locationPath: 'https://drive.google.com/file/d/1E2eDriveFileId2027AbCdEfGhIjKlMn/view', tags: [], todos: [],
      },
    });
    expect(drive.status()).toBe(201);

    await gotoSeeded(page);
    await waitForReady(page, 14);
    const general = page.locator('.card', { hasText: 'E2E Link Umum' });
    await expect(general.locator('.link-badge')).toHaveAttribute('data-link-kind', 'link');
    await expect(general.getByLabel('Tipe Link')).toBeVisible();
    const formCard = page.locator('.card', { hasText: 'E2E Form Cognito' });
    await expect(formCard.locator('.link-badge')).toHaveAttribute('data-link-kind', 'cognitoforms');
    await expect(formCard.getByLabel('Tipe Cognito Forms')).toBeVisible();
    const driveCard = page.locator('.card', { hasText: 'E2E Drive File' });
    await expect(driveCard.locator('.link-badge')).toHaveAttribute('data-link-kind', 'gdrive');
    await expect(driveCard.getByLabel('Tipe Google Drive')).toBeVisible();

    const nav = page.getByRole('navigation', { name: 'Tampilan utama' });
    await nav.getByRole('button', { name: 'Link', exact: true }).click();
    await expect(page.locator('.card')).toHaveCount(7);
    await expect(kpiValue(page, 'Link Lainnya')).toHaveAttribute('aria-label', '4');

    // Cloud only gets the Drive file (plus the seeded OneDrive link): no Sheets, generic or forms.
    await nav.getByRole('button', { name: 'Cloud', exact: true }).click();
    await expect(page.locator('.card')).toHaveCount(2);
    await expect(page.locator('.card', { hasText: 'E2E Drive File' })).toBeVisible();
    await expect(page.locator('.card', { hasText: 'E2E Link Umum' })).toHaveCount(0);
    await expect(page.locator('.card', { hasText: 'E2E Form Cognito' })).toHaveCount(0);
    await expect(page.locator('.card .link-badge[data-link-kind="gs"]')).toHaveCount(0);
    await expect(kpiValue(page, 'Total Cloud')).toHaveAttribute('aria-label', '2');
    await expect(kpiValue(page, 'Google Drive')).toHaveAttribute('aria-label', '1');
    await expect(kpiValue(page, 'Cloud Lainnya')).toHaveAttribute('aria-label', '1');
  });

  test('toggle Grid/List tersimpan setelah reload', async ({ page }) => {
    await gotoSeeded(page);
    await waitForReady(page);
    await expect(page.locator('.cards .card')).toHaveCount(11);

    await page.getByRole('button', { name: 'Tampilan list' }).click();
    await expect(page.locator('.rows .row')).toHaveCount(11);
    await expect(page.locator('.row').first()).toContainText('Rekap Penjualan Q4');
    await expect(page.locator('.panel-list-fade')).toBeVisible();

    await page.reload();
    await expect(page.locator('.rows .row')).toHaveCount(11);
    await expect(page.locator('.card')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Tampilan list' })).toHaveAttribute('aria-pressed', 'true');

    // List selection via click opens the todolist popup; closing it keeps the selection.
    await page.locator('.row', { hasText: 'Anggaran Operasional 2027' }).click();
    await expect(page.locator('.row.is-selected .row-name')).toHaveText('Anggaran Operasional 2027');
    const rowDetail = page.getByRole('dialog', { name: 'Anggaran Operasional 2027' });
    await expect(rowDetail).toBeVisible();
    await expect(rowDetail.getByLabel('Teks todo 1')).toHaveValue('Dibagikan ke tim finance lewat Google Sheets.');
    await rowDetail.getByRole('button', { name: 'Tutup', exact: true }).click();
    await expect(rowDetail).toHaveCount(0);

    await page.getByRole('button', { name: 'Tampilan grid' }).click();
    await expect(page.locator('.cards .card')).toHaveCount(11);
  });

  test('pencarian, dropdown, filter badge prioritas, dan empty state', async ({ page }) => {
    await gotoSeeded(page);
    await waitForReady(page);
    const search = page.getByRole('textbox', { name: 'Cari spreadsheet' });

    await search.fill('zzz-tidak-ada');
    await expect(page.locator('.empty-title')).toHaveText('Tidak ada spreadsheet yang cocok');
    await expect(page.locator('.card')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Filter prioritas B aja (0)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ekspor CSV' })).toBeDisabled();
    await expect(page.locator('.filter-count')).toHaveText('1');

    await page.locator('.empty').getByRole('button', { name: 'Reset filter' }).click();
    await expect(page.locator('.card')).toHaveCount(11);
    await expect(search).toHaveValue('');
    await expect(page.locator('.filter-count')).toHaveText('0');

    // Debounced search + priority counts after view+search+filters, before the badge filter.
    await search.fill('hr');
    await expect(page.getByRole('button', { name: 'Filter prioritas Urgent (0)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Filter prioritas Penting (0)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Filter prioritas B aja (2)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Filter prioritas Ntar lagi (1)' })).toBeVisible();
    await expect(page.locator('.card')).toHaveCount(3);
    await expect(page.locator('.filter-count')).toHaveText('1');

    await page.getByRole('button', { name: 'Filter prioritas B aja (2)' }).click();
    await expect(page.locator('.card')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Filter prioritas B aja (2)' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Filter prioritas Ntar lagi (1)' }).click();
    await expect(page.locator('.card')).toHaveCount(1);
    await expect(page.locator('.card-name')).toHaveText('Rekap Lembur November');
    // The priority filter is not counted in the active filter badge.
    await expect(page.locator('.filter-count')).toHaveText('1');

    await page.getByRole('button', { name: 'Hapus pencarian' }).click();
    await expect(page.locator('.card')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Filter prioritas B aja (6)' })).toBeVisible();
    // Clicking the active badge again clears the priority filter and shows every file.
    await page.getByRole('button', { name: 'Filter prioritas Ntar lagi (2)' }).click();
    await expect(page.locator('.card')).toHaveCount(11);
    await expect(page.getByRole('button', { name: 'Filter prioritas Ntar lagi (2)' })).toHaveAttribute('aria-pressed', 'false');

    const statusFilter = page.getByRole('combobox', { name: 'Filter status', exact: true });
    await statusFilter.click();
    const statusList = page.getByRole('listbox', { name: 'Filter status', exact: true });
    await expect(page.locator('.select-menu')).toBeVisible();
    await expect(statusFilter).toHaveAttribute('aria-expanded', 'true');
    await expect(statusList.getByRole('option', { name: 'File hilang', exact: true })).toHaveAttribute('aria-selected', 'false');
    await statusList.getByRole('option', { name: 'File hilang', exact: true }).click();
    await expect(page.locator('.select-menu')).toHaveCount(0);
    await expect(statusFilter).toContainText('File hilang');
    await expect(page.locator('.card')).toHaveCount(2);
    await expect(page.locator('.filter-count')).toHaveText('1');

    await pickFilter(page, 'Filter pekerjaan', 'Manajemen Stok');
    await expect(page.getByRole('combobox', { name: 'Filter pekerjaan', exact: true })).toContainText('Manajemen Stok');
    await expect(page.locator('.card')).toHaveCount(1);
    await expect(page.locator('.filter-count')).toHaveText('2');
    await expect(page.locator('.card-name')).toHaveText('Stok Gudang 2025');
    // Job chip in the KPI card toggles the same job filter off.
    await page.getByRole('button', { name: /^Filter pekerjaan Manajemen Stok/ }).click();
    await expect(page.locator('.filter-count')).toHaveText('1');
    await page.getByRole('button', { name: 'Reset filter' }).click();
    await expect(page.locator('.card')).toHaveCount(11);
    await expect(page.locator('.filter-count')).toHaveText('0');
    await expect(statusFilter).toContainText('Semua status');
    await expect(page.getByRole('combobox', { name: 'Filter pekerjaan', exact: true })).toContainText('Semua pekerjaan');
  });

  test('dropdown kustom: keyboard filter dan saran pekerjaan di formulir', async ({ page }) => {
    await gotoSeeded(page);
    await waitForReady(page);

    // Filter pekerjaan: dibuka lewat keyboard, panah menyorot opsi, Esc menutup tanpa mengubah filter.
    const jobFilter = page.getByRole('combobox', { name: 'Filter pekerjaan', exact: true });
    await jobFilter.focus();
    await page.keyboard.press('ArrowDown');
    const jobList = page.getByRole('listbox', { name: 'Filter pekerjaan', exact: true });
    await expect(jobList).toBeVisible();
    await expect(jobList.getByRole('option', { name: 'Semua pekerjaan', exact: true })).toHaveClass(/is-active/);
    await page.keyboard.press('ArrowDown');
    await expect(jobList.getByRole('option', { name: 'Administrasi HR', exact: true })).toHaveClass(/is-active/);
    await page.keyboard.press('Escape');
    await expect(jobList).toHaveCount(0);
    await expect(page.locator('.card')).toHaveCount(11);

    // Klik opsi menerapkan filter: daftar tertutup dan nilai tampil di tombol.
    await jobFilter.click();
    await expect(jobList).toBeVisible();
    await jobList.getByRole('option', { name: 'Anggaran 2027', exact: true }).click();
    await expect(jobList).toHaveCount(0);
    await expect(jobFilter).toContainText('Anggaran 2027');
    await expect(page.locator('.card')).toHaveCount(2);
    await page.getByRole('button', { name: 'Reset filter' }).click();
    await expect(page.locator('.card')).toHaveCount(11);

    // Formulir: klik bidang pekerjaan membuka daftar saran kustom (bukan datalist bawaan).
    await page.getByRole('button', { name: 'Tambah spreadsheet' }).click();
    const dialog = page.getByRole('dialog', { name: 'Tambah Spreadsheet' });
    const jobInput = dialog.getByRole('combobox', { name: 'Pekerjaan / proyek', exact: true });
    const suggest = page.locator('.job-suggest');
    await jobInput.click();
    await expect(suggest).toBeVisible();
    await expect(suggest.getByRole('option')).toHaveCount(6);
    await jobInput.fill('angg');
    await expect(suggest.getByRole('option')).toHaveCount(1);
    await suggest.getByRole('option', { name: 'Anggaran 2027', exact: true }).click();
    await expect(jobInput).toHaveValue('Anggaran 2027');
    await expect(suggest).toHaveCount(0);
    // Nama yang sudah persis ada atau nama baru tanpa kecocokan tidak menutupi kontrol di bawahnya.
    await jobInput.fill('Anggaran 2027');
    await expect(suggest).toHaveCount(0);
    await jobInput.fill('Proyek Baru Sekali');
    await expect(suggest).toHaveCount(0);
    // Esc saat daftar saran terbuka hanya menutup daftar, bukan formulir.
    await jobInput.fill('ang');
    await expect(suggest).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(suggest).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Batal' }).click();
    const discard = page.getByRole('alertdialog', { name: 'Tutup formulir?' });
    await discard.getByRole('button', { name: 'Buang perubahan' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.card')).toHaveCount(11);
  });

  test('tambah, duplikat, edit, lalu hapus entri', async ({ page }) => {
    await gotoSeeded(page);
    await waitForReady(page);

    // --- Tambah (link) ---
    await page.getByRole('button', { name: 'Tambah spreadsheet' }).click();
    const add = page.getByRole('dialog', { name: 'Tambah Spreadsheet' });
    await expect(add).toBeVisible();
    await expect(add.getByLabel('Nama spreadsheet')).toBeFocused();
    await add.getByLabel('Nama spreadsheet').fill('E2E Anggaran');
    await add.getByLabel('Pekerjaan / proyek').fill('Anggaran 2027');
    // Formulir hanya menerima link online — tidak ada opsi file lokal.
    await expect(page.locator('#sf-jobs-list')).toHaveCount(0);
    await expect(add.getByRole('button', { name: 'Lokal' })).toHaveCount(0);
    await expect(add.getByText('Link Online')).toBeVisible();
    await add.getByLabel('Link spreadsheet').fill('https://example.com/e2e-anggaran');
    await add.getByLabel('Tag').fill('e2e, anggaran,');
    await expect(add.getByRole('button', { name: 'Hapus tag e2e' })).toBeVisible();
    await expect(add.getByRole('button', { name: 'Hapus tag anggaran' })).toBeVisible();
    // Todolist menggantikan Catatan: tambah todo di formulir.
    await expect(add.getByLabel('Catatan')).toHaveCount(0);
    await add.getByLabel('Tambah todo').fill('Dibuat oleh pengujian end-to-end.');
    await add.getByLabel('Tambah todo').press('Enter');
    await expect(add.getByLabel('Teks todo 1')).toHaveValue('Dibuat oleh pengujian end-to-end.');
    await add.getByRole('button', { name: 'Simpan Spreadsheet' }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.toast-text')).toHaveText('“E2E Anggaran” ditambahkan ke katalog');
    await expect(page.locator('.card')).toHaveCount(12);
    await expect(page.locator('.card.is-selected .card-name')).toHaveText('E2E Anggaran');
    await expect(page.locator('.card.is-selected .card-job')).toHaveText('Anggaran 2027');
    await expect(page.locator('.card.is-selected .card-status')).toHaveText('Link');
    await expect(page.locator('.card.is-selected .card-stat')).toHaveText('Belum dibuka');
    await expect(kpiValue(page, 'Total Spreadsheet')).toHaveAttribute('aria-label', '12');
    await expect(page.locator('.card.is-selected .pip.is-done')).toHaveCount(5);

    // --- Validasi sisi klien: form kosong ---
    await page.keyboard.press('n');
    const add2 = page.getByRole('dialog', { name: 'Tambah Spreadsheet' });
    await expect(add2).toBeVisible();
    await add2.getByRole('button', { name: 'Simpan Spreadsheet' }).click();
    await expect(add2.locator('#sf-name-err')).toHaveText('Nama spreadsheet wajib diisi.');
    await expect(add2.locator('#sf-job-err')).toHaveText('Pekerjaan / proyek wajib diisi.');
    await expect(add2.locator('#sf-location-err')).toHaveText('URL wajib diisi.');
    await expect(add2.getByLabel('Nama spreadsheet')).toBeFocused();

    // --- Duplikat lokasi → konfirmasi inline ---
    await add2.getByLabel('Nama spreadsheet').fill('E2E Duplikat');
    await add2.getByLabel('Pekerjaan / proyek').fill('Pekerjaan Lain');
    await add2.getByLabel('Link spreadsheet').fill('https://example.com/e2e-anggaran');
    await add2.getByRole('button', { name: 'Simpan Spreadsheet' }).click();
    const warn = add2.getByRole('alert');
    await expect(warn).toContainText('Sudah tercatat sebagai E2E Anggaran untuk pekerjaan Anggaran 2027.');
    await expect(warn.getByRole('button', { name: 'Tetap simpan' })).toBeFocused();
    await warn.getByRole('button', { name: 'Batal' }).click();
    await expect(add2.getByRole('alert')).toHaveCount(0);
    await expect(add2.locator('.modal-callout')).toBeVisible();
    // --- Tutup formulir kotor → konfirmasi di dalam UI (bukan dialog bawaan browser) ---
    await add2.getByRole('button', { name: 'Batal' }).click();
    const discard = page.getByRole('alertdialog', { name: 'Tutup formulir?' });
    await expect(discard).toBeVisible();
    await expect(discard).toContainText('Isian formulir belum disimpan dan akan hilang kalau formulir ditutup.');
    await expect(discard).toContainText('Data yang sudah tersimpan di katalog tidak terpengaruh.');
    await expect(discard.getByRole('button', { name: 'Kembali mengedit' })).toBeFocused();
    // The form stays underneath but is hidden from assistive tech while the confirmation is open.
    await expect(page.locator('.modal')).toHaveAttribute('aria-hidden', 'true');
    await discard.getByRole('button', { name: 'Kembali mengedit' }).click();
    await expect(discard).toHaveCount(0);
    await expect(add2).toBeVisible();
    await expect(add2.getByLabel('Nama spreadsheet')).toHaveValue('E2E Duplikat');
    await expect(add2.getByLabel('Link spreadsheet')).toHaveValue('https://example.com/e2e-anggaran');

    // Escape with the confirmation open dismisses only the confirmation and returns focus to the form.
    await add2.getByRole('button', { name: 'Tutup formulir' }).click();
    await expect(discard).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(discard).toHaveCount(0);
    await expect(add2).toBeVisible();
    await expect(add2.getByLabel('Nama spreadsheet')).toBeFocused();

    await add2.getByRole('button', { name: 'Batal' }).click();
    await expect(discard).toBeVisible();
    await discard.getByRole('button', { name: 'Buang perubahan' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.locator('.card')).toHaveCount(12);

    // --- Edit ---
    const card = page.locator('.card', { hasText: 'E2E Anggaran' });
    await card.getByRole('button', { name: 'Edit spreadsheet' }).click();
    const edit = page.getByRole('dialog', { name: 'Edit Spreadsheet' });
    await expect(edit).toBeVisible();
    await expect(edit.getByLabel('Nama spreadsheet')).toHaveValue('E2E Anggaran');
    await expect(edit.locator('.tag-chip-text')).toHaveText(['e2e', 'anggaran']);
    await expect(edit.getByLabel('Teks todo 1')).toHaveValue('Dibuat oleh pengujian end-to-end.');
    await expect(edit.getByText(/Dibuat .* · Diperbarui .* · Dibuka 0×/)).toBeVisible();
    await edit.getByLabel('Nama spreadsheet').fill('E2E Anggaran Revisi');
    await edit.getByRole('button', { name: 'Hapus todo: Dibuat oleh pengujian end-to-end.' }).click();
    await expect(edit.getByText('Belum ada todo.')).toBeVisible();
    await edit.getByRole('button', { name: 'Hapus tag e2e' }).click();
    await edit.getByRole('button', { name: 'Simpan Perubahan' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.toast-text')).toHaveText('Perubahan disimpan');
    await expect(page.locator('.card')).toHaveCount(12);
    await expect(page.locator('.card.is-selected .card-name')).toHaveText('E2E Anggaran Revisi');
    // 4/5 criteria: the "anggaran" tag remains, only Todolist is now empty (todo, not error).
    await expect(page.locator('.card.is-selected .pip.is-todo')).toHaveCount(1);
    await expect(page.locator('.card.is-selected .pip[data-criterion="todos"]')).toHaveAttribute('data-state', 'todo');
    await expect(page.locator('.card.is-selected .pips-count')).toHaveText('4/5');
    await expect(page.locator('.card.is-selected .card-tags .tag-chip')).toHaveText(['anggaran']);

    // --- Hapus ---
    await page.locator('.card.is-selected').getByRole('button', { name: 'Hapus spreadsheet' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Hapus spreadsheet ini?' });
    await expect(confirm).toContainText('E2E Anggaran Revisi');
    await expect(confirm).toContainText('File asli di disk/link tidak tersentuh.');
    await confirm.getByRole('button', { name: 'Hapus permanen' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.locator('.toast-text')).toHaveText('Spreadsheet dihapus');
    await expect(page.locator('.card')).toHaveCount(11);
    await expect(page.locator('.card', { hasText: 'E2E Anggaran' })).toHaveCount(0);

    const remaining = await listItems(page.request);
    expect(remaining).toHaveLength(11);
    expect(remaining.some((it) => it.name.startsWith(E2E_PREFIX))).toBe(false);
  });

  test('popup todolist: klik kartu menampilkan, menambah, mengedit, menandai selesai, dan menghapus todo', async ({ page, request }) => {
    const created = await request.post('/api/spreadsheets', {
      headers: apiHeaders,
      data: {
        name: 'E2E Todo Popup', job: 'Anggaran 2027', sourceType: 'link',
        locationPath: 'https://example.com/e2e-todo-popup', tags: ['todo'],
        todos: [{ id: 't1', text: 'Todo awal', done: false }],
      },
    });
    expect(created.status()).toBe(201);

    await gotoSeeded(page);
    await waitForReady(page, 12);
    const card = page.locator('.card', { hasText: 'E2E Todo Popup' });
    await expect(card.locator('.pips-count')).toHaveText('5/5');

    // Klik kartu (bukan tombol Buka) membuka popup todolist — tidak membuka tab baru.
    await card.click();
    const popup = page.getByRole('dialog', { name: 'E2E Todo Popup' });
    await expect(popup).toBeVisible();
    await expect(popup.getByLabel('Teks todo 1')).toHaveValue('Todo awal');
    await expect(popup.getByRole('button', { name: 'Simpan Perubahan' })).toBeDisabled();
    await expect(popup.getByText('0/1 selesai')).toBeVisible();
    await expect(popup.getByRole('button', { name: 'Buka link' })).toBeVisible();

    await popup.getByLabel('Tandai selesai: Todo awal').check();
    await expect(popup.getByText('1/1 selesai')).toBeVisible();
    await popup.getByLabel('Teks todo 1').fill('Todo awal revisi');

    await popup.getByLabel('Tambah todo').fill('Todo kedua');
    await popup.getByLabel('Tambah todo').press('Enter');
    await expect(popup.getByRole('button', { name: 'Hapus todo: Todo kedua' })).toBeVisible();
    await popup.getByRole('button', { name: 'Hapus todo: Todo kedua' }).click();
    await expect(popup.getByRole('button', { name: 'Hapus todo: Todo kedua' })).toHaveCount(0);

    await popup.getByLabel('Tambah todo').fill('Todo ketiga');
    await popup.getByRole('button', { name: 'Tambahkan todo' }).click();
    await expect(popup.getByText('1/2 selesai')).toBeVisible();

    await popup.getByRole('button', { name: 'Simpan Perubahan' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.toast-text')).toHaveText('Perubahan disimpan');

    const saved = (await listItems(request)).find((it) => it.name === 'E2E Todo Popup');
    expect(saved?.todos.map((t) => [t.text, t.done])).toEqual([
      ['Todo awal revisi', true],
      ['Todo ketiga', false],
    ]);

    // Klik ulang kartu menampilkan todo yang sudah tersimpan.
    await card.click();
    const reopened = page.getByRole('dialog', { name: 'E2E Todo Popup' });
    await expect(reopened.getByLabel('Teks todo 1')).toHaveValue('Todo awal revisi');
    await expect(reopened.getByLabel('Tandai selesai: Todo awal revisi')).toBeChecked();
    await expect(reopened.getByLabel('Teks todo 2')).toHaveValue('Todo ketiga');
    await reopened.getByRole('button', { name: 'Tutup', exact: true }).click();
    await expect(reopened).toHaveCount(0);
  });

  test('badge prioritas: 4 level di formulir tambah lalu ubah dari popup detail', async ({ page, request }) => {
    await gotoSeeded(page);
    await waitForReady(page);

    await page.getByRole('button', { name: 'Tambah spreadsheet' }).click();
    const add = page.getByRole('dialog', { name: 'Tambah Spreadsheet' });
    await add.getByLabel('Nama spreadsheet').fill('E2E Prioritas');
    await add.getByLabel('Pekerjaan / proyek').fill('Anggaran 2027');
    await add.getByLabel('Link spreadsheet').fill('https://example.com/e2e-prioritas');
    await expect(add.getByRole('button', { name: 'Urgent' })).toBeVisible();
    await expect(add.getByRole('button', { name: 'Penting' })).toBeVisible();
    await expect(add.getByRole('button', { name: 'B aja' })).toBeVisible();
    await expect(add.getByRole('button', { name: 'Ntar lagi' })).toBeVisible();
    await expect(add.getByRole('button', { name: 'B aja' })).toHaveAttribute('aria-pressed', 'true');
    await add.getByRole('button', { name: 'Urgent' }).click();
    await expect(add.getByRole('button', { name: 'Urgent' })).toHaveAttribute('aria-pressed', 'true');
    await add.getByRole('button', { name: 'Simpan Spreadsheet' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    const card = page.locator('.card', { hasText: 'E2E Prioritas' });
    await expect(card.locator('.priority-badge')).toHaveText('Urgent');
    await expect(card.locator('.priority-badge')).toHaveAttribute('data-priority', 'urgent');
    let saved = (await listItems(request)).find((it) => it.name === 'E2E Prioritas');
    expect(saved?.priority).toBe('urgent');

    // Popup detail: tandai sudah tidak urgent (B aja) lalu simpan.
    await card.click();
    const popup = page.getByRole('dialog', { name: 'E2E Prioritas' });
    await expect(popup).toBeVisible();
    await expect(popup.locator('.detail-head .priority-badge[data-priority="urgent"]')).toHaveCount(1);
    await expect(popup.getByRole('button', { name: 'Urgent' })).toHaveAttribute('aria-pressed', 'true');
    await popup.getByRole('button', { name: 'B aja' }).click();
    await expect(popup.getByRole('button', { name: 'B aja' })).toHaveAttribute('aria-pressed', 'true');
    await expect(popup.locator('.detail-head .priority-badge[data-priority="urgent"]')).toHaveCount(0);
    await expect(popup.locator('.detail-head .priority-badge')).toHaveText('B aja');
    await popup.getByRole('button', { name: 'Simpan Perubahan' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.toast-text')).toHaveText('Perubahan disimpan');
    await expect(card.locator('.priority-badge')).toHaveText('B aja');
    await expect(card.locator('.priority-badge')).toHaveAttribute('data-priority', 'biasa');
    saved = (await listItems(request)).find((it) => it.name === 'E2E Prioritas');
    expect(saved?.priority).toBe('biasa');
  });

  test('Perbaiki membuka mode edit dengan fokus di link', async ({ page }) => {
    await gotoSeeded(page);
    await waitForReady(page);
    const card = page.locator('.card', { hasText: 'Rekap Lembur November' });
    await card.getByRole('button', { name: /Perbaiki lokasi/ }).click();
    const edit = page.getByRole('dialog', { name: 'Edit Spreadsheet' });
    await expect(edit).toBeVisible();
    // Entri lokal lama tetap menampilkan path lamanya agar bisa diganti dengan link publik.
    await expect(edit.getByLabel('Link spreadsheet')).toHaveValue('C:\\Users\\lenovo\\Documents\\Kerja\\HR\\rekap-lembur-november.xlsx');
    await expect(edit.getByLabel('Link spreadsheet')).toBeFocused();
    await expect(edit.getByText('Path lokal tidak bisa dibuka online. Ganti dengan link publik.')).toBeVisible();
    await edit.getByRole('button', { name: 'Batal' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('salin lokasi menaruh path di clipboard dan menampilkan toast', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await gotoSeeded(page);
    await waitForReady(page);

    const card = page.locator('.card', { hasText: 'Anggaran Operasional 2027' });
    await card.getByRole('button', { name: 'Salin lokasi' }).click();
    await expect(page.locator('.toast-text')).toHaveText('Lokasi disalin');
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip).toBe('https://docs.google.com/spreadsheets/d/1aBcDeFgHiJkLmNoPqRsTuVwXyZ2027/edit');
    // Copying does not change the selection.
    await expect(page.locator('.card.is-selected .card-name')).toHaveText('Rekap Penjualan Q4');
  });

  test('Verifikasi lokasi memverifikasi ulang dan melaporkan hasil', async ({ page }) => {
    await gotoSeeded(page);
    await waitForReady(page);
    await page.getByRole('button', { name: 'Verifikasi lokasi' }).click();
    await expect(page.locator('.toast-text')).toHaveText('Verifikasi selesai · 9 lokasi sehat, 2 file hilang.');
    await expect(page.locator('.card')).toHaveCount(11);
    await expect(page.locator('.card.is-missing')).toHaveCount(2);
  });

  test('drawer: Aktivitas, Data & Backup, Tentang', async ({ page }) => {
    await gotoSeeded(page);
    await waitForReady(page);

    const drawer = await openDrawerTab(page, 'Aktivitas');
    await expect(drawer.getByRole('heading', { name: 'Aktivitas', level: 2 })).toBeVisible();
    await expect(drawer.getByText('5 TERAKHIR DIBUKA')).toBeVisible();
    await expect(drawer.getByText('5 PALING SERING DIBUKA')).toBeVisible();
    await expect(drawer.getByText('PERLU DICEK · FILE HILANG')).toBeVisible();
    await expect(drawer.locator('.d-row')).toHaveCount(5 + 5 + 2);
    await expect(drawer.locator('.drawer-footer')).toHaveText('Dihitung langsung dari database · 11 entri');

    await drawer.getByRole('tab', { name: 'Data & Backup' }).click();
    await expect(drawer.getByRole('heading', { name: 'Data & Backup', level: 2 })).toBeVisible();
    await expect(drawer.getByText('Postgres · Supabase · per workspace')).toBeVisible();
    await expect(drawer.locator('.d-kv').first()).toContainText('11 entri');

    await drawer.getByRole('tab', { name: 'Tentang' }).click();
    await expect(drawer.getByText('Versi 1.0.0 · Supabase Postgres · tanpa akun')).toBeVisible();
    await expect(drawer.getByRole('heading', { name: 'KALENDER & JAM' })).toBeVisible();
    await expect(drawer.getByRole('heading', { name: 'DETEKSI LINK OTOMATIS' })).toBeVisible();
    await expect(drawer.locator('.d-shortcut')).toHaveCount(6);

    await page.keyboard.press('Escape');
    await expect(page.locator('.drawer')).toHaveCount(0);

    // "?" opens the Tentang drawer directly.
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('?');
    await expect(page.getByRole('dialog', { name: 'Tentang' })).toBeVisible();
    await page.getByRole('button', { name: 'Tutup panel' }).click();
    await expect(page.locator('.drawer')).toHaveCount(0);
  });

  test('ekspor backup JSON lalu impor mode merge', async ({ page, request }) => {
    await gotoSeeded(page);
    await waitForReady(page);

    const drawer = await openDrawerTab(page, 'Data & Backup');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      drawer.getByRole('button', { name: 'Ekspor JSON' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^sheetfinder-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const backupPath = path.join(TMP_DIR, 'downloaded-backup.json');
    await download.saveAs(backupPath);
    const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
    expect(backup.app).toBe('sheetfinder');
    expect(backup.version).toBe(1);
    expect(backup.items).toHaveLength(11);
    expect(backup.items[0]).not.toHaveProperty('id');
    // New backups carry the todolist (todos) and no legacy Catatan field.
    expect(backup.items[0]).toHaveProperty('todos');
    expect(backup.items[0]).not.toHaveProperty('notes');
    // Managed jobs (including ones no entry uses) travel with the backup.
    expect(backup.jobs).toEqual([
      'Administrasi HR', 'Anggaran 2027', 'Laporan Penjualan Q4',
      'Manajemen Stok', 'Produksi & HPP', 'Reimbursement',
    ]);
    await expect(page.locator('.toast-text')).toContainText('Backup JSON diunduh · sheetfinder-backup-');
    await drawer.getByRole('button', { name: 'Tutup panel' }).click();

    // Prepare a backup with one new link and one duplicate (existing location) + one invalid entry.
    const existing = (await listItems(request)).find((it) => it.locationPath.startsWith('https://'));
    expect(existing).toBeTruthy();
    const importFile = path.join(TMP_DIR, 'import-backup.json');
    fs.writeFileSync(importFile, JSON.stringify({
      app: 'sheetfinder',
      version: 1,
      exported_at: new Date().toISOString(),
      items: [
        {
          name: 'E2E Impor', job: 'Anggaran 2027', location_type: 'link',
          location: 'https://example.com/e2e-impor', tags: ['impor', 'e2e'], notes: 'Dari backup uji.', open_count: 3,
        },
        // Same location as an existing entry → skipped (merge mode never overwrites).
        { name: 'Duplikat', job: 'Apa saja', location_type: 'link', location: existing!.locationPath, tags: [], notes: '' },
        { name: '', job: 'Tanpa nama', location_type: 'link', location: 'https://example.com/tidak-valid', tags: [], notes: '' },
      ],
    }));

    const drawer2 = await openDrawerTab(page, 'Data & Backup');
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      drawer2.getByRole('button', { name: 'Impor JSON' }).click(),
    ]);
    await chooser.setFiles(importFile);

    const confirm = page.getByRole('alertdialog', { name: 'Impor backup JSON?' });
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText('import-backup.json');
    await expect(confirm).toContainText('3 entri');
    await expect(confirm).toContainText('Mode merge');
    await expect(page.locator('.drawer')).toHaveCount(0);
    await confirm.getByRole('button', { name: 'Impor 3 entri' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.locator('.toast-text')).toHaveText('Impor selesai · 1 ditambah, 1 dilewati, 1 tidak valid.');
    await expect(page.locator('.card')).toHaveCount(12);
    await expect(page.locator('.card', { hasText: 'E2E Impor' })).toHaveCount(1);

    const imported = (await listItems(request)).find((it) => it.name === 'E2E Impor');
    expect(imported).toMatchObject({ job: 'Anggaran 2027', locationPath: 'https://example.com/e2e-impor', openCount: 3, sourceType: 'link', driveFileId: null, locationStatus: 'link' });
    // Backup lama dengan Catatan tetap terimpor: notes dikonversi menjadi todo.
    expect(imported?.todos).toEqual([{ id: 'legacy-1', text: 'Dari backup uji.', done: false }]);

    // Importing a file that is not a SheetFinder backup shows an error toast and changes nothing.
    const badFile = path.join(TMP_DIR, 'bukan-backup.json');
    fs.writeFileSync(badFile, JSON.stringify({ app: 'aplikasi-lain', items: [] }));
    const drawer3 = await openDrawerTab(page, 'Data & Backup');
    const [chooser2] = await Promise.all([
      page.waitForEvent('filechooser'),
      drawer3.getByRole('button', { name: 'Impor JSON' }).click(),
    ]);
    await chooser2.setFiles(badFile);
    await expect(page.locator('.toast-text')).toContainText('File ini bukan backup SheetFinder. Pilih file hasil Ekspor JSON dari SheetFinder.');
    await expect(page.locator('.card')).toHaveCount(12);
  });

  test('membuka link: tab baru terbuka dan jumlah dibuka bertambah', async ({ page, context, request }) => {
    const created = await request.post('/api/spreadsheets', {
      headers: apiHeaders,
      data: {
        name: 'E2E Link Buka', job: 'Anggaran 2027', sourceType: 'link',
        locationPath: 'http://127.0.0.1:3210/api/health', tags: [], todos: [],
      },
    });
    expect(created.status()).toBe(201);

    await gotoSeeded(page);
    await waitForReady(page, 12);
    const card = page.locator('.card', { hasText: 'E2E Link Buka' });
    await expect(card).toBeVisible();
    await expect(card.locator('.card-stat')).toHaveText('Belum dibuka');

    const [popup] = await Promise.all([
      context.waitForEvent('page'),
      card.getByRole('button', { name: 'Buka E2E Link Buka' }).click(),
    ]);
    await popup.waitForLoadState('domcontentloaded');
    expect(popup.url()).toBe('http://127.0.0.1:3210/api/health');
    expect(await popup.textContent('body')).toContain('"ok":true');
    await popup.close();

    await expect(card).toHaveClass(/is-selected/);
    await expect(card.locator('.card-stat')).toHaveText('Baru saja · 1×');
    const updated = (await listItems(request)).find((it) => it.name === 'E2E Link Buka');
    expect(updated?.openCount).toBe(1);
    expect(updated?.lastOpenedAt).toBeTruthy();
  });

  test('heatmap aktivitas: hanya update isi valid (hash berubah) yang dihitung', async ({ page, request }) => {
    const before = await (await request.get('/api/activity', { headers: apiHeaders })).json();
    const beforeToday = before.days.find((d: { date: string; count: number }) => d.date === before.today)?.count ?? 0;

    const created = await request.post('/api/spreadsheets', {
      headers: apiHeaders,
      data: {
        name: 'E2E Heatmap', job: 'Anggaran 2027', sourceType: 'link',
        locationPath: 'https://example.com/e2e-heatmap', tags: [], todos: [],
      },
    });
    expect(created.status()).toBe(201);
    const id = (await created.json()).id;
    const open = (contentHash: string) =>
      request.post(`/api/spreadsheets/${id}/open`, { headers: apiHeaders, data: { contentHash, contentKind: 'sheet' } });

    const first = await (await open('e2e-hash-1')).json();
    expect(first.contentChanged).toBe(true);
    expect(first.item.openCount).toBe(1);
    expect(first.item.contentUpdates).toBe(1);
    // Opening again without changing the content: counted as an open, NOT as a valid update.
    const same = await (await open('e2e-hash-1')).json();
    expect(same.contentChanged).toBe(false);
    expect(same.item.openCount).toBe(2);
    expect(same.item.contentUpdates).toBe(1);
    // Content changed -> second valid update.
    const changed = await (await open('e2e-hash-2')).json();
    expect(changed.contentChanged).toBe(true);
    expect(changed.item.openCount).toBe(3);
    expect(changed.item.contentUpdates).toBe(2);
    // Open without a readable fingerprint (fallback for private/unsupported links) counts too,
    // while the last readable hash is kept for future comparisons.
    const fallback = await (await request.post(`/api/spreadsheets/${id}/open`, { headers: apiHeaders, data: {} })).json();
    expect(fallback.contentChanged).toBe(true);
    expect(fallback.activity.valid).toBe(true);
    expect(fallback.activity.hash).toBeNull();
    expect(fallback.item.openCount).toBe(4);
    expect(fallback.item.contentUpdates).toBe(3);
    expect(fallback.item.contentHash).toBe('e2e-hash-2');

    const after = await (await request.get('/api/activity', { headers: apiHeaders })).json();
    const afterToday = after.days.find((d: { date: string; count: number }) => d.date === after.today)?.count ?? 0;
    expect(afterToday - beforeToday).toBe(3);

    await gotoSeeded(page);
    await waitForReady(page, 12);
    const heat = page.getByRole('region', { name: 'Heatmap aktivitas' });
    await expect(heat).toBeVisible();
    // Heat Calendar: weekly grid ending on the last server day, no future cells, no date text in cells.
    const weeks = Number(await heat.getAttribute('data-weeks'));
    expect(weeks).toBeGreaterThanOrEqual(8);
    expect(weeks).toBeLessThanOrEqual(48);
    await expect(heat).toHaveAttribute('data-end', after.today);
    await expect(heat).toHaveAttribute('data-total', String(afterToday));
    const end = new Date(`${after.today}T00:00:00.000Z`);
    const dow = (end.getUTCDay() + 6) % 7; // Monday-first day index
    await expect(heat.locator('[data-heat-cell]')).toHaveCount(weeks * 7 - (6 - dow));
    await expect(heat.locator('[data-heat-cell]')).toHaveText(
      Array.from({ length: weeks * 7 - (6 - dow) }, () => ''),
    );

    // Today (last week column) exposes the valid-update count in its aria-label; the tooltip shows count + date.
    await expect(heat).not.toContainText(/\d{1,2} \w+ \d{4}/);
    const todayCell = heat.locator(`[data-heat-cell="${weeks - 1}-${dow}"]`);
    await expect(todayCell).toHaveAttribute('aria-label', new RegExp(`^${afterToday} update`));
    await todayCell.hover();
    const tooltip = page.getByRole('tooltip');
    await expect(tooltip).toBeVisible();
    await expect(tooltip.locator('.sr-only')).toHaveText(String(afterToday));
    const dateText = new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).format(end);
    await expect(tooltip).toContainText(dateText);
    // Clicking pins the day (aria-pressed) — the readout stays without the pointer.
    await todayCell.click();
    await expect(todayCell).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(todayCell).toHaveAttribute('aria-pressed', 'false');
    // Legend with 5 levels + Indonesian captions.
    await expect(heat.locator('.activity-legend-row button')).toHaveCount(5);
    await expect(heat.locator('.activity-legend-row')).toContainText('Sedikit');
    await expect(heat.locator('.activity-legend-row')).toContainText('Banyak');

    // Re-opening the link with the same content hash again never adds another bucket.
    const unchanged = await (await open('e2e-hash-2')).json();
    expect(unchanged.contentChanged).toBe(false);
    const final = await (await request.get('/api/activity', { headers: apiHeaders })).json();
    expect(final.days.find((d: { date: string; count: number }) => d.date === final.today)?.count ?? 0).toBe(afterToday);
  });

  test('kelola pekerjaan: tambah, ganti nama, lalu hapus pekerjaan yang belum dipakai', async ({ page, request }) => {
    await gotoSeeded(page);
    await waitForReady(page);

    await page.getByRole('button', { name: 'Kelola daftar pekerjaan' }).click();
    const modal = page.getByRole('dialog', { name: 'Kelola Pekerjaan' });
    await expect(modal).toBeVisible();
    await expect(modal.getByLabel('Tambah pekerjaan')).toBeFocused();
    await expect(modal.locator('.job-row')).toHaveCount(6);
    await expect(modal.locator('.job-row', { hasText: 'Administrasi HR' })).toContainText('3 spreadsheet');
    await expect(modal.locator('.jobs-summary')).toHaveText('6 pekerjaan · 6 dipakai');

    // --- Tambah (validasi klien, lalu sukses) ---
    const addInput = modal.getByLabel('Tambah pekerjaan');
    const addButton = modal.getByRole('button', { name: 'Tambah', exact: true });
    await addButton.click();
    await expect(modal.getByRole('alert')).toContainText('Nama pekerjaan wajib diisi.');
    await addInput.fill('e2e proyek');
    await addButton.click();
    await expect(page.locator('.toast-text')).toHaveText('Pekerjaan “e2e proyek” ditambahkan');
    await expect(modal.locator('.job-row')).toHaveCount(7);
    await expect(modal.locator('.job-row', { hasText: 'e2e proyek' })).toContainText('Belum dipakai');
    await expect(modal.locator('.jobs-summary')).toHaveText('7 pekerjaan · 6 dipakai');
    await expect(addInput).toHaveValue('');

    // Duplikat (tanpa peduli huruf besar/kecil) ditolak inline.
    await addInput.fill('E2E PROYEK');
    await addButton.click();
    await expect(modal.getByRole('alert')).toContainText('Pekerjaan “e2e proyek” sudah ada.');
    await addInput.fill('');

    // --- Ganti nama inline ---
    const row = modal.locator('.job-row', { hasText: 'e2e proyek' });
    await row.getByRole('button', { name: 'Ganti nama e2e proyek' }).click();
    const renameInput = modal.getByLabel('Nama baru untuk e2e proyek');
    await expect(renameInput).toHaveValue('e2e proyek');
    await expect(renameInput).toBeFocused();
    // Escape only cancels the rename; the dialog stays open.
    await page.keyboard.press('Escape');
    await expect(renameInput).toHaveCount(0);
    await expect(modal).toBeVisible();

    await row.getByRole('button', { name: 'Ganti nama e2e proyek' }).click();
    const renameInput2 = modal.getByLabel('Nama baru untuk e2e proyek');
    await renameInput2.fill('E2E Proyek Q1');
    await renameInput2.press('Enter');
    await expect(page.locator('.toast-text')).toHaveText('Pekerjaan “e2e proyek” diganti nama menjadi “E2E Proyek Q1”');
    await expect(modal.locator('.job-row', { hasText: 'E2E Proyek Q1' })).toContainText('Belum dipakai');

    // Tutup dialog: dropdown filter dan saran isian formulir memuat nama baru, nama lama hilang.
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    const jobFilter = page.getByRole('combobox', { name: 'Filter pekerjaan', exact: true });
    await jobFilter.click();
    const jobFilterList = page.getByRole('listbox', { name: 'Filter pekerjaan', exact: true });
    await expect(jobFilterList).toBeVisible();
    // 6 pekerjaan awal + 1 pekerjaan baru + opsi "Semua pekerjaan".
    await expect(jobFilterList.getByRole('option')).toHaveCount(8);
    await expect(jobFilterList.getByRole('option', { name: 'E2E Proyek Q1', exact: true })).toHaveCount(1);
    await expect(jobFilterList.getByRole('option', { name: 'e2e proyek', exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(jobFilterList).toHaveCount(0);

    await page.getByRole('button', { name: 'Tambah spreadsheet' }).click();
    const addDialog = page.getByRole('dialog', { name: 'Tambah Spreadsheet' });
    await expect(addDialog).toBeVisible();
    await addDialog.getByRole('button', { name: 'Tampilkan saran pekerjaan' }).click();
    const suggest = page.locator('#sf-jobs-list');
    await expect(suggest).toBeVisible();
    await expect(suggest.getByRole('option')).toHaveCount(7);
    await expect(suggest.getByRole('option', { name: 'E2E Proyek Q1', exact: true })).toHaveCount(1);
    // Esc pertama menutup daftar saran; Esc kedua menutup formulir.
    await page.keyboard.press('Escape');
    await expect(suggest).toHaveCount(0);
    await expect(addDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(addDialog).toHaveCount(0);

    await page.getByRole('button', { name: 'Kelola daftar pekerjaan' }).click();
    await expect(modal).toBeVisible();

    // --- Hapus pekerjaan yang belum dipakai: konfirmasi di dalam UI ---
    const rowQ1 = modal.locator('.job-row', { hasText: 'E2E Proyek Q1' });
    await rowQ1.getByRole('button', { name: 'Hapus E2E Proyek Q1' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Hapus pekerjaan ini?' });
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText('tidak dipakai spreadsheet mana pun');
    await expect(confirm.getByLabel('Pindahkan ke')).toHaveCount(0);
    // The jobs dialog stays mounted underneath but is hidden from assistive tech.
    await expect(page.locator('.jobs-modal')).toHaveAttribute('aria-hidden', 'true');
    await expect(confirm.getByRole('button', { name: 'Batal' })).toBeFocused();

    // Batal mempertahankan pekerjaan dan mengembalikan fokus ke dialog.
    await confirm.getByRole('button', { name: 'Batal' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(modal).toBeVisible();
    await expect(rowQ1).toBeVisible();
    await expect(page.locator('.jobs-modal')).not.toHaveAttribute('aria-hidden', 'true');

    await rowQ1.getByRole('button', { name: 'Hapus E2E Proyek Q1' }).click();
    const confirm2 = page.getByRole('alertdialog', { name: 'Hapus pekerjaan ini?' });
    await confirm2.getByRole('button', { name: 'Hapus pekerjaan', exact: true }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.locator('.toast-text')).toHaveText('Pekerjaan “E2E Proyek Q1” dihapus');
    await expect(modal.locator('.job-row')).toHaveCount(6);
    await expect(modal.locator('.job-row', { hasText: 'E2E Proyek Q1' })).toHaveCount(0);

    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Kelola daftar pekerjaan' })).toBeFocused();

    // Nama yang dihapus juga hilang dari dropdown filter (6 pekerjaan + "Semua pekerjaan").
    await jobFilter.click();
    await expect(jobFilterList.getByRole('option')).toHaveCount(7);
    await expect(jobFilterList.getByRole('option', { name: 'E2E Proyek Q1', exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');

    const res = await request.get('/api/jobs', { headers: apiHeaders });
    const { jobs } = (await res.json()) as { jobs: Array<{ name: string }> };
    expect(jobs.map((j) => j.name)).toEqual([
      'Administrasi HR', 'Anggaran 2027', 'Laporan Penjualan Q4',
      'Manajemen Stok', 'Produksi & HPP', 'Reimbursement',
    ]);
  });

  test('kelola pekerjaan: hapus pekerjaan terpakai memindahkan spreadsheet lebih dulu', async ({ page, request }) => {
    const created = await request.post('/api/spreadsheets', {
      headers: apiHeaders,
      data: {
        name: 'E2E Pindah Job', job: 'E2E Proyek Pindah', sourceType: 'link',
        locationPath: 'https://example.com/e2e-pindah-job', tags: ['e2e'], notes: 'Uji pindah pekerjaan.',
      },
    });
    expect(created.status()).toBe(201);

    await gotoSeeded(page);
    await waitForReady(page, 12);
    await pickFilter(page, 'Filter pekerjaan', 'E2E Proyek Pindah');
    await expect(page.locator('.card')).toHaveCount(1);

    await page.getByRole('button', { name: 'Kelola daftar pekerjaan' }).click();
    const modal = page.getByRole('dialog', { name: 'Kelola Pekerjaan' });
    const row = modal.locator('.job-row', { hasText: 'E2E Proyek Pindah' });
    await expect(row).toContainText('1 spreadsheet');

    await row.getByRole('button', { name: 'Hapus E2E Proyek Pindah' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Hapus pekerjaan ini?' });
    await expect(confirm).toContainText('masih dipakai 1 spreadsheet');
    await expect(confirm).toContainText('Spreadsheet tidak dihapus — hanya pekerjaannya yang dipindahkan.');
    const target = confirm.getByLabel('Pindahkan ke');
    await expect(target).toHaveValue('Administrasi HR');
    await expect(target.locator('option', { hasText: 'E2E Proyek Pindah' })).toHaveCount(0);

    // Batal tidak memindahkan apa pun.
    await confirm.getByRole('button', { name: 'Batal' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(row).toContainText('1 spreadsheet');

    await row.getByRole('button', { name: 'Hapus E2E Proyek Pindah' }).click();
    const confirm2 = page.getByRole('alertdialog', { name: 'Hapus pekerjaan ini?' });
    await confirm2.getByLabel('Pindahkan ke').selectOption('Anggaran 2027');
    await confirm2.getByRole('button', { name: 'Pindahkan & hapus' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.locator('.toast-text')).toHaveText(
      'Pekerjaan “E2E Proyek Pindah” dihapus · 1 spreadsheet dipindahkan ke “Anggaran 2027”',
    );
    await expect(modal.locator('.job-row', { hasText: 'E2E Proyek Pindah' })).toHaveCount(0);
    await expect(modal.locator('.job-row', { hasText: 'Anggaran 2027' })).toContainText('3 spreadsheet');

    // Filter yang menunjuk pekerjaan terhapus dibersihkan dan spreadsheet yang dipindah tetap tampil.
    await expect(page.getByRole('combobox', { name: 'Filter pekerjaan', exact: true })).toContainText('Semua pekerjaan');
    await expect(page.locator('.card')).toHaveCount(12);
    await expect(page.locator('.card', { hasText: 'E2E Pindah Job' }).locator('.card-job')).toHaveText('Anggaran 2027');
    await expect(page.locator('.filter-count')).toHaveText('0');

    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);

    const items = await listItems(request);
    expect(items.find((it) => it.name === 'E2E Pindah Job')?.job).toBe('Anggaran 2027');
    const jobsRes = await request.get('/api/jobs', { headers: apiHeaders });
    const { jobs } = (await jobsRes.json()) as { jobs: Array<{ name: string; count: number }> };
    expect(jobs.some((j) => j.name === 'E2E Proyek Pindah')).toBe(false);
    expect(jobs.find((j) => j.name === 'Anggaran 2027')?.count).toBe(3);
  });

  test('pintasan keyboard: panah, Ctrl+F, N, Esc, Enter', async ({ page }) => {
    await gotoSeeded(page);
    await waitForReady(page);
    const selectedName = () => page.locator('.card.is-selected .card-name');

    await page.keyboard.press('ArrowRight');
    await expect(selectedName()).toHaveText('Anggaran Operasional 2027');
    await page.keyboard.press('ArrowDown');
    await expect(selectedName()).toHaveText('Checklist Onboarding');
    await page.keyboard.press('ArrowUp');
    await expect(selectedName()).toHaveText('Anggaran Operasional 2027');
    await page.keyboard.press('ArrowLeft');
    await expect(selectedName()).toHaveText('Rekap Penjualan Q4');
    await page.keyboard.press('End');
    await expect(selectedName()).toHaveText('Stok Gudang 2025');
    await page.keyboard.press('Home');
    await expect(selectedName()).toHaveText('Rekap Penjualan Q4');

    // Enter on the selected entry opens the detail/todolist popup (never launches anything).
    await page.keyboard.press('End');
    await expect(selectedName()).toHaveText('Stok Gudang 2025');
    await page.keyboard.press('Enter');
    const detail = page.getByRole('dialog', { name: 'Stok Gudang 2025' });
    await expect(detail).toBeVisible();
    await expect(detail.getByLabel('Tambah todo')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Ctrl+F focuses the search; Escape inside the field clears the query only.
    await page.keyboard.press('Control+f');
    const search = page.getByRole('textbox', { name: 'Cari spreadsheet' });
    await expect(search).toBeFocused();
    await page.keyboard.type('stok');
    await expect(page.locator('.card')).toHaveCount(2);
    await page.keyboard.press('Escape');
    await expect(search).toHaveValue('');
    await expect(page.locator('.card')).toHaveCount(11);

    // "/" focuses the search too, then blur before testing single-letter shortcuts.
    await search.blur();
    await page.keyboard.press('/');
    await expect(search).toBeFocused();
    await search.blur();

    await page.keyboard.press('n');
    await expect(page.getByRole('dialog', { name: 'Tambah Spreadsheet' })).toBeVisible();
     await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('workspace tanpa akun: kunjungan pertama membuat workspace, link ?w= dipakai, reset lewat alertdialog', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    // --- Kunjungan pertama: belum ada id tersimpan → POST /api/workspace/init, id disimpan di localStorage.
    const initCalls: string[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/api/workspace/init')) initCalls.push(r.url()); });
    await page.goto('/');
    await expect(page.locator('.ws-screen')).toHaveCount(0);
    // Workspace baru masih kosong → empty state, tanpa error.
    await expect(page.locator('.empty-title')).toHaveText('Belum ada spreadsheet tercatat');
    await expect(page.locator('.card')).toHaveCount(0);
    expect(initCalls).toHaveLength(1);
    const stored = await page.evaluate(() => JSON.parse(window.localStorage.getItem('sheetfinder.workspace.v1') || 'null'));
    expect(stored?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    const freshId = stored.id as string;
    expect(freshId).not.toBe(E2E_WORKSPACE_ID);
    // Semua permintaan data memakai header X-Workspace-Id berisi id baru itu.
    const listHeaders = await page.evaluate(async (id) => {
      const res = await fetch('/api/spreadsheets', { headers: { 'X-Workspace-Id': id } });
      return { status: res.status, body: await res.json() };
    }, freshId);
    expect(listHeaders.status).toBe(200);
    expect(listHeaders.body.items).toHaveLength(0);

    // --- Salin Link Workspace: clipboard berisi origin + ?w=<id>, toast tampil.
    await page.getByRole('button', { name: 'Salin Link Workspace' }).click();
    await expect(page.locator('.toast-text')).toHaveText('Link workspace disalin — buka di perangkat lain untuk melihat data yang sama.');
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip).toBe(`${new URL(page.url()).origin}/?w=${freshId}`);

    // --- Reload memakai id yang sama (tidak init ulang).
    await page.reload();
    await expect(page.locator('.empty-title')).toHaveText('Belum ada spreadsheet tercatat');
    expect(initCalls).toHaveLength(1);

    // --- Buka link workspace berskema: ?w=<E2E_WORKSPACE_ID> → workspace berganti, param dibersihkan, toast tampil.
    await page.goto(`/?w=${E2E_WORKSPACE_ID}`);
    await expect(page.locator('.toast-text')).toHaveText('Workspace dari link diterapkan');
    await expect(page.locator('.card')).toHaveCount(11);
    await expect(page.locator('.card.is-selected .card-name')).toHaveText('Rekap Penjualan Q4');
    expect(new URL(page.url()).search).toBe('');
    const storedAfterLink = await page.evaluate(() => JSON.parse(window.localStorage.getItem('sheetfinder.workspace.v1') || 'null'));
    expect(storedAfterLink?.id).toBe(E2E_WORKSPACE_ID);
    await page.getByRole('button', { name: 'Salin Link Workspace' }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(`${new URL(page.url()).origin}/?w=${E2E_WORKSPACE_ID}`);

    // --- Reset Workspace: konfirmasi 2 langkah di dalam UI (role=alertdialog), bukan confirm() bawaan browser.
    let nativeDialogs = 0;
    page.on('dialog', async (d) => { nativeDialogs += 1; await d.dismiss(); });
    await page.getByRole('button', { name: 'Reset workspace' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Reset workspace ini?' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Langkah 1 dari 2');
    await expect(dialog).toContainText(E2E_WORKSPACE_ID);
    await expect(dialog).toContainText('Data lama tidak dihapus dari database');
    const confirmInput = dialog.getByLabel('Ketik RESET WORKSPACE untuk konfirmasi');
    const nextBtn = dialog.getByRole('button', { name: 'Lanjutkan' });
    await expect(confirmInput).toBeFocused();
    await expect(nextBtn).toBeDisabled();
    await confirmInput.fill('reset workspace');
    await expect(nextBtn).toBeDisabled();
    await confirmInput.fill('RESET WORKSPACE');
    await expect(nextBtn).toBeEnabled();

    // Batal di langkah 1: workspace tetap sama.
    await dialog.getByRole('button', { name: 'Batal' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.card')).toHaveCount(11);
    expect((await page.evaluate(() => JSON.parse(window.localStorage.getItem('sheetfinder.workspace.v1') || 'null')))?.id).toBe(E2E_WORKSPACE_ID);

    // Langkah 1 (ketik frasa konfirmasi) -> langkah 2: konfirmasi akhir memakai Kokonut Hold Button.
    await page.getByRole('button', { name: 'Reset workspace' }).click();
    const dialog2 = page.getByRole('alertdialog', { name: 'Reset workspace ini?' });
    await dialog2.getByLabel('Ketik RESET WORKSPACE untuk konfirmasi').fill('RESET WORKSPACE');
    await dialog2.getByRole('button', { name: 'Lanjutkan' }).click();
    const holdDialog = page.getByRole('alertdialog', { name: 'Konfirmasi reset workspace' });
    await expect(holdDialog).toBeVisible();
    await expect(holdDialog).toContainText('Langkah 2 dari 2');
    const holdBtn = holdDialog.getByRole('button', { name: 'Tahan untuk reset workspace' });
    await expect(holdBtn).toBeVisible();

    // Tap singkat tidak mereset apa pun.
    await holdBtn.hover();
    await page.mouse.down();
    await page.waitForTimeout(220);
    await page.mouse.up();
    await expect(holdDialog).toBeVisible();
    await expect(page.locator('.card')).toHaveCount(11);
    expect((await page.evaluate(() => JSON.parse(window.localStorage.getItem('sheetfinder.workspace.v1') || 'null')))?.id).toBe(E2E_WORKSPACE_ID);
    await page.waitForTimeout(350);

    // Tahan penuh 1,2 detik -> workspace baru dibuat, browser pindah ke workspace kosong.
    await holdBtn.hover();
    await page.mouse.down();
    await page.waitForTimeout(1450);
    await page.mouse.up();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.locator('.toast-text')).toHaveText('Workspace baru dibuat');
    await expect(page.locator('.empty-title')).toHaveText('Belum ada spreadsheet tercatat');
    await expect(page.locator('.card')).toHaveCount(0);
    expect(initCalls).toHaveLength(2);
    const afterReset = await page.evaluate(() => JSON.parse(window.localStorage.getItem('sheetfinder.workspace.v1') || 'null'));
    expect(afterReset?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(afterReset.id).not.toBe(E2E_WORKSPACE_ID);
    expect(afterReset.id).not.toBe(freshId);
    expect(nativeDialogs).toBe(0);

    // Data workspace lama tidak ikut terhapus dan masih bisa dibuka lewat link lama.
    const oldRes = await page.request.get('/api/spreadsheets', { headers: apiHeaders });
    expect(oldRes.ok()).toBeTruthy();
    expect(((await oldRes.json()).items as ApiItem[])).toHaveLength(11);
  });

  test('validasi link Google Drive dan OneDrive di formulir', async ({ page }) => {
    await gotoSeeded(page);
    await waitForReady(page);
    await page.getByRole('button', { name: 'Tambah spreadsheet' }).click();
    const dialog = page.getByRole('dialog', { name: 'Tambah Spreadsheet' });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Nama spreadsheet').fill('E2E Link Validasi');
    await dialog.getByLabel('Pekerjaan / proyek').fill('Anggaran 2027');
    const url = dialog.getByLabel('Link spreadsheet');
    const err = dialog.locator('#sf-location-err');

    // Google Drive tanpa id file → pesan khusus Drive.
    await url.fill('https://docs.google.com/spreadsheets/');
    await dialog.getByRole('button', { name: 'Simpan Spreadsheet' }).click();
    await expect(err).toContainText('Link Google Drive tidak dikenali');
    await expect(err).toContainText('docs.google.com/spreadsheets/d/');

    // drive.google.com tanpa id juga ditolak dengan pesan Drive.
    await url.fill('https://drive.google.com/');
    await dialog.getByRole('button', { name: 'Simpan Spreadsheet' }).click();
    await expect(err).toContainText('Link Google Drive tidak dikenali');

    // OneDrive hanya host tanpa path → pesan khusus OneDrive.
    await url.fill('https://onedrive.live.com/');
    await dialog.getByRole('button', { name: 'Simpan Spreadsheet' }).click();
    await expect(err).toContainText('Link OneDrive tidak dikenali');

    // 1drv.ms tanpa path juga ditolak.
    await url.fill('https://1drv.ms/');
    await dialog.getByRole('button', { name: 'Simpan Spreadsheet' }).click();
    await expect(err).toContainText('Link OneDrive tidak dikenali');

    // URL Drive valid dengan id → lolos validasi klien dan tersimpan dengan driveFileId.
    await url.fill('https://docs.google.com/spreadsheets/d/1E2eDriveSheetId1234567890/edit');
    await expect(err).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Simpan Spreadsheet' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.toast-text')).toHaveText('“E2E Link Validasi” ditambahkan ke katalog');
    await expect(page.locator('.card')).toHaveCount(12);
    const saved = (await listItems(page.request)).find((it) => it.name === 'E2E Link Validasi');
    expect(saved).toMatchObject({ sourceType: 'link', driveFileId: '1E2eDriveSheetId1234567890', locationStatus: 'link' });
  });
});
