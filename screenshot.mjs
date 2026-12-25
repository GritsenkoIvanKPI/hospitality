// node screenshot.mjs <url> [label] [width] [height]  → ./temporary screenshots/screenshot-N[-label].png
// Uses puppeteer (or puppeteer-core + Chrome from ~/.cache/puppeteer). Set PUPPETEER_DIR to a folder
// with node_modules/puppeteer-core if it is not installed in the project.
import { createRequire } from 'node:module';
import { readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import os from 'node:os';

const [url = 'http://localhost:3000', label = '', w = '1440', h = '900', full = 'full'] = process.argv.slice(2);
const req = createRequire(join(process.env.PUPPETEER_DIR || process.cwd(), 'noop.js'));
let puppeteer;
try { puppeteer = req('puppeteer'); } catch { puppeteer = req('puppeteer-core'); }

function chromePath() {
  const base = join(os.homedir(), '.cache/puppeteer/chrome');
  if (!existsSync(base)) return undefined;
  const v = readdirSync(base).sort().pop();
  const mac = join(base, v, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
  return existsSync(mac) ? mac : undefined;
}

const dir = join(process.cwd(), 'temporary screenshots');
mkdirSync(dir, { recursive: true });
const n = readdirSync(dir).filter((f) => f.startsWith('screenshot-')).length + 1;
const out = join(dir, `screenshot-${n}${label ? `-${label}` : ''}.png`);

const browser = await puppeteer.launch({ headless: 'new', executablePath: process.env.CHROME_PATH || chromePath() });
const page = await browser.newPage();
const mobile = Number(w) < 768;
await page.setViewport({ width: Number(w), height: Number(h), deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
await page.goto(url, { waitUntil: 'networkidle0' });
// trigger lazy images / reveal animations
await page.evaluate(async () => {
  for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 160)); }
  window.scrollTo(0, 0);
  document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-in'));
});
await new Promise((r) => setTimeout(r, 1500));
await page.screenshot({ path: out, fullPage: full === 'full' });
await browser.close();
console.log(out);
