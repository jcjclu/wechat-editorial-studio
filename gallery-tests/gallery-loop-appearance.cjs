'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const model=require('../gallery-model.js');

function loops(data){
  const bytes=Buffer.isBuffer(data)?data:Buffer.from(data.split(',')[1],'base64');
  const marker=Buffer.from('NETSCAPE2.0\x03\x01');
  const offset=bytes.indexOf(marker);
  assert(offset>=0,'GIF must have a NETSCAPE repeat extension');
  return bytes.readUInt16LE(offset+marker.length);
}

async function main(){
  const file=path.resolve(process.argv[2]||path.join(__dirname,'..','studio-template-p0-dev.html'));
  const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
  const results=[],errors=[],network=[];
  const pass=name=>results.push({name,status:'PASS'});
  try{
    for(const id of model.MOTION_ASSETS)assert.equal(loops(fs.readFileSync(path.join(__dirname,'../gallery-fixtures',id+'.gif'))),0,id);
    const context=await browser.newContext({offline:true,viewport:{width:1250,height:850},reducedMotion:'no-preference'});
    const page=await context.newPage();
    page.setDefaultTimeout(7500);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(()=>window.WESVisualAssets?.available());
    const click=id=>page.locator('#'+id).click();
    const gallery=page.locator('[data-wes-gallery]');
    const assetURL=html=>html.match(/data:image\/gif;base64,[A-Za-z0-9+/=]+/g)?.[0];
    await page.locator('#uiLanguage').selectOption('zh',{force:true});

    const brand=await page.locator('.brandrow .wes-brand-mark').evaluate(img=>{
      const {width,height}=img.getBoundingClientRect();return {width,height,decoded:img.naturalWidth,src:img.src,left:img.parentElement.firstElementChild===img};
    });
    assert(brand.width===brand.height&&brand.decoded===32&&brand.left);
    assert.equal(brand.src.split(',')[1],fs.readFileSync(path.join(__dirname,'../brand/wes-folded-page-32.png')).toString('base64'));
    pass('Top-left square brand mark is the approved original and decodes offline');

    await click('galleryAdd');
    await page.locator('#galleryImportFiles').setInputFiles(['4x3-A.png','4x3-B.png'].map(name=>path.join(__dirname,name)));
    await page.waitForFunction(()=>!$('galleryInsert').disabled);await click('galleryInsert');
    if(!await page.locator('#galleryInspector').isVisible())await gallery.locator('.gallery-edit').click();
    await page.locator('#galleryMotion summary').click();
    const style=page.locator('#galleryMotionStyle');
    let saved;
    for(const value of ['guide','double','track','cards','steps','wave3','wave4']){
      await style.selectOption(value);
      const html=await page.evaluate(async()=>(await WESGalleryArticle()).html);
      assert.equal(loops(assetURL(html)),0,value);
      const state=await page.evaluate(()=>snapshot());
      const current=state.galleries[0];
      if(value.startsWith('wave')){
        const expected=Number(value.at(-1));
        assert.equal(current.motion,'guide');assert.equal(current.arrowCount,expected);
        saved=model.saveStyle({styles:[]},value,current);
        assert.equal(model.applyStyle(state.galleries,current.id,saved.styles[0])[0].arrowCount,expected);
        assert.match(html,/width:36px/);
      }else assert(!Object.hasOwn(current,'arrowCount'));
    }
    const draft=await page.evaluate(()=>snapshot());
    const preset=model.saveStyle({styles:[]},'legacy',{...draft.galleries[0],arrowCount:undefined});
    assert(!Object.hasOwn(model.applyStyle(draft.galleries,draft.galleries[0].id,preset.styles[0])[0],'arrowCount'));
    pass('All seven presets export an infinite loop; triangle count survives style saves and a legacy style clears it');

    await click('galleryShowCue');
    const cue=gallery.locator('.gallery-preview-cue');
    await cue.scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('.gallery-preview-cue')?.src.startsWith('data:image/gif;preview='));
    await page.waitForTimeout(6300);
    const first=await cue.screenshot();
    let playing=false;
    for(let i=0;i<8&&!playing;i++){
      await page.waitForTimeout(120);
      playing=!first.equals(await cue.screenshot());
    }
    assert(playing,'Triangle cue must still change frames after three legacy-length repeats');
    await page.evaluate(()=>WESMotion.set('reduce'));
    assert.match(await cue.getAttribute('src'),/^data:image\/png/);
    await page.evaluate(()=>WESMotion.set('system'));
    pass('Four-triangle cue still animates after 6.3 seconds and reduced motion displays the poster');

    const original=await page.evaluate(()=>WESGalleryArticle());
    await click('wesSettingsButton');
    const dialog=page.locator('#wesSettings');
    const palettes=['mist','sand','deep-sea','system','light','dark'];
    let layouts=0;
    for(const width of [320,625,1250])for(const language of ['zh','en','fr']){
      await page.setViewportSize({width,height:820});
      await page.locator('#uiLanguage').selectOption(language,{force:true});
      for(const palette of palettes){
        await click('wesTheme-'+palette);
        assert.equal(await dialog.locator('.wes-theme-options button[data-theme][aria-pressed=true]').count(),1);
        assert.equal(await page.evaluate(()=>document.documentElement.dataset.wesPalette),palette);
        const fits=await dialog.evaluate(el=>{
          const box=el.getBoundingClientRect();
          return box.right<=innerWidth&&el.scrollWidth<=el.clientWidth+1&&
            [...el.querySelectorAll('.wes-theme-options button,.wes-settings-nav button')].every(b=>b.scrollWidth<=b.clientWidth+1);
        });
        assert(fits,JSON.stringify({width,language,palette}));layouts++;
      }
    }
    assert.deepEqual(await page.evaluate(()=>WESGalleryArticle()),original);
    assert.deepEqual(await page.evaluate(()=>snapshot()),draft);
    await click('wesTheme-deep-sea');
    assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--wes-canvas').trim()),'#121c29');
    await click('wesEditorStyleFocus');
    assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--wes-canvas').trim()),'#181818');
    await click('wesEditorStyleClassic');await click('wesSettingsClose');
    await page.waitForFunction(()=>!dirty);
    await page.reload();
    await page.waitForFunction(()=>window.WESVisualAssets?.available());
    assert.equal(await page.evaluate(()=>WESAppearance.get()),'deep-sea');
    assert.equal(await page.evaluate(()=>snapshot().galleries[0].arrowCount),4);
    pass(`${layouts} settings layouts fit; palette and arrow count persist while authored and copied content stay unchanged`);
    await click('workspaceTools');
    const [download]=await Promise.all([page.waitForEvent('download'),click('workspaceBackup')]);
    const bytes=fs.readFileSync(await download.path()),backup=JSON.parse(bytes);
    assert.equal(backup.preferences.appearance,'dark');
    assert.equal(backup.preferences.palette,'deep-sea');
    await page.locator('#workspaceRecoveryFile').setInputFiles({name:'palette-workspace.json',mimeType:'application/json',buffer:bytes});
    await click('workspaceRestore');
    const restoreLink=page.locator('#workspaceRecoveryDialog a[href^="#workspace="]');
    await restoreLink.waitFor();
    const restored=await context.newPage();
    restored.on('pageerror',error=>errors.push(error.message));
    restored.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
    await restored.goto(await restoreLink.evaluate(node=>node.href));
    await restored.waitForFunction(()=>window.WESVisualAssets?.available());
    assert.equal(await restored.evaluate(()=>WESAppearance.get()),'deep-sea');
    assert.equal(await restored.evaluate(()=>snapshot().galleries[0].arrowCount),4);
    await restored.close();
    pass('Backup restores the exact palette and wave and keeps a standard dark preference for older readers');
    assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
    console.log(JSON.stringify({chromium:browser.version(),protocol:'file:',offline:true,results},null,2));
  }finally{await browser.close();}
}

main().catch(error=>{console.error(error);process.exitCode=1;});
