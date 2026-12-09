/* global process, console, Buffer, window */
// Renders the launch video: runs tools/clips/launch.ts (the real overlay engine, Cat and Dog only) in headless
// Chromium via Playwright, grabs every 1920x1080 frame, writes the silent video + the SFX cue list.
//
//   node tools/clips/launch.mjs                 render all frames, encode <out>/silent.mp4 + sfx-plan.json
//   node tools/clips/launch.mjs --at 0,3.5,8    only save these timestamps (s) as PNGs for a visual check
//
// Needs ffmpeg on PATH and a Chromium-family browser (CHROME_PATH, else system Chrome/Edge).
// Output dir: $LAUNCH_OUT, else <tmp>/codecritter-launch. Frames: <out>/frames/f%04d.png.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const outDir = process.env.LAUNCH_OUT || join(tmpdir(), 'codecritter-launch');
const args = process.argv.slice(2);
const atIdx = args.indexOf('--at');
const at = atIdx >= 0 ? args[atIdx + 1].split(',').map(Number) : null;

function findBrowser() {
  const cands = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  const found = cands.find((c) => c && existsSync(c));
  if (!found) throw new Error('No Chrome/Edge found. Set CHROME_PATH.');
  return found;
}

const framesDir = join(outDir, at ? 'check' : 'frames');
rmSync(framesDir, { recursive: true, force: true });
mkdirSync(framesDir, { recursive: true });

const server = await createServer({
  configFile: false,
  root: here,
  logLevel: 'error',
  resolve: { alias: { '@shared': resolve(root, 'src/shared') } },
  server: { host: '127.0.0.1', port: 5183, strictPort: true, fs: { allow: [root] } },
});
await server.listen();
const browser = await chromium.launch({ executablePath: findBrowser(), headless: true, args: ['--force-device-scale-factor=1'] });
let meta;
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  page.on('console', (m) => m.type() === 'error' && console.error('console:', m.text()));
  await page.goto('http://127.0.0.1:5183/launch.html');
  await page.waitForFunction(() => window.launch);
  await page.evaluate(() => window.launch.ready());
  meta = await page.evaluate(() => window.launch.meta());
  const want = at ? new Set(at.map((t) => Math.round(t * meta.fps))) : null;
  for (let i = 0; i < meta.frames; i++) {
    const save = !want || want.has(i);
    const b64 = await page.evaluate((sv) => window.launch.next(sv), save);
    if (save) {
      const name = at ? `t${(i / meta.fps).toFixed(2)}.png` : `f${String(i).padStart(4, '0')}.png`;
      writeFileSync(join(framesDir, name), Buffer.from(b64, 'base64'));
    }
    if (i % 60 === 0) console.log(`frame ${i}/${meta.frames}`);
  }
  const events = await page.evaluate(() => window.launch.events());
  writeFileSync(join(outDir, 'sfx-plan.json'), JSON.stringify({ duration: meta.duration, beat: meta.beat, scenes: meta.scenes, events }, null, 1));
} finally {
  await browser.close();
  await server.close();
}
if (!at) {
  const r = spawnSync(
    'ffmpeg',
    [
      '-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(meta.fps), '-i', join(framesDir, 'f%04d.png'),
      '-c:v', 'libx264', '-preset', 'veryslow', '-tune', 'animation', '-crf', '20', '-pix_fmt', 'yuv420p',
      '-profile:v', 'high', '-g', '60', '-movflags', '+faststart', '-an', join(outDir, 'silent.mp4'),
    ],
    { encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr}`);
  console.log(`silent video: ${join(outDir, 'silent.mp4')}`);
}
console.log(`done -> ${outDir}`);
