// Minimal MCP stdio client for driving the open FigCraft window from scripts.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const CLI = 'C:\\Program Files\\ArtCraft\\FigCraft\\figcraft-cli.exe';
const DEFAULT_ROOT = 'C:\\Users\\lenovo\\Documents';

export async function connectFigcraft({ roots = [DEFAULT_ROOT], timeoutMs = 120000 } = {}) {
  const args = ['mcp', '--when-closed', 'error', '--timeout', '300'];
  for (const root of roots) {
    args.push('--automation-read-root', root, '--automation-write-root', root);
  }

  const child = spawn(CLI, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  let stderr = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => { stderr += chunk; });

  const pending = new Map();
  let nextId = 1;
  const rl = createInterface({ input: child.stdout });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { return; }
    if (msg.id !== undefined && pending.has(msg.id)) {
      const { resolve, reject, timer } = pending.get(msg.id);
      clearTimeout(timer);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message || 'MCP error'} ${msg.error.data ? JSON.stringify(msg.error.data) : ''}`));
      else resolve(msg.result);
    }
  });
  child.on('exit', (code) => {
    for (const { reject, timer } of pending.values()) {
      clearTimeout(timer);
      reject(new Error(`figcraft mcp exited (${code}): ${stderr.slice(-2000)}`));
    }
    pending.clear();
  });

  function send(method, params) {
    const id = nextId++;
    const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`timeout waiting for ${method}; stderr: ${stderr.slice(-1000)}`));
      }, timeoutMs);
      pending.set(id, { resolve, reject, timer });
      child.stdin.write(payload + '\n');
    });
  }

  function notify(method, params) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
  }

  const init = await send('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'opencode-figcraft', version: '1.0.0' },
  });
  notify('notifications/initialized', {});

  const tools = new Map();
  let cursor;
  do {
    const page = await send('tools/list', cursor ? { cursor } : {});
    for (const tool of page.tools || []) tools.set(tool.name, tool);
    cursor = page.nextCursor;
  } while (cursor);

  async function call(name, args = {}) {
    const result = await send('tools/call', { name, arguments: args });
    const texts = (result.content || []).filter((c) => c.type === 'text').map((c) => c.text);
    const images = (result.content || []).filter((c) => c.type === 'image');
    if (result.isError) {
      const err = new Error(texts.join('\n') || `${name} failed`);
      err.toolResult = result;
      throw err;
    }
    let parsed = texts.join('\n');
    try { parsed = JSON.parse(parsed); } catch { /* keep text */ }
    return images.length ? { data: parsed, images } : parsed;
  }

  async function close() {
    try { child.stdin.end(); } catch {}
    await new Promise((resolve) => {
      const timer = setTimeout(() => { try { child.kill(); } catch {} resolve(); }, 1500);
      child.once('exit', () => { clearTimeout(timer); resolve(); });
    });
  }

  return { init, tools, call, close, stderr: () => stderr };
}
