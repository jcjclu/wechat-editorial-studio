'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

async function main() {
  const file = path.resolve(process.argv[2] || path.join(__dirname,'..','studio-template-p0-dev.html'));
  const url = pathToFileURL(file).href;
  const browser = await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
  const results = [];
  const errors = [];
  const pass = name=>results.push({name,status:'PASS'});
  const state = (page,mode)=>page.waitForFunction(mode=>document.documentElement.dataset.wesMotion===mode,mode);
  const open = page=>page.locator('#wesSettingsButton').click();
  const close = page=>page.locator('#wesSettingsClose').click();
  const track = page=>page.on('pageerror',error=>errors.push(error.message));
  const change = async (page,choice)=>{
    await open(page);
    await page.locator('#wesMotion-'+choice).check();
    await close(page);
  };
  try {
    const context = await browser.newContext({viewport:{width:960,height:900},acceptDownloads:true});
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    track(page);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto(url);
    await state(page,'full');
    await open(page);
    const native=page.locator('#wesMotion-system'),reduced=page.locator('#wesMotion-reduce');
    assert(await native.isChecked());
    await native.focus();
    await page.keyboard.press('ArrowDown');
    await state(page,'reduce');
    assert(await reduced.isChecked());
    assert.equal(await reduced.evaluate(node=>document.activeElement===node),true);
    assert(await page.locator('#wesSettings').evaluate(node=>node.open));
    assert.equal(await page.locator('#wesSettings').evaluate(node=>getComputedStyle(node).animationName),'none');
    await page.emulateMedia({reducedMotion:'reduce'});
    await state(page,'reduce');
    await native.check();
    await state(page,'reduce');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await state(page,'full');
    assert(await native.isChecked());
    await page.emulateMedia({reducedMotion:'reduce'});
    await state(page,'reduce');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await state(page,'full');
    pass('Both selections respect all four app/system combinations, including live system changes without losing focus');
    await reduced.check();
    await close(page);
    await page.reload();
    await state(page,'reduce');
    await open(page);
    assert(await reduced.isChecked());
    await close(page);
    pass('Reduced motion persists across a reload and the settings radio reflects it');

    await page.locator('#workspaceTools').click();
    const details=page.locator('.workspace-backup-details>summary');
    const icon=details.locator('svg');
    assert.equal(await icon.evaluate(node=>getComputedStyle(node).transitionDuration),'0s');
    const before=await details.boundingBox();
    await details.press('Enter');
    assert(await details.evaluate(node=>node.parentElement.open));
    assert.equal(await details.evaluate(node=>document.activeElement===node),true);
    assert.equal((await details.boundingBox()).height,before.height);
    await page.locator('#workspaceClose').click();
    await change(page,'system');
    await page.locator('#workspaceTools').click();
    assert.equal(await icon.evaluate(node=>getComputedStyle(node).transitionDuration),'0.16s');
    await page.locator('#workspaceClose').click();
    pass('The preference cancels chrome motion and preserves disclosure state, row layout and keyboard operation');

    const images = await Promise.all(['A','B'].map(async letter=>({
      name:letter+'.png',mimeType:'image/png',buffer:await fs.readFile(path.join(__dirname,'4x3-'+letter+'.png'))
    })));
    await page.locator('#assetFiles').setInputFiles(images);
    await page.waitForFunction(()=>WESPreviewAssets().length===2);
    await page.locator('#galleryAdd').click();
    for (const check of await page.locator('#galleryChoices input').all()) await check.check();
    await page.locator('#galleryInsert').click();
    await page.locator('#galleryInspector').waitFor();
    const motion=page.locator('#galleryMotion');
    if(!await motion.evaluate(node=>node.open))await motion.locator('summary').click();
    const still = page.locator('#galleryGifImage');
    await page.locator('#galleryReplayGif').click();
    assert.match(await still.getAttribute('src'),/^data:image\/gif/);
    const original = await page.evaluate(()=>WESGalleryArticle());
    const originalState = await page.evaluate(()=>({body:snapshot().body,galleries:snapshot().galleries}));
    await page.locator('#galleryReplayGif').focus();
    await page.emulateMedia({reducedMotion:'reduce'});
    await state(page,'reduce');
    assert(await page.locator('#galleryReplayGif').isHidden());
    assert.match(await still.getAttribute('src'),/^data:image\/png/);
    assert.equal(await motion.locator('summary').evaluate(node=>document.activeElement===node),true);
    await page.locator('#galleryClose').click();
    await page.locator('#openMobilePreview').click();
    const reader=page.locator('img[data-wes-reader-cue]');
    await reader.waitFor();
    assert.match(await reader.getAttribute('src'),/^data:image\/png/);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await state(page,'full');
    assert.match(await reader.getAttribute('src'),/^data:image\/gif/);
    await page.keyboard.press('Escape');
    await change(page,'reduce');
    assert.deepEqual(await page.evaluate(()=>WESGalleryArticle()),original);
    assert.deepEqual(await page.evaluate(()=>({body:snapshot().body,galleries:snapshot().galleries})),originalState);
    assert.match(original.html,/data:image\/gif/);
    pass('Active gallery preview stops safely, phone preview switches without reopening, and article markup and authored data stay byte-identical');

    await page.locator('#workspaceTools').click();
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#workspaceBackup').click()]);
    const backup=JSON.parse(await fs.readFile(await download.path()));
    assert.equal(backup.preferences.motion,'reduce');
    const restore=async (name,data)=>{
      await page.locator('#workspaceRecoveryFile').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
      await page.locator('#workspaceRestore').click();
      const link=page.locator('#workspaceRecoveryDialog a[href^="#workspace="]');
      await link.waitFor();
      const copy=await context.newPage();
      track(copy);
      await copy.goto(await link.evaluate(node=>node.href));
      return copy;
    };
    const saved=await restore('motion.json',backup);
    await state(saved,'reduce');
    await saved.close();
    delete backup.preferences.motion;
    const old=await restore('old.json',backup);
    await state(old,'full');
    await old.close();
    pass('Current backup restores the motion preference and earlier backups without it follow the system');

    for(const width of [390,960,1440]) {
      const compact=await browser.newContext({viewport:{width,height:900},hasTouch:width===390});
      await compact.addInitScript(()=>{
        const write=Storage.prototype.setItem;
        Storage.prototype.setItem=function(name,value){
          if(name.endsWith('wes.ui.motion.v1'))throw new DOMException('No storage','QuotaExceededError');
          return write.call(this,name,value);
        };
      });
      const device=await compact.newPage();
      track(device);
      await device.goto(url);
      await open(device);
      for (const language of ['zh','en','fr']) for (const theme of ['light','dark']) {
        await device.evaluate(([language,theme])=>{
          const locale=document.getElementById('uiLanguage');
          locale.value=language;locale.dispatchEvent(new Event('change'));
          WESAppearance.set(theme);
        },[language,theme]);
        const group=device.locator('#wesMotionOptions');
        assert(await group.isVisible());
        assert(await group.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
        if (width===390) await group.locator('label').nth(1).tap();
        else await group.locator('#wesMotion-reduce').check();
        await state(device,'reduce');
        assert.match(await device.locator('#wesMotionStatus').innerText(),/本次会话|this session|cette session/);
        await group.locator('#wesMotion-system').check();
        await state(device,'full');
      }
      await compact.close();
    }
    pass('Touch and keyboard-ready controls fit 390/960/1440 px in three languages and two themes, with explicit storage-failure feedback');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({browser:browser.version(),protocol:'file:',results},null,2));
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
