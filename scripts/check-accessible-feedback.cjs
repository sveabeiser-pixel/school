const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || path.join(process.env.TEMP, 'school-laengsfeld-check/node_modules/playwright'));
const root = path.resolve(__dirname,'..');
const output = path.join(process.env.TEMP,'school-accessible-feedback-check');

async function main(){
  fs.mkdirSync(output,{recursive:true});
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  const page = await browser.newPage({viewport:{width:1440,height:1000}});
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  try{
    await page.setContent(`<!doctype html><html lang="de"><head><meta charset="utf-8"><base href="${pathToFileURL(root+path.sep).href}"><title>Feedback-Test</title></head><body><main class="wb-book" data-theme="default" id="stage"></main></body></html>`);
    await page.addStyleTag({path:path.join(root,'assets/allgemeines_format.css')});
    await page.addStyleTag({content:'html,body{height:auto;overflow:auto}.wb-book{height:auto;min-height:100vh;display:block;padding:18px;box-sizing:border-box}.test-block{max-width:900px;margin:0 auto 24px}.p2-joined{max-width:100%}.wb-book .p2 .p2-joined .p2-piece{min-width:0;flex:1}.pudding-drop{position:relative;min-height:60px}.test-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}'});
    await page.addScriptTag({path:path.join(root,'assets/allgemeines_format.js')});
    await page.evaluate(()=>{
      window.tests={};
      const add=(id,instance)=>{const wrap=document.createElement('section');wrap.className='test-block';wrap.id=id;wrap.append(instance.node);document.getElementById('stage').append(wrap);tests[id]=instance;};
      const questions=[0,1].map(index=>({text:'Frage '+(index+1),choices:[{id:'yes',label:'Ja'},{id:'no',label:'Nein'}],correct:['yes'],explain:'Die richtige Antwort ist Ja.'}));
      add('mcq',SBBlocks.createMCQ({id:'a11y-mcq',title:'Auswahl',questions,shuffleChoices:false,requireComplete:false}));
      add('verify',SBBlocks.createVerify({id:'a11y-verify',title:'Wahr oder falsch',questions:[{text:'Aussage eins',answer:true},{text:'Aussage zwei',answer:false}],requireComplete:false}));
      add('cloze',SBBlocks.createCloze({id:'a11y-cloze',title:'Lückentext',bank:['A','B','C'],segments:[{t:'text',v:'Zuerst '},{t:'gap',a:'A'},{t:'text',v:', dann '},{t:'gap',a:'B'}],requireComplete:false}));
      add('order',SBBlocks.createOrder({id:'a11y-order',title:'Reihenfolge',items:['Start','Mitte','Ende'],requireComplete:false}));
      add('categorize',SBBlocks.createCategorize({id:'a11y-cat',title:'Kategorien',categories:[{id:'in',title:'Eingang'},{id:'out',title:'Ausgang'}],items:[{id:'a',label:'Taster',category:'in'},{id:'b',label:'LED',category:'out'}]}));
      add('trace',SBBlocks.createTrace({id:'a11y-trace',title:'Ablaufspur',columns:[{label:'Schritt'},{label:'Wert',hint:'Zahl ohne Einheit.'}],rows:[{cells:[{given:'1'},{answers:['2']}]},{cells:[{given:'2'},{answers:['3']}]}],requireComplete:false}));
      const puzzle=document.createElement('section');puzzle.id='pairs';puzzle.className='p2 test-block';puzzle.dataset.p2='';puzzle.dataset.p2Id='a11y-pairs';
      puzzle.innerHTML='<div class="p2-banks"><div data-left-bank></div><div data-right-bank></div></div><div data-solved></div><button data-check>Prüfen</button><button data-reset>Zurücksetzen</button><div data-score></div>';
      for(let i=1;i<=3;i++)for(const side of ['L','R']){const piece=document.createElement('div');piece.className='p2-piece '+(side==='L'?'p2-left':'p2-right');piece.dataset.side=side;piece.dataset.pair=String(i);piece.textContent=side+i;puzzle.querySelector(side==='L'?'[data-left-bank]':'[data-right-bank]').append(piece);}
      document.getElementById('stage').append(puzzle);SBPuzzle2.mountOne(puzzle);
      const legacy=document.createElement('section');legacy.className='test-block';legacy.id='legacy';legacy.innerHTML='<div class="test-fields"><label>Ältere Ablaufspur<input data-trace aria-describedby="existing-help"></label><label>Auswahl<select class="wb-trace-input"><option>Antwort</option></select></label></div><p id="existing-help">Vorhandener Hinweis bleibt erhalten.</p><button data-bug-line="2">if (x &gt; 5);</button><div class="pudding-drop"><span class="pudding-chip">Schritt</span></div><div class="check-number"><div class="feedback">Prüfergebnis</div></div>';
      document.getElementById('stage').append(legacy);
    });
    assert.equal(await page.locator('[data-wb-grade]').count(),0,'No answers revealed before checking');
    await page.evaluate(()=>{
      const q=(selector)=>document.querySelector(selector);
      const move=(from,to)=>q(to).append(q(from));
      q('#mcq .wb-q:nth-child(1) input[value="yes"]').checked=true;
      q('#mcq .wb-q:nth-child(2) input[value="no"]').checked=true;
      q('#verify .wb-q:nth-child(1) input[value="true"]').checked=true;
      q('#verify .wb-q:nth-child(2) input[value="true"]').checked=true;
      const gaps=document.querySelectorAll('#cloze .wb-gap');gaps[0].append(q('#cloze .wb-chip[data-token="A"]'));gaps[1].append(q('#cloze .wb-chip[data-token="C"]'));
      const drops=document.querySelectorAll('#order .wb-order-drop');['Start','Ende','Mitte'].forEach((label,i)=>drops[i].append(q('#order .wb-order-chip[data-id="'+label+'"]')));
      move('#categorize .wb-categorize-chip[data-id="a"]','#categorize .wb-categorize-zone[data-category="in"] .wb-categorize-zone-body');
      move('#categorize .wb-categorize-chip[data-id="b"]','#categorize .wb-categorize-zone[data-category="in"] .wb-categorize-zone-body');
      const fields=document.querySelectorAll('#trace .wb-trace-input');fields[0].value='2';fields[1].value='99';
      window.scores=Object.fromEntries(Object.entries(tests).map(([id,instance])=>[id,instance.check()]));
      [[1,1],[2,3],[3,2]].forEach(([left,right])=>{q('#pairs [data-side="L"][data-pair="'+left+'"]').click();q('#pairs [data-side="R"][data-pair="'+right+'"]').click();});q('#pairs').__p2.check();
      q('#legacy [data-trace]').classList.add('is-wrong');q('#legacy select').classList.add('is-correct');q('#legacy [data-bug-line]').classList.add('is-right');q('#legacy .pudding-drop').classList.add('bad');q('#legacy .feedback').classList.add('wrong');
    });
    await page.waitForTimeout(50);
    for(const [id,total] of [['mcq',2],['verify',2],['cloze',2],['order',3],['categorize',2],['trace',2],['pairs',3]]){
      const nodes=page.locator('#'+id+' [data-wb-grade]');
      assert.equal(await nodes.count(),total,id);
      assert.equal(await page.locator('#'+id+' [data-wb-grade="correct"]').count(),1,id+' correct');
      assert.equal(await page.locator('#'+id+' [data-wb-grade="wrong"]').count(),total-1,id+' wrong');
      for(const state of ['correct','wrong']){
        const node=page.locator('#'+id+' [data-wb-grade="'+state+'"]').first();
        const details=await node.evaluate(el=>({tag:el.tagName,border:getComputedStyle(el).borderStyle,width:parseFloat(getComputedStyle(el).borderWidth),before:getComputedStyle(el,'::before').content,after:getComputedStyle(el,'::after').content,description:el.getAttribute('aria-describedby'),invalid:el.getAttribute('aria-invalid'),badge:el.nextElementSibling?.classList.contains('wb-grade-field-result')?el.nextElementSibling.textContent:''}));
        assert.equal(details.border,state==='wrong'?'dashed':'solid');assert.ok(details.width>=2);
        assert.match(details.description,new RegExp('wb-grade-'+state+'-description'));
        if(['INPUT','SELECT','TEXTAREA'].includes(details.tag)){
          assert.equal(details.invalid,String(state==='wrong'));assert.ok(details.badge.includes(state==='wrong'?'✗ Falsch':'✓ Richtig'));
        }else assert.ok((id==='mcq'||id==='verify'?details.before:details.after).includes(state==='wrong'?'✗':'✓'),id);
      }
    }
    assert.equal(await page.locator('#categorize .wb-categorize-chip[data-id="a"]').textContent(),'Taster','Symbols must not pollute answer/export text');
    assert.equal((await page.locator('#cloze .wb-gap').first().textContent()).trim(),'A');
    assert.match(await page.locator('#legacy [data-trace]').getAttribute('aria-describedby'),/existing-help/);
    assert.equal(await page.locator('#legacy [data-wb-grade]').count(),5);
    const originalScores=await page.evaluate(()=>scores);
    for(const width of [1440,768,390,320])for(const theme of ['default','dark','dark-blue']){
      await page.setViewportSize({width,height:1000});await page.locator('#stage').evaluate((el,theme)=>el.dataset.theme=theme,theme);
      const overflows=await page.locator('.test-block').evaluateAll(nodes=>nodes.filter(n=>n.id!=='trace'&&n.scrollWidth>n.clientWidth+2).map(n=>n.id));assert.deepEqual(overflows,[],`${width} ${theme}`);
      const invisible=await page.locator('.wb-grade-field-result').evaluateAll(nodes=>nodes.filter(el=>getComputedStyle(el).display==='none'||el.getBoundingClientRect().height<16).length);assert.equal(invisible,0);
      if(width===390&&theme==='dark'){
        await page.locator('#trace .wb-trace-scroll').evaluate(el=>el.scrollLeft=el.scrollWidth-el.clientWidth);
        await page.locator('#trace').screenshot({path:path.join(output,'trace-mobile-dark.png')});
      }
      if(width===1440&&theme==='default')await page.locator('#stage').screenshot({path:path.join(output,'all-tasks-desktop.png')});
    }
    await page.addStyleTag({content:'#stage{filter:grayscale(1)}'});
    await page.locator('#mcq').screenshot({path:path.join(output,'mcq-monochrome.png')});
    await page.emulateMedia({forcedColors:'active'});
    assert.equal(await page.locator('#trace .wb-grade-field-result').first().isVisible(),true);
    await page.emulateMedia({forcedColors:'none'});
    await page.evaluate(()=>document.querySelector('#trace .wb-trace-input').dispatchEvent(new Event('input',{bubbles:true})));
    assert.equal(await page.locator('#trace .wb-trace-input').first().getAttribute('data-wb-grade'),null);
    assert.equal(await page.locator('#trace .wb-trace-input').first().getAttribute('aria-invalid'),null);
    await page.evaluate(()=>{for(const instance of Object.values(tests))instance.reset();document.querySelector('#pairs').__p2.reset();for(const el of document.querySelectorAll('#legacy [data-wb-grade]'))el.classList.remove('is-correct','is-wrong','is-right','bad','wrong');});
    await page.waitForTimeout(30);
    assert.equal(await page.locator('[data-wb-grade]').count(),0);assert.equal(await page.locator('.wb-grade-field-result').count(),0);
    assert.equal(await page.locator('#legacy [data-trace]').getAttribute('aria-describedby'),'existing-help');
    assert.equal(await page.locator('#legacy [data-trace]').getAttribute('aria-invalid'),null);
    console.log('Alle sieben Aufgabentypen, ältere Prüfungen, monochrome Darstellung und Zurücksetzen erfolgreich.',originalScores);

    for(const file of ['physik_misc/Einstieg.html','nwt/arduino-einstieg.html','nwt/arduino-wiederholung.html','nwt/arduino-4.html','felder/2026-Phy-Unterricht-Elektrische-Felder-Modus-B.html','felder/2026-Phy-Klausurtraining-Elektrische-Felder-bis-Seite-7-Modus-B.html']){
      await page.goto(pathToFileURL(path.join(root,file)).href,{waitUntil:'domcontentloaded'});
      const candidates=page.locator('.ep-entry,.wb-trace-input,[data-trace],[data-bug-line],.pudding-drop,.check-number .feedback');
      assert.ok(await candidates.count(),file);
      await candidates.first().evaluate(el=>el.classList.add(el.matches('input,textarea,select')?'is-wrong':el.classList.contains('pudding-drop')?'bad':'wrong'));
      await page.waitForTimeout(20);assert.equal(await candidates.first().getAttribute('data-wb-grade'),'wrong',file);
      console.log(file+': gemeinsame Rückmeldung aktiv.');
    }
    for(const file of ['felder/elektrische-felder3-kieselstein91.html','nwt/arduino-einstieg-windrad82.html']){
      await page.goto(pathToFileURL(path.join(root,file)).href,{waitUntil:'domcontentloaded'});
      assert.equal(await page.locator('.wb-grade-description,.wb-grade-field-result,[data-wb-grade]').count(),0,'Solution pages remain static');
    }
    assert.deepEqual(errors,[]);console.log('Screenshots: '+output);
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
