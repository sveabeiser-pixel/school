const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL, fileURLToPath} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || path.join(process.env.TEMP, 'school-laengsfeld-check/node_modules/playwright'));
const root = path.resolve(__dirname, '../nwt/huehnerstall');
const url = name => pathToFileURL(path.join(root, name)).href;

async function main() {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:920}});
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url('gruppe-b.html'));
    const list = page.locator('#groupb-checklist');
    const boxes = list.getByRole('checkbox');
    assert.equal(await boxes.count(), 14);
    assert.match(await list.locator('output').innerText(), /^0 von 14/);
    await boxes.nth(0).check();
    await boxes.nth(4).check();
    assert.match(await list.locator('output').innerText(), /^2 von 14/);
    await page.reload();
    assert.equal(await boxes.nth(0).isChecked(), true);
    assert.equal(await boxes.nth(4).isChecked(), true);
    assert.equal(await list.locator('progress').evaluate(node => node.value), 2);
    await boxes.nth(4).uncheck();
    assert.match(await list.locator('output').innerText(), /^1 von 14/);

    const nav = number => page.locator(`.wb-page-list [data-wb-page="${number}"]`).evaluate(node => node.click());
    for (const width of [1440,390,320]) {
      await page.setViewportSize({width,height:920});
      if (width === 390) await page.locator('.wb-theme-select').selectOption('dark', {force:true});
      for (let n=1;n<=9;n++) {
        await nav(n);
        const section = page.locator(`.wb-content section[data-wb-page="${n}"]`);
        assert.equal(await section.isVisible(), true);
        assert.ok(await section.evaluate(el => el.scrollWidth <= el.clientWidth + 2), `Overflow at ${width} on page ${n}`);
      }
    }
    await nav(8);
    const puzzle = page.locator('[data-p2-id="groupb_wege"]');
    for (const n of [1,2]) {
      for (const side of ['L','R']) await puzzle.locator(`[data-side="${side}"][data-pair="${n}"]`).press('Enter');
    }
    await puzzle.locator('[data-check]').click();
    assert.equal(await puzzle.locator('.p2-joined.p2-ok').count(),2);

    const links = await page.locator('.wb-content a[download]').evaluateAll(nodes => nodes.map(node => node.href));
    assert.equal(links.length,10);
    for (const link of links) assert.ok(fs.existsSync(fileURLToPath(link)),link);
    await page.goto(url('gruppe-b-laterne97.html') + '#page-4');
    assert.equal(await page.locator('[data-solution="groupb_testspur"]').isVisible(), true);
    assert.equal(await page.locator('textarea:visible,.wb-submit-btn:visible,#groupb-checklist').count(),0);
    assert.deepEqual(errors,[]);
    console.log('14-Punkte-Checkliste, Speicherung, Navigation, Paaraufgabe, Downloads und Musterlösung geprüft.');
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode=1; });
