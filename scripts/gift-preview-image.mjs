// Draws public/g/gift.png: the square picture Messages and Mail show for a shared gift link
// (Barbara, 2026-12-11). Run: node scripts/gift-preview-image.mjs
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// Playwright isn't a project dependency: use the copy installed on the machine (global npm).
const require = createRequire(import.meta.url);
const { chromium } = require(require.resolve('playwright', { paths: [process.cwd(), ...(process.env.NODE_PATH ?? '').split(':').filter(Boolean)] }));

const font = (f) => `data:font/woff2;base64,${readFileSync(`node_modules/@fontsource/${f}`).toString('base64')}`;
const html = `<!doctype html><html><head><style>
@font-face { font-family: G; src: url(${font('eb-garamond/files/eb-garamond-latin-400-normal.woff2')}); }
@font-face { font-family: G; font-style: italic; src: url(${font('eb-garamond/files/eb-garamond-latin-400-italic.woff2')}); }
@font-face { font-family: S; src: url(${font('schibsted-grotesk/files/schibsted-grotesk-latin-400-normal.woff2')}); }
html, body { margin: 0; }
body { width: 1200px; height: 1200px; background: #F5F4F2; display: grid; place-items: center; }
.card { box-sizing: border-box; width: 1040px; height: 1040px; background: #fff; border: 2px solid #A88550; outline: 2px solid #A88550; outline-offset: -16px;
  display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; color: #1B1320; }
.mark { font-family: G; font-size: 64px; letter-spacing: -0.01em; }
.mark span { color: #66023C; }
.kicker { font-family: S; font-size: 26px; letter-spacing: 0.3em; text-transform: uppercase; color: #6E6672; margin-top: 150px; }
.gift { font-family: G; font-size: 150px; line-height: 1; margin-top: 28px; }
.gift i { color: #66023C; }
.rule { width: 360px; height: 3px; background: #66023C; margin: 70px 0 56px; }
.lede { font-family: G; font-style: italic; font-size: 40px; line-height: 1.4; color: #3E3542; max-width: 760px; }
</style></head><body><div class="card">
<div class="mark">Scepter<span>.</span></div>
<div class="kicker">A gift for you</div>
<div class="gift">A year of <i>prayer</i></div>
<div class="rule"></div>
<div class="lede">A prayer written for you each morning, a private journal, and calm at night.</div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 1200 }, deviceScaleFactor: 1 });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'public/g/gift.png' });
await browser.close();
console.log('public/g/gift.png');
