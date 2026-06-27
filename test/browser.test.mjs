import { chromium } from 'playwright-core';

const URL = process.env.URL || 'http://localhost:4173/opencode-glm52/';

const errors = [];
const consoleErrors = [];
const consoleAll = [];

async function run(viewport, isMobile, suffix) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    isMobile,
    hasTouch: isMobile
  });
  const page = await context.newPage();
  await context.route('https://fonts.googleapis.com/*', (r) => r.abort());
  await context.route('https://fonts.gstatic.com/*', (r) => r.abort());
  await context.addInitScript(() => {
    window.__errs = [];
    window.addEventListener('error', (e) =>
      window.__errs.push(`ERR ${e.message} @${e.filename}:${e.lineno}:${e.colno}`)
    );
    window.addEventListener('unhandledrejection', (e) =>
      window.__errs.push('PR ' + (e.reason && e.reason.stack ? e.reason.stack : String(e.reason)))
    );
  });
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(`[${suffix}] ` + String(e)));
  page.on('console', (m) => {
    consoleAll.push(`[${suffix}] ${m.type()}: ${m.text()}`);
    if (m.type() === 'error') consoleErrors.push(`[${suffix}] ` + m.text());
  });
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`[${suffix}] HTTP ${r.status()} ${r.url()}`);
  });
  page.on('requestfailed', (r) => errors.push(`[${suffix}] REQFAIL ${r.url()} ${r.failure()?.errorText || ''}`));

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(3500);

  const diag = await page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    return {
      bodyLen: document.body.innerText.length,
      hasAppRoot: !!q('.app-root'),
      appRootBooted: q('.app-root')?.classList.contains('booted'),
      bootGone: q('.boot')?.classList.contains('gone'),
      hasCanvas: !!q('canvas'),
      canvasSize: q('canvas') ? { w: q('canvas').width, h: q('canvas').height } : null,
      iconBtns: document.querySelectorAll('.icon-btn').length,
      hudName: q('.hud-title .name')?.textContent?.trim() || null,
      deckPresent: !!q('.deck'),
      launchBtn: q('.btn-primary')?.textContent?.trim() || null,
      rootLen: q('#root')?.innerHTML?.length ?? -1,
      rootSnippet: (q('#root')?.innerHTML ?? '').slice(0, 200),
      winErrs: window.__errs || []
    };
  });

  console.log(`\n=== ${suffix} ===`);
  console.log('diag:', JSON.stringify(diag));

  let shot1 = 'ok';
  try {
    await page.screenshot({ path: `test/shot-${suffix}.png`, timeout: 15000 });
  } catch (e) {
    shot1 = 'err:' + e.message;
  }

  let probeTap = 'skipped';
  try {
    await page.mouse.click(viewport.width / 2, viewport.height * 0.42);
    await page.waitForTimeout(2400);
    await page.screenshot({ path: `test/shot-${suffix}-probe.png`, timeout: 15000 });
    probeTap = 'done';
  } catch (e) {
    probeTap = 'err:' + e.message;
  }

  let menuOpen = 'skipped';
  let code = null;
  try {
    await page.locator('.icon-btn').first().click({ timeout: 4000 });
    await page.waitForTimeout(600);
    code = await page.locator('.code-box .code').first().textContent({ timeout: 4000 });
    await page.screenshot({ path: `test/shot-${suffix}-menu.png`, timeout: 15000 });
    menuOpen = 'done';
  } catch (e) {
    menuOpen = 'err:' + e.message;
  }

  console.log('shot1:', shot1, '| probeTap:', probeTap, '| menuOpen:', menuOpen, '| code:', code);
  await context.close();
}

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
});

try {
  await run({ width: 390, height: 844 }, true, 'mobile');
  await run({ width: 1280, height: 800 }, false, 'desktop');
} finally {
  await browser.close();
}

console.log('\nPAGE ERRORS:', errors);
console.log('CONSOLE ERRORS:', consoleErrors);
if (consoleAll.length) console.log('CONSOLE ALL:\n' + consoleAll.join('\n'));
if (errors.length || consoleErrors.length) process.exit(1);
console.log('\nOK: no runtime errors.');
