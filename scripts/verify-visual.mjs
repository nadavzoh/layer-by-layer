import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('screenshots');
fs.mkdirSync(OUT_DIR, { recursive: true });

const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function startPreviewServer() {
  const proc = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for vite preview')), 15000);
    proc.stdout.on('data', (buf) => {
      if (buf.toString().includes(String(PORT))) {
        clearTimeout(timer);
        resolve(proc);
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      if (code !== 0) reject(new Error(`vite preview exited with code ${code}`));
    });
  });
}

async function checkNoOverflow(page, label, errors) {
  const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (ov) errors.push(`Horizontal overflow detected on ${label}`);
  return ov;
}

async function main() {
  const server = await startPreviewServer();
  const errors = [];
  let failed = false;

  try {
    const browser = await chromium.launch({
      headless: true,
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
      ],
    });

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1.5,
    });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    page.on('pageerror', (err) => {
      errors.push(`pageerror: ${err.message}`);
    });
    page.on('response', (res) => {
      if (res.status() >= 400) errors.push(`HTTP ${res.status()}: ${res.url()}`);
    });

    // 1. Course Map home (course arc + lifecycle flow)
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');
    await page.waitForTimeout(300);
    await checkNoOverflow(page, '/ (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '01-lifecycle-map-desktop.png'), fullPage: true });
    console.log('Captured 01-lifecycle-map-desktop.png');

    // 2. Timing Chapter + EXPLICIT WHEEL-ZOOM SCROLL-LOCK REGRESSION TEST
    await page.goto(`${BASE_URL}/chapter/timing`, { waitUntil: 'networkidle' });
    await page.waitForSelector('canvas[aria-label*="Interactive 2D SKY130 layout"]');
    await page.waitForTimeout(400);
    await checkNoOverflow(page, '/chapter/timing (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '02-timing-chapter-top.png') });

    const canvasLoc = page.locator('canvas[aria-label*="Interactive 2D SKY130 layout"]').first();
    await canvasLoc.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '02b-timing-path-lab.png') });
    const box = await canvasLoc.boundingBox();
    if (!box) throw new Error('Timing embedded 2D canvas missing boundingBox');

    const scrollBefore = await page.evaluate(() => window.scrollY);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 320);
    await page.mouse.wheel(0, -240);
    await page.waitForTimeout(200);
    const scrollAfter = await page.evaluate(() => window.scrollY);
    if (Math.abs(scrollAfter - scrollBefore) > 1) {
      errors.push(
        `Wheel zoom over Timing 2D canvas leaked page scroll! before=${scrollBefore}, after=${scrollAfter}`
      );
    } else {
      console.log(`PASS: Wheel zoom on Timing 2D canvas locked page scroll (scrollY stayed ${scrollBefore}).`);
    }

    // 3. Extraction Chapter (SPEF RC Graph + ngspice RC Wire Lab)
    await page.goto(`${BASE_URL}/chapter/extraction`, { waitUntil: 'networkidle' });
    await page.waitForSelector('svg[aria-label*="SPEF RC parasitic"]');
    await page.waitForTimeout(450);
    await checkNoOverflow(page, '/chapter/extraction (1440px)', errors);
    // Scroll to Lab 1 (Synced Layout + SPEF RC Graph)
    await page.evaluate(() => {
      const el = document.querySelector('svg[aria-label*="SPEF RC parasitic"]');
      if (el) window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - 210));
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '11-extraction-spef-lab.png') });
    // Scroll to Lab 2 (ngspice RC Wire) and select li1 200um for dramatic quadratic RC curve
    await page.getByRole('button', { name: /li1/i }).click();
    await page.waitForTimeout(250);
    await page.evaluate(() => {
      const h = Array.from(document.querySelectorAll('h2')).find((x) =>
        x.textContent?.includes('Quadratic RC Delay')
      );
      if (h) window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 72);
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '12-extraction-ngspice-rc.png') });
    console.log('Captured 11-extraction-spef-lab.png & 12-extraction-ngspice-rc.png');

    // 4. Noise Chapter (ngspice Aggressor-Victim Crosstalk + Coupling Table)
    await page.goto(`${BASE_URL}/chapter/noise`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');
    await page.waitForTimeout(400);
    await checkNoOverflow(page, '/chapter/noise (1440px)', errors);
    // Trigger dramatic 75% coupling glitch VIOLATED on Weak driver!
    await page.getByRole('button', { name: '75%' }).click();
    await page.waitForTimeout(250);
    await page.evaluate(() => {
      const h = Array.from(document.querySelectorAll('h2')).find((x) =>
        x.textContent?.includes('Glitches & Delta-Delay')
      );
      if (h) window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 72);
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '13-noise-crosstalk-lab.png') });
    console.log('Captured 13-noise-crosstalk-lab.png');

    // 5. Power & IR-Drop Chapter (PDNSim Heat Map on Core Block + Power Scaling)
    await page.goto(`${BASE_URL}/chapter/power`, { waitUntil: 'networkidle' });
    await page.waitForSelector('svg[aria-label*="PDNSim IR drop"]');
    await page.getByRole('tab', { name: /Reference Block/i }).click();
    await page.waitForTimeout(450);
    await checkNoOverflow(page, '/chapter/power (1440px)', errors);
    await page.evaluate(() => {
      const h = Array.from(document.querySelectorAll('h2')).find((x) =>
        x.textContent?.includes('IR Drop')
      );
      if (h) window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 72);
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '14-power-irdrop-heatmap.png') });
    console.log('Captured 14-power-irdrop-heatmap.png');

    // 6. Reliability Chapter (EM Black's Equation + 10-Year Aging Guardband)
    await page.goto(`${BASE_URL}/chapter/reliability`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');
    await page.waitForTimeout(400);
    await checkNoOverflow(page, '/chapter/reliability (1440px)', errors);
    await page.evaluate(() => {
      const h = Array.from(document.querySelectorAll('h2')).find((x) =>
        x.textContent?.includes('Electromigration')
      );
      if (h) window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 72);
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '15-reliability-em-lab.png') });
    console.log('Captured 15-reliability-em-lab.png');

    // 7. Physical Verification Chapter (SKY130 DRC Grid + LVS Matcher + Antenna)
    await page.goto(`${BASE_URL}/chapter/physical`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');
    await page.waitForTimeout(350);
    await checkNoOverflow(page, '/chapter/physical (1440px)', errors);
    await page.evaluate(() => {
      const h = Array.from(document.querySelectorAll('h2')).find((x) =>
        x.textContent?.includes('Design Rule Check')
      );
      if (h) window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 72);
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '16-physical-drc-lab.png') });
    // Also capture LVS with injected Short fault
    await page.getByRole('button', { name: /Stray Metal1 Bridge/i }).click();
    await page.evaluate(() => {
      const h = Array.from(document.querySelectorAll('h2')).find((x) =>
        x.textContent?.includes('Layout Versus Schematic')
      );
      if (h) window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 72);
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '17-physical-lvs-lab.png') });
    console.log('Captured 16-physical-drc-lab.png & 17-physical-lvs-lab.png');

    // 8. LEC Chapter (Miter Circuit + Real Yosys Formal Proof)
    await page.goto(`${BASE_URL}/chapter/lec`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');
    await page.waitForTimeout(400);
    await checkNoOverflow(page, '/chapter/lec (1440px)', errors);
    await page.evaluate(() => {
      const h = Array.from(document.querySelectorAll('h2')).find((x) =>
        x.textContent?.includes('Miter XOR Circuit')
      );
      if (h) window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 72);
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '18-lec-miter-lab.png') });
    await page.evaluate(() => {
      const h = Array.from(document.querySelectorAll('h2')).find((x) =>
        x.textContent?.includes('Real Yosys Formal Proof')
      );
      if (h) window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 72);
    });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '19-lec-yosys-proof.png') });
    console.log('Captured 18-lec-miter-lab.png & 19-lec-yosys-proof.png');

    // 8b. Transistors topic (4 short pages, real SKY130 device curves)
    await page.goto(`${BASE_URL}/learn/transistors/switch`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');
    await page.getByRole('tab', { name: /logic 1/i }).click();
    await page.waitForTimeout(300);
    await checkNoOverflow(page, '/learn/transistors/switch (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '20-transistor-switch.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/transistors/build`, { waitUntil: 'networkidle' });
    await page.waitForSelector('svg[aria-label*="NMOS transistor"]');
    await page.getByRole('tab', { name: /05 Contacts/i }).click();
    await page.waitForTimeout(500);
    await checkNoOverflow(page, '/learn/transistors/build (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '21-transistor-build-iso.png'), animations: 'disabled' });
    await page.getByRole('tab', { name: /Front Cross-Section/i }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, '22-transistor-build-section.png'), animations: 'disabled' });

    await page.goto(`${BASE_URL}/learn/transistors/operate`, { waitUntil: 'networkidle' });
    await page.waitForSelector('svg[aria-label*="NMOS transistor"]');
    await page.getByRole('tab', { name: /04 Saturation/i }).click();
    await page.waitForTimeout(400);
    await checkNoOverflow(page, '/learn/transistors/operate (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '23-transistor-operate-saturation.png'), animations: 'disabled' });
    await page.getByRole('tab', { name: /03 Linear/i }).click();
    await page.getByRole('tab', { name: /Front Cross-Section/i }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, '24-transistor-operate-linear-section.png'), animations: 'disabled' });
    await page.screenshot({ path: path.join(OUT_DIR, '25-transistor-operate-full.png'), fullPage: true, animations: 'disabled' });

    await page.goto(`${BASE_URL}/learn/transistors/cmos-pair`, { waitUntil: 'networkidle' });
    await page.waitForSelector('svg[aria-label*="CMOS inverter"]');
    await page.locator('#inv-vin').fill('0.8');
    await page.waitForTimeout(300);
    await checkNoOverflow(page, '/learn/transistors/cmos-pair (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '26-transistor-cmos-pair.png'), fullPage: true });
    console.log('Captured 20 to 26 transistor topic screenshots');

    // 9. Licenses + Explorer + Narrow Laptop Overflow Sweep across all routes
    await page.goto(`${BASE_URL}/licenses`, { waitUntil: 'networkidle' });
    await checkNoOverflow(page, '/licenses (1440px)', errors);

    const explorerPage = await context.newPage();
    explorerPage.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error (/explorer): ${msg.text()}`);
    });
    explorerPage.on('pageerror', (err) => {
      errors.push(`pageerror (/explorer): ${err.message}`);
    });
    await explorerPage.goto(`${BASE_URL}/explorer`, { waitUntil: 'networkidle' });
    await explorerPage.waitForSelector('h1');
    await explorerPage.getByRole('button', { name: /2D Layout/i }).click();
    await explorerPage.waitForSelector('canvas[aria-label*="Interactive 2D SKY130 layout"]');
    await explorerPage.waitForTimeout(450);
    await checkNoOverflow(explorerPage, '/explorer (1440px)', errors);
    await explorerPage.screenshot({
      path: path.join(OUT_DIR, '03-silicon-explorer-2d.png'),
      animations: 'disabled',
    });
    console.log('Captured 03-silicon-explorer-2d.png');
    await explorerPage.close();

    await page.setViewportSize({ width: 1024, height: 768 });
    for (const route of [
      '/',
      '/chapter/timing',
      '/chapter/extraction',
      '/chapter/noise',
      '/chapter/power',
      '/chapter/reliability',
      '/chapter/physical',
      '/chapter/lec',
      '/explorer',
      '/learn/transistors/switch',
      '/learn/transistors/build',
      '/learn/transistors/operate',
      '/learn/transistors/cmos-pair',
    ]) {
      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(250);
      await checkNoOverflow(page, `${route} (1024px)`, errors);
    }
    console.log('PASS: Narrow 1024px overflow sweep completed across all 13 routes.');

    await browser.close();

    if (errors.length > 0) {
      console.error('Verification detected runtime/layout errors:\n' + errors.join('\n'));
      failed = true;
    } else {
      console.log('PASS: Zero console errors, zero page errors, zero failed requests, zero overflow.');
    }
  } catch (err) {
    failed = true;
    console.error(err);
  } finally {
    try {
      process.kill(-server.pid, 'SIGKILL');
    } catch {
      server.kill('SIGKILL');
    }
    process.exit(failed ? 1 : 0);
  }
}

main();
