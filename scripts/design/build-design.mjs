// Builds the SheetFinder screens inside the running FigCraft window.
// Usage: node scripts/design/build-design.mjs [screen ...] [--save]
//   screen keys: all list local link frequent attention empty modal styleguide drawer
//   (old keys from layout v1 that no longer exist are removed from the document automatically)
import fs from 'node:fs';
import path from 'node:path';
import { connectFigcraft } from '../figcraft-mcp.mjs';
import {
  buildAllGridScreen, buildAllListScreen, buildLocalScreen, buildLinkScreen, buildFrequentScreen,
  buildAttentionScreen, buildEmptyScreen, buildModalScreen, buildDrawerScreen,
} from './screens.mjs';
import { buildStyleGuideScreen } from './styleguide.mjs';
import { buildCalendarWidgetScreen } from './calendar-widget.mjs';

const OUT = path.resolve('scripts/out');
fs.mkdirSync(OUT, { recursive: true });

const DESIGN_PATH = 'C:\\Users\\lenovo\\Documents\\ArtCraft\\Agents\\FigCraft\\SheetFinder.figcraft';

// Frame names that belonged to the previous (v1 list+detail) layout and must not linger.
const LEGACY_NAMES = new Set([
  '01 · Semua — Desktop', '02 · Lokal — Desktop', '03 · Link — Desktop', '04 · Sering Dibuka — Desktop',
  '05 · Perlu Dicek — Desktop', '06 · Pencarian Kosong — Desktop', '07 · Modal Tambah Spreadsheet',
  '08 · Design System', '09 · Drawer Aktivitas & Toast',
]);

const SCREENS = [
  { key: 'all', x: 0, build: buildAllGridScreen },
  { key: 'list', x: 1440, build: buildAllListScreen },
  { key: 'local', x: 2880, build: buildLocalScreen },
  { key: 'link', x: 4320, build: buildLinkScreen },
  { key: 'frequent', x: 5760, build: buildFrequentScreen },
  { key: 'attention', x: 7200, build: buildAttentionScreen },
  { key: 'empty', x: 8640, build: buildEmptyScreen },
  { key: 'modal', x: 10080, build: buildModalScreen },
  { key: 'styleguide', x: 11520, build: buildStyleGuideScreen },
  { key: 'drawer', x: 12960, build: buildDrawerScreen },
  { key: 'calendar', x: 14400, build: buildCalendarWidgetScreen },
];

const args = process.argv.slice(2);
const save = args.includes('--save');
const only = args.filter((a) => !a.startsWith('--'));

const fc = await connectFigcraft();
try {
  // Rebuild only the screens being built: remove layers with the same frame name.
  const doc = await fc.call('inspect_document', { outline: true });
  const targets = SCREENS.filter((s) => !only.length || only.includes(s.key));
  const wanted = new Set(targets.map((s) => s.build().name));
  const existing = doc.pages?.[0]?.children || [];
  const currentNames = new Set(SCREENS.map((s) => s.build().name));
  const stale = existing
    .filter((c) => wanted.has(c.name) || (!currentNames.has(c.name) && LEGACY_NAMES.has(c.name)))
    .map((c) => c.id);
  if (stale.length) {
    const del = await fc.call('run_command', { command: 'edit.delete', params: { ids: stale } });
    console.log('Deleted old layers:', stale.join(','), '->', JSON.stringify(del).slice(0, 120));
  }

  for (const s of targets) {
    const tree = s.build();
    tree.x = s.x;
    tree.y = 0;
    const t0 = Date.now();
    let res;
    try {
      res = await fc.call('create_node', tree);
    } catch (e) {
      console.error(`FAILED ${s.key}:`, e.message.slice(0, 4000));
      continue;
    }
    const id = res.id;
    console.log(`Created ${s.key}: frame id=${id} in ${Date.now() - t0}ms${res.warnings ? '; warnings=' + JSON.stringify(res.warnings).slice(0, 400) : ''}`);
    try {
      const shot = await fc.call('screenshot', { ids: [id], scale: 1, maxSize: 1400 });
      const img = shot.images?.[0];
      if (img) {
        fs.writeFileSync(path.join(OUT, `screen-${s.key}.png`), Buffer.from(img.data, 'base64'));
        console.log(`  screenshot ${s.key}: ${shot.data.width}x${shot.data.height}`);
      } else {
        console.log('  no image returned:', JSON.stringify(shot).slice(0, 300));
      }
    } catch (e) {
      console.error(`  screenshot failed:`, e.message.slice(0, 500));
    }
  }

  const after = await fc.call('inspect_document', { outline: true });
  console.log('DOC AFTER:', JSON.stringify({
    name: after.name, dirty: after.dirty,
    children: (after.pages?.[0]?.children || []).map((c) => ({ id: c.id, name: c.name })),
  }));

  if (save) {
    const saved = await fc.call('save_file', { path: DESIGN_PATH });
    console.log('SAVED:', JSON.stringify(saved).slice(0, 500));
  }
} finally {
  await fc.close();
}
