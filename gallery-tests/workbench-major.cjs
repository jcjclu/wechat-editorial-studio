'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

async function main(){
  const file=path.resolve(process.argv[2]||path.join(__dirname,'..','studio-template-p0-dev.html'));
  const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
  const results=[],errors=[],network=[];
  const pass=name=>results.push({name,status:'PASS'});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1250,height:850}});
    page.setDefaultTimeout(7500);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(()=>window.WESVisualAssets?.available());
    const setLanguage=language=>page.locator('#uiLanguage').selectOption(language,{force:true});
    const click=id=>page.locator('#'+id).click();
    const snap=()=>page.evaluate(()=>snapshot());
    const untilFrame=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await setLanguage('zh');

    const names=await page.evaluate(()=>['galleryAdd','visualInsert','openCanvasStudio','articleOperationHistory']
      .map(id=>[id,$(id).querySelector('svg').dataset.wesIcon,$(id).getAttribute('aria-label')]));
    assert.deepEqual(names.map(x=>x[1]),['galleryStack','imagePlus','artboard','list']);
    assert.match(names[3][2],/操作记录/);
    const trigger=page.locator('#historyMenu > summary');
    assert.equal(await trigger.locator('svg').first().getAttribute('data-wes-icon'),'versionFile');
    assert.match(await trigger.getAttribute('aria-label'),/版本历史/);
    await trigger.click();
    const save=page.locator('#saveVersion');
    const style=await save.evaluate(node=>{const s=getComputedStyle(node);return [s.borderTopStyle,s.backgroundColor];});
    assert.equal(style[0],'solid');
    assert.notEqual(style[1],'rgba(0, 0, 0, 0)');
    page.once('dialog',dialog=>dialog.accept('Test version'));
    await save.click();
    await page.waitForFunction(()=>!$('historyMenu').open);
    await trigger.click();
    page.once('dialog',dialog=>dialog.dismiss());
    await click('restoreVersion');
    assert.equal(await page.locator('#wesVersionFeedback').textContent(),'');
    assert(await page.locator('#restoreVersion').isVisible());
    page.once('dialog',dialog=>dialog.accept());
    await click('restoreVersion');
    assert.match(await page.locator('#wesVersionFeedback').textContent(),/版本已恢复/);
    await page.waitForFunction(()=>document.querySelector('#restoreVersion svg').getAnimations().length>0);
    await page.waitForFunction(()=>!$('historyMenu').open);
    pass('Distinct version and operation icons; clear creation button; cancelled restore stays put and success animates once');

    await page.locator('#wesSettingsButton').hover();
    await page.waitForFunction(()=>getComputedStyle($('wesSettingsButton').querySelector('svg')).transform!=='none');
    await page.evaluate(()=>WESMotion.set('reduce'));
    assert.equal(await page.locator('#wesSettingsButton svg').evaluate(svg=>getComputedStyle(svg).transform),'none');
    await trigger.click();
    page.once('dialog',dialog=>dialog.accept());
    await click('restoreVersion');
    assert.match(await page.locator('#wesVersionFeedback').textContent(),/版本已恢复/);
    assert.equal(await page.locator('#restoreVersion svg').evaluate(svg=>svg.getAnimations().length),0);
    await page.waitForFunction(()=>!$('historyMenu').open);
    pass('Settings motion and restore animation respect the reduced-motion preference');

    await page.evaluate(()=>{
      const body='Protected first paragraph\nProtected second paragraph';
      restore({...snapshot(),body,title:'Protected title',digest:'Protected summary',locked:null,
        selected:0,blockIds:body.split('\n').map(()=>uid()),roles:{},marks:{},style:undefined});
    });
    await click('lock');
    const lockedDraft=await snap();
    await click('sourcetab');
    const body=page.locator('#body');
    await body.press('Control+a');
    assert.equal(await page.locator('#wesSourceLockedFeedback').count(),0);
    await body.press('Delete');
    assert.match(await page.locator('#body + #wesSourceLockedFeedback').textContent(),/原文已锁定/);
    assert(await page.locator('#lock.wes-lock-attention').isVisible());
    await body.press('Control+v');
    assert.deepEqual(await snap(),lockedDraft);
    page.once('dialog',dialog=>dialog.accept());
    await click('lock');
    await page.waitForFunction(()=>!$('wesSourceLockedFeedback').textContent);
    await body.press('Control+a');await body.press('Backspace');
    assert.equal(await body.inputValue(),'');
    await body.press('Control+z');
    assert.equal(await body.inputValue(),lockedDraft.body);
    pass('Source Lock warns beside the active editor for Delete and paste, preserves the draft and allows clearing after unlock');

    await click('visualtab');
    let layouts=0;
    for(const theme of ['light','dark'])for(const language of ['zh','en','fr'])for(const width of [320,390,451,460,525,540,650,651,695,760,960,1250]){
      await page.setViewportSize({width,height:820});
      await setLanguage(language);
      await page.evaluate(theme=>WESAppearance.set(theme),theme);
      await untilFrame();
      const geometry=await page.locator('.editorbar').evaluate(row=>{
        const left=row.querySelector('.wes-editor-views').getBoundingClientRect();
        const right=row.querySelector('.wes-preview-tools').getBoundingClientRect();
        const center=r=>r.y+r.height/2;
        return {single:Math.abs(center(left)-center(right))<=3,separated:left.right<=right.left+1,
          fits:right.right<=row.getBoundingClientRect().right&&row.scrollWidth<=row.clientWidth+1};
      });
      assert(Object.values(geometry).every(Boolean),JSON.stringify({theme,language,width,geometry}));
      layouts++;
    }
    await page.setViewportSize({width:320,height:820});await untilFrame();
    const more=page.locator('.wes-preview-more > summary');
    await more.click();
    for(const id of ['visualInsert','jointPreview','width'])assert(await page.locator('#wesPreviewMoreMenu #'+id).isVisible());
    await page.keyboard.press('Escape');
    assert(await more.evaluate(node=>document.activeElement===node));
    pass(`${layouts} preview-bar layouts stay in a single row; narrow overflow keeps all controls`);

    await setLanguage('zh');
    await page.setViewportSize({width:1250,height:850});
    await click('navTemplates');
    assert(await page.locator('#recipeSearchField svg').isVisible());
    assert.match(await page.locator('#recipeApply').textContent(),/套用到当前稿件/);
    await click('recipeApply');
    assert(await page.locator('#recipeApplyConfirm').isVisible());
    await click('recipeApplyCancel');
    await page.locator('#recipeExtraActions > summary').click();
    assert.deepEqual(await page.locator('.recipe-action-group h3').allTextContents(),['模板管理','预览与文件','删除']);
    pass('Template search, visible application path and grouped secondary actions');

    await click('galleryAdd');
    const picker=page.locator('#galleryPicker');
    assert(await picker.locator('#galleryPickerImport #galleryImport').isVisible());
    assert(await picker.locator('#galleryPickerActions #galleryInsert').isDisabled());
    const files=picker.locator('#galleryImportFiles');
    const bad=await page.evaluate(()=>{
      const canvas=document.createElement('canvas');canvas.width=4001;canvas.height=4000;
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await files.setInputFiles({name:'too-wide.png',mimeType:'image/png',buffer:Buffer.from(bad,'base64')});
    const error=picker.locator('#galleryPickerError');
    await error.getByText('图片像素超过上限').waitFor();
    const pixels=await error.textContent();
    assert.match(pixels,/too-wide\.png.*4001 × 4000 px/);
    assert.match(pixels,/16,000,000 像素/);
    assert.match(pixels,/缩小到 .* px/);
    await files.setInputFiles({name:'too-heavy.png',mimeType:'image/png',buffer:Buffer.alloc(12*1048576+1)});
    await error.getByText('图片文件大小超过上限').waitFor();
    const bytes=await error.textContent();
    assert.match(bytes,/too-heavy\.png.*12,582,913 字节/);
    assert.match(bytes,/上限 12 MiB/);
    assert.equal(await page.evaluate(()=>WESPreviewAssets().length),0);
    await files.setInputFiles(['4x3-A.png','4x3-B.png'].map(name=>path.join(__dirname,name)));
    await page.waitForFunction(()=>!$('galleryInsert').disabled);
    assert.equal((await error.textContent()).trim(),'');
    assert.deepEqual(await picker.locator('.gallery-pick-order').allTextContents(),['1','2']);
    await click('galleryInsert');
    assert.equal((await snap()).galleries.length,1);
    pass('Gallery picker reports actual pixel or byte limit, retries safely, and inserts images in selected order');

    assert.deepEqual(errors,[]);
    assert.deepEqual(network,[]);
    console.log(JSON.stringify({chromium:browser.version(),protocol:'file:',offline:true,results},null,2));
  }finally{await browser.close();}
}

main().catch(error=>{console.error(error);process.exitCode=1;});
