'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const file=path.resolve(process.argv[2]||path.join(__dirname,'..','studio-template-p0-dev.html'));
async function main(){
 const b=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
 const results=[],errors=[],network=[];
 const pass=name=>results.push({name,status:'PASS'});
 try{
  const c=await b.newContext({offline:true,viewport:{width:1390,height:890}});
  c.on('weberror',e=>errors.push(String(e.error())));
  c.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
  const p=await c.newPage();p.setDefaultTimeout(16000);
  const shot=async(name,id)=>{if(process.env.WES_SHOTS)await p.locator(id).screenshot({path:path.join(process.env.WES_SHOTS,name+'.png')})};
  const click=id=>p.click('#'+id);
  const ready=()=>p.waitForFunction(()=>window.WESVisualAssets?.available());
  const lang=k=>p.selectOption('#uiLanguage',k,{force:true});
  await p.goto(pathToFileURL(file).href);await ready();await lang('zh');
  await p.emulateMedia({reducedMotion:'reduce'});
  await click('wesSettingsButton');await click('wesSetting-appearance');await click('wesEditorStyleFocus');await click('wesSettingsClose');
  for(const k of ['dark','sand','deep-sea','system','light','mist']){
   await p.evaluate(k=>WESAppearance.set(k),k);await click('wesDeliveryOpen');
   const colors=await p.locator('#wesDeliverCopy').evaluate(n=>[getComputedStyle(n).color,getComputedStyle(n).backgroundColor]);
   assert(colors.every(v=>new Set(v.match(/\d+/g)).size===1),k+JSON.stringify(colors));
   await click('wesDeliveryClose');
  }
  pass('Minimal style keeps grayscale delivery actions on all six palettes');
  await click('navTemplates');await p.selectOption('#recipeSelect','GEN-T02');
  p.once('dialog',d=>d.accept());await click('recipeCreate');
  await p.waitForFunction(()=>active().mediaPlan?.length===2&&!dirty);await ready();
  const original=await p.evaluate(()=>snapshot());
  await p.fill('#paraText','Uncommitted test');
  await click('wesDeliveryOpen');await p.click('#deliveryMediaReview summary');
  await p.locator('#deliveryMediaReview .wes-media-locate').last().click();
  assert(await p.isVisible('#wesDeliveryCenter'));assert.match(await p.locator('#deliveryMediaReview p').innerText(),/当前编辑/);
  await click('wesDeliveryClose');assert.equal(await p.inputValue('#paraText'),'Uncommitted test');
  assert.deepEqual(await p.evaluate(()=>snapshot()),original);
  pass('Unapplied paragraph edits block navigation without loss');
  await p.fill('#paraText',original.body.split('\n')[original.selected]);
  await p.evaluate(()=>{active().mediaPlan[1].blockId='deleted-line';active().mediaPlan[0].blockId=null;select(3)});
  await click('wesDeliveryOpen');await p.click('#deliveryMediaReview summary');
  assert.equal(await p.locator('#deliveryMediaReview [data-status=detached] button').count(),0);
  assert.equal(await p.locator('#deliveryMediaReview .wes-media-locate').count(),1);
  await p.click('#deliveryMediaReview .wes-media-locate');
  await p.waitForFunction(()=>selected===0&&document.activeElement.dataset.visualLine==='0');
  pass('Simulated detached anchor has no jump. Before-body slot locates first paragraph');
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  console.log(JSON.stringify({chromium:b.version(),results},null,2));
 }finally{await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
