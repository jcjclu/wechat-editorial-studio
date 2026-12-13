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
  await p.evaluate(()=>{window.logLock=[];document.addEventListener('animationstart',e=>{
   if(e.target.closest('#lock'))window.logLock.push(e.animationName);
  });});
  await click('lock');
  await p.waitForFunction(()=>logLock.includes('wesLatch'));
  assert.equal(await p.locator('#lock svg').getAttribute('data-wes-icon'),'lock');
  await shot('locked','.commandbar');
  const green=await p.locator('#lock').evaluate(n=>getComputedStyle(n).color);
  const [r,g,bval]=green.match(/[0-9.]+/g).map(Number);
  assert(g>r&&g>bval,green);
  p.once('dialog',d=>d.dismiss());await click('lock');
  assert.equal(await p.locator('#lock').getAttribute('aria-pressed'),'true');
  assert.deepEqual(await p.evaluate(()=>logLock),['wesLatch']);
  p.once('dialog',d=>d.accept());await click('lock');
  await p.waitForFunction(()=>logLock.includes('wesRelease'));
  assert.equal(await p.locator('#lock svg').getAttribute('data-wes-icon'),'unlock');
  pass('Closed green lock, cancelled unlock, confirmed release with a distinct shackle animation');
  await p.emulateMedia({reducedMotion:'reduce'});await click('lock');
  assert.equal(await p.locator('#lock').getAttribute('data-lock-motion'),null);
  p.once('dialog',d=>d.accept());await click('lock');
  assert.deepEqual(await p.evaluate(()=>logLock),['wesLatch','wesRelease']);
  pass('System reduced motion suppresses both lock actions');
  await p.emulateMedia({reducedMotion:'no-preference'});
  await click('wesSettingsButton');await click('wesSetting-appearance');await click('wesTheme-sand');
  await p.mouse.move(0,0);await p.waitForTimeout(260);
  assert.equal(await p.locator('.wes-build-label').innerText(),'Preview 35');
  const expected={dark:'rgb(13, 16, 21)',mist:'rgb(219, 234, 251)','deep-sea':'rgb(9, 34, 55)',light:'rgb(255, 255, 255)',sand:'rgb(246, 229, 205)',system:'rgb(255, 255, 255)'};
  const swatches=()=>p.locator('.wes-palette-grid button').evaluateAll(nodes=>nodes.map(n=>[n.dataset.theme,getComputedStyle(n).backgroundColor]));
  const settle=()=>p.evaluate(async()=>{
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   await Promise.all(document.querySelector('.wes-palette-grid').getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{})));
  });
  await settle();
  const before=await swatches();
  for(const [id,rgb] of Object.entries(expected)){
   await p.hover('#wesTheme-'+id);await settle();
   assert.deepEqual(await swatches(),before.map(([key,bg])=>[key,key===id?rgb:bg]));
   assert.equal(await p.evaluate(()=>WESAppearance.get()),'sand');
   if(id==='dark')await shot('hover','#wesSettings');
  }
  await p.mouse.move(0,0);await settle();assert.deepEqual(await swatches(),before);
  await click('wesSettingsClose');
  await p.evaluate(()=>WESMotion.set('reduce'));
  await click('lock');
  assert.equal(await p.locator('#lock').getAttribute('data-lock-motion'),null);
  const contrasts=await p.evaluate(()=>{
   const luminance=rgb=>rgb.match(/[0-9.]+/g).map(Number).slice(0,3).map(c=>c/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((a,c,i)=>a+c*[.2126,.7152,.0722][i],0);
   const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
   const rgb=v=>{ctx.fillStyle=v;ctx.fillRect(0,0,1,1);return 'rgb('+[...ctx.getImageData(0,0,1,1).data].slice(0,3).join(',')+')'};
   const result=[];
   for(const palette of ['light','dark','deep-sea','mist','sand','system']){
    WESAppearance.set(palette);const style=getComputedStyle($('lock'));
    const a=luminance(rgb(style.color)),b=luminance(rgb(style.backgroundColor));
    result.push([palette,(Math.max(a,b)+.05)/(Math.min(a,b)+.05)]);
   }
   WESAppearance.set('sand');return result;
  });
  assert(contrasts.every(([,value])=>value>=4.5),JSON.stringify(contrasts));
  p.once('dialog',d=>d.accept());await click('lock');
  assert.deepEqual(await p.evaluate(()=>logLock),['wesLatch','wesRelease']);
  await p.evaluate(()=>WESMotion.set('system'));
  pass('In-app reduced motion and resting lock contrast on all six palettes, minimum '+Math.min(...contrasts.map(t=>t[1])).toFixed(2));
  pass('Six hover previews remain inside the target tile, leave restores the sample and selection');
  await click('wesDeliveryOpen');assert(!await p.isVisible('#deliveryMediaReview'));await click('wesDeliveryClose');
  await click('navTemplates');await p.selectOption('#recipeSelect','GEN-T02');
  p.once('dialog',d=>d.accept());await click('recipeCreate');
  await p.waitForFunction(()=>active().mediaPlan?.length===2&&!dirty);await ready();
  await p.reload();await ready();await lang('zh');
  const plan=await p.evaluate(()=>active().mediaPlan);
  assert.equal(plan.length,2);
  await click('wesDeliveryOpen');await p.locator('#deliveryMediaReview summary').click();
  assert.equal(await p.locator('#deliveryMediaReview [data-status=empty]').count(),2);
  await shot('media','#wesDeliveryCenter');
  await click('wesDeliverQA');await p.locator('#qaMediaReview summary').click();
  assert.equal(await p.locator('#qaMediaReview [data-status=empty]').count(),2);
  await click('qaClose');
  pass('No template reminders on a normal draft. Case template required gaps persist after reload in QA and Delivery');
  await click('lock');
  const source=await p.evaluate(()=>snapshot().locked);
  await p.locator('#assetFiles').setInputFiles(path.join(__dirname,'4x3-A.png'));
  await p.waitForFunction(()=>WESPreviewAssets().length===1&&WESAssetBackupState()==='ready');
  await p.locator('#assetAnchor').evaluate(n=>n.click());
  await p.waitForFunction(()=>WESPreviewAssets()[0].anchor);
  for(const k of ['zh','en','fr']){
   await lang(k);await click('wesDeliveryOpen');
   const review=p.locator('#deliveryMediaReview');await review.locator('summary').click();
   assert.equal(await review.locator('[data-status=candidate]').count(),1);
   assert.equal(await review.locator('[data-status=empty]').count(),1);
   assert.match(await review.locator('summary').innerText(),/1/);
   await click('wesDeliveryClose');
  }
  assert.deepEqual(await p.evaluate(()=>snapshot().locked),source);
  pass('Adding an image under Source Lock updates the matching position only across all three interface languages');
  await lang('zh');
  await p.locator('#assetFiles').setInputFiles(path.join(__dirname,'4x3-B.png'));
  await p.waitForFunction(()=>WESPreviewAssets().length===2&&WESAssetBackupState()==='ready');
  await click('galleryAdd');
  for(const picker of await p.locator('#galleryChoices input').all())await picker.check();
  await click('galleryInsert');
  await p.waitForFunction(()=>snapshot().galleries?.length===1&&WESAssetBackupState()==='ready');
  await click('wesDeliveryOpen');
  assert.match(await p.locator('#wesDeliveryAssets').innerText(),/已定位 2.*待定位 0.*缺失 0/);
  const [dl]=await Promise.all([p.waitForEvent('download'),click('wesDeliverPost')]);
  const zip=await fs.readFile(await dl.path()),entries={};
  for(let offset=0;zip.readUInt32LE(offset)===0x04034b50;){
   const size=zip.readUInt32LE(offset+18),n=zip.readUInt16LE(offset+26),start=offset+30+n+zip.readUInt16LE(offset+28);
   entries[zip.toString('utf8',offset+30,offset+30+n)]=zip.subarray(start,start+size);offset=start+size;
  }
  assert.equal(entries['body.txt'].toString(),source.body);
  assert.deepEqual(JSON.parse(entries['draft.json']).draft.mediaPlan,plan);
  assert.equal(Object.keys(entries).filter(n=>n.startsWith('assets/')).length,2);
  assert.deepEqual(await p.evaluate(()=>snapshot().locked),source);
  pass('Post ZIP contains unchanged locked text, the original checklist and only one copy of a reused asset');
  await click('workspaceTools');
  const [backup]=await Promise.all([p.waitForEvent('download'),click('workspaceBackup')]);
  const data=await fs.readFile(await backup.path());
  await p.locator('#workspaceRecoveryFile').setInputFiles({name:'sample.json',mimeType:'application/json',buffer:data});
  await click('workspaceRestore');
  const link=p.locator('#workspaceRecoveryDialog a[href^="#workspace="]');await link.waitFor();
  const other=await c.newPage();await other.goto(await link.evaluate(n=>n.href));await other.waitForFunction(()=>window.WESVisualAssets?.available());
  assert.deepEqual(await other.evaluate(()=>active().mediaPlan),plan);
  assert.deepEqual(await other.evaluate(()=>snapshot().locked),source);
  pass('Restoring an independent workspace keeps media requirements and locked source');
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  console.log(JSON.stringify({chromium:b.version(),results},null,2));
 }finally{await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
