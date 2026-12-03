const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const output = path.join(process.env.TEMP, 'school-lorentzkraft-check');

function server() {
  return http.createServer((req, res) => {
    let file;
    try { file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname)); }
    catch { res.writeHead(400).end(); return; }
    if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    if (file === root) file = path.join(root, 'index.html');
    fs.readFile(file, (error, data) => {
      if (error) { res.writeHead(404).end(); return; }
      const type = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'}[path.extname(file)] || 'application/octet-stream';
      res.writeHead(200, {'Content-Type':type,'Cache-Control':'no-store'}).end(data);
    });
  });
}

async function check() {
  const {chromium} = require(process.env.PLAYWRIGHT_MODULE || path.join(process.env.TEMP, 'school-laengsfeld-check/node_modules/playwright'));
  fs.mkdirSync(output, {recursive:true});
  const host = server();
  await new Promise(resolve => host.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${host.address().port}`;
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true});
  const errors = [];
  try {
    const page = await browser.newPage({viewport:{width:1440,height:1000}});
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://**/*', route => route.abort());
    await page.goto(base + '/felder/magnetische-felder.html#page-6', {waitUntil:'domcontentloaded'});
    await page.waitForSelector('section[data-wb-page="6"] [data-lorentz-mounted="1"]');
    await page.clock.install();
    const moving = page.locator('[data-field-sim="lorentz-moving-rod"]');
    const current = page.locator('[data-field-sim="lorentz-current-wire"]');
    const subscripts = lab => lab.locator('.lorentz-stage sub').allTextContents();
    assert.deepEqual(await subscripts(moving), ['AB','A','B','AB','⊥','el','L']);
    assert.deepEqual(await subscripts(current), ['Leiter','Leiter']);
    const role = (lab, name) => lab.locator(`[data-role="${name}"]`);
    const read = (lab, key) => lab.getAttribute('data-' + key).then(Number);
    async function set(lab, name, value) {
      await role(lab,name).evaluate((node, value) => { node.value = value; node.dispatchEvent(new Event('input',{bubbles:true})); }, String(value));
    }
    async function action(lab, name) { await role(lab,name).evaluate(node => node.click()); }
    assert.equal(await page.locator('.wb-page-list [data-wb-page="6"] .wb-nav-sim-badge').count(), 1);
    const titles = await page.locator('.wb-content section[data-wb-page]').evaluateAll(nodes => nodes.map(node => node.dataset.wbPageTitle));
    assert.equal(titles[4], 'Lorentzkraft'); assert.equal(titles[5], 'Lorentzkraft-Labor'); assert.equal(titles[6], 'Flussdichte');

    await action(moving,'drive-toggle'); await page.clock.runFor(2000);
    assert.ok(Math.abs(await read(moving,'voltage') + .02) < .0001, 'Right, B down: A negative, -20mV');
    assert.match(await role(moving,'result').innerText(), /A/);
    const pixels = await role(moving,'canvas').evaluate(canvas => {
      const bytes = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      let blue = 0, ink = 0;
      for (let i=0;i<bytes.length;i+=4) { if(bytes[i+2]>150&&bytes[i]<80&&bytes[i+1]<150)blue++; if(bytes[i]<150)ink++; }
      return {blue,ink};
    });
    assert.ok(pixels.blue>30&&pixels.ink>300, 'Canvas renders blue electrons, rod and field');
    await set(moving,'drive',-1); await page.clock.runFor(2000);
    assert.ok(Math.abs(await read(moving,'voltage') - .02)<.0001, 'Left reverses separation');
    await set(moving,'direction',1); await page.clock.runFor(2000);
    assert.ok(Math.abs(await read(moving,'voltage') + .02)<.0001, 'Left, B up: A negative');
    await set(moving,'drive','up'); await page.clock.runFor(2000);
    assert.ok(Math.abs(await read(moving,'voltage'))<.0001, 'Parallel motion: no voltage');
    await set(moving,'drive',1); await set(moving,'direction',-1); await set(moving,'field',1); await set(moving,'amount',2); await set(moving,'length',20);
    await page.clock.runFor(2400);
    assert.ok(Math.abs(await read(moving,'voltage') + .4)<.0001, 'Full range: correct 400mV, despite limited visual separation');
    await action(moving,'pause');
    const frozen = await read(moving,'voltage'); await page.clock.runFor(500);
    assert.equal(await read(moving,'voltage'), frozen, 'Pause holds charge distribution');
    await action(moving,'pause'); await action(moving,'drive-toggle'); await page.clock.runFor(2400);
    assert.ok(Math.abs(await read(moving,'voltage'))<.0001, 'Stopping motion discharges open rod');
    await action(moving,'reset'); await set(moving,'field',0); await action(moving,'drive-toggle'); await page.clock.runFor(500);
    assert.equal(await read(moving,'voltage'),0, 'Zero field'); await action(moving,'reset');

    await action(current,'drive-toggle');
    assert.ok(Math.abs(await read(current,'force')-.04)<1e-10, 'A to B, B down: force right 40mN');
    assert.equal(await role(current,'result').innerText(),'B → A');
    const before = await role(current,'detail').evaluate(node=>node.toDataURL());
    await page.clock.runFor(300);
    assert.notEqual(await role(current,'detail').evaluate(node=>node.toDataURL()),before,'Current electrons really move');
    await set(current,'amount',4); assert.ok(Math.abs(await read(current,'force')-.08)<1e-10,'Double current');
    await set(current,'drive',-1); assert.ok(await read(current,'force')<0,'Reverse electrons reverses force');
    await set(current,'direction',1); assert.ok(await read(current,'force')>0,'Double reversal retains force');
    await set(current,'orientation','parallel'); assert.equal(await read(current,'force'),0,'Parallel wire');
    assert.match(await role(current,'endpoints').innerText(),/unten/);
    await action(current,'reset');
    for (const lab of [moving,current]) {
      assert.equal(await role(lab,'preset').count(),0,'Only direct settings are shown');
      const cases = lab===moving ? [['-1','-1',null,.02],['1','-1',null,-.02],['up','-1',null,0],['-1','1',null,-.02]] :
        [['1','-1','cross',.04],['-1','-1','cross',-.04],['1','1','cross',-.04],['1','-1','parallel',0]];
      for (const [drive,direction,orientation,expected] of cases) {
        await action(lab,'reset');
        await role(lab,'drive').selectOption(drive);
        await role(lab,'direction').selectOption(direction);
        if (orientation) await role(lab,'orientation').selectOption(orientation);
        await action(lab,'drive-toggle'); await page.clock.runFor(1800);
        const result = lab===moving ? await read(lab,'voltage') : await read(lab,'force');
        assert.ok(Math.abs(result-expected)<.0001,`Worksheet case ${drive}, ${direction}, ${orientation}: ${result}, expected ${expected}`);
      }
      await action(lab,'reset'); await action(lab,'drive-toggle');
    }
    await page.clock.runFor(2000);
    for (const width of [1440,820,390,320]) {
      await page.setViewportSize({width,height:1000});
      for(const theme of ['default','dark','dark-blue']) {
        await page.locator('.wb-theme-select').selectOption(theme,{force:true});
        await page.clock.runFor(70);
        const overflow = await page.locator('[data-lorentz-mounted]').evaluateAll(labs => labs.flatMap(lab => [...lab.querySelectorAll('canvas,input,select,button,dd')].filter(node => {
          const r=node.getBoundingClientRect(),p=lab.getBoundingClientRect();return r.left<p.left-1||r.right>p.right+1||r.right>innerWidth+1;
        }).map(node=>node.outerHTML.slice(0,100))));
        assert.deepEqual(overflow,[],`${width}px ${theme}`);
        if(theme==='default'||width===390) {
          await role(moving,'canvas').screenshot({path:path.join(output,`moving-${width}-${theme}.png`)});
          if(width===390) await role(moving,'detail').screenshot({path:path.join(output,`detail-${width}-${theme}.png`)});
        }
      }
      await role(current,'canvas').screenshot({path:path.join(output,`current-${width}.png`)});
    }
    await page.goto(base+'/felder/felder-simulationen.html#page-3',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('section[data-wb-page="3"] [data-lorentz-mounted]');
    assert.equal(await page.locator('section[data-wb-page="3"] [data-lorentz-mounted]').count(),2);
    assert.equal(await page.locator('section[data-wb-page="3"] [data-field-sim]').first().getAttribute('data-field-sim'),'lorentz-moving-rod');
    assert.equal(await page.locator('.wb-page-list [data-wb-page="3"] .wb-nav-sim-badge').count(),1);
    await page.goto(require('node:url').pathToFileURL(path.join(root,'felder/magnetische-felder.html')).href+'#page-6',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('section[data-wb-page="6"] [data-lorentz-mounted]');
    const trace = page.locator('section[data-wb-page="6"] [data-wb-type="trace"]');
    assert.equal(await trace.locator('.wb-trace-input').count(),4);
    for(const [i,answer] of ['A','B','keines','A'].entries()) await trace.locator('.wb-trace-input').nth(i).fill(answer);
    await trace.getByRole('button',{name:'Überprüfen',exact:true}).evaluate(node=>node.click());
    assert.equal(await trace.locator('.wb-trace-input.is-correct').count(),4,'Trace accepts all physically correct ends');
    const quiz = page.locator('section[data-wb-page="6"] [data-wb-type="mcq"]');
    assert.equal(await quiz.locator('input[type="checkbox"]').count(),5,'Multiple correct answers can be selected');
    for(const source of ['magnetische-felder-teetasse46','felder-simulationen-hausschuh19']) {
      await page.goto(base+'/felder/'+source+'.html',{waitUntil:'domcontentloaded'});
      assert.equal(await page.locator('[data-field-sim],textarea').count(),0,'Solutions stay static');
      assert.equal(await page.locator('.wb-submit-btn').evaluateAll(nodes=>nodes.filter(node=>node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden').length),0,'No visible solution submission');
    }
    assert.deepEqual(errors,[]);
    console.log('Lorentzkraft: 8 Arbeitsblattfälle, Vorzeichen, Kraft- und Spannungswerte, Nullfälle, Pause/Stopp, Elektronenanimation, 4 Bildschirmbreiten, 3 Designs, SIM und Musterlösungen geprüft.');
    console.log('Screenshots: '+output);
  } finally { await browser.close(); await new Promise(resolve=>host.close(resolve)); }
}

check().catch(error=>{console.error(error);process.exitCode=1;});
