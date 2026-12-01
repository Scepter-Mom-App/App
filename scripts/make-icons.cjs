(async () => {
// Generates the app icons in public/icons from the wordmark ("S." in EB Garamond,
// period in Tyrian, on paper). Run once: node scripts/make-icons.cjs
// Uses the Playwright + Chromium that are preinstalled in Claude's workspace.
const { chromium } = require('playwright');

const SIZES = [
  { file: 'icon-192.png', size: 192, pad: 0.0 },
  { file: 'icon-512.png', size: 512, pad: 0.0 },
  { file: 'icon-maskable-512.png', size: 512, pad: 0.2 }, // Android crops to a circle: keep a safe zone
  { file: 'apple-touch-icon.png', size: 180, pad: 0.0 },
  { file: 'favicon-32.png', size: 32, pad: 0.0 },
];

const html = (size, pad) => `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=EB+Garamond:wght@400&display=block" rel="stylesheet">
<style>
  html,body{margin:0;width:${size}px;height:${size}px;background:#F5F4F2}
  .wrap{width:100%;height:100%;display:flex;align-items:center;justify-content:center}
  .m{font-family:'EB Garamond',serif;font-size:${Math.round(size * (1 - pad) * 0.72)}px;line-height:1;color:#1B1320;
     transform:translate(${size * 0.03}px, -${size * 0.03}px)}
  .m b{font-weight:400;color:#66023C}
</style></head><body><div class="wrap"><span class="m">S<b>.</b></span></div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage();
for (const { file, size, pad } of SIZES) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(html(size, pad), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `public/icons/${file}` });
  console.log('wrote', file);
}
await browser.close();
})();
