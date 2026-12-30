import { connectFigcraft } from './figcraft-mcp.mjs';

const fc = await connectFigcraft();
try {
  for (const name of ['create_node', 'set_properties', 'inspect_document', 'get_node', 'run_command', 'batch', 'screenshot', 'export', 'save_file', 'select']) {
    const t = fc.tools.get(name);
    console.log('\n### ' + name + '\n' + (t.description || '').slice(0, 600));
    console.log('INPUT:', JSON.stringify(t.inputSchema).slice(0, 3500));
  }
  const doc = await fc.call('inspect_document', {});
  console.log('\nDOC:', JSON.stringify(doc).slice(0, 2500));
  const ui = await fc.call('inspect_ui', {}).catch((e) => ({ error: e.message }));
  console.log('\nUI:', JSON.stringify(ui).slice(0, 1200));
} catch (e) {
  console.error('ERROR:', e.message);
  process.exitCode = 1;
} finally {
  await fc.close();
}
