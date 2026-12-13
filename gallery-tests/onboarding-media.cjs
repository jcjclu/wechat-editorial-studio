'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

const file=path.resolve(process.argv[2]||path.join(__dirname,'../studio-template-p0-dev.html'));
async function ready(page){await page.waitForFunction(()=>window.WESVisualAssets?.available());}
async function run(){
 const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
 const results=[],errors=[],network=[];
 const pass=name=>results.push({name,status:'PASS'});
 try{
  const context=await browser.newContext({offline:true,viewport:{width:1390,height:890},reducedMotion:'no-preference'});
  context.on('weberror',e=>errors.push(String(e.error())));
  context.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url())});
  const page=await context.newPage();page.setDefaultTimeout(9500);
  await page.goto(pathToFileURL(file).href);
  await ready(page);
  const help=page.locator('#quickHelpTrigger'),panel=page.locator('#quickHelpPanel');
  const tour=page.locator('#wesProductTour');
  for(const [width,lang] of [[1390,'zh'],[820,'en'],[390,'fr']]){
   await page.setViewportSize({width,height:890});
   await page.selectOption('#uiLanguage',lang,{force:true});
   await help.hover();await help.focus();
   assert(await panel.isHidden());
   await help.press('Enter');
   assert(await panel.isVisible());assert(await tour.isHidden());
   assert.equal(await help.getAttribute('aria-expanded'),'true');
   assert.equal(await panel.locator('button').count(),2);
   assert.equal(await panel.locator('button').last().innerText(),{zh:'工作流程与引导',en:'Workflow guide',fr:'Guide de prise en main'}[lang]);
   assert(await panel.evaluate(n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;}));
   await page.keyboard.press('Escape');
   assert(await panel.isHidden());
   assert.equal(await help.getAttribute('aria-expanded'),'false');
   assert(await help.evaluate(n=>document.activeElement===n));
  }
  await help.click();await page.locator('#wesTourReplay').click();
  assert(await tour.isVisible());assert(await panel.isHidden());
  await page.locator('#wesTourClose').click();await page.locator('#wesTourLeave').click();
  assert(await tour.isHidden());assert(await help.evaluate(n=>document.activeElement===n));
  pass('Header help only exposes two choices, with explicit tour launch, Escape and focus return in all three languages');

  const sampleDialog=page.locator('#wesMediaSample'),link=page.locator('#wesMediaSampleOpen');
  await page.setViewportSize({width:1390,height:890});
  await page.selectOption('#uiLanguage','zh',{force:true});
  if(!await page.locator('#paraText').isVisible())await page.locator('#toggleRight').click();
  await page.fill('#paraText','Unsaved local paragraph');
  const original=await page.evaluate(()=>({state:snapshot(),id:active().id,drafts:lib.drafts.length,assets:WESPreviewAssets().length}));
  await help.click();await page.locator('#quickHelpDemo').click();
  assert(await sampleDialog.isVisible());assert(await tour.isHidden());
  assert.equal(await link.innerText(),'打开示例工作区');
  await link.waitFor({state:'visible'});
  const firstUrl=await link.evaluate(n=>n.href);
  const [sample]=await Promise.all([page.waitForEvent('popup'),link.click()]);
  await ready(sample);
  const actual=await sample.evaluate(async()=>{
   const state=snapshot(),assets=WESPreviewAssets(),html=(await WESGalleryArticle()).html;
   const content=document.createElement('template');content.innerHTML=html;
   const images=[...content.content.querySelectorAll('img')].filter(n=>n.alt);
   return {
    id:active().id,title:state.title,assets:assets.length,gallery:state.galleries[0].cards.length,
    named:images.map(n=>n.alt),external:images.some(n=>!n.src.startsWith('data:image/')),
    placed:assets.filter(a=>a.anchor&&a.anchor.line===2).length
   };
  });
  assert.equal(actual.title,'沿着河岸慢一点');
  assert.equal(actual.assets,3);assert.equal(actual.gallery,2);assert.equal(actual.placed,1);
  assert.notEqual(actual.id,original.id);
  assert.deepEqual(actual.named,['01-Canal.png','02-Bridge.png','03-Lanterns.png']);assert(!actual.external);
  await sample.close();
  assert.deepEqual(await page.evaluate(()=>({state:snapshot(),id:active().id,drafts:lib.drafts.length,assets:WESPreviewAssets().length})),original);
  assert.equal(await page.inputValue('#paraText'),'Unsaved local paragraph');
  await page.locator('#wesMediaSampleClose').click();
  await help.click();await page.locator('#quickHelpDemo').click();
  await link.waitFor({state:'visible'});assert.equal(await link.evaluate(n=>n.href),firstUrl);
  await page.locator('#wesMediaSampleClose').click();
  await page.fill('#paraText',original.state.body.split('\n')[original.state.selected]);
  await page.reload();await ready(page);
  await help.click();await page.locator('#quickHelpDemo').click();
  await link.waitFor({state:'visible'});assert.equal(await link.evaluate(n=>n.href),firstUrl);
  await page.locator('#wesMediaSampleClose').click();
  pass('Built-in sample opens as a separate editable workspace with one anchored image and a gallery, preserving unsaved text and reusing its saved copy');

  for(const [lang,title] of [['fr','Une promenade au bord de l’eau'],['en','A slow walk by the river']]){
   await page.selectOption('#uiLanguage',lang,{force:true});
   await page.locator('#wesSettingsButton').click();
   await page.locator('#wesSetting-help').click();
   await page.locator('#wesHelpDemo').click();
   await link.waitFor({state:'visible'});
   const localized=await context.newPage();await localized.goto(await link.evaluate(n=>n.href));await ready(localized);
   assert.equal(await localized.evaluate(()=>snapshot().title),title);
   assert.equal(await localized.evaluate(()=>WESLocale.language),lang);
   assert.equal(await localized.evaluate(()=>WESPreviewAssets().length),3);
   await localized.close();await page.locator('#wesMediaSampleClose').click();
  }
  pass('Settings opens the same multimedia sample flow with localized article content');

  await page.evaluate(()=>{
   window.deliveryAnimationStarts=[];
   document.addEventListener('animationstart',e=>{
    if(e.animationName.startsWith('wes-delivery-'))deliveryAnimationStarts.push(e.animationName);
   });
  });
  const button=page.locator('#wesDeliveryOpen');
  const before=await button.boundingBox();
  await button.hover();
  await page.waitForFunction(()=>getComputedStyle($('wesDeliveryOpen').querySelector('.wes-delivery-lid')).transform==='matrix(1, 0, 0, 1, 0, -2)');
  assert.deepEqual(await button.boundingBox(),before);
  await button.click();
  const ticks=()=>page.evaluate(()=>deliveryAnimationStarts.slice().sort());
  await page.waitForFunction(()=>deliveryAnimationStarts.length===2);
  assert.deepEqual(await ticks(),['wes-delivery-arrow','wes-delivery-lid']);
  await page.locator('#wesDeliveryClose').click();
  await page.evaluate(()=>{WESMotion.set('reduce');deliveryAnimationStarts.length=0;});
  await button.hover();
  assert.equal(await button.locator('.wes-delivery-lid').evaluate(n=>getComputedStyle(n).transform),'none');
  await button.click();
  assert.equal(await page.locator('#wesDeliveryTitle .wes-delivery-lid').evaluate(n=>getComputedStyle(n).animationName),'none');
  assert.deepEqual(await ticks(),[]);
  await page.locator('#wesDeliveryClose').click();
  await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>WESMotion.set('system'));
  await button.click();
  assert.equal(await page.locator('#wesDeliveryTitle .wes-delivery-lid').evaluate(n=>getComputedStyle(n).animationName),'none');
  assert.deepEqual(await ticks(),[]);
  pass('Delivery icon opens on hover and animates once in the dialog without moving the button, respecting both reduced-motion settings');
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  console.log(JSON.stringify({chromium:browser.version(),results},null,2));
 }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
