const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || path.join(process.env.TEMP, 'school-ki2-check/node_modules/playwright'));
const root = path.resolve(__dirname, '..');
const output = path.join(process.env.TEMP, 'school-induktionslabor-check');

async function main() {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    const sources = fs.readdirSync(path.join(root, 'felder')).filter(file => file.endsWith('.html')).map(file => ({ file, html: fs.readFileSync(path.join(root, 'felder', file), 'utf8') }));
    const coverage = await page.evaluate(sources => {
      const rows = sources.map(source => {
        const doc = new DOMParser().parseFromString(source.html, 'text/html');
        return { file: source.file, solution: !!doc.querySelector('meta[name="musterloesung-source"]'), simulations: [...doc.querySelectorAll('[data-field-sim]')].map(node => ({ type: node.dataset.fieldSim, page: node.closest('[data-wb-page]')?.dataset.wbPage })) };
      });
      const types = [...new Set(rows.find(row => row.file === 'felder-simulationen.html').simulations.map(sim => sim.type))];
      const lessons = rows.filter(row => !row.solution && row.file !== 'felder-simulationen.html');
      return types.map(type => ({ type, lessons: lessons.flatMap(lesson => lesson.simulations.filter(sim => sim.type === type).map(sim => ({ file: lesson.file, page: sim.page }))) }));
    }, sources);
    assert.equal(coverage.length, 14);
    assert.deepEqual(coverage.filter(row => !row.lessons.length), [], 'Missing simulation in field lessons');
    const framePages = [
      ['felder/magnetische-felder.html', 7, 1440],
      ['felder/felder-simulationen.html', 3, 390],
      ['felder/felder-simulationen.html', 3, 320]
    ];
    await page.route('https://**/*', route => route.abort());
    for (const [file, number, width] of framePages) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(pathToFileURL(path.join(root, file)).href + '#page-' + number, { waitUntil: 'domcontentloaded' });
      const frame = page.locator(`section[data-wb-page="${number}"] [data-field-sim="loop-force"]`);
      await frame.waitFor();
      const role = name => frame.locator(`[data-role="${name}"]`);
      const set = (name, value) => role(name).fill(String(value));
      const forceY = () => role('force').locator('line').getAttribute('y2').then(Number);
      if (width < 500) await page.locator('.wb-hamburger').click();
      await page.locator(`.wb-page-list [data-wb-page="${number}"] .wb-nav-sim-badge`).waitFor();
      if (width < 500) await page.locator('.wb-page-list [data-wb-page="' + number + '"]').first().click();
      if (number === 3) {
        assert.ok(await frame.evaluate(node => Boolean(node.compareDocumentPosition(
          node.closest('section').querySelector('[data-field-sim="magnetic-trajectory"]')
        ) & Node.DOCUMENT_POSITION_FOLLOWING)));
      }
      await role('reverse-current').uncheck();
      await set('b', 100);
      await set('i', 2);
      await set('s', 10);
      assert.equal(await role('force-value').innerText(), '20 mN');
      const initialY = await forceY();
      assert.ok(initialY > 212);
      const initialMarks = await role('field-marks').locator('circle').count();
      const initialWire = await role('wire').getAttribute('d');
      await set('i', 4);
      assert.equal(await role('force-value').innerText(), '40 mN');
      assert.ok(await forceY() > initialY);
      await role('reverse-current').check();
      assert.ok(await forceY() < 212);
      assert.equal(await role('force-value').innerText(), '40 mN');
      await set('b', 0);
      assert.equal(await role('force-value').innerText(), '0 mN');
      assert.ok(await role('force').isHidden());
      assert.equal(await role('field-marks').locator('circle').count(), 0);
      assert.ok(await role('electron-left').evaluate(node => getComputedStyle(node).display !== 'none'));
      await set('i', 2);
      await set('b', 50);
      assert.ok(await role('field-marks').locator('circle').count() < initialMarks);
      assert.equal(await role('force-value').innerText(), '10 mN');
      await set('s', 20);
      assert.equal(await role('force-value').innerText(), '20 mN');
      assert.notEqual(await role('wire').getAttribute('d'), initialWire);
      assert.ok(await frame.evaluate(node =>
        [...node.querySelectorAll('svg,input,.loop-force-readout')].every(element => {
          const box = element.getBoundingClientRect();
          return box.left >= 0 && box.right <= innerWidth + 1;
        })
      ));
      await frame.screenshot({path: path.join(output, `rahmenkraft-${width}.png`)});
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    const markupModes = await page.evaluate(sources => {
      const modes = file => [...new DOMParser().parseFromString(sources.find(s => s.file === file).html, 'text/html').querySelectorAll('[data-field-sim="induction-lab"] [data-role="mode"] option')].map(n => n.value);
      return { overview: modes('felder-simulationen.html'), lesson: modes('induktion.html') };
    }, sources);
    assert.deepEqual(markupModes.lesson, markupModes.overview);

    await page.goto(pathToFileURL(path.join(root, 'felder/induktion.html')).href, { waitUntil: 'domcontentloaded' });
    await page.locator('.wb-page-list [data-wb-page="6"]').evaluate(node => node.click());
    assert.equal(await page.locator('.wb-page-list [data-wb-page="6"] .wb-nav-sim-badge').count(), 1);
    const lab = page.locator('[data-field-sim="induction-lab"]');
    assert.equal(await lab.getAttribute('data-field-induction-mounted'), '1');
    const values = async () => {
      const readout = await lab.locator('[data-role="readout"]').innerText();
      const number = pattern => Number(readout.match(pattern)[1].replace(',', '.'));
      return { phi: number(/A⊥ = ([-\d,.]+) mWb/), voltage: number(/dΦ\/dt = ([-\d,.]+) mV/) };
    };
    const results = [];
    for (const mode of markupModes.lesson) {
      await lab.locator('[data-role="reset"]').click();
      await lab.locator('[data-role="mode"]').selectOption(mode);
      const before = await lab.locator('canvas').evaluate(canvas => canvas.toDataURL());
      await lab.locator('[data-role="play"]').click();
      await page.waitForTimeout(mode === 'translate' ? 2400 : 650);
      await lab.locator('[data-role="play"]').click();
      assert.equal(await lab.locator('[data-role="play"]').innerText(), 'Start');
      const after = await lab.locator('canvas').evaluate(canvas => canvas.toDataURL());
      assert.notEqual(after, before, `${mode}: canvas does not move`);
      const original = await values();
      assert.ok(Math.abs(original.voltage) > .01, `${mode}: no induced voltage during change`);
      await lab.locator('[data-role="turns"]').fill('40');
      await lab.locator('[data-role="turns"]').dispatchEvent('input');
      const doubled = await values();
      assert.ok(Math.abs(doubled.voltage - 2 * original.voltage) < .003, `${mode}: turns factor`);
      assert.equal(doubled.phi, original.phi);
      await lab.locator('[data-role="direction"]').selectOption('in');
      const reversed = await values();
      assert.ok(Math.abs(reversed.voltage + doubled.voltage) < .002, `${mode}: voltage sign`);
      assert.ok(Math.abs(reversed.phi + doubled.phi) < .0002, `${mode}: flux sign`);
      results.push({ mode, original, doubled, reversed });
    }
    await lab.locator('[data-role="reset"]').click();
    const tasks = page.locator('section[data-wb-page="6"] .wb-heft-task');
    assert.equal(await tasks.count(), 4);
    const tip = tasks.first().locator('.wb-heft-tip');
    await tip.locator('summary').click();
    assert.equal(await tip.evaluate(node => node.open), true);
    assert.match(await tip.locator('p').innerText(), /vom Feld durchsetzte/);

    for (const width of [1440, 820, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const theme of ['default', 'dark', 'dark-blue']) {
        await page.locator('.wb-theme-select').selectOption(theme, { force: true });
        const issues = await lab.evaluate(lab => [...lab.querySelectorAll('canvas,input,select,button,[data-role="readout"]')].flatMap(node => {
          const rect = node.getBoundingClientRect(), parent = lab.getBoundingClientRect();
          return rect.left < parent.left - 1 || rect.right > parent.right + 1 || rect.right > innerWidth + 1 ? [node.outerHTML.slice(0, 100)] : [];
        }));
        assert.deepEqual(issues, [], `${width}px ${theme}`);
        await lab.locator('canvas').scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(output, `induktionslabor-${width}-${theme}.png`) });
      }
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify({ coverage, results, errors }, null, 2));
    console.log(JSON.stringify({ coverage, modesTested: results.length, errors }, null, 2));
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
