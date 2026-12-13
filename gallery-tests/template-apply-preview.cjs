'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

async function main() {
  const launcher = pathToFileURL(path.resolve(process.argv[2] ||
    path.join(__dirname,'..','studio-template-p0-dev.html'))).href;
  const browser = await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
  const context = await browser.newContext({offline:true,viewport:{width:1250,height:850}});
  const page = await context.newPage();
  const results = [], errors = [], external = [];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',req=>{if(/^https?:/.test(req.url()))external.push(req.url());});
  const dialog = page.locator('#recipeApplyDialog');
  const open = page.locator('#recipeApply');
  const confirm = page.locator('#recipeApplyConfirm');
  const snapshot = () => page.evaluate(()=>window.snapshot());
  const draftState = () => page.evaluate(()=>({state:snapshot(),id:active()?.id,dirty,
    undo:history.length,redo:future.length,stored:storage.getItem(WESDrafts.KEY)}));
  const pass = name => results.push({name,status:'PASS'});

  try {
    page.setDefaultTimeout(7500);
    await page.goto(launcher);
    await page.waitForFunction(()=>window.WESVisualAssets?.available());
    await page.locator('#uiLanguage').selectOption('zh',{force:true});
    await page.evaluate(()=>{
      const body='01 · Opening and context\n\n02 · Direct quotation “unchanged”\n03 · Closing and follow-up';
      restore({...snapshot(),title:'Synthetic case <2027>',digest:'Existing summary & scope',body,
        roles:{0:'heading',2:'quote'},marks:{0:[[0,2]]},locked:null,selected:0,
        blockIds:body.split('\n').map(()=>uid()),template:'standard',galleries:[],assetAnchors:[],
        inlineVersion:undefined,inlineMarks:undefined,style:{global:{size:19},blocks:{2:{align:'center'}},leading:0}});
      history=[];future=[];buttons();
    });
    await page.locator('#assetFiles').setInputFiles(['4x3-A.png','4x3-B.png'].map(file=>path.join(__dirname,file)));
    await page.waitForFunction(()=>WESPreviewAssets().length===2&&WESAssetBackupState()==='ready');
    await page.locator('#assetAnchor').evaluate(node=>node.click());
    await page.locator('#galleryAdd').click();
    for(const input of await page.locator('#galleryChoices input').all())await input.check();
    await page.locator('#galleryInsert').click();
    await page.locator('#lock').click();
    await page.waitForFunction(()=>WESAssetBackupState()==='ready'&&!dirty);
    const original = await snapshot();
    assert(original.locked);
    assert.equal(original.galleries.length,1);
    const assets = () => page.evaluate(()=>WESPreviewAssets().map(({id,anchor,data})=>({id,anchor,data})));
    const originalAssets = await assets();
    const paragraphOrder = original.body.split('\n').filter(Boolean);
    await page.locator('#navTemplates').click();

    for(const [id,slots,close] of [['GEN-T01',1,'button'],['GEN-T02',2,'escape'],['GEN-T05',5,'close']]) {
      await page.locator('#recipeSelect').selectOption(id);
      const before = await draftState();
      await open.click();
      assert(await dialog.isVisible(),await page.locator('#recipeStatus').textContent());
      assert.equal(await dialog.locator('.recipe-apply-media li').count(),slots);
      for(const suffix of ['Before','After']) {
        const paper = dialog.locator(`#recipeApply${suffix} .wes-library-paper`);
        assert.equal(await paper.locator('h3').textContent(),original.title);
        assert.equal(await paper.locator('.wes-recipe-preview-digest').textContent(),original.digest);
        assert.deepEqual(await paper.locator('p:not(.wes-recipe-preview-digest)').allTextContents(),paragraphOrder);
      }
      const markup = await dialog.locator('.wes-library-paper').evaluateAll(nodes=>nodes.map(node=>node.innerHTML));
      assert.notEqual(markup[0],markup[1]);
      assert.deepEqual(await draftState(),before);
      if(close==='escape')await page.keyboard.press('Escape');
      else if(close==='close')await dialog.locator('.workspace-close').click();
      else await page.locator('#recipeApplyCancel').click();
      await dialog.waitFor({state:'hidden'});
      await page.waitForFunction(()=>document.activeElement?.id==='recipeApply');
      assert.deepEqual(await draftState(),before);

      await open.click();
      await confirm.click();
      await dialog.waitFor({state:'hidden'});
      const applied = await draftState();
      const expected = await page.evaluate(state=>WESRecipes.applyStyleOnly(state,WESRecipeLibrary.selected()),before.state);
      assert.deepEqual(applied.state,expected);
      const {template,style,...content} = applied.state;
      const {template:priorTemplate,style:priorStyle,...priorContent} = before.state;
      assert.notDeepEqual({template,style},{template:priorTemplate,style:priorStyle});
      assert.deepEqual(content,priorContent);
      assert.deepEqual(style.blocks,priorStyle.blocks);
      assert.deepEqual(await assets(),originalAssets);
      assert.equal(applied.undo,before.undo+1);
      assert.equal(applied.id,before.id);

      await open.click();
      assert(await confirm.isDisabled());
      await page.locator('#recipeApplyCancel').click();
      await page.locator('#undo').click();
      assert.deepEqual(await snapshot(),before.state);
      assert.deepEqual(await assets(),originalAssets);
      assert.equal((await draftState()).undo,before.undo);
      assert.equal((await draftState()).redo,1);
      await page.waitForFunction(()=>!dirty);
      pass(`${id}: read-only comparison, cancel, one apply and one undo under Source Lock; media and local styles preserved`);
    }

    await page.setViewportSize({width:390,height:720});
    await page.evaluate(()=>WESAppearance.set('dark'));
    await page.locator('#uiLanguage').selectOption('fr',{force:true});
    await open.evaluate(button=>button.click());
    assert(await dialog.isVisible());
    assert.match(await dialog.locator('h2').textContent(),/Aperçu du modèle/);
    assert.match(await dialog.locator('#recipeApplyCancel').textContent(),/Annuler/);
    const a = await dialog.locator('#recipeApplyBefore').boundingBox();
    const b = await dialog.locator('#recipeApplyAfter').boundingBox();
    assert(a&&b&&b.y>=a.y+a.height&&b.x+b.width<=390);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    pass('390 px dark French layout stacks comparisons and closes with Escape');

    await page.evaluate(()=>{
      restore({...snapshot(),locked:null});
      $('paraText').value+=' · unapplied';
    });
    const unapplied = await page.locator('#paraText').inputValue();
    await open.evaluate(button=>button.click());
    assert(!(await dialog.isVisible()));
    assert.equal(await page.locator('#paraText').inputValue(),unapplied);
    assert.match(await page.locator('#recipeStatus').textContent(),/Terminez/);
    await page.evaluate(()=>restore(snapshot()));
    await open.evaluate(button=>button.click());
    await page.evaluate(()=>{
      $('digest').value+=' · changed while previewing';
      $('digest').dispatchEvent(new Event('input',{bubbles:true}));
    });
    const changed = await snapshot();
    await confirm.click();
    assert(await dialog.isVisible());
    assert(await confirm.isDisabled());
    assert.match(await dialog.locator('#recipeApplyFeedback').textContent(),/a changé/);
    assert.deepEqual(await snapshot(),changed);
    pass('Unapplied paragraph edits and drafts changed during preview are preserved');

    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    console.log(JSON.stringify({chromium:browser.version(),protocol:'file:',offline:true,results},null,2));
  } finally {await browser.close();}
}

main().catch(error=>{console.error(error);process.exitCode=1;});
