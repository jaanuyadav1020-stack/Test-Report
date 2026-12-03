import { spawn, type ChildProcess } from 'node:child_process';

export const PORT = process.env.PORT ?? '8808';
export const BASE = `http://127.0.0.1:${PORT}`;
const PYTHON = process.platform === 'win32' ? 'python' : 'python3';

export async function post(path: string, body: unknown) {
  const t = Date.now();
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let json: any = null;
  try { json = await r.json(); } catch { /* non-json */ }
  return { status: r.status, body: json, ms: Date.now() - t };
}

async function healthy(): Promise<any | null> {
  try { const r = await fetch(BASE + '/api/health'); return r.ok ? await r.json() : null; } catch { return null; }
}

/** Reuses a running app, otherwise boots the app with Python (APP_MODE respected). Returns the stop function + mode. */
export async function ensureServer(): Promise<{ stop: () => void; mode: string }> {
  const expectedMode = process.env.APP_MODE ?? 'hardened';
  let h = await healthy();
  let child: ChildProcess | undefined;
  if (h && h.mode !== expectedMode) {
    throw new Error(`App at ${BASE} is running in ${h.mode} mode; expected ${expectedMode}. Stop that server or set a different PORT.`);
  }
  if (!h) {
    child = spawn(PYTHON, ['app/server.py'], { env: { ...process.env, PORT, APP_MODE: expectedMode }, stdio: 'ignore' });
    for (let i = 0; i < 50 && !h; i++) { await new Promise((r) => setTimeout(r, 200)); h = await healthy(); }
    if (!h) { child.kill(); throw new Error('App failed to start - is Python installed?'); }
  }
  return { stop: () => child?.kill(), mode: h.mode };
}
