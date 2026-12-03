const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL, fileURLToPath} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || path.join(process.env.TEMP, 'school-laengsfeld-check/node_modules/playwright'));
const root = path.resolve(__dirname, '../nwt/huehnerstall');
const url = name => pathToFileURL(path.join(root, name)).href;

async function check() {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const nav = number => page.locator(`.wb-page-list [data-wb-page="${number}"]`).evaluate(node => node.click());
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({width, height:920});
      await page.goto(url('gruppe-a.html'));
      const number = page.locator('[data-wb-pagenow]');
      await page.locator('.coop-route a[href="#page-2"]').click();
      assert.equal(await number.textContent(), '2');
      if (width === 390) await page.locator('.wb-theme-select').selectOption('dark', {force:true});
      for (let n = 1; n <= 8; n++) {
        await nav(n);
        assert.equal(await number.textContent(), String(n));
        const section = page.locator(`.wb-content section[data-wb-page="${n}"]`);
        assert.equal(await section.isVisible(), true);
        assert.ok(await section.evaluate(el => el.scrollWidth <= el.clientWidth + 2), `Overflow: ${width}, page ${n}`);
      }
    }
    await nav(7);
    const puzzle = page.locator('[data-p2-id="groupa_datenwege"]');
    for (const n of [1, 2, 3]) {
      for (const side of ['L','R']) await puzzle.locator(`[data-side="${side}"][data-pair="${n}"]`).press('Enter');
    }
    await puzzle.locator('[data-check]').click();
    assert.equal(await puzzle.locator('.p2-joined.p2-ok').count(), 3);
    const links = await page.locator('.wb-content a[download]').evaluateAll(nodes => nodes.map(node => node.href));
    assert.equal(links.length, 10);
    for (const link of links) assert.ok(fs.existsSync(fileURLToPath(link)), link);
    await page.goto(url('gruppe-a-anker64.html') + '#page-7');
    assert.equal(await page.locator('[data-solution="groupa_datenwege"]').isVisible(), true);
    assert.equal(await page.locator('textarea:visible,.wb-submit-btn:visible').count(), 0);

    let row = null, failed = false;
    await page.route('https://coop.test/', route => route.fulfill({path:path.join(root,'material/gruppe-a/anzeige.html'),contentType:'text/html; charset=utf-8'}));
    await page.route('https://coop.test/api/aktuell', route => route.fulfill({status:failed ? 503 : 200, body:JSON.stringify(row), contentType:'application/json'}));
    await page.goto('https://coop.test/');
    await page.getByText('Noch keine Messdaten verfügbar.', {exact:true}).waitFor();
    row = {temperature_c:21.5, humidity_pct:53, light_raw:1470, received_at_utc:new Date().toISOString()};
    await page.reload();
    await page.getByText('Messwerte aktuell.').waitFor();
    assert.match(await page.locator('#temperature').innerText(), /21,5/);
    row.received_at_utc = new Date(Date.now() - 180000).toISOString();
    await page.reload();
    await page.getByText('Messwerte veraltet.').waitFor();
    failed = true;
    await page.reload();
    await page.getByText('Abruf fehlgeschlagen.').waitFor();
    assert.deepEqual(errors, []);
    console.log('Lernroute, Paaraufgabe, Downloads, Musterlösung und Statusanzeige geprüft.');
  } finally { await browser.close(); }
}

check().catch(error => { console.error(error); process.exitCode = 1; });
