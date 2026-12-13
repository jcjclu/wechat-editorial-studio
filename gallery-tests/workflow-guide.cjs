'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const file=path.resolve(process.argv[2]||path.join(__dirname,'../studio-template-p0-dev.html'));

async function run(){
 const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
 const results=[],errors=[],network=[];
 const pass=name=>results.push({name,status:'PASS'});
 try{
  const c=await browser.newContext({offline:true,viewport:{width:1370,height:890},reducedMotion:'reduce'});
  c.on('weberror',error=>errors.push(String(error.error())));
  c.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
  const p=await c.newPage();
  p.setDefaultTimeout(11000);
  await p.goto(pathToFileURL(file).href);
  await p.waitForFunction(()=>window.WESVisualAssets?.available());
  const byId=id=>p.locator('#'+id);
  const click=id=>byId(id).click();
  const tour=byId('wesProductTour'),card=byId('wesTourCard');
  const stages=p.locator('#wesWorkflowStages button');
  const lang=value=>p.selectOption('#uiLanguage',value,{force:true});
  const guide=async()=>{await click('quickHelpTrigger');await click('wesTourReplay');};
  const close=async()=>{await click('wesTourClose');await click('wesTourLeave');assert(await tour.isHidden());};
  const theme=name=>p.evaluate(name=>WESAppearance.set(name),name);
  const state=()=>p.evaluate(()=>({draft:active().id,state:snapshot()}));
  const shot=async(name,id)=>{
   if(process.env.WES_SHOTS)await byId(id).screenshot({path:path.join(process.env.WES_SHOTS,name+'.png')});
  };

  const labels={
   zh:['导入','排版','图片与图集','预览与核对','交付与备份'],
   en:['Import','Style','Add media','Review','Deliver and back up'],
   fr:['Importer','Mettre en page','Ajouter des images','Prévisualiser et vérifier','Transférer et sauvegarder']
  };
  for(const [locale,width] of [['zh',1370],['en',820],['fr',320]]){
   await lang(locale);
   await p.setViewportSize({width,height:720});
   await guide();
   assert.deepEqual(await stages.locator('strong').allTextContents(),labels[locale]);
   assert(await stages.first().evaluate(node=>document.activeElement===node));
   assert(await byId('wesTourSpotlight').isHidden());
   assert(await byId('wesTourNext').isHidden());
   assert(await byId('wesWorkflowOverview').isHidden());
   for(const palette of ['light','dark','mist','sand','deep-sea','system']){
    await theme(palette);
    assert(await card.evaluate(node=>{
     const r=node.getBoundingClientRect();
     const stages=Array.from(node.querySelectorAll('.wes-workflow-stage'));
     return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&node.scrollWidth<=node.clientWidth+1
      &&stages.every(button=>button.scrollWidth<=button.clientWidth+1&&button.getBoundingClientRect().height>=44);
    }),locale+' '+palette);
   }
   await close();
   assert(await byId('quickHelpTrigger').evaluate(node=>document.activeElement===node));
  }
  pass('Five localized stage buttons fit desktop, tablet and 320 px in all six themes');

  await lang('en');
  await p.setViewportSize({width:1370,height:890});
  await theme('sand');
  const before=await state();
  await guide();
  await shot('workflow-overview-sand','wesTourCard');
  await click('wesWorkflowStart');
  assert(await byId('wesWorkflowActions').isHidden());
  assert(await byId('wesWorkflowStages').isHidden());
  assert(await byId('wesTourNext').isVisible());
  for(const [i,title] of [
   'Import an article','Templates and components','Protect source text','Place a single image','Add a swipeable gallery',
   'Open the phone preview','Review the draft for delivery','Copy or export your article','Back up your workspace'
  ].entries()){
   assert.equal(await byId('wesTourTitle').innerText(),title);
   assert.match(await byId('wesTourStep').innerText(),new RegExp((i+1)+' / 9$'));
   if(i===2)assert(await byId('wesTourTry').isHidden());
   if(i===8)assert.match(await byId('wesTourCompletionHint').innerText(),/circled i/);
   await click('wesTourNext');
  }
  assert(await tour.isHidden());
  assert.deepEqual(await state(),before);
  pass('All nine steps run in editorial order and do not change the active draft');

  await p.setViewportSize({width:390,height:745});
  await guide();
  await stages.nth(4).click();
  assert.equal(await byId('wesTourTitle').innerText(),'Copy or export your article');
  assert(await byId('wesTourSpotlight').isVisible());
  await click('wesWorkflowOverview');
  assert(await stages.nth(4).evaluate(node=>document.activeElement===node));
  await stages.nth(3).click();
  assert.equal(await byId('wesTourTitle').innerText(),'Open the phone preview');
  await click('wesTourTry');
  await click('wesTourStay');
  assert(await tour.isVisible());
  await click('wesTourTry');
  await click('wesTourLeave');
  await byId('mobilePreviewDialog').waitFor();
  await click('mobilePreviewClose');
  assert(await tour.isHidden());
  await guide();
  await stages.nth(4).click();
  await click('wesTourTry');
  await click('wesTourLeave');
  await byId('wesDeliveryCenter').waitFor();
  await click('wesDeliveryClose');
  assert.deepEqual(await state(),before);
  pass('Stage jump restores focus, and tool handoff works for phone preview and compact-layout delivery');

  await p.setViewportSize({width:1370,height:890});
  await click('wesSettingsButton');
  assert.match(await byId('wesSetting-help').locator('svg path').getAttribute('d'),/M12 11v5m0-8/);
  await click('wesSetting-help');
  await click('wesTourSettingsReplay');
  await click('wesWorkflowSample');
  await byId('wesMediaSampleOpen').waitFor();
  await click('wesMediaSampleClose');
  assert(await tour.isHidden());
  assert(await byId('wesSettingsButton').evaluate(node=>document.activeElement===node));
  pass('Settings reopens the workflow and its sample link without moving the current draft');

  for(const [locale,pattern] of [
   ['zh',/哪儿不方便/],
   ['en',/hard to find or took an extra step/],
   ['fr',/un bouton est difficile à trouver ou si une étape vous ralentit/]
  ]){
   await lang(locale);
   await click('wesSettingsButton');
   await click('wesSetting-author');
   assert.match(await p.locator('.wes-author-note').innerText(),pattern);
   assert.equal(await byId('wesAuthor-homepage').getAttribute('target'),'_blank');
   assert.match(await byId('wesAuthor-feedback').getAttribute('href'),/^mailto:/);
   assert.equal(await byId('wesAuthor-coffee').getAttribute('target'),'_blank');
   if(locale==='fr'){
    await theme('deep-sea');await shot('author-fr-deep-sea','wesSettings');
   }
   await click('wesSettingsClose');
  }
  pass('Author feedback invitation and external link destinations display in all three languages');

  assert.deepEqual(await state(),before);
  assert.deepEqual(errors,[]);
  assert.deepEqual(network,[]);
  console.log(JSON.stringify({chromium:browser.version(),results},null,2));
 }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
