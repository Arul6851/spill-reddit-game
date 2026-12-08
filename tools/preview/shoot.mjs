// Drives headless Chrome over the DevTools protocol at phone size and saves screenshots.
// Usage: node tools/preview/shoot.mjs <outDir> <steps.json>   (see example-steps.json)
// Steps: {goto}, {wait}, {click: selector}, {text: buttonText}, {tile: n}, {shot: name}, {size: [w,h]}, {eval: js}
// An eval may return a promise; its value is logged. Requests to anything but this machine are logged as [outside].
// Env CHROME_ARGS adds Chrome flags, e.g. CHROME_ARGS="--disable-webgl --disable-3d-apis" for the 2D fallback.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const outDir = process.argv[2];
const steps = JSON.parse(readFileSync(process.argv[3], 'utf8'));
mkdirSync(outDir, { recursive: true });
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = join(outDir, '..', 'chrome-profile');
const port = 9333 + Math.floor(Math.random() * 400);
const proc = spawn(chrome, [
  '--headless=new',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--hide-scrollbars',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
  ...(process.env.CHROME_ARGS ?? '').split(' ').filter(Boolean),
  'about:blank',
]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    target = list.find((t) => t.type === 'page');
  } catch {}
}
if (!target) throw new Error('chrome did not start');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
const logs = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method === 'Runtime.consoleAPICalled') {
    logs.push(`[console.${msg.params.type}] ` + msg.params.args.map((a) => a.value ?? a.description).join(' '));
  } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
    logs.push('[log.error] ' + msg.params.entry.text + ' ' + (msg.params.entry.url ?? ''));
  } else if (msg.method === 'Network.requestWillBeSent') {
    const url = msg.params.request.url;
    if (!/^(https?:\/\/(localhost|127\.0\.0\.1)[:/]|data:|blob:|file:|about:|chrome)/.test(url)) logs.push('[outside] ' + url);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    logs.push('[exception] ' + (msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text));
  }
});
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const i = ++id;
    pending.set(i, resolve);
    ws.send(JSON.stringify({ id: i, method, params }));
  });

await send('Runtime.enable');
await send('Page.enable');
await send('Network.enable');
await send('Log.enable');
let size = [360, 740];
const setSize = async () => send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: 2, mobile: true });
await setSize();

async function center(js) {
  const r = await send('Runtime.evaluate', { expression: js, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value;
}
async function clickAt(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
const rectOf = (sel) => `(() => { const el = ${sel}; if (!el) return null; const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`;

for (const s of steps) {
  if (s.size) {
    size = s.size;
    await setSize();
  } else if (s.goto) {
    await send('Page.navigate', { url: s.goto });
    await sleep(s.settle ?? 900);
  } else if (s.wait) await sleep(s.wait);
  else if (s.click) {
    const p = await center(rectOf(`document.querySelector(${JSON.stringify(s.click)})`));
    if (!p) logs.push(`[missing] ${s.click}`);
    else await clickAt(p[0], p[1]);
  } else if (s.text) {
    const p = await center(rectOf(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(s.text)})`));
    if (!p) logs.push(`[missing button] ${s.text}`);
    else await clickAt(p[0], p[1]);
  } else if (s.tile !== undefined) {
    const r = Math.floor(s.tile / 7) + 1;
    const c = (s.tile % 7) + 1;
    const p = await center(rectOf(`document.querySelector('[aria-label^="Row ${r}, column ${c}:"]')`));
    if (!p) logs.push(`[missing tile] ${s.tile}`);
    else await clickAt(p[0], p[1]);
  } else if (s.eval) {
    const v = await center(s.eval);
    logs.push(`[eval] ${JSON.stringify(v)}`);
  } else if (s.shot) {
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(outDir, s.shot), Buffer.from(shot.result.data, 'base64'));
  }
}
console.log(logs.join('\n') || '(no console output)');
ws.close();
proc.kill();
process.exit(0);
