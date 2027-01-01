import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  apiBase,
  apiUrl,
  createSpreadsheet,
  fetchSpreadsheets,
  initWorkspace,
  toSpreadsheetInput,
  updateSpreadsheet,
} from '../src/lib/api';
import {
  WORKSPACE_STORAGE_KEY,
  buildWorkspaceLink,
  clearWorkspaceFromUrl,
  getWorkspaceId,
  readStoredWorkspace,
  readWorkspaceFromUrl,
  resetWorkspace,
  setWorkspaceId,
} from '../src/lib/workspace';
import {
  DRIVE_URL_HINT,
  ONEDRIVE_URL_HINT,
  detectLinkKind,
  extractDriveFileId,
  isCloudLink,
  isOneDriveLink,
  isValidUuid,
  linkKindLabel,
  locationError,
  normalizeUuid,
  parseWorkspaceFromSearch,
  resolvePublicAppUrl,
} from '../src/lib/link';
import { normalizeBackupItem } from '../src/lib/download';
import { FIXTURE } from './fixtures';

const WS = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_WS = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

interface Call {
  url: string;
  init?: RequestInit;
}

function stubFetch(handler: (url: string, init?: RequestInit) => unknown) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const body = handler(url, init);
    if (body instanceof Response) return body;
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }));
  return calls;
}

const headersOf = (c: Call | undefined) => (c?.init?.headers as Record<string, string> | undefined) ?? {};

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('workspace storage', () => {
  it('stores {id, createdAt} as JSON and returns the normalized id', () => {
    expect(getWorkspaceId()).toBeNull();
    expect(readStoredWorkspace()).toBeNull();
    const saved = setWorkspaceId(WS.toUpperCase(), '2026-12-29T10:00:00.000Z');
    expect(saved).toBe(WS);
    expect(JSON.parse(window.localStorage.getItem(WORKSPACE_STORAGE_KEY)!)).toEqual({ id: WS, createdAt: '2026-12-29T10:00:00.000Z' });
    // A returning visitor reads the id back out of the stored JSON (not the raw string).
    expect(getWorkspaceId()).toBe(WS);
    expect(readStoredWorkspace()).toEqual({ id: WS, createdAt: '2026-12-29T10:00:00.000Z' });
  });

  it('rejects invalid ids and corrupt JSON instead of trusting localStorage', () => {
    expect(setWorkspaceId('bukan-uuid')).toBeNull();
    expect(window.localStorage.getItem(WORKSPACE_STORAGE_KEY)).toBeNull();

    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, '{"id":"bukan-uuid"}');
    expect(getWorkspaceId()).toBeNull();
    expect(readStoredWorkspace()).toBeNull();

    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, '{rusak');
    expect(getWorkspaceId()).toBeNull();
    expect(readStoredWorkspace()).toBeNull();

    // A bare UUID written by an older build is not the current format.
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, WS);
    expect(getWorkspaceId()).toBeNull();
  });

  it('resetWorkspace forgets the id so the next bootstrap creates a new workspace', () => {
    setWorkspaceId(WS);
    resetWorkspace();
    expect(window.localStorage.getItem(WORKSPACE_STORAGE_KEY)).toBeNull();
    expect(getWorkspaceId()).toBeNull();
  });
});

describe('workspace links and URL parsing', () => {
  it('validates and normalizes UUIDs', () => {
    expect(isValidUuid(WS)).toBe(true);
    expect(isValidUuid(WS.toUpperCase())).toBe(true);
    expect(isValidUuid('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa')).toBe(false);
    expect(isValidUuid('aaaaaaaaaaaa4aaa8aaaaaaaaaaaaaaa')).toBe(false);
    expect(isValidUuid(null)).toBe(false);
    expect(isValidUuid(42)).toBe(false);
    expect(normalizeUuid(WS.toUpperCase())).toBe(WS);
    expect(normalizeUuid('nope')).toBeNull();
  });

  it('builds <app>/?w=<uuid> from an explicit base, VITE_APP_URL or the current origin', () => {
    expect(buildWorkspaceLink(WS, 'https://sheetfinder.example/')).toBe(`https://sheetfinder.example/?w=${WS}`);
    expect(buildWorkspaceLink(WS, 'https://sheetfinder.example')).toBe(`https://sheetfinder.example/?w=${WS}`);
    vi.stubEnv('VITE_APP_URL', 'https://env.example///');
    expect(resolvePublicAppUrl()).toBe('https://env.example');
    expect(buildWorkspaceLink(WS)).toBe(`https://env.example/?w=${WS}`);
    vi.stubEnv('VITE_APP_URL', '');
    expect(buildWorkspaceLink(WS)).toBe(`${window.location.origin}/?w=${WS}`);
  });

  it('parseWorkspaceFromSearch accepts ?w=, a full URL, and rejects missing/invalid values', () => {
    expect(parseWorkspaceFromSearch(`?w=${WS}`)).toBe(WS);
    expect(parseWorkspaceFromSearch(`?foo=1&w=${WS.toUpperCase()}&bar=2`)).toBe(WS);
    expect(parseWorkspaceFromSearch(`https://app.example/?w=${WS}`)).toBe(WS);
    expect(parseWorkspaceFromSearch(`?w=${OTHER_WS}`)).toBe(OTHER_WS);
    expect(parseWorkspaceFromSearch('?w=bukan-uuid')).toBeNull();
    expect(parseWorkspaceFromSearch('?w=')).toBeNull();
    expect(parseWorkspaceFromSearch('')).toBeNull();
    expect(parseWorkspaceFromSearch('https://app.example/')).toBeNull();
  });

  it('readWorkspaceFromUrl reads window.location.search and clearWorkspaceFromUrl removes only ?w=', () => {
    window.history.pushState(null, '', `/?w=${WS}&tab=grid`);
    expect(readWorkspaceFromUrl()).toBe(WS);
    clearWorkspaceFromUrl();
    expect(window.location.search).toBe('?tab=grid');
    expect(window.location.search).not.toContain('w=');

    window.history.pushState(null, '', '/?tab=grid');
    clearWorkspaceFromUrl();
    expect(window.location.search).toBe('?tab=grid');

    window.history.pushState(null, '', '/');
  });
});

describe('Google Drive / OneDrive link rules', () => {
  it('extractDriveFileId understands sheet/doc/slide/file/open/folder URLs', () => {
    const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345';
    expect(extractDriveFileId(`https://docs.google.com/spreadsheets/d/${id}/edit#gid=0`)).toBe(id);
    expect(extractDriveFileId(`https://docs.google.com/document/d/${id}/edit`)).toBe(id);
    expect(extractDriveFileId(`https://docs.google.com/presentation/d/${id}/edit`)).toBe(id);
    expect(extractDriveFileId(`https://docs.google.com/spreadsheets/d/${id}`)).toBe(id);
    expect(extractDriveFileId(`https://docs.google.com/drive/folders/${id}`)).toBe(id);
    expect(extractDriveFileId(`https://drive.google.com/file/d/${id}/view?usp=sharing`)).toBe(id);
    expect(extractDriveFileId(`https://drive.google.com/open?id=${id}`)).toBe(id);
    expect(extractDriveFileId(`https://drive.google.com/uc?id=${id}&export=download`)).toBe(id);
    expect(extractDriveFileId(`  https://docs.google.com/spreadsheets/d/${id}/edit  `)).toBe(id);
  });

  it('extractDriveFileId returns null for local paths, OneDrive, other sites and short ids', () => {
    expect(extractDriveFileId('C:\\Data\\Kerja\\rekap.xlsx')).toBeNull();
    expect(extractDriveFileId('\\\\server\\share\\file.xlsx')).toBeNull();
    expect(extractDriveFileId('https://onedrive.live.com/x/Produksi/file.xlsx')).toBeNull();
    expect(extractDriveFileId('https://example.com/files/budget.xlsx')).toBeNull();
    expect(extractDriveFileId('https://docs.google.com/spreadsheets/d/pendek/edit')).toBeNull();
    expect(extractDriveFileId('https://drive.google.com/drive/folders/')).toBeNull();
    expect(extractDriveFileId('javascript:alert(1)')).toBeNull();
    expect(extractDriveFileId('bukan url')).toBeNull();
    expect(extractDriveFileId(null)).toBeNull();
    expect(extractDriveFileId(undefined)).toBeNull();
    expect(extractDriveFileId(123)).toBeNull();
  });

  it('locationError rejects malformed Google Drive URLs with the Drive hint', () => {
    const bad = [
      'https://docs.google.com/spreadsheets/',
      'https://docs.google.com/spreadsheets/abc/edit',
      'https://docs.google.com/document/',
      'https://docs.google.com/spreadsheets/d/pendek/edit',
      'https://sheets.google.com/',
      'https://drive.google.com/',
      'https://drive.google.com/drive/folders/',
      'https://drive.google.com/open?id=pendek',
    ];
    for (const url of bad) expect(locationError('link', url)).toBe(DRIVE_URL_HINT);

    // Recognised share URLs pass.
    expect(locationError('link', 'https://docs.google.com/spreadsheets/d/TestSheet1234567890/edit')).toBeNull();
    expect(locationError('link', 'https://docs.google.com/forms/d/e/1FAIpQLSf-FormId1234567890/viewform')).toBeNull();
    expect(locationError('link', 'https://drive.google.com/open?id=1OpenIdValue1234567890')).toBeNull();
    expect(locationError('link', 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz012345')).toBeNull();
  });

  it('locationError rejects bare OneDrive/SharePoint hosts with the OneDrive hint', () => {
    const bad = [
      'https://1drv.ms/',
      'https://onedrive.live.com/',
      'https://onedrive.live.com',
      'https://onedrive.com/',
      'https://contoso.sharepoint.com/',
      'https://contoso.sharepoint.com',
    ];
    for (const url of bad) expect(locationError('link', url)).toBe(ONEDRIVE_URL_HINT);

    expect(locationError('link', 'https://1drv.ms/x/s!AbCdEfGh')).toBeNull();
    expect(locationError('link', 'https://onedrive.live.com/x/Produksi/produksi-bulanan.xlsx')).toBeNull();
    expect(locationError('link', 'https://contoso.sharepoint.com/sites/finance/file.xlsx')).toBeNull();
    expect(isOneDriveLink('https://contoso.sharepoint.com/sites/finance')).toBe(true);
    expect(isOneDriveLink('https://docs.google.com/spreadsheets/d/TestSheet1234567890/edit')).toBe(false);
    // Other http(s) links are not restricted.
    expect(locationError('link', 'https://example.com/files/budget.xlsx')).toBeNull();
  });

  it('locationError still validates generic URLs and local paths', () => {
    expect(locationError('link', 'ftp://example.com/a.xlsx')).toBe('URL harus diawali http:// atau https:// dan valid.');
    expect(locationError('link', 'javascript:alert(1)')).toBe('URL harus diawali http:// atau https:// dan valid.');
    expect(locationError('local', 'C:\\Data\\Kerja\\rekap.xlsx')).toBeNull();
    expect(locationError('local', '\\server\\share\\file.xlsx')).toBe('Path lokal harus absolut, contoh C:\\Folder\\file.xlsx atau \\\\server\\share\\file.xlsx.');
    expect(locationError('local', 'relatif.xlsx')).toContain('Path lokal harus absolut');
  });

  it('detectLinkKind auto-detects the cloud service behind a URL', () => {
    const cases: Array<[string, string, string]> = [
      ['https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit', 'gs', 'Google Sheets'],
      ['https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit', 'gdoc', 'Google Docs'],
      ['https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit', 'gslides', 'Google Slides'],
      ['https://docs.google.com/forms/d/e/1FAIpQLSf-FormId1234567890/viewform', 'gforms', 'Google Forms'],
      ['https://forms.gle/AbCdEf123456', 'gforms', 'Google Forms'],
      ['https://www.cognitoforms.com/MyOrg/MyForm', 'cognitoforms', 'Cognito Forms'],
      ['https://forms.office.com/Pages/ResponsePage.aspx?id=abc', 'msforms', 'Microsoft Forms'],
      ['https://form.jotform.com/240000000000000', 'jotform', 'Jotform'],
      ['https://myform.typeform.com/to/abc123', 'typeform', 'Typeform'],
      ['https://airtable.com/appAbc/shrXyz', 'airtable', 'Airtable'],
      ['https://www.notion.so/My-Page-1234', 'notion', 'Notion'],
      ['https://miro.com/app/board/uXjV-abc/', 'miro', 'Miro'],
      ['https://www.canva.com/design/DAF123/view', 'canva', 'Canva'],
      ['https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view', 'gdrive', 'Google Drive'],
      ['https://docs.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz012345', 'gdrive', 'Google Drive'],
      ['https://onedrive.live.com/x/Produksi/produksi-bulanan.xlsx', 'onedrive', 'OneDrive'],
      ['https://1drv.ms/x/s!AbCdEfGh', 'onedrive', 'OneDrive'],
      ['https://contoso.sharepoint.com/sites/hr/absensi.xlsx', 'sharepoint', 'SharePoint'],
      ['https://www.dropbox.com/s/abcdefgh/stok.xlsx', 'dropbox', 'Dropbox'],
      ['https://example.com/files/budget.xlsx', 'link', 'Link'],
    ];
    for (const [url, kind, label] of cases) {
      expect(detectLinkKind(url)).toBe(kind);
      expect(linkKindLabel(detectLinkKind(url))).toBe(label);
    }
    expect(detectLinkKind('C:\\Data\\rekap.xlsx')).toBe('link');
    expect(detectLinkKind('bukan url')).toBe('link');
    expect(detectLinkKind(null)).toBe('link');

    // Cloud tab = storage links only (Drive files/folders, OneDrive, SharePoint, Dropbox).
    expect(isCloudLink('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view')).toBe(true);
    expect(isCloudLink('https://docs.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz012345')).toBe(true);
    expect(isCloudLink('https://onedrive.live.com/x/Produksi/produksi-bulanan.xlsx')).toBe(true);
    expect(isCloudLink('https://contoso.sharepoint.com/sites/hr/absensi.xlsx')).toBe(true);
    expect(isCloudLink('https://www.dropbox.com/s/abcdefgh/stok.xlsx')).toBe(true);
    // Spreadsheets, Docs/Slides/Forms, form builders and other links are NOT cloud storage links.
    expect(isCloudLink('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit')).toBe(false);
    expect(isCloudLink('https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit')).toBe(false);
    expect(isCloudLink('https://docs.google.com/forms/d/e/1FAIpQLSf-FormId/viewform')).toBe(false);
    expect(isCloudLink('https://forms.gle/AbCdEf123456')).toBe(false);
    expect(isCloudLink('https://www.cognitoforms.com/MyOrg/MyForm')).toBe(false);
    expect(isCloudLink('https://form.jotform.com/240000000000000')).toBe(false);
    expect(isCloudLink('https://airtable.com/appAbc/shrXyz')).toBe(false);
    expect(isCloudLink('https://example.com/files/budget.xlsx')).toBe(false);
    expect(isCloudLink('C:\\Data\\rekap.xlsx')).toBe(false);
  });
});

describe('typed API client — workspace header and camelCase contract', () => {
  it('apiBase/apiUrl use /api by default and VITE_API_URL when set', () => {
    vi.stubEnv('VITE_API_URL', '');
    expect(apiBase()).toBe('/api');
    expect(apiUrl('/spreadsheets')).toBe('/api/spreadsheets');
    expect(apiUrl('spreadsheets')).toBe('/api/spreadsheets');

    vi.stubEnv('VITE_API_URL', 'https://api.example.com/');
    expect(apiBase()).toBe('https://api.example.com');
    expect(apiUrl('/spreadsheets/1')).toBe('https://api.example.com/spreadsheets/1');

    vi.stubEnv('VITE_API_URL', '  https://api.example.com/v1///  ');
    expect(apiUrl('verify')).toBe('https://api.example.com/v1/verify');
  });

  it('sends X-Workspace-Id from the stored workspace on every data call', async () => {
    setWorkspaceId(WS);
    const calls = stubFetch((url, init) => {
      if (url === '/api/spreadsheets' && init?.method === 'POST') return FIXTURE[0];
      if (url === '/api/spreadsheets/1' && init?.method === 'PATCH') return { ...FIXTURE[0], name: 'Baru' };
      if (url === '/api/spreadsheets/1' && init?.method === 'DELETE') return new Response(null, { status: 204 });
      return { items: FIXTURE, meta: { total: 11 } };
    });

    await fetchSpreadsheets();
    await createSpreadsheet({ name: 'A', job: 'B', location_type: 'link', location: 'https://example.com/a', tags: [], todos: [], priority: 'normal' });
    await updateSpreadsheet(1, {
      name: 'Baru', job: 'B', location_type: 'local', location: 'C:\\a.xlsx', tags: ['x'],
      todos: [{ id: 't1', text: 'Cek ulang', done: true }], priority: 'urgent', allow_duplicate: true, allow_missing: true,
    });

    expect(calls.map((c) => [c.init?.method ?? 'GET', c.url])).toEqual([
      ['GET', '/api/spreadsheets'],
      ['POST', '/api/spreadsheets'],
      ['PATCH', '/api/spreadsheets/1'],
    ]);
    for (const c of calls) expect(headersOf(c)['X-Workspace-Id']).toBe(WS);

    // GET carries no JSON Content-Type; POST/PATCH do.
    expect(headersOf(calls[0])['Content-Type']).toBeUndefined();
    expect(headersOf(calls[1])['Content-Type']).toBe('application/json');
    expect(headersOf(calls[2])['Content-Type']).toBe('application/json');

    // DraftInput (snake_case form) is mapped to camelCase, workspaceId/location/id are never sent.
    expect(JSON.parse(String(calls[2].init?.body))).toEqual({
      name: 'Baru',
      job: 'B',
      sourceType: 'local',
      locationPath: 'C:\\a.xlsx',
      tags: ['x'],
      todos: [{ id: 't1', text: 'Cek ulang', done: true }],
      priority: 'urgent',
      allowDuplicate: true,
      allowMissing: true,
    });
    expect(toSpreadsheetInput({ name: 'A', job: 'B', location_type: 'link', location: 'https://example.com', tags: [], todos: [], priority: 'normal' })).toEqual({
      name: 'A', job: 'B', sourceType: 'link', locationPath: 'https://example.com', tags: [], todos: [], priority: 'normal',
    });

    // DELETE returns undefined for 204 and still carries the workspace header.
    const { deleteSpreadsheet } = await import('../src/lib/api');
    await expect(deleteSpreadsheet(1)).resolves.toBeUndefined();
    expect(calls[3].init?.method).toBe('DELETE');
    expect(headersOf(calls[3])['X-Workspace-Id']).toBe(WS);
    expect(calls[3].init?.body).toBeUndefined();
  });

  it('initWorkspace POSTs /workspace/init without X-Workspace-Id or a body, and works without a stored id', async () => {
    expect(getWorkspaceId()).toBeNull();
    vi.stubEnv('VITE_API_URL', '');
    const calls = stubFetch(() => ({ workspaceId: WS, createdAt: '2026-12-29T10:00:00.000Z' }));
    const info = await initWorkspace();
    expect(info).toEqual({ workspaceId: WS, createdAt: '2026-12-29T10:00:00.000Z' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('/api/workspace/init');
    expect(calls[0].init?.method).toBe('POST');
    expect(calls[0].init?.body).toBeUndefined();
    expect(headersOf(calls[0])).toEqual({});
  });

  it('uses the explicit workspace id when given and NEVER sends workspace_id in the body/query', async () => {
    setWorkspaceId(WS);
    const calls = stubFetch(() => ({ items: [], meta: { total: 0 } }));
    await fetchSpreadsheets();
    expect(calls[0].url).toBe('/api/spreadsheets');
    expect(calls[0].init?.body).toBeUndefined();
    expect(JSON.stringify(calls)).not.toContain('workspace_id');

    // With VITE_API_URL the path is prefixed; the header still comes from localStorage.
    vi.stubEnv('VITE_API_URL', 'https://api.example.com');
    setWorkspaceId(OTHER_WS);
    await fetchSpreadsheets();
    expect(calls[1].url).toBe('https://api.example.com/spreadsheets');
    expect(headersOf(calls[1])['X-Workspace-Id']).toBe(OTHER_WS);
  });

  it('omits X-Workspace-Id when no workspace is stored and surfaces WORKSPACE_REQUIRED errors', async () => {
    vi.stubEnv('VITE_API_URL', '');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      error: { code: 'MISSING_WORKSPACE', message: 'Header X-Workspace-Id wajib diisi.', details: {} },
    }), { status: 400, headers: { 'Content-Type': 'application/json' } })));
    const err = await fetchSpreadsheets().catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ code: 'MISSING_WORKSPACE', status: 400, message: 'Header X-Workspace-Id wajib diisi.' });
    const init = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>)['X-Workspace-Id']).toBeUndefined();
  });
});

describe('backup normalization (normalizeBackupItem)', () => {
  it('maps old snake_case backups to camelCase and strips ids/workspace fields', () => {
    const out = normalizeBackupItem({
      id: 99, workspace_id: OTHER_WS, workspaceId: OTHER_WS,
      name: 'Lama', job: 'Anggaran 2027', location_type: 'link', location: 'https://example.com/lama',
      tags: ['a'], notes: 'n', open_count: 3, last_opened_at: '2026-12-29T10:00:00.000Z',
      created_at: '2026-12-28T10:00:00.000Z', updated_at: '2026-12-29T09:00:00.000Z',
    });
    expect(out).toEqual({
      name: 'Lama', job: 'Anggaran 2027', sourceType: 'link', locationPath: 'https://example.com/lama',
      tags: ['a'], todos: [{ id: 'legacy-1', text: 'n', done: false }], openCount: 3, lastOpenedAt: '2026-12-29T10:00:00.000Z',
      createdAt: '2026-12-28T10:00:00.000Z', updatedAt: '2026-12-29T09:00:00.000Z',
    });
    expect(out).not.toHaveProperty('notes');
  });

  it('keeps camelCase backups as-is, prefers camelCase keys and ignores non-objects', () => {
    const camel = {
      name: 'Baru', job: 'J', sourceType: 'local', locationPath: 'C:\\a.xlsx', tags: [],
      todos: [{ id: 't1', text: 'Satu', done: true }],
      openCount: 2, lastOpenedAt: null, allowDuplicate: true,
    };
    expect(normalizeBackupItem(camel)).toEqual(camel);
    expect(normalizeBackupItem({ sourceType: 'link', source_type: 'local', locationPath: 'https://a', location: 'https://b' }))
      .toEqual({ sourceType: 'link', locationPath: 'https://a' });
    // Legacy notes with multiple lines become one todo per line.
    const legacy = normalizeBackupItem({ name: 'L', job: 'J', sourceType: 'link', locationPath: 'https://a', notes: 'Baris satu\nBaris dua' }) as { todos: unknown; notes?: unknown };
    expect(legacy.todos).toEqual([
      { id: 'legacy-1', text: 'Baris satu', done: false },
      { id: 'legacy-2', text: 'Baris dua', done: false },
    ]);
    expect(legacy).not.toHaveProperty('notes');
    expect(normalizeBackupItem(null)).toBeNull();
    expect(normalizeBackupItem('x')).toBe('x');
    expect(normalizeBackupItem([1, 2])).toEqual([1, 2]);
  });
});
