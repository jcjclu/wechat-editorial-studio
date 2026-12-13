'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async()=>{
  const root=path.join(__dirname,'..');
  const urls=['studio-template-p0-dev.html','studio-scroll-cues.html'].map(name=>pathToFileURL(path.join(root,name)).href);
  const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
  const results=[],errors=[];
  const pass=name=>results.push({name,status:'PASS'});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:820,height:900}});
    page.setDefaultTimeout(7500);
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(urls[0]);
    await page.waitForFunction(()=>window.WESVisualAssets?.available());
    const help=page.locator('#quickHelpTrigger');
    for(const theme of ['dark','light']){
      await page.evaluate(value=>WESAppearance.set(value),theme);
      for(const width of [390,820,1440]){
        await page.setViewportSize({width,height:900});
        await help.focus();
        assert(await help.evaluate(el=>{
          const box=el.getBoundingClientRect(),css=getComputedStyle(el,'::before');
          return box.width===34&&box.height===34&&css.borderRadius==='50%'&&css.width===css.height;
        }));
      }
    }
    await page.locator('#quickHelpTrigger').click();
    await page.locator('#wesTourReplay').click();
    await page.locator('#wesWorkflowStart').click();
    await page.locator('#wesTourNext').click();
    await page.waitForFunction(()=>document.querySelector('#wesTourSpotlight').hasAttribute('data-round'));
    assert(await page.locator('#wesTourSpotlight').evaluate(el=>{
      const box=el.getBoundingClientRect();return box.width===box.height&&getComputedStyle(el).borderRadius==='50%';
    }));
    await page.locator('#wesTourClose').click();
    await page.locator('#wesTourLeave').click();
    pass('Help focus ring stays circular at three widths and two themes, and compact tour targets use a circular spotlight');

    await page.locator('#assetFiles').setInputFiles(['A','B','C'].map(name=>path.join(__dirname,'4x3-'+name+'.png')));
    await page.waitForFunction(()=>WESPreviewAssets().length===3);
    await page.locator('#galleryAdd').click();
    for(const file of await page.locator('#galleryChoices input').all())await file.check();
    await page.locator('#galleryInsert').click();
    const board=page.locator('#preview [data-wes-gallery]').first();
    const cards=board.locator('[data-gallery-card]');
    const menu=page.locator('#galleryContextActions');
    const captionMenu=async()=>menu.getByRole('menuitem',{name:/显示／隐藏图注/}).click();
    await page.locator('#galleryClose').click();
    await cards.first().click({button:'right'});
    await captionMenu();
    const shown=menu.getByRole('menuitemradio',{name:'显示',exact:true});
    const hidden=menu.getByRole('menuitemradio',{name:'隐藏',exact:true});
    assert.equal(await shown.getAttribute('aria-checked'),'true');
    assert.equal(await hidden.getAttribute('aria-checked'),'false');
    assert(await shown.evaluate(el=>el===document.activeElement&&el.textContent.includes('✓')));
    await hidden.click();
    await cards.first().click({button:'right'});
    await captionMenu();
    assert.equal(await hidden.getAttribute('aria-checked'),'true');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+a');
    await cards.first().click({button:'right'});
    await captionMenu();
    await menu.getByText('当前为混合状态').waitFor();
    assert.equal(await menu.locator('[aria-checked=true]').count(),0);
    await page.keyboard.press('Escape');
    pass('Right-click caption menu identifies visible, hidden and mixed selections with a current value and keyboard semantics');

    for(const theme of ['dark','light']){
      await page.evaluate(value=>WESAppearance.set(value),theme);
      await cards.first().focus();await page.keyboard.press('Control+a');
      await cards.first().click({button:'right'});
      const remove=menu.getByRole('menuitem',{name:'移除所选图片'});
      await remove.hover();
      assert(await remove.evaluate(el=>{
        const style=getComputedStyle(el),[r,g,b]=style.color.match(/[0-9]+/g).map(Number);
        return r>g&&r>b&&el.textContent.includes('×')&&style.backgroundColor!==getComputedStyle(el.parentElement).backgroundColor;
      }));
      await page.keyboard.press('Escape');
    }
    pass('Batch remove keeps a red action surface and visible label in both themes, including on hover');

    const rail=board.locator('.gallery-rail'),hint=board.locator('.wes-gallery-scroll-hint');
    await hint.waitFor();
    assert.equal(await hint.getAttribute('aria-hidden'),null);
    await rail.evaluate(el=>{el.scrollLeft=el.scrollWidth;});
    await page.waitForFunction(()=>document.querySelector('.wes-gallery-scroll-hint').classList.contains('wes-cue-dismissed'));
    assert.equal(await hint.getAttribute('aria-hidden'),'true');
    const copy=await page.evaluate(async()=>(await WESGalleryArticle()).html);
    assert(copy.includes('左滑查看更多')&&copy.includes('data:image/gif;base64,'));
    assert(!copy.includes('wes-cue-dismissed'));
    pass('WES gallery preview dismisses its hint without changing the saved or copied gallery cue');

    const demo=await browser.newPage({offline:true});
    demo.setDefaultTimeout(7500);
    demo.on('pageerror',error=>errors.push(error.message));
    await demo.goto(urls[1]);
    const samples=demo.locator('.example');
    assert.equal(await samples.count(),7);
    for(const width of [320,390,768,1280]){
      for(const colorScheme of ['light','dark']){
        await demo.setViewportSize({width,height:900});
        await demo.emulateMedia({colorScheme});
        assert(await samples.evaluateAll(nodes=>{
          const {clientWidth,scrollWidth}=document.documentElement;
          return clientWidth===scrollWidth&&nodes.every(node=>{
            const hint=node.querySelector('.hint'),mark=hint.querySelector('.mark');
            return hint.getBoundingClientRect().right>=mark.getBoundingClientRect().right&&getComputedStyle(hint).pointerEvents==='none';
          });
        }));
      }
    }
    for(const sample of await samples.all()){
      const cue=sample.locator('.hint'),rail=sample.locator('.rail');
      await rail.focus();
      await demo.keyboard.press('ArrowRight');
      await cue.and(sample.locator('.wes-cue-dismissed')).waitFor();
      assert.equal(await cue.getAttribute('aria-hidden'),'true');
      await sample.getByRole('button',{name:/重播/}).click();
      assert.equal(await cue.getAttribute('aria-hidden'),null);
    }
    pass('Seven local demos fit four widths in both themes and support arrow-key scrolling, dismissal and replay');
    await demo.emulateMedia({reducedMotion:'reduce'});
    for(const sample of await samples.all()){
      await sample.getByRole('button',{name:/重播/}).click();
      assert(await sample.locator('.mark i').evaluateAll(nodes=>nodes.every(el=>getComputedStyle(el).animationName==='none')));
      assert(await sample.locator('.mark img').evaluateAll(nodes=>nodes.every(el=>el.src.startsWith('data:image/png;'))));
      assert.equal(await sample.locator('.hint').evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
    }
    pass('Reduced-motion mode keeps all seven cues readable and stationary');
    const touch=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
    touch.setDefaultTimeout(7500);
    touch.on('pageerror',error=>errors.push(error.message));
    await touch.goto(urls[1]);
    const touchRail=touch.locator('.rail').first();
    const bounds=await touchRail.boundingBox();
    const cdp=await touch.context().newCDPSession(touch);
    const y=Math.round(bounds.y+bounds.height/2);
    const start=Math.round(bounds.x+bounds.width-32);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:start,y}]});
    for(let i=1;i<=7;i++){
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start-28*i,y}]});
      await touch.waitForTimeout(20);
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await touch.locator('.example').first().locator('.wes-cue-dismissed').waitFor();
    assert(await touchRail.evaluate(node=>node.scrollLeft>=24));
    pass('Simulated phone swipe scrolls the rail natively and dismisses its cue');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({browser:browser.version(),protocol:'file:',offline:true,results},null,2));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
