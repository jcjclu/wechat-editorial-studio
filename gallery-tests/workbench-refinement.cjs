'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

async function main(){
  const file=path.resolve(process.argv[2]||path.join(__dirname,'..','studio-template-p0-dev.html'));
  const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
  const results=[],errors=[];
  const pass=name=>results.push({name,status:'PASS'});
  const headline='城市观察与深度报道：正文标题应在工作台顶部完整显示';
  try{
    const page=await browser.newPage({viewport:{width:1272,height:900}});
    page.setDefaultTimeout(7500);
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(()=>window.WESAppearance&&window.WESIcons);
    const click=id=>page.locator('#'+id).click();
    const trigger=id=>page.locator('#'+id).evaluate(node=>node.click());
    const focused=id=>page.evaluate(id=>document.activeElement?.id===id,id);
    await page.locator('#articleMeta > summary').click();
    await page.locator('#title').fill(headline);
    await page.locator('#articleMeta > summary').click();
    assert.equal(await page.locator('#activeDraftName').innerText(),headline);
    await click('saveDraft');
    let layouts=0;
    const toolbarLayouts=new Map();
    for(const style of ['Classic','Focus']) for(const width of [390,760,960,1120,1240,1272,1440])
    for(const language of ['zh','en','fr']) for(const theme of ['light','dark']){
      await page.setViewportSize({width,height:900});
      await trigger('wesEditorStyle'+style);
      await page.evaluate(([language,theme])=>{
        const locale=document.getElementById('uiLanguage');
        locale.value=language;locale.dispatchEvent(new Event('change'));
        WESAppearance.set(theme);
      },[language,theme]);
      assert.equal(await page.locator('#activeDraftName').innerText(),headline);
      const geometry=await page.locator('.brandrow').evaluate(row=>{
        const [title,tools]=row.querySelectorAll('#activeDraftName,.wes-header-utilities');
        return {
          overflow:row.scrollWidth-row.clientWidth,
          titleFits:title.scrollWidth<=title.clientWidth+1&&title.getClientRects().length>0,
          separated:title.getBoundingClientRect().right<=tools.getBoundingClientRect().left+1,
          commandbarFits:document.querySelector('.commandbar').scrollWidth<=window.innerWidth
        };
      });
      assert(geometry.overflow<=1&&geometry.titleFits&&geometry.separated&&geometry.commandbarFits,
        JSON.stringify({style,width,language,theme,geometry}));
      const groups=await page.locator('.editorbar').evaluate(row=>{
        const [edit,preview]=row.querySelectorAll('.wes-editor-views,.wes-preview-tools');
        const box=row.getBoundingClientRect(), left=edit.getBoundingClientRect(),right=preview.getBoundingClientRect();
        const bar=document.querySelector('.commandbar'),toolbox=bar.querySelector('.wes-author-actions').getBoundingClientRect();
        const delivery=bar.querySelector('.wes-verify-actions').getBoundingClientRect();
        return {
          editorHeight:Math.round(box.height),
          commandHeight:Math.round(bar.getBoundingClientRect().height),
          rightEdge:Math.round(box.right-right.right-parseFloat(getComputedStyle(row).paddingRight)),
          separated: right.top>=left.bottom-1||right.left>=left.right-1,
          wideSingleRow:Math.abs(toolbox.top-delivery.top)<2,
          previewNames:[...preview.querySelectorAll('button,select')].every(node=>node.getAttribute('aria-label'))
        };
      });
      assert(groups.rightEdge<=2&&groups.separated&&groups.previewNames,JSON.stringify({style,width,language,theme,groups}));
      if(width>=1240)assert(groups.wideSingleRow,JSON.stringify({style,width,language,theme,groups}));
      const key=[style,width,theme].join('/');
      const item=toolbarLayouts.get(key);
      if(item) assert.deepEqual(groups,item,JSON.stringify({style,width,language,theme,groups,item}));
      else toolbarLayouts.set(key,groups);
      layouts++;
    }
    assert(await page.locator('.brandrow > .version').isHidden());
    assert(await page.locator('.commandbar #historyMenu').isVisible());
    assert(await page.locator('.commandbar #openCanvasStudio').isVisible());
    assert.equal(await page.locator('#workspaceDensity').evaluate(node=>node.closest('dialog').id),'wesSettings');
    pass(`Title and status retain dedicated space at ${layouts} viewport, locale, theme and editor style combinations`);

    await page.setViewportSize({width:1272,height:900});
    const more=page.locator('#moreMenu > summary');
    await more.press('ArrowDown');
    const geometry=await page.locator('#wesCopyMetaActions button').evaluateAll(nodes=>nodes.map(node=>{
      const icon=node.querySelector('svg').getBoundingClientRect(),label=node.querySelector('.wes-delivery-label').getBoundingClientRect();
      return {delta:Math.abs(icon.top-label.top),line:parseFloat(getComputedStyle(node.querySelector('.wes-delivery-label')).lineHeight)};
    }));
    assert.equal(geometry.length,2);
    assert(geometry.every(item=>item.delta<=1&&item.line>=18),JSON.stringify(geometry));
    await page.keyboard.press('Escape');
    assert.equal(await more.evaluate(node=>document.activeElement===node&&!node.parentElement.open),true);
    pass('Overflow menu aligns icons with the first text line and Escape restores trigger focus');

    if(!await page.locator('#inlineToolbar').isVisible())await click('toggleRight');
    await page.locator('#paraText').evaluate(node=>{
      node.focus();node.setSelectionRange(0,5);node.dispatchEvent(new Event('select'));
    });
    const colors=['inline-color-value','inline-background-value'];
    for(const id of colors){
      const input=page.locator('#'+id);
      assert(await input.isEnabled());
      const dimensions=await input.evaluate(node=>{
        const style=getComputedStyle(node);
        return [node.offsetWidth,node.offsetHeight,style.padding,style.borderTopWidth];
      });
      assert.deepEqual(dimensions,[28,28,'4px','0px']);
    }
    await page.locator('#inline-color-value').fill('#116644');
    await trigger('inline-color');
    assert(await page.evaluate(()=>JSON.stringify(snapshot()).includes('#116644')));
    pass('Paragraph colour and highlight share compact wells and native colour editing still writes a selection');

    const paragraphActions=page.locator('.paragraph-actions');
    await paragraphActions.locator('summary').click();
    const addition=page.locator('#addRule'),removal=page.locator('#removeRule');
    for(const button of [addition,removal]){
      assert((await button.locator('svg').boundingBox()).width>=22);
      assert((await button.boundingBox()).height>=36);
      assert(await button.locator('.wes-tool-label').isVisible());
    }
    const text=await page.locator('#body').inputValue();
    const ruleCount=()=>page.evaluate(()=>snapshot().style?.blocks?.[selected]?.rules||0);
    const rules=await ruleCount();
    await addition.click();
    assert.equal(await ruleCount(),rules+1);
    await removal.click();
    assert.equal(await ruleCount(),rules);
    assert.equal(await page.locator('#body').inputValue(),text);
    pass('The labelled divider actions use clear signs and add or remove a divider without changing article text');

    const dialogs=[
      ['navQA','qaDialog','qaClose','#qaPreDetails>summary'],
      ['wesDeliveryOpen','wesDeliveryCenter','wesDeliveryClose','#wesPostContents>summary'],
      ['openCanvasStudio','imageStudioHub','imageHubClose',null]
    ];
    for(const [opener,dialog,closer,disclosure] of dialogs){
      await click(opener);
      const panel=page.locator('#'+dialog);
      assert(await panel.evaluate(node=>node.open));
      const button=page.locator('#'+closer);
      assert.equal(await button.locator('svg[data-wes-icon="close"]').count(),1);
      const box=await button.boundingBox();
      assert.deepEqual([box.width,box.height],[36,36]);
      assert(await button.getAttribute('aria-label'));
      if(disclosure){
        const summary=page.locator(disclosure);
        assert.equal(await summary.locator('svg[data-wes-icon="chevronRight"]').count(),1);
        await summary.press('Enter');
        assert(await summary.evaluate(node=>node.parentElement.open));
      }
      await page.keyboard.press('Escape');
      await panel.waitFor({state:'hidden'});
      assert(await focused(opener),opener);
      await click(opener);
      await click(closer);
      await panel.waitFor({state:'hidden'});
      assert(await focused(opener),opener);
    }
    await click('wesDeliveryOpen');
    await click('wesDeliverQA');
    await page.locator('#qaDialog').waitFor();
    await page.keyboard.press('Escape');
    assert(await focused('wesDeliveryOpen'));
    await page.locator('#assetFiles').setInputFiles(path.join(__dirname,'4x3-A.png'));
    await page.waitForFunction(()=>WESPreviewAssets().length===1);
    await click('openCanvasStudio');
    await click('imageHubEdit');
    const quick=page.locator('#imageQuickStudio');
    await quick.waitFor();
    assert.equal(await quick.locator('#imageQuickClose svg[data-wes-icon="close"]').count(),1);
    assert.equal(await quick.locator('#imageLegacyTools>summary svg[data-wes-icon="chevronRight"]').count(),1);
    await page.keyboard.press('Escape');
    await quick.waitFor({state:'hidden'});
    assert(await focused('openCanvasStudio'));
    pass('Assets, checks and delivery share close controls and return focus by click or Escape, including the delivery-to-checks route');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({browser:browser.version(),layouts,protocol:'file:',results},null,2));
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
