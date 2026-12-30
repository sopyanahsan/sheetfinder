// Opens a file with the Windows default application, or reveals it in Explorer.
// The target path is always passed through an environment variable and read by PowerShell as
// $env:SF_OPEN_TARGET, so characters like &, |, quotes or spaces in file names cannot be
// interpreted as commands (no string interpolation into a shell).
import { spawn } from 'node:child_process';

const PS_OPEN_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  'try { Start-Process -LiteralPath $env:SF_OPEN_TARGET }',
  'catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }',
].join('; ');

function defaultLaunch(filePath) {
  if (process.platform === 'win32') {
    return new Promise((resolve) => {
      let stderr = '';
      let settled = false;
      const done = (r) => { if (!settled) { settled = true; resolve(r); } };
      let child;
      try {
        child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS_OPEN_SCRIPT], {
          env: { ...process.env, SF_OPEN_TARGET: filePath },
          windowsHide: true,
          stdio: ['ignore', 'ignore', 'pipe'],
        });
      } catch (err) {
        done({ ok: false, code: 'OPEN_FAILED', message: err.message });
        return;
      }
      const guard = setTimeout(() => {
        try { child.kill(); } catch { /* ignore */ }
        done({ ok: false, code: 'OPEN_FAILED', message: 'Waktu tunggu membuka file habis.' });
      }, 20000);
      if (typeof guard.unref === 'function') guard.unref();
      child.stderr.on('data', (d) => { stderr += String(d); });
      child.on('error', (err) => { clearTimeout(guard); done({ ok: false, code: 'OPEN_FAILED', message: err.message }); });
      child.on('close', (code) => {
        clearTimeout(guard);
        if (code === 0) done({ ok: true });
        else done({ ok: false, code: 'OPEN_FAILED', message: stderr.trim() || 'Gagal membuka file dengan aplikasi default.' });
      });
    });
  }
  const opener = process.platform === 'darwin' ? 'open' : 'xdg-open';
  return new Promise((resolve) => {
    let settled = false;
    const done = (r) => { if (!settled) { settled = true; resolve(r); } };
    try {
      const child = spawn(opener, [filePath], { stdio: 'ignore', detached: true });
      child.on('error', (err) => done({ ok: false, code: 'OPEN_FAILED', message: err.message }));
      child.on('spawn', () => { child.unref(); done({ ok: true }); });
    } catch (err) {
      done({ ok: false, code: 'OPEN_FAILED', message: err.message });
    }
  });
}

function defaultReveal(filePath) {
  if (process.platform === 'win32') {
    return new Promise((resolve) => {
      try {
        // explorer.exe returns exit code 1 even on success, so only a spawn error counts as failure.
        const child = spawn('explorer.exe', ['/select,', filePath], { stdio: 'ignore' });
        child.on('error', (err) => resolve({ ok: false, code: 'REVEAL_FAILED', message: err.message }));
        child.on('spawn', () => { child.unref(); resolve({ ok: true }); });
      } catch (err) {
        resolve({ ok: false, code: 'REVEAL_FAILED', message: err.message });
      }
    });
  }
  const target = process.platform === 'darwin' ? 'open' : 'xdg-open';
  const arg = process.platform === 'darwin' ? '-R' : filePath;
  const args = process.platform === 'darwin' ? [arg, filePath] : [arg];
  return new Promise((resolve) => {
    try {
      const child = spawn(target, args, { stdio: 'ignore', detached: true });
      child.on('error', (err) => resolve({ ok: false, code: 'REVEAL_FAILED', message: err.message }));
      child.on('spawn', () => { child.unref(); resolve({ ok: true }); });
    } catch (err) {
      resolve({ ok: false, code: 'REVEAL_FAILED', message: err.message });
    }
  });
}

export const defaultLauncher = {
  launchFile: defaultLaunch,
  revealInExplorer: defaultReveal,
};
