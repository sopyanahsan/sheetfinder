import { connectFigcraft } from './figcraft-mcp.mjs';

const fc = await connectFigcraft();
try {
  const cn = fc.tools.get('create_node');
  console.log('CREATE_NODE PROPS:', Object.keys(cn.inputSchema.properties.properties.properties).join(', '));
  console.log('CREATE_NODE TOP:', Object.keys(cn.inputSchema.properties).join(', '));
  const p = cn.inputSchema.properties.properties.properties;
  for (const k of ['type', 'fills', 'effects', 'textAutoResize', 'layout', 'sizingH', 'sizingV', 'items', 'vectorPaths', 'arc', 'dashPattern', 'strokes', 'cornerRadius', 'fontFamily', 'fontSize', 'lineHeight', 'letterSpacing', 'textFills', 'textAlign', 'textAlignVertical', 'clipsContent', 'clip', 'constraints', 'primaryAxisSizingMode']) {
    if (p[k]) console.log('  ' + k + ':', JSON.stringify(p[k]).slice(0, 420));
  }
  const sp = fc.tools.get('set_properties').inputSchema.properties.properties.properties;
  console.log('SET_PROPS:', Object.keys(sp).join(', '));
  for (const f of ['doc', 'file', 'edit', 'view', 'page', 'style', 'variable']) {
    const r = await fc.call('list_commands', { filter: f });
    const items = r.commands || r.items || r;
    const arr = Array.isArray(items) ? items : [];
    console.log('\n## ' + f + ' (' + arr.length + ')');
    for (const c of arr.slice(0, 40)) console.log('  ' + (c.id || c.command) + ' — ' + (c.label || '') + (c.params ? ' :: ' + String(c.params).slice(0, 200) : ''));
    if (!arr.length) console.log(JSON.stringify(r).slice(0, 500));
  }
} catch (e) {
  console.error('ERROR:', e.message);
  process.exitCode = 1;
} finally {
  await fc.close();
}
