// Exports every frame of the open SheetFinder design document as a 2x PNG preview
// into design/previews/ and copies the saved .figcraft file into design/.
import fs from 'node:fs';
import path from 'node:path';
import { connectFigcraft } from '../figcraft-mcp.mjs';

const OUT = path.resolve('design/previews');
fs.mkdirSync(OUT, { recursive: true });
const SAVED = 'C:\\Users\\lenovo\\Documents\\ArtCraft\\Agents\\FigCraft\\SheetFinder.figcraft';

const fc = await connectFigcraft();
try {
  const doc = await fc.call('inspect_document', { outline: true });
  const frames = doc.pages?.[0]?.children || [];
  for (const f of frames) {
    const slug = f.name
      .toLowerCase()
      .replace(/·/g, '-')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const shot = await fc.call('screenshot', { ids: [f.id], scale: 2, maxSize: 2800 });
    const img = shot.images?.[0];
    if (!img) { console.log('no image for', f.name); continue; }
    const file = path.join(OUT, `${slug}.png`);
    fs.writeFileSync(file, Buffer.from(img.data, 'base64'));
    console.log(`${f.name} -> ${path.basename(file)} (${shot.data.width}x${shot.data.height}, ${Math.round(fs.statSync(file).size / 1024)} KB)`);
  }
  if (fs.existsSync(SAVED)) {
    fs.mkdirSync('design', { recursive: true });
    fs.copyFileSync(SAVED, path.resolve('design/SheetFinder.figcraft'));
    console.log('Copied .figcraft ->', path.resolve('design/SheetFinder.figcraft'));
  } else {
    console.log('Saved figcraft file not found at', SAVED);
  }
} finally {
  await fc.close();
}
