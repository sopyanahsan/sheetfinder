import { connectFigcraft } from './figcraft-mcp.mjs';

const fc = await connectFigcraft();
try {
  console.log('SERVER:', JSON.stringify(fc.init.serverInfo || fc.init, null, 2).slice(0, 800));
  console.log('INSTRUCTIONS:', String(fc.init.instructions || '').slice(0, 1500));
  console.log('\nTOOLS (' + fc.tools.size + '):');
  for (const [name, tool] of fc.tools) {
    console.log('- ' + name + ': ' + (tool.description || '').split('\n')[0].slice(0, 150));
  }
  const folders = await fc.call('agent_folders', {});
  console.log('\nAGENT FOLDERS:', JSON.stringify(folders));
  const list = await fc.call('list_documents', {}).catch((e) => ({ error: e.message }));
  console.log('\nDOCUMENTS:', JSON.stringify(list).slice(0, 1500));
} catch (e) {
  console.error('ERROR:', e.message);
  process.exitCode = 1;
} finally {
  await fc.close();
}
