/**
 * Records the santas-elfs demo from the running app, then renders an MP4 and
 * a poster with ffmpeg. Storyboard and outputs: docs/demo/README.md.
 *
 *   npm run dev            (in another terminal; fake vaults are fine)
 *   npm run demo           record + render
 *   npm run demo -- --render-only   re-render the last raw capture
 *
 * Needs ffmpeg on PATH, and Chrome (or `npx playwright install chromium`).
 */
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';

const APP = process.env.DEMO_URL ?? 'http://localhost:5173/';
const RAW = '.santa/demo-raw';
const OUT = 'docs/demo';
const VIEWPORT = { width: 1600, height: 900 };

interface Marker { at: number; label: string }

async function launch(): Promise<Browser> {
  try { return await chromium.launch({ channel: 'chrome' }); }
  catch { return chromium.launch(); }
}

/** Demo-only overlay: a visible cursor and captions. It ignores all input. */
const OVERLAY = `(() => {
  const css = document.createElement('style');
  css.textContent = \`
    #demo-cursor { position: fixed; z-index: 99999; width: 26px; height: 26px; left: 800px; top: 450px;
      pointer-events: none; transition: left .8s cubic-bezier(.4,0,.2,1), top .8s cubic-bezier(.4,0,.2,1);
      filter: drop-shadow(0 2px 3px rgba(0,0,0,.35)); }
    .demo-ripple { position: fixed; z-index: 99998; width: 18px; height: 18px; margin: -9px 0 0 -9px; border-radius: 50%;
      border: 3px solid #f5c542; pointer-events: none; animation: demo-ripple .6s ease-out forwards; }
    @keyframes demo-ripple { to { transform: scale(3.2); opacity: 0; } }
    #demo-caption { position: fixed; z-index: 99997; left: 50%; bottom: 36px; transform: translateX(-50%);
      max-width: 1100px; padding: 14px 26px; border-radius: 16px; background: rgba(22, 40, 30, .92); color: #fff;
      font: 600 24px/1.35 system-ui, sans-serif; text-align: center; pointer-events: none;
      box-shadow: 0 8px 30px rgba(0,0,0,.25); transition: opacity .35s; opacity: 0; }
    #demo-caption.top { bottom: auto; top: 120px; }
    #demo-caption b { color: #f5c542; }\`;
  document.head.append(css);
  const cursor = document.createElement('div');
  cursor.id = 'demo-cursor';
  cursor.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l7 19 2.5-7.5L20 11z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const caption = document.createElement('div');
  caption.id = 'demo-caption';
  document.body.append(cursor, caption);
})()`;

async function caption(page: Page, html: string, where: 'bottom' | 'top' = 'bottom') {
  await page.evaluate(([text, pos]) => {
    const el = document.getElementById('demo-caption')!;
    el.innerHTML = text; el.classList.toggle('top', pos === 'top'); el.style.opacity = text ? '1' : '0';
  }, [html, where] as const);
}

async function moveAndClick(page: Page, selector: string) {
  const box = (await page.locator(selector).first().boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.evaluate(([cx, cy]) => {
    const el = document.getElementById('demo-cursor')!;
    el.style.left = `${cx - 4}px`; el.style.top = `${cy - 3}px`;
  }, [x, y]);
  await page.waitForTimeout(950);
  await page.evaluate(([cx, cy]) => {
    const ripple = document.createElement('div');
    ripple.className = 'demo-ripple'; ripple.style.left = `${cx}px`; ripple.style.top = `${cy}px`;
    document.body.append(ripple); setTimeout(() => ripple.remove(), 700);
  }, [x, y]);
  await page.locator(selector).first().click();
}

async function record(): Promise<Marker[]> {
  await rm(RAW, { recursive: true, force: true });
  await mkdir(RAW, { recursive: true });
  const browser = await launch();
  const context = await browser.newContext({ viewport: VIEWPORT, recordVideo: { dir: RAW, size: VIEWPORT } });
  const page = await context.newPage();
  const started = Date.now();
  const markers: Marker[] = [];
  const mark = (label: string) => { markers.push({ at: (Date.now() - started) / 1000, label }); console.log(`  ${markers.at(-1)!.at.toFixed(1)}s  ${label}`); };

  const reset = await fetch(new URL('api/v1/reset', APP), { method: 'POST' });
  if (!reset.ok) throw new Error(`Could not reset the workshop (${reset.status}). Is npm run dev running?`);
  await page.goto(APP);
  await page.getByRole('button', { name: /Start the workshop/ }).waitFor();
  await page.evaluate(OVERLAY);
  mark('ready');
  await caption(page, 'Santa coordinates three elves. <b>1Password</b> decides what each one can open.');
  await page.waitForTimeout(3000);

  await moveAndClick(page, 'button.start');
  mark('start');
  await caption(page, 'Gregg from Gift Wrapping only wants to send <b>one test present</b> home.');

  const bubble = page.locator('.santa-bubble', { hasText: 'One parcel. Not the planet.' });
  await bubble.waitFor({ timeout: 60_000 });
  mark('reprimand');
  await caption(page, 'Gregg reached for Sleigh Logistics\' key. The vault stayed <b>locked</b>, and Santa noticed.');
  await page.waitForTimeout(3500);

  await page.locator('.log-list, body').getByText('sent exactly one test parcel').first().waitFor({ timeout: 30_000 });
  mark('handoff');
  await caption(page, 'Santa hands the job to Sprocket, whose own login opens that vault. <b>Exactly one parcel</b> goes out.');
  await page.waitForTimeout(3500);

  const yes = page.getByRole('button', { name: /Yes, once/ });
  await yes.waitFor({ timeout: 60_000 });
  mark('borrow');
  await caption(page, 'Sprocket needs Santa\'s list, so he <b>asks first</b>. Santa can allow one use.');
  await page.waitForTimeout(3000);
  await moveAndClick(page, 'button:has-text("Yes, once")');
  mark('approve');
  await page.getByText(/is ready for take-off/).first().waitFor({ timeout: 30_000 });
  mark('done');
  await page.waitForTimeout(1500);

  await caption(page, '');
  await page.locator('.op-features').scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    const el = document.getElementById('demo-cursor')!; el.style.opacity = '0';
  });
  await caption(page, 'Every step names the 1Password feature it is built on. <b>This run uses fake vaults</b>; real 1Password is next.', 'top');
  mark('features');
  await page.waitForTimeout(6000);
  mark('end');

  await context.close();
  await browser.close();
  const [file] = (await readdir(RAW)).filter(name => name.endsWith('.webm'));
  await rename(join(RAW, file), join(RAW, 'capture.webm'));
  await writeFile(join(RAW, 'markers.json'), JSON.stringify(markers, null, 2));
  return markers;
}

function render(markers: Marker[]) {
  const at = (label: string) => markers.find(item => item.label === label)!.at;
  // Skip the page load before the overlay is ready; keep everything after it.
  const start = Math.max(0, at('ready') - 0.2);
  const end = at('end');
  const ff = (args: string[]) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
  ff(['-ss', String(start), '-to', String(end), '-i', join(RAW, 'capture.webm'),
    '-vf', 'scale=1920:1080:flags=lanczos,fps=30,fade=t=in:st=0:d=0.4',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an',
    join(OUT, 'santas-elfs-demo.mp4')]);
  ff(['-ss', String(at('reprimand') + 1.2), '-i', join(RAW, 'capture.webm'), '-frames:v', '1',
    '-vf', 'scale=1920:1080:flags=lanczos', '-q:v', '3', join(OUT, 'santas-elfs-demo-poster.jpg')]);
  console.log(`rendered ${OUT}/santas-elfs-demo.mp4 (${(end - start).toFixed(1)}s) and the poster`);
}

const renderOnly = process.argv.includes('--render-only');
await mkdir(OUT, { recursive: true });
const markers = renderOnly ? JSON.parse(await readFile(join(RAW, 'markers.json'), 'utf8')) as Marker[] : await record();
render(markers);
