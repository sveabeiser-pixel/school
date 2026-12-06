/* Focused browser checks for the exact arithmetic and learning/solution pages.
   Uses the same local Playwright/Chrome installation as the solution tools. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL,fileURLToPath} = require('node:url');
const root = path.resolve(__dirname,'..');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || path.join(process.env.TEMP,'school-ki2-check/node_modules/playwright'));
const source = path.join(root,'informatik/bits-bytes.html');
const solution = path.join(root,'informatik/bits-bytes-lampion73.html');
const shots = path.join(process.env.TEMP,'school-bits-bytes-check');
fs.mkdirSync(shots,{recursive:true});

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  const errors=[];
  let views=0;
  try{
    const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    // Keep an export test local even if a future shared configuration adds a webhook.
    await page.route('https://**',route=>route.abort());
    await page.goto(pathToFileURL(source).href);
    await page.waitForSelector('.wb-book');
    const findings=await page.evaluate(()=>{
      const {parse,format,signed,floatInfo,charInfo}=window.BitsBytes;
      let assertions=0;
      function eq(actual,expected,label){assertions++;if(actual!==expected)throw new Error(`${label}: ${actual} != ${expected}`);}
      const variants={2:'110101,101',4:'311,22',8:'65,5',10:'53,625',16:'35,A'};
      for(const [from,text] of Object.entries(variants))for(const [to,expected] of Object.entries(variants)){
        const result=format(parse(text,Number(from)),Number(to));
        eq(result.text,expected,`${from} → ${to}`);eq(result.exact,true,'exact fraction');
      }
      const exercises=[['11010',2,'26',10],['100101',2,'37',10],['1110001',2,'113',10],['22',10,'10110',2],['43',10,'101011',2],['76',10,'1001100',2],['0,1101',2,'0,8125',10],['101,011',2,'5,375',10],['11,001',2,'3,125',10],['0,4375',10,'0,0111',2],['12,75',10,'1100,11',2],['6,3125',10,'110,0101',2],['132',4,'30',10],['203',4,'35',10],['57',8,'47',10],['126',8,'86',10],['27',10,'123',4],['27',10,'33',8],['60',10,'330',4],['60',10,'74',8],['9,5',10,'21,2',4],['9,5',10,'11,4',8],['3D',16,'61',10],['A6',16,'166',10],['2F,8',16,'47,5',10],['94',10,'5E',16],['225',10,'E1',16],['18,25',10,'12,4',16],['10111100',2,'274',8],['10111100',2,'BC',16],['2301',4,'B1',16],['5E,6',16,'136,3',8],['10110110',2,'2312',4],['19,25',10,'13,4',16],['0',10,'0',2]];
      for(const [input,from,expected,to]of exercises)eq(format(parse(input,from),to).text,expected,'worksheet '+input);
      eq(format(parse('0,1',10),2).text,'0,0(0011)','periodic binary fraction');
      eq(format(parse('0,1',10),2,3).exact,false,'truncation is approximate');
      eq(format(parse('123456789012345678901234567890',10),10).text,'123456789012345678901234567890','large integers remain exact');
      eq(format(parse('  a.f  ',16),10).text,'10,9375','lowercase, point and surrounding whitespace');
      for(const [text,base]of [['143',4],['708',8],['2',2],['-1',10],['1,,1',10],['',10],['1e2',10],['0x41',16],['F',10]]){
        let failed=false;try{parse(text,base);}catch{failed=true;}eq(failed,true,'invalid '+text);
      }
      for(const width of [4,8,16]){
        const min=-(2**(width-1));
        eq(signed('1'+'0'.repeat(width-1)).signed,min,'signed minimum');
        eq(signed('0'+'1'.repeat(width-1)).signed,-min-1,'signed maximum');
        eq(signed('1'.repeat(width)).signed,-1,'all ones');
      }
      eq(signed('10010110').unsigned,150,'unsigned interpretation');
      eq(signed('10010110').signed,-106,'signed interpretation');
      eq(floatInfo(10.625,32).hex,'412A0000','worked binary32 example');
      eq(floatInfo(.5,32).stored,.5,'exact 0.5');
      eq(floatInfo(.1,32).hex,'3DCCCCCD','rounded 0.1');
      eq(floatInfo(.1,64).hex,'3FB999999999999A','double 0.1');
      eq(floatInfo(16777217,32).stored,16777216,'binary32 lost integer');
      eq(floatInfo(16777217,64).stored,16777217,'binary64 preserves integer');
      eq(floatInfo(-0,32).sign,'1','negative zero');
      eq(floatInfo(1e40,32).stored,Infinity,'float overflow');
      const chars=charInfo('A7ä€😀');
      eq(chars.map(x=>x.bytes.length).join(','),'1,1,2,3,4','UTF-8 widths');
      eq(chars[2].bytes.map(x=>x.toString(16)).join(' '),'c3 a4','umlaut bytes');
      eq(chars[4].point,0x1F600,'supplementary codepoint');
      eq(charInfo('e\u0301').length,2,'combining sequence');
      eq(charInfo('<')[0].point,60,'HTML-sensitive text');
      return {assertions,blocks:document.querySelectorAll('.wb-block').length};
    });
    assert.equal(findings.blocks,37,'all interactions mounted');
    const go=async number=>page.locator(`.wb-page-list [data-wb-page="${number}"]`).evaluate(node=>node.click());
    await go(6);
    const puzzle=page.locator('[data-p2-id="basis_paare"]');
    assert.ok(await puzzle.evaluate(node=>Boolean(node.__p2)),'pair task has an initialized controller');
    assert.equal(await puzzle.locator('.p2-piece[role="button"]').count(),10,'all ten cards are interactive');
    assert.equal(await puzzle.locator('[data-check]').isDisabled(),true,'check waits for all pairs');
    for(const [left,right] of [['2','4'],['4','2'],['8','8'],['10','10'],['16','16']]){
      await puzzle.locator(`[data-left-bank] [data-pair="${left}"]`).press('Enter');
      await puzzle.locator(`[data-right-bank] [data-pair="${right}"]`).press('Enter');
    }
    await puzzle.locator('[data-check]').click();
    assert.equal(await puzzle.locator('.p2-bad').count(),2,'incorrect matches are marked');
    assert.match(await puzzle.locator('[data-score]').innerText(),/3\/5/);
    await puzzle.locator('[data-reset]').click();
    for(const pair of ['2','4','8','10','16']){
      await puzzle.locator(`[data-left-bank] [data-pair="${pair}"]`).press('Enter');
      await puzzle.locator(`[data-right-bank] [data-pair="${pair}"]`).press('Enter');
    }
    await puzzle.locator('[data-check]').click();
    assert.equal(await puzzle.locator('.p2-ok').count(),5);
    await page.reload();await go(6);
    assert.equal(await puzzle.locator('.p2-joined').count(),5,'completed pairs persist');
    await go(1);
    await page.locator('#bb-byte button[data-weight="128"]').click();
    assert.match(await page.locator('#bb-byte-output').innerText(),/193/);
    await go(5);
    await page.locator('#bb-from').selectOption('16');
    await page.locator('#bb-number').fill('5E,6');
    await page.locator('#bb-convert-form button').click();
    assert.match(await page.locator('#bb-convert-output').innerText(),/136,3/);
    await page.locator('#bb-from').selectOption('4');
    await page.locator('#bb-number').fill('143');
    await page.locator('#bb-convert-form button').click();
    assert.match(await page.locator('#bb-convert-output').innerText(),/nicht erlaubt/);
    await go(7);
    await page.locator('#bb-negative').fill('-128');
    await page.locator('#bb-encode-form button').click();
    assert.equal(await page.locator('#bb-pattern').inputValue(),'10000000');
    await page.locator('#bb-negative').fill('128');
    await page.locator('#bb-encode-form button').click();
    assert.match(await page.locator('#bb-signed-output').innerText(),/nur Werte/);
    await go(8);
    await page.locator('[data-bb-float="16777217"]').click();
    assert.match(await page.locator('#bb-float-output').innerText(),/4B800000/);
    await go(9);
    await page.locator('#bb-char-text').fill('<ä');
    await page.locator('#bb-char-form button').click();
    assert.match(await page.locator('#bb-char-output').innerText(),/C3 A4/);
    assert.equal(await page.locator('#bb-char-output script').count(),0);
    const essay=page.locator('section[data-wb-page="9"] textarea');
    await essay.fill('Testantwort: 0x41 entspricht 65 und ASCII A.');
    await essay.blur();
    await page.reload();await go(9);
    assert.match(await essay.inputValue(),/0x41 entspricht 65/,'essay persisted');
    await go(2);
    const trace=page.locator('section[data-wb-page="2"] .wb-trace');
    const fields=trace.locator('input');
    const expected=['9','1','4','1','2','0','1','0','0','1'];
    for(let i=0;i<expected.length;i++)await fields.nth(i).fill(expected[i]);
    await trace.getByRole('button',{name:'Überprüfen',exact:true}).click();
    assert.match(await trace.locator('.wb-trace-status').innerText(),/10.*10/);
    await page.locator('[data-wb-student-name]').fill('Browserprüfung');
    const download=page.waitForEvent('download');
    await page.locator('.wb-submit-btn').click();
    const pdf=await download;
    await pdf.saveAs(path.join(shots,'ergebnisse.pdf'));
    assert.ok(fs.statSync(path.join(shots,'ergebnisse.pdf')).size>1000,'nonempty PDF export');
    assert.match(await page.locator('[data-wb-results]').innerText(),/0x41 entspricht 65/,'essay in results');
    assert.match(await page.locator('[data-wb-results]').innerText(),/Browserprüfung/);
    assert.match(await page.locator('[data-wb-results]').innerText(),/Puzzle 1/,'pair task included in results');
    // Verify local links, including the preserved source PDFs.
    const links=await page.locator('link[href],script[src],a[href]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')||n.getAttribute('src')).filter(x=>x&&!x.startsWith('#')&&!/^[a-z]+:/i.test(x)));
    for(const link of links)assert.ok(fs.existsSync(fileURLToPath(new URL(link,pathToFileURL(source)))),'missing '+link);
    await context.close();
    for(const width of [1440,390,320]){
      const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
      const page=await context.newPage();
      page.on('pageerror',e=>errors.push(e.message));
      for(const file of [source,solution]){
        await page.goto(pathToFileURL(file).href);await page.waitForSelector('.wb-book');
        const isSolution=file===solution;
        if(isSolution){
          assert.match(await page.locator('.wb-brand').innerText(),/Musterlösung/);
          assert.equal(await page.locator('input:visible,textarea:visible,.wb-submit-btn:visible').count(),0);
          assert.equal(await page.locator('[data-solution]').count(),37);
        }else{
          await page.locator('.wb-page-list [data-wb-page="6"]').evaluate(node=>node.click());
          for(const pair of ['2','4','8','10','16']){
            await page.locator(`[data-left-bank] [data-pair="${pair}"]`).press('Enter');
            await page.locator(`[data-right-bank] [data-pair="${pair}"]`).press('Enter');
          }
          // Place every category card so that layout checks include filled targets.
          for(const number of [4,9]){
            await page.locator(`.wb-page-list [data-wb-page="${number}"]`).evaluate(node=>node.click());
            const chips=page.locator(`section[data-wb-page="${number}"] .wb-categorize-chip`);
            for(let i=0;i<await chips.count();i++){
              const chip=chips.nth(i), answer=await chip.getAttribute('data-answer');
              await chip.press('Enter');
              await page.locator(`section[data-wb-page="${number}"] .wb-categorize-zone[data-category="${answer}"]`).press('Enter');
            }
          }
          for(let number=1;number<=9;number++){
            const nav=page.locator(`.wb-page-list [data-wb-page="${number}"]`);
            assert.equal((await nav.innerText()).includes('SIM'),[1,5,7,8,9].includes(number));
          }
          if(width<980){
            await page.getByRole('button',{name:'Menü',exact:true}).click();
            assert.equal(await page.locator('.wb-page-list [data-wb-page="6"]').isVisible(),true);
            await page.locator('.wb-page-list [data-wb-page="6"]').click();
            assert.equal(await page.locator('section[data-wb-page="6"]').isVisible(),true);
          }
        }
        const numbers=await page.locator('section[data-wb-page]').evaluateAll(nodes=>nodes.map(n=>n.dataset.wbPage));
        for(const theme of ['default','dark','dark-blue']){
          await page.locator('.wb-theme-select').selectOption(theme);
          for(const number of numbers){
            await page.locator(`.wb-page-list [data-wb-page="${number}"]`).evaluate(node=>node.click());
            const problems=await page.evaluate(()=>{
              const errors=[];
              const head=document.querySelector('.wb-topbar').getBoundingClientRect();
              if(document.documentElement.scrollWidth>innerWidth+1)errors.push('horizontal overflow');
              if(document.querySelector('.wb-content').getBoundingClientRect().top<head.bottom-1)errors.push('header overlap');
              for(const el of document.querySelectorAll('.p2-piece,.p2-joined,.p2-bank,.wb-categorize-zone,.wb-categorize-chip')){
                if(!el.getClientRects().length)continue;
                const r=el.getBoundingClientRect(), container=el.closest('.wb-block').getBoundingClientRect();
                if(r.left<container.left-1||r.right>container.right+1)errors.push('assignment outside its block: '+el.className);
                if(el.scrollWidth>el.clientWidth+1)errors.push('assignment content clipped: '+el.className);
              }
              for(const el of document.querySelectorAll('.wb-topbar button,.wb-topbar select')){
                const r=el.getBoundingClientRect();if(!r.width||getComputedStyle(el).display==='none')continue;
                if(r.x<0||r.right>innerWidth+1||r.bottom>head.bottom+1)errors.push('header control outside viewport: '+el.className);
              }
              // Check all answer text and authored lab/intro text on dark backgrounds.
              if(['dark','dark-blue'].includes(document.querySelector('.wb-book').dataset.theme)){
                const rgba=s=>{const a=s.match(/[\d.]+/g)?.map(Number);return a?.length>=3?[...a.slice(0,3),a[3]??1]:[0,0,0,0];};
                const over=(a,b)=>[...a.slice(0,3).map((v,i)=>v*a[3]+b[i]*(1-a[3])),1];
                const light=c=>c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
                for(const parent of document.querySelectorAll('[data-solution] p,[data-solution] td,[data-solution] th,.bb-kicker,.bb-lab p,.bb-bit,.p2-piece,.p2-col-title,.p2-score,.p2-hint,.wb-categorize-zone-head,.wb-categorize-chip')){
                  if(!parent.getClientRects().length)continue;
                  const chain=[];for(let el=parent;el;el=el.parentElement)chain.push(el);
                  const bg=chain.reverse().reduce((color,el)=>{
                    const style=getComputedStyle(el), flat=over(rgba(style.backgroundColor),color);
                    const stops=style.backgroundImage.match(/rgba?\([^)]+\)/g);
                    return stops?.length?over(rgba(stops.at(-1)),flat):flat;
                  },[255,255,255,1]);
                  const fg=over(rgba(getComputedStyle(parent).color),bg);
                  const ratio=(Math.max(light(fg),light(bg))+.05)/(Math.min(light(fg),light(bg))+.05);
                  if(ratio<3)errors.push('low contrast '+ratio.toFixed(2)+': '+parent.textContent.slice(0,40));
                }
              }
              return errors;
            });
            assert.deepEqual(problems,[],`${path.basename(file)} ${width}px ${theme} page ${number}`);
            views++;
          }
          if(width===390){
            if(!isSolution){
              await page.locator('.wb-page-list [data-wb-page="6"]').evaluate(node=>node.click());
              await page.locator('[data-p2]').screenshot({path:path.join(shots,`assignment-${theme}-390.png`)});
            }
            await page.locator('.wb-page-list [data-wb-page="9"]').evaluate(node=>node.click());
            await page.screenshot({path:path.join(shots,`${isSolution?'solution':'learning'}-${theme}-390.png`)});
          }
        }
      }
      await context.close();
    }
    const touchContext=await browser.newContext({viewport:{width:390,height:900},hasTouch:true,isMobile:true});
    const touchPage=await touchContext.newPage();
    touchPage.on('pageerror',error=>errors.push(error.message));
    await touchPage.goto(pathToFileURL(source).href);
    await touchPage.locator('.wb-page-list [data-wb-page="6"]').evaluate(node=>node.click());
    await touchPage.locator('[data-left-bank] [data-pair="2"]').tap();
    await touchPage.locator('[data-right-bank] [data-pair="2"]').tap();
    assert.equal(await touchPage.locator('.p2-joined[data-correct="1"]').count(),1,'pair assignment by touch');
    await touchPage.locator('.wb-page-list [data-wb-page="4"]').evaluate(node=>node.click());
    const touchChip=touchPage.locator('.wb-categorize-chip').first();
    const touchAnswer=await touchChip.getAttribute('data-answer');
    await touchChip.tap();
    await touchPage.locator(`.wb-categorize-zone[data-category="${touchAnswer}"]`).tap();
    assert.equal(await touchPage.locator('.wb-categorize-zone .wb-categorize-chip').count(),1,'category assignment by touch');
    await touchContext.close();
    assert.deepEqual(errors,[],'JavaScript exceptions');
    console.log(`${findings.assertions} arithmetic/encoding checks, interaction and persistence checks, PDF export and ${views} responsive page views passed. Screenshots: ${shots}`);
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
