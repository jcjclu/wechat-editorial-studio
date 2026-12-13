'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');

async function run() {
  const b = await chromium.launch({ executablePath:process.env.WES_CHROMIUM_PATH });
  const errors = [], results = [];
  try {
    const p = await b.newPage({ offline:true, reducedMotion:'reduce', viewport:{ width:1250,height:850 } });
    p.on('pageerror',error=>errors.push(String(error)));
    p.setDefaultTimeout(7500);
    const file = path.resolve(process.argv[2] || path.join(__dirname,'../studio-template-p0-dev.html'));
    await p.goto(pathToFileURL(file).href);
    await p.waitForFunction(()=>WESVisualAssets.available());
    async function check(button) {
      await p.mouse.move(0,0);
      const before = await button.boundingBox();
      await button.hover();
      const svg = await button.locator(':scope > svg[data-wes-icon="close"]').boundingBox();
      const bounds = await button.boundingBox();
      assert.deepEqual(bounds,before);
      assert(Math.abs(svg.x+svg.width/2-bounds.x-bounds.width/2)<0.6);
      assert(Math.abs(svg.y+svg.height/2-bounds.y-bounds.height/2)<0.6);
      const [r,g] = (await button.evaluate(n=>getComputedStyle(n).backgroundColor)).match(/\d+/g).map(Number);
      assert(r>g, 'Hover needs a red-tinted background');
    }
    const ids = await p.locator('dialog button:has(> svg[data-wes-icon="close"])').evaluateAll(nodes=>nodes.map(n=>[n.closest('dialog').id,n.id]));
    assert(ids.length>=12);
    for(const [width,theme] of [[1250,'sand'],[390,'deep-sea']]) {
      await p.setViewportSize({width,height:850});
      await p.evaluate(theme=>WESAppearance.set(theme),theme);
      for(const [dialog,id] of ids) {
        // Layout checks include dialogs whose normal entry points require a separate editing session.
        await p.evaluate(id=>document.getElementById(id).showModal(),dialog);
        await check(p.locator('#'+id));
        await p.evaluate(id=>document.getElementById(id).close(),dialog);
      }
    }
    results.push({name:ids.length+' shared dialog glyphs remain centered on hover at desktop and compact widths',status:'PASS'});

    await p.setViewportSize({width:1250,height:850});
    await p.locator('#gptImport').click();
    await p.locator('#gptFile').setInputFiles({name:'invalid.bin',mimeType:'application/octet-stream',buffer:Buffer.from([1,2,3])});
    const close = p.locator('#gptErrorClose');
    await close.waitFor();
    await check(close);
    await p.locator('#gptErrorOK').focus();
    await p.keyboard.press('Shift+Tab');
    assert(await close.evaluate(n=>n.matches(':focus-visible')&&getComputedStyle(n).outlineStyle==='solid'));
    await p.keyboard.press('Enter');
    assert(await p.locator('#gptErrorDialog').isHidden());
    assert(await p.locator('#gptDialog').isVisible());
    assert(await p.locator('#gptDrop').evaluate(n=>n===document.activeElement));
    await p.locator('#gptCancel').click();
    results.push({name:'Actual import failure closes by keyboard and focuses the import target',status:'PASS'});

    const images = ['4x3-A.png','4x3-B.png'].map(file=>path.join(__dirname,file));
    await p.locator('#assetFiles').setInputFiles(images);
    await p.waitForFunction(()=>WESPreviewAssets().length===2 && WESAssetBackupState()==='ready');
    await p.locator('#galleryAdd').click();
    for (const choice of await p.locator('#galleryChoices input').all()) await choice.check();
    await p.locator('#galleryInsert').click();
    await check(p.locator('#galleryClose'));
    await p.locator('#galleryClose').click();
    assert(await p.locator('#galleryInspector').isHidden());
    results.push({name:'Gallery inspector uses a centered SVG with its original close action',status:'PASS'});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({chromium:b.version(),results},null,2));
  } finally { await b.close(); }
}

run().catch(error=>{console.error(error);process.exitCode=1;});
