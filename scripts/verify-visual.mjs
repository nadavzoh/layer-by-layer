import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('screenshots');
fs.mkdirSync(OUT_DIR, { recursive: true });

const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;

/** Every route in the app; the narrow-viewport sweep visits each one. */
const ROUTES = [
  '/',
  '/learn/flow/overview',
  '/learn/flow/teams',
  '/learn/transistors/switch',
  '/learn/transistors/build',
  '/learn/transistors/operate',
  '/learn/transistors/cmos-pair',
  '/learn/gates/pairs',
  '/learn/gates/flip-flop',
  '/learn/gates/capture-window',
  '/learn/gates/cell',
  '/learn/gates/library-files',
  '/learn/rtl/registers',
  '/learn/rtl/processor-core',
  '/learn/rtl/reading-verilog',
  '/learn/rtl/constraints',
  '/learn/synthesis/stages',
  '/learn/synthesis/mapping',
  '/learn/synthesis/netlist',
  '/learn/floorplan/die-rows-pins',
  '/learn/floorplan/power-grid',
  '/learn/floorplan/def',
  '/learn/placement/spreading',
  '/learn/placement/repair',
  '/learn/placement/logs',
  '/learn/clock-tree/tree',
  '/learn/clock-tree/skew',
  '/learn/clock-tree/reports',
  '/learn/routing/global',
  '/learn/routing/detailed',
  '/learn/routing/files',
  '/learn/equivalence/miter',
  '/learn/equivalence/proof',
  '/learn/timing/paths',
  '/learn/timing/setup-hold',
  '/learn/timing/constraints',
  '/learn/timing/slack',
  '/learn/timing/corners',
  '/learn/timing/variation',
  '/learn/timing/files',
  '/learn/late-fixes/change-orders',
  '/learn/late-fixes/repair',
  '/learn/late-fixes/reruns',
  '/learn/hierarchy/blocks',
  '/learn/hierarchy/macros',
  '/learn/hierarchy/budgets',
  '/learn/hierarchy/handoffs',
  '/learn/modern-processes/fins',
  '/learn/modern-processes/scaling',
  '/learn/modern-processes/rules',
  '/learn/modern-processes/tech-file',
  '/learn/low-power/clock-gating',
  '/learn/low-power/power-domains',
  '/learn/low-power/cell-choice',
  '/learn/low-power/power-files',
  '/learn/test/why-test',
  '/learn/test/scan-chains',
  '/learn/test/test-cost',
  '/learn/test/test-files',
  '/learn/tapeout/stream-out',
  '/learn/tapeout/masks',
  '/learn/tapeout/wafer-to-package',
  '/learn/tapeout/tapeout-files',
  '/learn/extraction/rc-network',
  '/learn/extraction/wire-delay',
  '/learn/noise/crosstalk',
  '/learn/noise/coupling',
  '/learn/power/ir-drop',
  '/learn/power/breakdown',
  '/learn/reliability/electromigration',
  '/learn/reliability/aging',
  '/learn/physical-verification/drc',
  '/learn/physical-verification/lvs',
  '/learn/physical-verification/antenna',
  '/explorer',
  '/reference',
  '/licenses',
];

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

    // 1. Home: hero, start link, and the course index (no lab content)
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');
    await page.waitForTimeout(300);
    await checkNoOverflow(page, '/ (1440px)', errors);
    if ((await page.getByRole('link', { name: /^Start: / }).count()) !== 1) {
      errors.push('Home should offer a Start link before any course page has been opened');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '01-home-desktop.png'), fullPage: true });
    console.log('Captured 01-home-desktop.png');

    // 1b. Orientation page: the lifecycle flow lab moved off the home page
    await page.goto(`${BASE_URL}/learn/flow/overview`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');
    await page.getByRole('button', { name: /Extraction/ }).first().click();
    await page.waitForTimeout(350);
    await checkNoOverflow(page, '/learn/flow/overview (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '04-flow-overview.png'), fullPage: true });
    console.log('Captured 04-flow-overview.png');

    // 2. Timing paths page + EXPLICIT WHEEL-ZOOM SCROLL-LOCK REGRESSION TEST
    await page.goto(`${BASE_URL}/learn/timing/paths`, { waitUntil: 'networkidle' });
    await page.waitForSelector('canvas[aria-label*="Interactive 2D SKY130 layout"]');
    await page.waitForTimeout(400);
    await checkNoOverflow(page, '/learn/timing/paths (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '02-timing-paths-full.png'), fullPage: true });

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

    // 2c. Page-to-page navigation inside a topic: next link, scroll reset, and the self-check
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.getByRole('link', { name: 'Next: Setup vs Hold' }).click();
    await page.waitForURL('**/learn/timing/setup-hold');
    await page.waitForTimeout(350);
    const scrollAfterNav = await page.evaluate(() => window.scrollY);
    if (scrollAfterNav > 1) errors.push(`New page did not open at the top (scrollY=${scrollAfterNav})`);
    if ((await page.getByRole('heading', { name: 'Check yourself' }).count()) !== 1) {
      errors.push('Setup vs Hold page should carry the timing self-check');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '02c-timing-setup-hold-full.png'), fullPage: true });
    await page.goto(`${BASE_URL}/learn/timing/constraints`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, '02d-timing-constraints-full.png'), fullPage: true });
    console.log('Captured 02 timing page screenshots');

    // 3. Extraction (SPEF RC graph page, then the ngspice RC wire page)
    await page.goto(`${BASE_URL}/learn/extraction/rc-network`, { waitUntil: 'networkidle' });
    await page.waitForSelector('svg[aria-label*="SPEF RC parasitic"]');
    await page.waitForTimeout(450);
    await checkNoOverflow(page, '/learn/extraction/rc-network (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '11-extraction-spef-lab.png'), fullPage: true });
    await page.goto(`${BASE_URL}/learn/extraction/wire-delay`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /li1/i }).click();
    await page.waitForTimeout(250);
    await checkNoOverflow(page, '/learn/extraction/wire-delay (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '12-extraction-ngspice-rc.png'), fullPage: true });
    console.log('Captured 11-extraction-spef-lab.png & 12-extraction-ngspice-rc.png');

    // 4. Noise (ngspice aggressor-victim crosstalk with a 75% coupling glitch)
    await page.goto(`${BASE_URL}/learn/noise/crosstalk`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: '75%' }).click();
    await page.waitForTimeout(250);
    await checkNoOverflow(page, '/learn/noise/crosstalk (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '13-noise-crosstalk-lab.png'), fullPage: true });
    console.log('Captured 13-noise-crosstalk-lab.png');

    // 5. Power (PDNSim heat map on the Reference Block)
    await page.goto(`${BASE_URL}/learn/power/ir-drop`, { waitUntil: 'networkidle' });
    await page.waitForSelector('svg[aria-label*="PDNSim IR drop"]');
    await page.getByRole('tab', { name: /Reference Block/i }).click();
    await page.waitForTimeout(450);
    await checkNoOverflow(page, '/learn/power/ir-drop (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '14-power-irdrop-heatmap.png'), fullPage: true });
    console.log('Captured 14-power-irdrop-heatmap.png');

    // 6. Reliability (Black's equation electromigration lab)
    await page.goto(`${BASE_URL}/learn/reliability/electromigration`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');
    await page.waitForTimeout(400);
    await checkNoOverflow(page, '/learn/reliability/electromigration (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '15-reliability-em-lab.png'), fullPage: true });
    console.log('Captured 15-reliability-em-lab.png');

    // 7. Physical Verification (DRC grid page, then LVS with an injected short)
    await page.goto(`${BASE_URL}/learn/physical-verification/drc`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');
    await page.waitForTimeout(350);
    await checkNoOverflow(page, '/learn/physical-verification/drc (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '16-physical-drc-lab.png'), fullPage: true });
    await page.goto(`${BASE_URL}/learn/physical-verification/lvs`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Stray Metal1 Bridge/i }).click();
    await page.waitForTimeout(250);
    await checkNoOverflow(page, '/learn/physical-verification/lvs (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '17-physical-lvs-lab.png'), fullPage: true });
    console.log('Captured 16-physical-drc-lab.png & 17-physical-lvs-lab.png');

    // 8. Equivalence (miter circuit page, then the real Yosys proof page)
    await page.goto(`${BASE_URL}/learn/equivalence/miter`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');
    await page.waitForTimeout(400);
    await checkNoOverflow(page, '/learn/equivalence/miter (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '18-lec-miter-lab.png'), fullPage: true });
    await page.goto(`${BASE_URL}/learn/equivalence/proof`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    await checkNoOverflow(page, '/learn/equivalence/proof (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '19-lec-yosys-proof.png'), fullPage: true });
    console.log('Captured 18-lec-miter-lab.png & 19-lec-yosys-proof.png');

    // 8a. Logic Gates & Standard Cells topic (5 pages, real SKY130 cell simulations and library files)
    await page.goto(`${BASE_URL}/learn/gates/pairs`, { waitUntil: 'networkidle' });
    await page.waitForSelector('svg[aria-label*="NAND gate schematic"]');
    await page.getByRole('radiogroup', { name: 'Input A' }).getByRole('radio', { name: /^0 / }).click();
    await page.waitForTimeout(250);
    if ((await page.locator('svg[aria-label*="A is 0, B is 1, output Y is 1"]').count()) !== 1) {
      errors.push('NAND lab did not show Y = 1 for A = 0, B = 1');
    }
    if ((await page.locator('svg[aria-label*="input A falls and the output responds after"]').count()) !== 1) {
      errors.push('NAND lab did not replay the simulated edge for the input that was flipped');
    }
    await checkNoOverflow(page, '/learn/gates/pairs (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '30-gates-nand.png'), fullPage: true });
    await page.getByRole('radiogroup', { name: 'Gate' }).getByRole('radio', { name: 'NOR' }).click();
    await page.getByRole('radiogroup', { name: 'Input B' }).getByRole('radio', { name: /^0 / }).click();
    await page.waitForTimeout(250);
    if ((await page.locator('svg[aria-label*="NOR gate schematic: A is 0, B is 0, output Y is 1"]').count()) !== 1) {
      errors.push('NOR lab did not show Y = 1 for A = 0, B = 0');
    }
    await page.locator('svg[aria-label*="NOR gate schematic"]').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(OUT_DIR, '31-gates-nor-lab.png') });

    await page.goto(`${BASE_URL}/learn/gates/flip-flop`, { waitUntil: 'networkidle' });
    await page.waitForSelector('svg[aria-label*="Simulated flip-flop waveforms"]');
    await page.getByRole('button', { name: 'First rising edge' }).click();
    await page.waitForTimeout(250);
    if ((await page.locator('svg[aria-label*="The clock is high, so the master latch is closed"]').count()) !== 1) {
      errors.push('Flip-flop lab did not show the master latch closed after the rising edge');
    }
    await checkNoOverflow(page, '/learn/gates/flip-flop (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '32-gates-flip-flop.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/gates/capture-window`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#data-arrival');
    const arrival = page.locator('#data-arrival');
    const lastStep = Number(await arrival.getAttribute('max'));
    let lastCaptured = -1;
    for (let i = 0; i <= lastStep; i += 1) {
      await arrival.fill(String(i));
      if ((await page.getByText('New value captured', { exact: true }).count()) === 1) lastCaptured = i;
    }
    if (lastCaptured <= 0 || lastCaptured >= lastStep) errors.push('Capture sweep should pass for early data and fail for late data');
    await arrival.fill(String(lastCaptured));
    await page.waitForTimeout(250);
    await checkNoOverflow(page, '/learn/gates/capture-window (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '33-gates-capture-last-pass.png'), fullPage: true });
    await arrival.fill(String(lastCaptured + 1));
    await page.waitForTimeout(250);
    if ((await page.getByText('Missed', { exact: true }).count()) < 1) errors.push('Capture lab did not report a missed capture one step past the boundary');
    await arrival.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(OUT_DIR, '34-gates-capture-missed.png') });
    await page.getByRole('radio', { name: /D falls/ }).click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT_DIR, '35-gates-capture-falling.png') });

    await page.goto(`${BASE_URL}/learn/gates/cell`, { waitUntil: 'networkidle' });
    await page.waitForSelector('svg[aria-label*="Drawn layout of sky130_fd_sc_hd__nand2_1"]');
    await checkNoOverflow(page, '/learn/gates/cell (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '36-gates-cell-nand.png'), fullPage: true });
    for (const [label, cell] of [['NOR', 'nor2_1'], ['NAND, 4x drive', 'nand2_4'], ['Inverter', 'inv_1'], ['Flip-flop', 'dfxtp_1']]) {
      await page.getByRole('radiogroup', { name: 'Cell to show' }).getByRole('radio', { name: label, exact: true }).click();
      await page.waitForSelector(`svg[aria-label*="Drawn layout of sky130_fd_sc_hd__${cell}"]`);
    }
    await page.getByRole('button', { name: /^Metal 1/ }).click();
    await page.waitForTimeout(250);
    await checkNoOverflow(page, '/learn/gates/cell flip-flop (1440px)', errors);
    await page.locator('svg[aria-label*="Drawn layout of"]').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(OUT_DIR, '37-gates-cell-flop.png') });
    await page.getByRole('radiogroup', { name: 'Drive strength' }).getByRole('radio', { name: 'nand2_4' }).click();
    await page.locator('#drive-load').fill('900');
    await page.waitForTimeout(250);
    await page.locator('#drive-load').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(OUT_DIR, '38-gates-drive-strength.png') });

    await page.goto(`${BASE_URL}/learn/gates/library-files`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="tablist"][aria-label="File to read"]');
    await page.getByRole('button', { name: /cell_fall/ }).click();
    await page.waitForTimeout(200);
    if ((await page.getByRole('heading', { name: 'A timing arc and its delay table' }).count()) !== 1) {
      errors.push('File viewer did not explain the selected Liberty part');
    }
    await checkNoOverflow(page, '/learn/gates/library-files (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '39-gates-files-liberty.png') });
    for (const [tab, shot] of [['LEF', '40-gates-files-lef'], ['Technology LEF', '41-gates-files-tlef'], ['CDL netlist', '42-gates-files-cdl'], ['In a design', '43-gates-files-instance']]) {
      await page.getByRole('tab', { name: tab, exact: true }).click();
      await page.waitForTimeout(200);
      await checkNoOverflow(page, `/learn/gates/library-files ${tab} (1440px)`, errors);
      await page.screenshot({ path: path.join(OUT_DIR, `${shot}.png`) });
    }
    await page.getByText('Run it yourself (optional)').click();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT_DIR, '44-gates-files-full.png'), fullPage: true });
    console.log('Captured 30 to 44 gates and standard cells screenshots');

    // 8c. Specification & RTL topic (4 pages, real RTL simulated with Icarus Verilog, real SDC files)
    await page.goto(`${BASE_URL}/learn/rtl/registers`, { waitUntil: 'networkidle' });
    await page.waitForSelector('svg[aria-label^="Two ranks of registers"]');
    await page.getByRole('button', { name: 'Clock tick' }).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[aria-label*="Stage one holds a 5, b 9, op 1"][aria-label*="which holds result 0 and carry 0"]').count()) !== 1) {
      errors.push('Pipeline lab: the first tick should load stage 1 and leave stage 2 at reset');
    }
    await page.getByRole('button', { name: 'Clock tick' }).click();
    await page.waitForTimeout(600);
    if ((await page.locator('svg[aria-label*="which holds result 15 and carry 0"]').count()) !== 1) {
      errors.push('Pipeline lab: the second tick should deliver the simulated result 15 to stage 2');
    }
    await checkNoOverflow(page, '/learn/rtl/registers (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '45-rtl-registers.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/rtl/processor-core`, { waitUntil: 'networkidle' });
    await page.waitForSelector('svg[aria-label^="Block diagram of the processor core"]');
    await checkNoOverflow(page, '/learn/rtl/processor-core (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '46-rtl-core-addi.png') });
    await page.locator('button[aria-label^="Cycle 12:"]').click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, '47-rtl-core-store.png') });
    await page.locator('button[aria-label^="Cycle 13:"]').click();
    await page.waitForTimeout(150);
    if ((await page.getByText('WRITE BACK: x3 becomes 6 at the clock edge').count()) !== 1) {
      errors.push('Core lab: the load in cycle 13 should write the simulated answer 6 into x3');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '48-rtl-core-load.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/rtl/reading-verilog`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="tablist"][aria-label="File to read"]');
    const verilogLab = page.locator('section:has([role="tablist"])').first();
    await verilogLab.getByRole('tab', { name: 'Logic', exact: true }).click();
    await verilogLab.getByRole('button', { name: /always@\(\*\)/ }).click();
    await page.waitForTimeout(200);
    if ((await page.getByRole('heading', { name: 'A case statement is a selector' }).count()) !== 1) {
      errors.push('Verilog file viewer did not explain the selected case statement');
    }
    await checkNoOverflow(page, '/learn/rtl/reading-verilog (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '49-rtl-verilog-alu.png') });
    const latchLab = page.locator('section:has([role="tablist"])').nth(1);
    await latchLab.getByRole('tab', { name: 'The log', exact: true }).click();
    await latchLab.getByRole('button', { name: /Latch inferred/ }).click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/rtl/reading-verilog latch log (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '50-rtl-verilog-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/rtl/constraints`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="tablist"][aria-label="File to read"]');
    await page.screenshot({ path: path.join(OUT_DIR, '51-rtl-constraints-written.png') });
    await page.getByRole('tab', { name: 'After the flow', exact: true }).click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/rtl/constraints After the flow (1440px)', errors);
    await page.getByRole('tab', { name: 'A slip', exact: true }).click();
    await page.getByRole('button', { name: /lappend/ }).click();
    await page.waitForTimeout(200);
    if ((await page.getByRole('heading', { name: 'A loop meant to collect the inputs' }).count()) !== 1) {
      errors.push('Constraint file viewer did not explain the selected loop');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '52-rtl-constraints-slip.png') });
    await page.getByRole('tab', { name: 'What the flow said', exact: true }).click();
    await page.waitForTimeout(200);
    await page.getByText('Run it yourself (optional)').click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/rtl/constraints (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '53-rtl-constraints-full.png'), fullPage: true });
    console.log('Captured 45 to 53 specification and RTL screenshots');

    // 8d. Logic Synthesis topic (3 pages, the flow's own synthesis recipe paused, real netlists and reports)
    await page.goto(`${BASE_URL}/learn/synthesis/stages`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    if ((await page.getByText('13 word-level operators').count()) !== 1) {
      errors.push('Synthesis stage lab: the first step should show the 13 word-level parts of micro_pipe');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '54-synthesis-read.png') });
    await page.getByRole('button', { name: 'Next step' }).click();
    await page.getByRole('button', { name: 'Next step' }).click();
    await page.waitForTimeout(150);
    if ((await page.getByRole('heading', { name: 'Every operator becomes one-bit gates' }).count()) !== 1) {
      errors.push('Synthesis stage lab: the third step should be the generic gates');
    }
    await page.locator('ol[aria-label="Jump to a step"] button').nth(4).click();
    await page.waitForTimeout(150);
    if ((await page.getByText('35 library cells').count()) !== 1) {
      errors.push('Synthesis stage lab: the last step should end at the 35 library cells of the flow report');
    }
    if ((await page.locator('[data-marked="true"]').count()) < 12) {
      errors.push('Synthesis stage lab: the mapped cells should be marked in the last step');
    }
    await checkNoOverflow(page, '/learn/synthesis/stages (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '55-synthesis-mapped.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/synthesis/mapping`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=One subtraction, four circuits');
    await page.getByRole('button', { name: 'Kogge-Stone', exact: true }).click();
    await page.waitForTimeout(150);
    if ((await page.getByRole('heading', { name: 'Kogge-Stone', exact: true }).count()) !== 1) {
      errors.push('Adder lab did not show the selected circuit');
    }
    await checkNoOverflow(page, '/learn/synthesis/mapping (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '56-synthesis-adders.png') });
    await page.screenshot({ path: path.join(OUT_DIR, '57-synthesis-mapping-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/synthesis/netlist`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="tablist"][aria-label="File to read"]');
    await page.getByRole('button', { name: /sky130_fd_sc_hd__dfrtp_1/ }).click();
    await page.waitForTimeout(200);
    if ((await page.getByRole('heading', { name: 'A flip-flop that kept its name' }).count()) !== 1) {
      errors.push('Netlist file viewer did not explain the selected flip-flop');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '58-synthesis-netlist.png') });
    await page.getByRole('tab', { name: 'After layout', exact: true }).click();
    await page.getByRole('button', { name: /clkbuf_0_clk/ }).click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/synthesis/netlist After layout (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '59-synthesis-final-netlist.png') });
    await page.getByRole('tab', { name: 'A later swap', exact: true }).click();
    await page.waitForTimeout(200);
    await page.getByText('Run it yourself (optional)').click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/synthesis/netlist (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '60-synthesis-netlist-full.png'), fullPage: true });
    console.log('Captured 54 to 60 logic synthesis screenshots');

    // 8e. Floorplan & Power Grid topic (3 pages, both labs drawn from the floorplan DEF files of the flow)
    await page.goto(`${BASE_URL}/learn/floorplan/die-rows-pins`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    if ((await page.getByText('39.3%', { exact: true }).count()) !== 1) {
      errors.push('Floorplan lab: the first step should show the 39.3 percent the floorplan log reports for gcd');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '61-floorplan-die.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(3).click();
    await page.waitForTimeout(150);
    if ((await page.getByRole('heading', { name: 'Pins on the edge of the die' }).count()) !== 1) {
      errors.push('Floorplan lab: the fourth step should place the pins');
    }
    if ((await page.locator('svg[role="img"] title').count()) !== 54) {
      errors.push('Floorplan lab: gcd should show its 54 signal pins');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '62-floorplan-pins.png') });
    await page.getByRole('radio', { name: 'riscv', exact: true }).click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/floorplan/die-rows-pins (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '63-floorplan-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/floorplan/power-grid`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    await page.locator('ol[aria-label="Jump to a step"] button').nth(3).click();
    await page.waitForTimeout(150);
    if ((await page.getByRole('heading', { name: 'Vias join the layers, net by net' }).count()) !== 1) {
      errors.push('Power grid lab: the last step should add the connections');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '64-floorplan-grid.png') });
    await page.getByRole('radio', { name: 'VDD only', exact: true }).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, '65-floorplan-grid-vdd.png') });
    await checkNoOverflow(page, '/learn/floorplan/power-grid (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '66-floorplan-grid-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/floorplan/def`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="tablist"][aria-label="File to read"]');
    await page.getByRole('button', { name: /FOLLOWPIN/ }).click();
    await page.waitForTimeout(200);
    if ((await page.getByRole('heading', { name: 'A rail', exact: true }).count()) !== 1) {
      errors.push('DEF file viewer did not explain the selected rail');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '67-floorplan-def.png') });
    await page.getByRole('tab', { name: 'The log', exact: true }).click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/floorplan/def The log (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '68-floorplan-log.png') });
    await page.getByText('Run it yourself (optional)').click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/floorplan/def (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '69-floorplan-def-full.png'), fullPage: true });
    console.log('Captured 61 to 69 floorplan and power grid screenshots');

    // 8f. Placement & Optimization topic (3 pages: placement snapshots, a sizing sweep, the logs of the flow)
    await page.goto(`${BASE_URL}/learn/placement/spreading`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    if ((await page.getByText('84%', { exact: true }).count()) < 1) {
      errors.push('Placement lab: the first step should show the 84 percent overflow the log reports for gcd');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '70-placement-start.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(2).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, '71-placement-global.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(3).click();
    await page.waitForTimeout(150);
    if ((await page.getByRole('heading', { name: 'Every cell on a site, none overlapping' }).count()) !== 1) {
      errors.push('Placement lab: the last step should show the legal placement');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '72-placement-legal.png') });
    await page.getByRole('radio', { name: 'riscv', exact: true }).click();
    await page.waitForTimeout(300);
    await checkNoOverflow(page, '/learn/placement/spreading (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '73-placement-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/placement/repair`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="radiogroup"][aria-labelledby="fanout-label"]');
    if ((await page.getByText('Fastest', { exact: true }).count()) !== 1) {
      errors.push('Sizing lab: exactly one circuit should be marked as the fastest');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '74-placement-sizing.png') });
    await page.getByRole('radio', { name: '128', exact: true }).click();
    await page.waitForTimeout(150);
    if ((await page.getByText('Edge too slow', { exact: true }).count()) !== 1) {
      errors.push('Sizing lab: at 128 loads the unchanged gate should break the slew limit');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '75-placement-sizing-128.png') });
    await checkNoOverflow(page, '/learn/placement/repair (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '76-placement-repair-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/placement/logs`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="tablist"][aria-label="File to read"]');
    await page.getByRole('button', { name: /Iteration \| Overflow/ }).click();
    await page.waitForTimeout(200);
    if ((await page.getByRole('heading', { name: 'The progress table', exact: true }).count()) !== 1) {
      errors.push('Placement log viewer did not explain the progress table');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '77-placement-log.png') });
    await page.getByRole('tab', { name: 'The metrics file', exact: true }).click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/placement/logs The metrics file (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '78-placement-metrics.png') });
    await page.getByText('Run it yourself (optional)').click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/placement/logs (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '79-placement-logs-full.png'), fullPage: true });
    console.log('Captured 70 to 79 placement and optimization screenshots');

    // 8g. Clock Tree topic (3 pages: the tree on the placement, arrival times from OpenSTA, the files of the flow)
    await page.goto(`${BASE_URL}/learn/clock-tree/tree`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    if ((await page.getByText('64.5 fF', { exact: true }).count()) < 1) {
      errors.push('Clock tree lab: the first step should show the 64.5 fF of clock inputs on the single net of gcd');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '80-clock-net.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(1).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] circle').count()) !== 5) {
      errors.push('Clock tree lab: gcd should show the 5 clock buffers the log reports');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '81-clock-tree.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(2).click();
    await page.waitForTimeout(150);
    if ((await page.getByText('6.6 ps', { exact: true }).count()) < 1) {
      errors.push('Clock tree lab: the last step should show the 6.6 ps of skew that OpenSTA reports for gcd');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '82-clock-timed.png') });
    await page.getByRole('radio', { name: 'riscv', exact: true }).click();
    await page.waitForTimeout(300);
    await checkNoOverflow(page, '/learn/clock-tree/tree (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '83-clock-tree-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/clock-tree/skew`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="radiogroup"][aria-label="Design"]');
    if ((await page.getByText('54.1 ps', { exact: true }).count()) < 1) {
      errors.push('Arrival lab: the processor core should show 54.1 ps of skew');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '84-clock-arrivals.png') });
    await page.getByRole('radio', { name: 'gcd', exact: true }).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, '85-clock-arrivals-gcd.png') });
    await checkNoOverflow(page, '/learn/clock-tree/skew (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '86-clock-skew-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/clock-tree/reports`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="tablist"][aria-label="File to read"]');
    await page.getByRole('tab', { name: 'The constraints', exact: true }).click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: /set_propagated_clock/ }).click();
    await page.waitForTimeout(200);
    if ((await page.getByRole('heading', { name: 'The one new line', exact: true }).count()) !== 1) {
      errors.push('Clock tree file viewer did not explain the propagated clock line');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '87-clock-sdc.png') });
    await page.getByRole('tab', { name: 'The timing report', exact: true }).click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/clock-tree/reports The timing report (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '88-clock-report.png') });
    await page.getByText('Run it yourself (optional)').click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/clock-tree/reports (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '89-clock-reports-full.png'), fullPage: true });
    console.log('Captured 80 to 89 clock tree screenshots');

    // 8h. Routing topic (3 pages: the global router's tiles, one net down to its wires, the files of the flow)
    await page.goto(`${BASE_URL}/learn/routing/global`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    if ((await page.getByText('11 x 11', { exact: true }).count()) < 1) {
      errors.push('Tile lab: the first step should show the 11 by 11 tiles of gcd');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '90-routing-tiles.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(1).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] circle').count()) !== 4) {
      errors.push('Tile lab: the corridor step should mark the 4 pins of net _020_ of gcd');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '91-routing-corridor.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(2).click();
    await page.getByRole('radio', { name: 'met2', exact: true }).click();
    await page.waitForTimeout(150);
    if ((await page.getByText('15/15', { exact: true }).count()) !== 1) {
      errors.push('Tile lab: met2 of gcd should show its one full crossing, 15 of 15 tracks');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '92-routing-load.png') });
    await page.getByRole('radio', { name: 'riscv', exact: true }).click();
    await page.waitForTimeout(300);
    await checkNoOverflow(page, '/learn/routing/global (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '93-routing-global-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/routing/detailed`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    await page.screenshot({ path: path.join(OUT_DIR, '94-routing-net-corridor.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(2).click();
    await page.waitForTimeout(150);
    if ((await page.getByText('2,553', { exact: true }).count()) < 1) {
      errors.push('Net lab: the last step should show the 2,553 vias the log reports for gcd');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '95-routing-net-vias.png') });
    if ((await page.getByText('7,255', { exact: true }).count()) < 1) {
      errors.push('Rounds chart: the processor core should start at 7,255 violations');
    }
    await checkNoOverflow(page, '/learn/routing/detailed (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '96-routing-detailed-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/routing/files`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="tablist"][aria-label="File to read"]');
    await page.getByRole('tab', { name: 'The DEF', exact: true }).click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: /ROUTED met1/ }).first().click();
    await page.waitForTimeout(200);
    if ((await page.getByRole('heading', { name: 'The wires', exact: true }).count()) !== 1) {
      errors.push('Routing file viewer did not explain the routed wires of the net');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '97-routing-def.png') });
    await page.getByRole('tab', { name: 'The detailed routing log', exact: true }).click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/routing/files The detailed routing log (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '98-routing-log.png') });
    await page.getByText('Run it yourself (optional)').click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/routing/files (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '99-routing-files-full.png'), fullPage: true });
    console.log('Captured 90 to 99 routing screenshots');

    // 8i. Timing topic, corners and variation (3 pages: three corners, margins on one check, the scene files)
    await page.goto(`${BASE_URL}/learn/timing/corners`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    await page.locator('ol[aria-label="Jump to a step"] button').nth(1).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] text', { hasText: 'slack -3.64 ns' }).count()) !== 1) {
      errors.push('Corner lab: the slow step should show the worst setup slack of gcd at the slow corner');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '100-corners-slow.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(3).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] text', { hasText: 'slack +0.35 ns' }).count()) !== 1) {
      errors.push('Corner lab: the hold step should show the worst hold slack of gcd at the fast corner');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '101-corners-hold.png') });
    await page.getByRole('radio', { name: 'riscv', exact: true }).click();
    await page.waitForTimeout(150);
    await checkNoOverflow(page, '/learn/timing/corners riscv (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '102-corners-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/timing/variation`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    await page.locator('ol[aria-label="Jump to a step"] button').nth(1).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, '103-variation-derate.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(2).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] text', { hasText: '20 ps given back' }).count()) !== 1) {
      errors.push('Margin lab: the last step should show the 20 ps given back for the shared clock path of gcd');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '104-variation-shared.png') });
    await page.getByRole('radio', { name: 'Setup, slow corner', exact: true }).click();
    await page.getByRole('radio', { name: '10%', exact: true }).click();
    await page.waitForTimeout(150);
    await checkNoOverflow(page, '/learn/timing/variation setup (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '105-variation-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/timing/files`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="tablist"][aria-label="File to read"]');
    await page.screenshot({ path: path.join(OUT_DIR, '106-scenes-script.png') });
    await page.getByRole('tab', { name: 'The timing report', exact: true }).click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: /clock reconvergence pessimism/ }).first().click();
    await page.waitForTimeout(200);
    if ((await page.getByRole('heading', { name: 'The shared clock path, given back', exact: true }).count()) !== 1) {
      errors.push('Timing file viewer did not explain the pessimism line of the report');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '107-scenes-report.png') });
    await page.getByRole('tab', { name: 'A library header', exact: true }).click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/timing/files A library header (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '108-scenes-liberty.png') });
    await page.getByText('Run it yourself (optional)').click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/timing/files (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '109-scenes-files-full.png'), fullPage: true });
    console.log('Captured 100 to 109 corner and variation screenshots');

    // 8j. Late Fixes topic (3 pages: one change through the layout, the repair in the timer, the files and reruns)
    await page.goto(`${BASE_URL}/learn/late-fixes/change-orders`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    await page.locator('ol[aria-label="Jump to a step"] button').nth(1).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, '110-change-requirement.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(2).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] rect[stroke-dasharray]').count()) !== 3) {
      errors.push('Change lab: the change step should outline the old position of the three cells that grew or moved');
    }
    if ((await page.locator('svg[role="img"] text', { hasText: 'fa_2' }).count()) !== 2) {
      errors.push('Change lab: the change step should label the two swapped cells with their new library cell');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '111-change-cells.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(4).click();
    await page.waitForTimeout(150);
    await checkNoOverflow(page, '/learn/late-fixes/change-orders disturbed (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '112-change-disturbed.png') });
    await page.screenshot({ path: path.join(OUT_DIR, '113-change-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/late-fixes/repair`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    if ((await page.locator('svg[role="img"] text', { hasText: 'slack -0.333 ns' }).count()) !== 1) {
      errors.push('Repair lab: the first step should show the slack of the slowest path before the repair');
    }
    await page.locator('ol[aria-label="Jump to a step"] button').nth(2).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] text', { hasText: ' to ' }).count()) !== 10) {
      errors.push('Repair lab: the change list step should list the ten swaps the timer tried');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '114-repair-candidates.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(3).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] text', { hasText: 'slack +0.047 ns' }).count()) !== 1) {
      errors.push('Repair lab: the last step should show the slack measured on the repaired layout');
    }
    await checkNoOverflow(page, '/learn/late-fixes/repair measured (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '115-repair-measured.png') });
    await page.screenshot({ path: path.join(OUT_DIR, '116-repair-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/late-fixes/reruns`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="tablist"][aria-label="File to read"]');
    await page.getByRole('tab', { name: 'The change list', exact: true }).click();
    await page.waitForTimeout(200);
    if ((await page.getByText('replace_cell _28_ sky130_fd_sc_hd__fa_2').count()) < 1) {
      errors.push('Late fix files: the change list tab should show the first line of the change list');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '117-reruns-change-list.png') });
    await page.getByRole('tab', { name: 'The log', exact: true }).click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/late-fixes/reruns The log (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '118-reruns-log.png') });
    await page.getByText('Run it yourself (optional)').click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/late-fixes/reruns (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '119-reruns-full.png'), fullPage: true });
    console.log('Captured 110 to 119 late fix screenshots');

    // 8k. Big Chips from Blocks topic (4 pages: a block from outside, memory macros, budgets at the pins, handoff files)
    await page.goto(`${BASE_URL}/learn/hierarchy/blocks`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    await page.locator('ol[aria-label="Jump to a step"] button').nth(1).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] text', { hasText: 'Nothing may be routed here' }).count()) !== 1) {
      errors.push('Block lab: the outline step should mark the inside of the block as blocked');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '120-block-abstract.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(2).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] text', { hasText: 'paths straight through' }).count()) !== 1) {
      errors.push('Block lab: the timing step should count the paths that lead straight through the block');
    }
    await checkNoOverflow(page, '/learn/hierarchy/blocks timing (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '121-block-timing.png') });
    await page.screenshot({ path: path.join(OUT_DIR, '122-block-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/hierarchy/macros`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    await page.locator('ol[aria-label="Jump to a step"] button').nth(1).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] text', { hasText: 'cells alone' }).count()) !== 1) {
      errors.push('Memory lab: the flip-flop step should draw the cell area of the flip-flop version');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '123-memory-flops.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(2).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] text', { hasText: 'Macro, ' }).count()) !== 4) {
      errors.push('Memory lab: the last step should chart the four memory macros');
    }
    await checkNoOverflow(page, '/learn/hierarchy/macros per bit (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '124-memory-per-bit.png') });
    await page.screenshot({ path: path.join(OUT_DIR, '125-memory-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/hierarchy/budgets`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="radiogroup"][aria-label="Design"]');
    if ((await page.locator('svg[role="img"] text', { hasText: 'not checked' }).count()) !== 2) {
      errors.push('Budget lab: as built, the two kinds of path that start at an input should be shown as not checked');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '126-budget-built.png') });
    await page.getByRole('radio', { name: '20%', exact: true }).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] text', { hasText: 'slack -5.74 ns' }).count()) !== 1) {
      errors.push('Budget lab: at 20% the straight-through path should show its slack');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '127-budget-20.png') });
    await page.getByRole('radio', { name: 'micro_pipe', exact: true }).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] text', { hasText: 'no such path' }).count()) !== 1) {
      errors.push('Budget lab: micro_pipe should show that it has no straight-through path');
    }
    await checkNoOverflow(page, '/learn/hierarchy/budgets micro_pipe (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '128-budget-registered.png') });
    await page.screenshot({ path: path.join(OUT_DIR, '129-budget-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/hierarchy/handoffs`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="tablist"][aria-label="File to read"]');
    await page.getByRole('tab', { name: 'The abstract', exact: true }).click();
    await page.waitForTimeout(200);
    if ((await page.getByText('SIZE 376.625 BY 376.625 ;').count()) < 1) {
      errors.push('Handoff files: the abstract tab should show the outline of the block');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '130-handoff-abstract.png') });
    await page.getByRole('tab', { name: 'The timing model', exact: true }).click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/hierarchy/handoffs The timing model (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '131-handoff-model.png') });
    await page.getByText('Run it yourself (optional)').click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/hierarchy/handoffs (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '132-handoff-full.png'), fullPage: true });
    console.log('Captured 120 to 132 hierarchy screenshots');

    // 8l. Modern Transistors & Manufacturing Rules topic (4 pages: fins, one design on two processes, rules, technology files)
    await page.goto(`${BASE_URL}/learn/modern-processes/fins`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    await page.getByRole('radio', { name: 'Fin', exact: true }).click();
    await page.waitForTimeout(150);
    if ((await page.getByText('3 sides', { exact: true }).count()) !== 1) {
      errors.push('Gate lab: the fin shape should report a gate on three sides of the channel');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '133-gate-fin.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(2).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] text', { hasText: /^\d fins$/ }).count()) !== 2) {
      errors.push('NAND lab: the widths step should mark the fins of both strips of the ASAP7 cell');
    }
    await page.locator('ol[aria-label="Jump to a step"]').scrollIntoViewIfNeeded();
    await checkNoOverflow(page, '/learn/modern-processes/fins widths (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '134-nand-widths.png') });
    await page.screenshot({ path: path.join(OUT_DIR, '135-fins-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/modern-processes/scaling`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    if ((await page.locator('svg[role="img"] text', { hasText: 'ASAP7, same scale' }).count()) !== 1) {
      errors.push('Die lab: the first step should draw both layouts to one scale');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '136-die-same-scale.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(1).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] text', { hasText: 'times enlarged' }).count()) !== 1) {
      errors.push('Die lab: the second step should enlarge the ASAP7 layout');
    }
    await checkNoOverflow(page, '/learn/modern-processes/scaling enlarged (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '137-die-enlarged.png') });
    await page.screenshot({ path: path.join(OUT_DIR, '138-scaling-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/modern-processes/rules`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    await page.locator('ol[aria-label="Jump to a step"] button').nth(1).click();
    await page.waitForTimeout(150);
    if ((await page.getByText('523 segments', { exact: true }).count()) !== 1) {
      errors.push('Wire lab: the SKY130 layout should count its wire segments against the preferred direction');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '139-wires-sky130.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(2).click();
    await page.waitForTimeout(150);
    if ((await page.getByText('0 segments', { exact: true }).count()) !== 1) {
      errors.push('Wire lab: the ASAP7 layout should have no wire against the preferred direction');
    }
    await checkNoOverflow(page, '/learn/modern-processes/rules ASAP7 (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '140-wires-asap7.png') });
    await page.screenshot({ path: path.join(OUT_DIR, '141-rules-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/modern-processes/tech-file`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="tablist"][aria-label="File to read"]');
    if ((await page.getByText('LAYER met1').count()) < 1) {
      errors.push('Technology files: the first tab should show met1 of SKY130');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '142-tech-sky130.png') });
    await page.getByRole('tab', { name: 'ASAP7, M2', exact: true }).click();
    await page.waitForTimeout(200);
    if ((await page.getByText('RECTONLY ;').count()) < 1) {
      errors.push('Technology files: the ASAP7 tab should show the rectangles-only rule of M2');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '143-tech-asap7.png') });
    await page.getByText('Run it yourself (optional)').click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/modern-processes/tech-file (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '144-tech-full.png'), fullPage: true });
    console.log('Captured 133 to 144 process screenshots');

    // 8m. Low-Power Techniques topic (4 pages: clock gating, power domains and supplies, cell flavours, power files)
    await page.goto(`${BASE_URL}/learn/low-power/clock-gating`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    if ((await page.getByText('19.6 mW', { exact: true }).count()) !== 1) {
      errors.push('Clock gating lab: the first step should give the power of the core as built');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '145-gating-plain.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(1).click();
    await page.waitForTimeout(150);
    if ((await page.getByText('Clock gating cell', { exact: true }).count()) !== 1) {
      errors.push('Clock gating lab: the gated layout should mark its clock gating cells');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '146-gating-gated.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(2).click();
    await page.waitForTimeout(150);
    if ((await page.getByText('with clock gating', { exact: true }).count()) !== 3) {
      errors.push('Clock gating lab: the last step should compare all three power groups before and after');
    }
    await checkNoOverflow(page, '/learn/low-power/clock-gating saving (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '147-gating-saving.png') });
    await page.screenshot({ path: path.join(OUT_DIR, '148-gating-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/low-power/power-domains`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    await page.locator('ol[aria-label="Jump to a step"] button').nth(1).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] text', { hasText: /^(sleep|iso_n)$/ }).count()) !== 2) {
      errors.push('Domain lab: the isolation step should label the two pins added by the power intent');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '149-domains-isolation.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(2).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] text', { hasText: 'switched off' }).count()) !== 1) {
      errors.push('Domain lab: the last step should show the block switched off');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '150-domains-off.png') });
    const supply = page.getByRole('radiogroup', { name: 'Supply voltage' });
    await supply.scrollIntoViewIfNeeded();
    await supply.getByRole('radio', { name: '1.8 V', exact: true }).click();
    await page.waitForTimeout(150);
    if ((await page.getByText('The supply the library was built for').count()) !== 1) {
      errors.push('Supply lab: the nominal supply should be described as the one the library was built for');
    }
    await supply.getByRole('radio', { name: '1.0 V', exact: true }).click();
    await page.waitForTimeout(150);
    if ((await page.getByText('Less energy, bought with speed').count()) !== 1) {
      errors.push('Supply lab: a supply below nominal should be described as less energy for less speed');
    }
    await checkNoOverflow(page, '/learn/low-power/power-domains supply (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '151-supply-low.png') });
    await page.screenshot({ path: path.join(OUT_DIR, '152-domains-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/low-power/cell-choice`, { waitUntil: 'networkidle' });
    const offered = page.getByRole('radiogroup', { name: 'Cells offered to the tools' });
    await offered.waitFor();
    await page.screenshot({ path: path.join(OUT_DIR, '153-flavours-regular.png') });
    await offered.getByRole('radio', { name: 'All three offered', exact: true }).click();
    await page.waitForTimeout(150);
    if ((await page.getByText('Fast cells only where they are needed').count()) !== 1) {
      errors.push('Flavour lab: the mixed build should be described as fast cells only where needed');
    }
    await checkNoOverflow(page, '/learn/low-power/cell-choice mixed (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '154-flavours-mixed.png') });
    await page.screenshot({ path: path.join(OUT_DIR, '155-flavours-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/low-power/power-files`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="tablist"][aria-label="File to read"]');
    if ((await page.getByText('create_power_domain PD_GCD').count()) < 1) {
      errors.push('Power files: the first tab should show the power intent');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '156-files-intent.png') });
    await page.getByRole('tab', { name: 'Power report', exact: true }).click();
    await page.waitForTimeout(200);
    if ((await page.getByText('finish report_power').count()) < 1) {
      errors.push('Power files: the report tab should show the power section of the final report');
    }
    await page.getByRole('tab', { name: 'Clock gate in the library', exact: true }).click();
    await page.waitForTimeout(200);
    if ((await page.getByText('clock_gating_integrated_cell').count()) < 1) {
      errors.push('Power files: the library tab should show the attribute that marks a clock gate');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '157-files-library.png') });
    await page.getByText('Run it yourself (optional)').click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/low-power/power-files (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '158-files-full.png'), fullPage: true });
    console.log('Captured 145 to 158 low-power screenshots');

    // 8n. Design for Test topic (4 pages: why test, scan chains, the cost, the files)
    await page.goto(`${BASE_URL}/learn/test/why-test`, { waitUntil: 'networkidle' });
    const faultPatterns = page.getByRole('radiogroup', { name: 'Input pattern, as A B C' });
    await faultPatterns.waitFor();
    if ((await faultPatterns.getByRole('radio').count()) !== 8) {
      errors.push('Defect lab: all eight input patterns should be offered');
    }
    const exposing = await faultPatterns.getByText('exposes it').count();
    if (exposing < 1 || exposing > 7) {
      errors.push(`Defect lab: some patterns should expose the fault and some should pass, got ${exposing} of 8`);
    }
    await page.screenshot({ path: path.join(OUT_DIR, '159-test-defect.png') });
    await page.getByRole('radio', { name: 'Held at 1', exact: true }).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, '160-test-defect-held-1.png') });
    const coverageDesign = page.getByRole('radiogroup', { name: 'Design' });
    await coverageDesign.scrollIntoViewIfNeeded();
    if ((await page.locator('svg[role="img"] text', { hasText: 'Pins only, random values' }).count()) !== 1) {
      errors.push('Coverage lab: the chart should carry a key for the test through the pins');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '161-test-coverage-gcd.png') });
    await coverageDesign.getByRole('radio', { name: 'Processor core', exact: true }).click();
    await page.waitForTimeout(150);
    if ((await page.getByRole('heading', { name: 'Quick through the pins, then a crawl', exact: true }).count()) !== 1) {
      errors.push('Coverage lab: the processor core should report how the test through the pins fares');
    }
    if ((await page.getByText('Pins only', { exact: true }).count()) !== 1) {
      errors.push('Coverage lab: the processor core should give the coverage reached through the pins alone');
    }
    await checkNoOverflow(page, '/learn/test/why-test (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '162-test-coverage-core.png') });
    await page.screenshot({ path: path.join(OUT_DIR, '163-test-why-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/test/scan-chains`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    if ((await page.locator('svg[role="img"] text', { hasText: /^scan (in|out|enable)$/ }).count()) !== 3) {
      errors.push('Scan lab: the layout should name the three pins added for scan');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '164-scan-chain.png') });
    await page.getByRole('radio', { name: 'By name', exact: true }).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, '165-scan-chain-by-name.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(1).click();
    await page.waitForTimeout(150);
    if ((await page.getByRole('slider', { name: 'Clock cycle' }).count()) !== 1) {
      errors.push('Scan lab: the shift step should offer a slider over the clock cycles');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '166-scan-shift-in.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(2).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, '167-scan-capture.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(3).click();
    await page.waitForTimeout(150);
    if ((await page.getByText('What the tester reads on scan out, first bit first').count()) !== 1) {
      errors.push('Scan lab: the last step should show the bits read on scan out');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '168-scan-shift-out.png') });
    const scanChain = page.getByRole('radiogroup', { name: 'Scan chain' });
    await scanChain.scrollIntoViewIfNeeded();
    await scanChain.getByRole('radio', { name: '6', exact: true }).click();
    await page.waitForTimeout(150);
    if ((await page.locator('svg[role="img"] text', { hasText: 'pc[16]' }).count()) !== 1) {
      errors.push('Core chains lab: the sixth chain should end at an output pin the design already had');
    }
    await checkNoOverflow(page, '/learn/test/scan-chains (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '169-scan-core-chain.png') });
    await page.screenshot({ path: path.join(OUT_DIR, '170-scan-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/test/test-cost`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="radiogroup"][aria-label="Design"]');
    if ((await page.getByText('+634', { exact: true }).count()) !== 1) {
      errors.push('Cost lab: the processor core should gain 634 cells with scan');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '171-test-cost-core.png') });
    await page.getByRole('radio', { name: 'gcd', exact: true }).click();
    await page.waitForTimeout(150);
    if ((await page.getByText('+10', { exact: true }).count()) !== 1) {
      errors.push('Cost lab: gcd should gain 10 cells with scan');
    }
    if ((await page.getByText(/LEC boundary mismatch/).count()) < 1) {
      errors.push('Cost page: the message of the equivalence check should be quoted');
    }
    await checkNoOverflow(page, '/learn/test/test-cost (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '172-test-cost-gcd.png') });
    await page.screenshot({ path: path.join(OUT_DIR, '173-test-cost-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/test/test-files`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="tablist"][aria-label="File to read"]');
    if ((await page.getByText('scan_replace').count()) < 1) {
      errors.push('Test files: the scan script should show the command that swaps the flip-flops');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '174-test-files-script.png') });
    await page.getByRole('tab', { name: 'Chain report', exact: true }).click();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT_DIR, '175-test-files-report.png') });
    await page.getByRole('tab', { name: 'Layout file', exact: true }).click();
    await page.waitForTimeout(200);
    if ((await page.getByText('SCANCHAINS 1 ;', { exact: true }).count()) < 1) {
      errors.push('Test files: the layout file should show its scan chain section');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '176-test-files-layout.png') });
    await page.getByRole('tab', { name: 'Scan flip-flop', exact: true }).click();
    await page.waitForTimeout(200);
    if ((await page.getByText('test_cell () {').count()) < 1) {
      errors.push('Test files: the library tab should show the group that describes the scan cell');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '177-test-files-library.png') });
    await page.getByText('Run it yourself (optional)').click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/test/test-files (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '178-test-files-full.png'), fullPage: true });
    console.log('Captured 159 to 178 design for test screenshots');

    // 8o. Tapeout and Fabrication topic (4 pages: stream-out, masks, wafer to package, the files)
    await page.goto(`${BASE_URL}/learn/tapeout/stream-out`, { waitUntil: 'networkidle' });
    await page.waitForSelector('ol[aria-label="Jump to a step"]');
    if ((await page.locator('svg[role="img"] text', { hasText: 'dfxtp_4' }).count()) !== 1) {
      errors.push('Stream lab: the placed view should name the flip-flop in the window');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '179-stream-placed.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(1).click();
    await page.waitForTimeout(150);
    if ((await page.getByRole('heading', { name: 'The router added wires and vias', exact: true }).count()) !== 1) {
      errors.push('Stream lab: the second step should show what place and route drew');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '180-stream-routed.png') });
    await page.locator('ol[aria-label="Jump to a step"] button').nth(2).click();
    await page.waitForTimeout(150);
    const streamLayers = page.getByRole('radiogroup', { name: 'Layers' });
    if ((await streamLayers.getByRole('radio').count()) !== 4) {
      errors.push('Stream lab: the merged view should offer all layers and three groups of them');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '181-stream-merged.png') });
    await streamLayers.getByRole('radio', { name: 'Transistors', exact: true }).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, '182-stream-transistors.png') });
    if ((await page.getByRole('rowheader', { name: /Higher metals/ }).count()) !== 1) {
      errors.push('Stream page: the layer table should end with the metals above metal 2');
    }
    await checkNoOverflow(page, '/learn/tapeout/stream-out (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '183-stream-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/tapeout/masks`, { waitUntil: 'networkidle' });
    const printLayer = page.getByRole('radiogroup', { name: 'Layer' });
    await printLayer.waitFor();
    const blur = page.getByRole('slider', { name: 'Blur' });
    await blur.fill('0');
    await page.waitForTimeout(150);
    if ((await page.getByRole('heading', { name: 'A perfect print', exact: true }).count()) !== 1) {
      errors.push('Print lab: with no blur the print should be the drawing');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '184-masks-sharp.png') });
    await blur.fill('80');
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, '185-masks-poly-blurred.png') });
    await blur.fill('120');
    await page.waitForTimeout(150);
    if ((await page.getByRole('heading', { name: 'Shapes are missing', exact: true }).count()) !== 1) {
      errors.push('Print lab: at the largest blur the narrowest polysilicon lines should be gone');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '186-masks-poly-gone.png') });
    await printLayer.getByRole('radio', { name: 'Contacts', exact: true }).click();
    await blur.fill('60');
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, '187-masks-contacts.png') });
    await checkNoOverflow(page, '/learn/tapeout/masks (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '188-masks-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/tapeout/wafer-to-package`, { waitUntil: 'networkidle' });
    const dieSide = page.getByRole('radiogroup', { name: 'Side of the die' });
    await dieSide.waitFor();
    const defects = page.getByRole('slider', { name: 'Defects on each cm2' });
    await defects.fill('0');
    await page.waitForTimeout(150);
    if ((await page.getByRole('heading', { name: 'Every die works', exact: true }).count()) !== 1) {
      errors.push('Wafer lab: with no defects every die should be good');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '189-wafer-clean.png') });
    await dieSide.getByRole('radio', { name: '20 mm', exact: true }).click();
    await defects.fill('30');
    await page.waitForTimeout(150);
    if ((await page.getByText('30%', { exact: true }).count()) !== 1) {
      errors.push('Wafer lab: a die of 4 cm2 at 0.30 defects on each cm2 should yield 30%');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '190-wafer-large-die.png') });
    await checkNoOverflow(page, '/learn/tapeout/wafer-to-package (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '191-wafer-full.png'), fullPage: true });

    await page.goto(`${BASE_URL}/learn/tapeout/tapeout-files`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[role="tablist"][aria-label="File to read"]');
    if ((await page.getByText('top_only_layout.write(out_file)').count()) < 1) {
      errors.push('Tapeout files: the merge script should show the line that writes the stream');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '192-tapeout-files-script.png') });
    await page.getByRole('tab', { name: 'Layout file', exact: true }).click();
    await page.waitForTimeout(200);
    if ((await page.getByText('PLACED ( 6440 29920 )').count()) < 1) {
      errors.push('Tapeout files: the layout file should show where the flip-flop is placed');
    }
    await page.getByRole('tab', { name: 'Layout stream', exact: true }).click();
    await page.waitForTimeout(200);
    if ((await page.getByText('XY 6440 29920').count()) < 1) {
      errors.push('Tapeout files: the stream should place the flip-flop at the coordinates of the layout file');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '193-tapeout-files-stream.png') });
    await page.getByRole('tab', { name: 'Merge log', exact: true }).click();
    await page.waitForTimeout(200);
    if ((await page.getByText('All LEF cells have matching GDS/OAS cells').count()) < 1) {
      errors.push('Tapeout files: the log should report that every cell found its drawing');
    }
    await page.screenshot({ path: path.join(OUT_DIR, '194-tapeout-files-log.png') });
    await page.getByText('Run it yourself (optional)').click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, '/learn/tapeout/tapeout-files (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '195-tapeout-files-full.png'), fullPage: true });
    console.log('Captured 179 to 195 tapeout screenshots');

    // 8p. Orientation, second page: the flow by the teams that run it
    await page.goto(`${BASE_URL}/learn/flow/teams`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');
    const teamsLab = page.locator('section', { has: page.locator('header h2') }).first();
    if ((await teamsLab.getByRole('button', { pressed: true }).count()) !== 1) {
      errors.push('/learn/flow/teams: exactly one team should be selected');
    }
    await teamsLab.screenshot({ path: path.join(OUT_DIR, '196-teams-physical-design.png') });
    await teamsLab.getByRole('button', { name: /Flow and tools/ }).click();
    await page.waitForTimeout(300);
    if ((await teamsLab.getByRole('heading', { name: 'Flow and tools' }).count()) !== 1) {
      errors.push('/learn/flow/teams: selecting a team should show it in the panel');
    }
    if ((await teamsLab.getByRole('button', { name: /Receives from it/ }).count()) !== 6) {
      errors.push('/learn/flow/teams: Flow and tools should hand to six teams');
    }
    await teamsLab.screenshot({ path: path.join(OUT_DIR, '197-teams-flow-and-tools.png') });
    await teamsLab.getByRole('link', { name: /Flow at a Glance/ }).click();
    await page.waitForURL('**/learn/flow/overview');
    await page.goBack({ waitUntil: 'networkidle' });
    await checkNoOverflow(page, '/learn/flow/teams (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '198-teams-full.png'), fullPage: true });
    console.log('Captured 196 to 198 team screenshots');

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

    // 8c. The last transistor page hands off across planned topics to the next written one
    const handoff = page.getByRole('link', { name: /^Next topic: / });
    if ((await handoff.count()) !== 1) errors.push('Last page of a topic should link to the next written topic');

    // 8d. Home now remembers the last course page, and the Topics menu reaches any page by part, then page
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    const continueLink = page.getByRole('link', { name: /^Continue: Transistors, The CMOS Pair/ });
    if ((await continueLink.count()) !== 1) errors.push('Home did not offer to continue at the last opened page');
    await page.screenshot({ path: path.join(OUT_DIR, '01b-home-continue.png') });
    await page.locator('button[aria-controls="topics-menu"]').click();
    // Parts switch on click only, never on hover
    const partsRail = page.locator('#topics-menu').getByRole('list', { name: 'Course parts' });
    await partsRail.getByRole('button', { name: /^Signoff/ }).hover();
    await page.waitForTimeout(200);
    if ((await page.locator('#topics-menu').getByRole('link', { name: /Where Power Goes/ }).count()) !== 0) {
      errors.push('Hovering a part in the Topics menu must not switch parts');
    }
    await partsRail.getByRole('button', { name: /^Signoff/ }).click();
    await page.waitForTimeout(200);
    await checkNoOverflow(page, 'Topics menu open (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '05-topics-menu.png') });
    await page.locator('#topics-menu').getByRole('link', { name: /Where Power Goes/ }).click();
    await page.waitForURL('**/learn/power/breakdown');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT_DIR, '14b-power-breakdown-full.png'), fullPage: true });
    console.log('Captured 01b-home-continue.png, 05-topics-menu.png, 14b-power-breakdown-full.png');

    // 8e. Old single-page chapter addresses still resolve
    await page.goto(`${BASE_URL}/chapter/timing`, { waitUntil: 'networkidle' });
    if (!page.url().endsWith('/learn/timing/paths')) errors.push(`/chapter/timing redirected to ${page.url()}`);

    // 9. Reference, Licenses, Explorer, then a narrow laptop sweep across every route
    await page.goto(`${BASE_URL}/reference`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');
    await checkNoOverflow(page, '/reference (1440px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '06-reference.png'), fullPage: true });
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
    const heights = [];
    for (const route of ROUTES) {
      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(250);
      await checkNoOverflow(page, `${route} (1024px)`, errors);
      const h1Count = await page.locator('h1').count();
      if (h1Count !== 1) errors.push(`${route} has ${h1Count} h1 headings (expected 1)`);
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      heights.push(`${String(height).padStart(6)} px  ${route}`);
    }
    await page.goto(`${BASE_URL}/learn/noise/coupling`, { waitUntil: 'networkidle' });
    await page.locator('button[aria-controls="topics-menu"]').click();
    await page.waitForTimeout(200);
    const openPart = page.locator('#topics-menu').getByRole('button', { name: /^Signoff/, pressed: true });
    if ((await openPart.count()) !== 1) errors.push('Topics menu should open on the part of the page being read');
    if ((await page.locator('#topics-menu a[aria-current="page"]').count()) !== 1) {
      errors.push('Topics menu should mark the page being read');
    }
    await checkNoOverflow(page, 'Topics menu open (1024px)', errors);
    await page.screenshot({ path: path.join(OUT_DIR, '05b-topics-menu-1024.png') });
    console.log(`PASS: Narrow 1024px overflow sweep completed across all ${ROUTES.length} routes.`);
    console.log('Page heights at 1024px:\n' + heights.join('\n'));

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
