// node snap.mjs WxH "name=page.html?query" ... ; one tab at a time so the graphics card isn't swamped
import { spawn } from 'node:child_process'; import { writeFileSync, mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const [size, ...jobs] = process.argv.slice(2); const [w, h] = size.split('x').map(Number); const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const port = 9900 + Math.floor(Math.random() * 90);
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'words-'))}`, '--hide-scrollbars', '--no-first-run', '--allow-file-access-from-files', '--force_high_performance_gpu', 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await sleep(150); } }
const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json(); const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { pend.get(d.id)?.(d.result ?? d); pend.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') console.log('EXC', d.params.exceptionDetails.exception?.description?.slice(0, 400)); else if (d.method === 'Runtime.consoleAPICalled') console.log(d.params.type, d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 600)); };
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pend.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
const dir = new URL('.', import.meta.url).href; const until = Date.now() + 52000;
for (const job of jobs) { const c = job.indexOf('='); const name = job.slice(0, c); const t0 = Date.now(); const until = t0 + 15000; await send('Page.navigate', { url: dir + job.slice(c + 1) });
  for (;;) { await sleep(250); const r = await send('Runtime.evaluate', { expression: 'window.ready===true', returnByValue: true }); if (r.result?.value || Date.now() > until) break; }
  writeFileSync(new URL(`${name}.jpg`, import.meta.url), Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 92 })).data, 'base64')); console.log(name, Date.now() - t0, 'ms'); }
chrome.kill(); process.exit(0);
