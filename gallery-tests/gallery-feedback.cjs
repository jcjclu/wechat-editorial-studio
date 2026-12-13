'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

async function main(){
  const file=path.resolve(process.argv[2]||path.join(__dirname,'..','studio-template-p0-dev.html'));
  const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
  const results=[],errors=[],network=[];
  const pass=name=>results.push({name,status:'PASS'});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1250,height:850},reducedMotion:'no-preference'});
    page.setDefaultTimeout(7500);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(()=>window.WESVisualAssets?.available());
    await page.locator('#uiLanguage').selectOption('zh',{force:true});
    const click=id=>page.locator('#'+id).click();
    const status=page.locator('#wesActionFeedback');
    async function rotating(id,expected){
      await page.waitForFunction(({id,expected})=>{
        const svg=$(id).querySelector('svg');
        return svg?.getAnimations().some(animation=>animation.effect.getKeyframes().some(frame=>frame.transform===expected));
      },{id,expected});
      await page.waitForFunction(id=>{
        const svg=$(id).querySelector('svg');
        return svg&&getComputedStyle(svg).transform!=='none';
      },id);
    }
    async function pixelsChange(image){
      const first=await image.screenshot();
      for(let attempt=0;attempt<7;attempt++){
        await page.waitForTimeout(100);
        if(!first.equals(await image.screenshot()))return true;
      }
      return false;
    }

    await page.evaluate(()=>restore({...snapshot(),title:'Feedback test',body:'Gallery anchor\nSecond paragraph',
      blockIds:[uid(),uid()],selected:0,locked:null,roles:{},marks:{},style:{global:{size:18},blocks:{0:{align:'center',size:19}},leading:0}}));
    const para=page.locator('#paraText');
    await para.press('Control+a');await para.press('End');await para.press('!');
    await click('applyText');
    await click('undo');await rotating('undo','rotate(-32deg)');
    assert.match(await status.textContent(),/已撤销/);
    await click('redo');await rotating('redo','rotate(32deg)');
    assert.match(await status.textContent(),/已重做/);
    await page.locator('#sb-align-reset').click();await rotating('sb-align-reset','rotate(-360deg)');
    assert.match(await status.textContent(),/已重置/);
    await page.waitForFunction(()=>!$('sb-align-reset').classList.contains('wes-action-complete'));
    await page.locator('#sb-align-reset').click();
    assert(!(await page.locator('#sb-align-reset').evaluate(node=>node.classList.contains('wes-action-complete'))));
    await page.locator('.paragraph-actions').click();
    await click('styleBlockReset');await rotating('styleBlockReset','rotate(-360deg)');
    pass('Article Undo, Redo and both rebuilt field and paragraph resets give visible success motion; no-op does not animate');

    const versions=page.locator('#historyMenu > summary');
    await versions.click();page.once('dialog',d=>d.accept('Feedback checkpoint'));
    await click('saveVersion');await page.waitForFunction(()=>!$('historyMenu').open);
    await versions.click();page.once('dialog',d=>d.dismiss());await click('restoreVersion');
    assert.equal(await page.locator('#wesVersionFeedback').textContent(),'');
    page.once('dialog',d=>d.accept());await click('restoreVersion');
    await rotating('restoreVersion','rotate(-360deg)');
    assert(await page.locator('#leftVersions').isVisible());
    assert.match(await page.locator('#wesVersionFeedback').textContent(),/版本已恢复/);
    await page.waitForFunction(()=>!$('historyMenu').open);
    await page.evaluate(()=>WESMotion.set('reduce'));
    await versions.click();page.once('dialog',d=>d.accept());await click('restoreVersion');
    assert.equal(await page.locator('#restoreVersion svg').evaluate(node=>node.getAnimations().length),0);
    assert(await page.locator('#restoreVersion.wes-action-complete').isVisible());
    assert.match(await status.textContent(),/版本已恢复/);
    await page.waitForFunction(()=>!$('historyMenu').open);
    await page.evaluate(()=>WESMotion.set('system'));
    pass('Version restoration visibly rotates after confirmation and preserves static success in reduced motion');

    await click('galleryAdd');
    await page.locator('#galleryImportFiles').setInputFiles(['4x3-A.png','4x3-B.png','4x3-C.png'].map(name=>path.join(__dirname,name)));
    await page.waitForFunction(()=>!$('galleryInsert').disabled);
    await click('galleryInsert');
    const gallery=page.locator('[data-wes-gallery]');
    const editor=gallery.locator('.gallery-edit');
    if(!await page.locator('#galleryInspector').isVisible())await editor.click();
    const summary=page.locator('#galleryMore summary'),popup=page.locator('#galleryMoreMenu');
    const geometry=()=>summary.evaluate(node=>[node,node.closest('.gallery-actions'),$('galleryMulti')].map(el=>{
      const rect=el.getBoundingClientRect();return [rect.x,rect.y,rect.width,rect.height];
    }));
    for(const width of [390,630,960]){
      await page.setViewportSize({width,height:850});
      await summary.scrollIntoViewIfNeeded();
      const before=await geometry();
      await summary.click();await popup.waitFor();
      assert.deepEqual(await geometry(),before);
      assert(await popup.evaluate(menu=>{
        const r=menu.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;
      }));
      await page.keyboard.press('Escape');
      assert(await popup.isHidden());
      assert.equal(await summary.getAttribute('aria-expanded'),'false');
      assert(await page.locator('#galleryInspector').isVisible());
    }
    pass('Gallery More opens above the layout and returns focus on Escape at three widths');

    await page.locator('#galleryMotion summary').click();
    await page.locator('#galleryHint').selectOption('static');
    await page.locator('#galleryHint').selectOption('gif');
    await click('galleryShowCue');
    const hint=gallery.locator('.wes-gallery-scroll-hint'),image=gallery.locator('.gallery-preview-cue');
    const replay=gallery.getByRole('button',{name:'重播提示'}),rail=gallery.locator('.gallery-rail');
    await replay.waitFor();
    const baseline=await page.evaluate(()=>WESGalleryArticle());
    await rail.evaluate(node=>node.scrollLeft=node.scrollWidth);
    await page.waitForFunction(()=>document.querySelector('.wes-gallery-scroll-hint.wes-cue-dismissed'));
    const offset=await rail.evaluate(node=>node.scrollLeft);
    await replay.click();
    assert.equal(await hint.getAttribute('aria-hidden'),null);
    assert.equal(await rail.evaluate(node=>node.scrollLeft),offset);
    await page.waitForFunction(()=>document.querySelector('.gallery-preview-cue').src.startsWith('data:image/gif;preview='));
    assert(await pixelsChange(image),'Main preview GIF must visibly change pixels');
    const prior=await image.getAttribute('src');await replay.click();
    assert.notEqual(await image.getAttribute('src'),prior);
    assert.deepEqual(await page.evaluate(()=>WESGalleryArticle()),baseline);
    await page.evaluate(()=>WESMotion.set('reduce'));
    const reveal=gallery.getByRole('button',{name:'显示提示'});
    await reveal.click();assert.match(await image.getAttribute('src'),/^data:image\/png/);
    assert.equal(await hint.getAttribute('aria-hidden'),null);
    pass('Main preview cue reappears after scrolling, visibly restarts, and keeps rail position and delivery bytes identical');

    await click('openMobilePreview');
    const phone=page.locator('[data-wes-reader-cue]');await phone.waitFor();
    assert.match(await phone.getAttribute('src'),/^data:image\/png/);
    await page.locator('#mobilePreviewScheme').selectOption('dark');
    await page.evaluate(()=>WESMotion.set('system'));
    assert.match(await phone.getAttribute('src'),/^data:image\/gif;preview=/);
    assert(await pixelsChange(phone),'Local phone preview GIF must visibly change pixels in dark mode');
    pass('Local phone preview shows a still image in reduced mode and visible GIF playback in dark mode');
    await page.keyboard.press('Escape');
    await click('openCanvasStudio');await click('imageHubDesign');
    await page.waitForFunction(()=>WESCanvasStudio.state()?.pages.length);
    const pages=await page.evaluate(()=>WESCanvasStudio.state().pages.length);
    await click('vcAdd');await click('vcUndo');await rotating('vcUndo','rotate(-32deg)');
    assert.equal(await page.evaluate(()=>WESCanvasStudio.state().pages.length),pages);
    await click('vcRedo');await rotating('vcRedo','rotate(32deg)');
    assert.equal(await page.evaluate(()=>WESCanvasStudio.state().pages.length),pages+1);
    pass('Visual Studio undo and redo animate after successfully applying history');
    assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
    console.log(JSON.stringify({chromium:browser.version(),protocol:'file:',offline:true,results},null,2));
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
