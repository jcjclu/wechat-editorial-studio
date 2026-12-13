'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
async function run(){
 const app=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'..','studio-template-p0-dev.html'))).href;
 const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
 const results=[],errors=[],network=[];
 const pass=name=>results.push({name,status:'PASS'});
 try{
  const context=await browser.newContext({offline:true,viewport:{width:1272,height:860}});
  const page=await context.newPage();
  page.setDefaultTimeout(15000);
  context.on('weberror',e=>errors.push(String(e.error())));
  context.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
  const ready=()=>page.waitForFunction(()=>window.WESVisualAssets?.available());
  const click=id=>page.locator('#'+id).click();
  const lang=v=>page.selectOption('#uiLanguage',v,{force:true});
  await page.goto(app);await ready();await lang('zh');
  await click('lock');
  await page.waitForFunction(()=>!!snapshot().locked&&!dirty);
  const state=()=>page.evaluate(()=>({data:snapshot(),id:active().id,undo:history.length,redo:future.length}));
  const baseline=await state();
  await click('wesSettingsButton');
  for(const locale of ['zh','en','fr']){
   await lang(locale);await click('wesSetting-author');
   const links=await page.locator('#wesAuthorSection a').evaluateAll(list=>list.map(a=>[a.href,a.target,a.innerText]));
   assert.deepEqual(links.map(a=>a.slice(0,2)),[['mailto:gacylu3@gmail.com',''],['https://jcjclu.github.io/career-portfolio-2027/'+({zh:'zh/',fr:'fr/',en:''})[locale],'_blank'],['https://ko-fi.com/jcjclu','_blank']]);
   assert(links.every(([,target,label])=>target? /新标签页|New tab|Nouvel onglet/.test(label):/邮件应用|email app|messagerie/.test(label)));
   assert.equal(await page.locator('.wes-monogram svg path').count(),1);
   assert.match(links[1][2],/我的个人主页|My website|Mon site personnel/);
   if(locale!=='zh')assert.doesNotMatch(await page.locator('#wesAuthorSection').innerText(),/\p{Script=Han}/u);
  }
  pass('Author in three languages shows the localized portfolio, feedback and support destinations and explains email and external links without requesting them');
  await click('wesSetting-editor');
  await page.check('#wesDensityFull');assert(await page.evaluate(()=>!$('workspace').classList.contains('simple-workspace')&&$('visualAdvanced').open));
  await page.reload();await ready();await click('wesSettingsButton');
  assert(await page.isChecked('#wesDensityFull'));
  await page.focus('#wesDensityFull');await page.keyboard.press('ArrowLeft');
  assert(await page.isChecked('#wesDensitySimple'));
  assert(await page.evaluate(()=>$('workspace').classList.contains('simple-workspace')&&!$('visualAdvanced').open));
  assert.deepEqual((await state()).data,baseline.data);
  pass('Density radio group works by click and keyboard, persists through reload and leaves the locked draft untouched');
  await click('wesSetting-data');
  await page.locator('.wes-settings-advanced summary').last().click();
  for(const width of [320,390,640,1272]){
   await page.setViewportSize({width,height:860});
   for(const locale of ['zh','en','fr']){
    await lang(locale);
    const ok=await page.evaluate(()=>{
     const imp=$('importDraft'),outer=imp.closest('details').getBoundingClientRect(),box=imp.getBoundingClientRect();
     const glyph=imp.querySelector('svg').getBoundingClientRect();
     const more=$('moreMenu').querySelector('summary').getBoundingClientRect();
     return box.left-outer.left>=12&&outer.right-box.right>=12&&outer.bottom-box.bottom>=12&&glyph.left-box.left>=10&&
       imp.scrollWidth<=imp.clientWidth+1&&more.width===more.height&&more.width>=32;
    });assert(ok,locale+' '+width);
   }
  }
  pass('12 viewport and language combinations retain inner draft-library padding and a square overflow control');
  await click('wesSettingsClose');
  const contrast=await page.evaluate(()=>{
   const luminance=rgb=>rgb.match(/[\d.]+/g).slice(-3).map(Number).map(c=>c/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((a,c,i)=>a+c*[.2126,.7152,.0722][i],0);
   const report=[];
   const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
   const rgb=v=>{ctx.fillStyle=v;ctx.fillRect(0,0,1,1);return 'rgb('+[...ctx.getImageData(0,0,1,1).data].slice(0,3).join(',')+')'};
   for(const palette of ['light','mist','sand','deep-sea','dark','system']){
    WESAppearance.set(palette);
    for(const animation of document.querySelector('.commandbar').getAnimations({subtree:true}))
     if(animation instanceof CSSTransition)animation.finish();
    for(const id of ['saveDraft','gptImport','copy']){
     const css=getComputedStyle($(id)),a=luminance(rgb(css.color)),b=luminance(rgb(css.backgroundColor));
     report.push({id,palette,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),bg:rgb(css.backgroundColor)});
    }
   }
   return report;
  });
  assert(contrast.every(t=>t.ratio>=4.5),JSON.stringify(contrast));
  for(const id of ['saveDraft','gptImport','copy'])assert(new Set(contrast.filter(t=>t.id===id).map(t=>t.bg)).size>=5,JSON.stringify(contrast));
  pass('18 resting toolbar foreground/background pairs meet 4.5:1 contrast, minimum '+Math.min(...contrast.map(t=>t.ratio)).toFixed(2));
  await lang('zh');
  await click('navTemplates');
  const before=await state();
  const dialog=page.locator('#recipeStructure'),rows=dialog.locator('.structure-row');
  const tab=i=>dialog.locator('.structure-switch button').nth(i).click();
  const selected=()=>page.evaluate(()=>WESRecipeLibrary.selected());
  const library=()=>page.evaluate(()=>WESScope.storage.getItem(WESRecipes.KEY));
  let exported;
  for(const [id,language] of [['GEN-T01','zh'],['GEN-T02','en'],['GEN-T05','fr']]){
   await lang(language);await page.selectOption('#recipeSelect',id);
   const master=await selected(),raw=await library();
   await click('recipeEditStructure');
   await click('structureAdd');await page.keyboard.press('Escape');
   await dialog.waitFor({state:'detached'});
   assert.equal(await library(),raw);assert.deepEqual(await state(),before);
   await click('recipeEditStructure');
   const title='Local '+id;
   await page.fill('#structureName',title);
   await rows.first().locator('input').fill('Opening <img> & context');
   await rows.first().locator('select').selectOption('heading');
   await rows.first().locator('button').nth(1).click();
   await tab(1);
   await click('structureAdd');
   await rows.last().locator('input').first().fill('Feature');
   await rows.last().locator('select').first().selectOption('gif');
   await rows.last().locator('select').last().selectOption(master.components[0].id);
   await rows.last().locator('input[type=checkbox]').check();
   await tab(0);
   await rows.nth(1).locator('.structure-remove').click();
   assert(await dialog.locator('.structure-error').innerText());
   await rows.nth(1).locator('button').nth(1).click();
   await click('structureAdd');
   await rows.last().locator('input').fill('');
   await click('structureSave');assert(await dialog.isVisible());assert.equal(await library(),raw);
   await rows.last().locator('input').fill('Final block');
   await tab(1);
   for(const width of [320,390,625,780,1272]){
    await page.setViewportSize({width,height:860});
    const overflow=await dialog.evaluate(d=>[d,...d.querySelectorAll('.workspace-dialog-body,.structure-row,.structure-actions,.structure-switch')].filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className));
    assert.deepEqual(overflow,[],id+' '+width+' '+overflow);
   }
   await click('structureSave');
   assert(!await dialog.isVisible(),await page.locator('.structure-error').allInnerTexts().then(String));
   await page.waitForFunction(()=>document.activeElement?.id==='recipeEditStructure');
   const copy=await selected();
   assert.equal(copy.name,title);assert.notEqual(copy.id,id);
   assert.equal(copy.components[2].id,master.components[0].id);
   assert.equal(copy.components[2].role,'heading');
   assert.equal(copy.components.length,master.components.length+1);
   assert.equal(copy.slots.length,master.slots.length+1);
   const compiled=await page.evaluate(copy=>WESRecipes.compile(copy,{}, {includeOptional:true}),copy);
   assert.match(compiled.state.body,/Opening <img> & context/);
   assert.equal(compiled.media.at(-1).line,2);assert.equal(compiled.media.at(-1).required,true);
   assert.equal(compiled.media.at(-1).type,'gif');
   assert.deepEqual(await state(),before);
   if(!await page.locator("#recipeExtraActions").evaluate(n=>n.open))await page.locator("#recipeExtraActions > summary").click();
   await page.locator("#recipeExport").waitFor();
   const [download]=await Promise.all([page.waitForEvent('download'),click('recipeExport')]);
   exported=await fs.readFile(await download.path());
   assert.deepEqual(JSON.parse(exported),copy);
   await page.selectOption('#recipeSelect',id);assert.deepEqual(await selected(),master);
   pass(id+' '+language+': cancel, validation, guarded deletion, stable anchor after two moves, new template, five widths, export and locked article integrity');
  }
  await page.reload();await ready();
  assert.equal(await page.evaluate(()=>JSON.parse(WESScope.storage.getItem(WESRecipes.KEY)).recipes.length),3);
  const other=await browser.newContext({offline:true}),p=await other.newPage();
  await p.goto(app);await p.waitForFunction(()=>window.WESVisualAssets?.available());
  await p.click('#navTemplates');
  await p.locator('#recipeFile').setInputFiles({name:'template.json',mimeType:'application/json',buffer:exported});
  await p.waitForFunction(()=>WESRecipeLibrary.selected()?.name==='Local GEN-T05');
  p.once('dialog',d=>d.accept());await p.click('#recipeCreate');
  await p.waitForFunction(()=>snapshot().body.includes('Final block'));
  assert.equal(await p.evaluate(()=>snapshot().roles[2]),'heading');
  await other.close();
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  pass('Saved copies persist after reload. Clean offline workspace imports exported JSON and creates a separate draft in the edited order');
  console.log(JSON.stringify({chromium:browser.version(),results,contrast},null,2));
 }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
