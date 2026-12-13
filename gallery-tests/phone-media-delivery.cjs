'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium,devices}=require('playwright');

const candidate=path.resolve(process.argv[2]||path.join(__dirname,'../studio-template-p0-dev.html'));
const prior=process.argv[3]&&path.resolve(process.argv[3]);
const demo=process.env.WES_DEMO_ART;
const names=['01-Canal.png','02-Bridge.png','03-Lanterns.png'];

function sample(){
 return {
  title:'沿着河岸慢一点',
  digest:'一篇虚构的城市散步手记。从河面、桥影到灯光，用三张原创插画记录一段黄昏。',
  body:[
   '入秋以后，河岸的颜色会比钟表更早提醒人们傍晚到了。今天我们从渡口出发，沿着水面看三处光线。',
   '01 · 河面先暗下来',
   '远处仍然亮着，水里的倒影已经散开。停在这里几分钟，能看见风从对岸一点点走过来。',
   '“最值得留住的那一刻，往往发生在我们决定再等一分钟之后。”',
   '02 · 桥影与灯光',
   '左滑看看同一段河岸的两种光线。先经过桥，再到灯下。',
   '散步清单',
   '• 在渡口停一下，留意水面的颜色。',
   '• 走过桥，再回头看同一条岸线。',
   '◆ 这是一篇 WES 示范稿。地点、文字和插画均为虚构示例。'
  ].join('\n'),
  roles:{1:'heading',3:'quote',4:'heading',6:'heading'},
  marks:{}
 };
}

async function setup(p){
 const state=sample();
 await p.evaluate(s=>{
  restore({...snapshot(),...s,blockIds:s.body.split('\n').map(()=>uid()),template:'newsroom'});
  active().name=s.title;
  if(!persist())throw Error($('status').textContent);
 },state);
 const files=demo?names.map(f=>path.join(demo,f)):await Promise.all(names.map(async (name,i)=>({
  name,mimeType:'image/png',buffer:await fs.readFile(path.join(__dirname,i===1?'4x3-B.png':'4x3-A.png'))
 })));
 await p.locator('#assetFiles').setInputFiles(files);
 await p.waitForFunction(()=>WESPreviewAssets().length===3&&WESAssetBackupState()==='ready');
 if(demo){
  await p.evaluate(()=>{
   const assets=WESPreviewAssets();
   for(const asset of assets){
    WESSelectPreviewAsset(asset.id);
    for(const [id,value] of [['assetSource','WES 原创示例插画'],['assetRights','cleared']]){
     const field=$(id);field.value=value;field.dispatchEvent(new Event('change'));
    }
   }
   WESSelectPreviewAsset(assets[0].id);
  });
  await p.waitForFunction(()=>WESAssetBackupState()==='ready');
 }
 await p.evaluate(()=>{select(2);$('assetAnchor').click()});
 await p.waitForFunction(()=>WESPreviewAssets()[0].anchor?.line===2);
 await p.evaluate(()=>select(5));
 await p.locator('#galleryAdd').click();
 const galleryChoices=await p.locator('#galleryChoices input').all();
 for(const [i,choice] of galleryChoices.entries())await choice.setChecked(i>0);
 await p.locator('#galleryInsert').click();
 await p.waitForFunction(()=>snapshot().galleries?.[0]?.cards.length===2);
 if(await p.locator('#galleryClose').isVisible())await p.locator('#galleryClose').click();
 const gallery=await p.evaluate(()=>snapshot().galleries[0]);
 assert.equal(gallery.cards.length,2);
 await p.evaluate(()=>{
  const s=snapshot();
  const g=s.galleries[0];
  const cards=g.cards.map((card,index)=>({...card,caption:index?'灯亮起来的时候':'桥下的最后一束光',showCaption:true}));
  restore({...s,galleries:[{...g,cards,hint:'gif'}]});
  if(!persist())throw Error($('status').textContent);
 });
 await p.waitForFunction(()=>!dirty&&WESAssetBackupState()==='ready');
}

async function clip(p){
 return p.evaluate(async()=>{
  for(const item of await navigator.clipboard.read()){
   if(item.types.includes('text/html'))return await (await item.getType('text/html')).text();
  }
  return '';
 });
}
async function waitClip(p,term){
 await p.waitForFunction(async needle=>{
  for(const item of await navigator.clipboard.read()){
   if(item.types.includes('text/html')&&(await (await item.getType('text/html')).text()).includes(needle))return true;
  }
  return false;
 },term,{timeout:8500});
}

async function copyBody(p,fromDelivery=true){
 await p.evaluate(()=>navigator.clipboard.writeText(''));
 if(fromDelivery){
  await p.locator('#wesDeliveryOpen').click();
  await p.locator('#wesDeliverCopy').click();
 }else await p.locator('#qaCopy').click();
 await waitClip(p,'02-Bridge.png');
 return clip(p);
}

async function inspect(html,p){
 return p.evaluate(html=>{
  const t=document.createElement('template');t.innerHTML=html;
  const images=[...t.content.querySelectorAll('img')];
  return {named:images.filter(i=>i.alt.endsWith('.png')).map(i=>i.alt),
   embedded:images.every(i=>i.src.startsWith('data:image/')),
   sequence:t.content.textContent.trim(),
   sources:images.filter(i=>i.alt.endsWith('.png')).map(i=>i.getAttribute('src'))};
 },html);
}

async function run(){
 const b=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
 const results=[],errors=[],network=[];
 const pass=name=>results.push({name,status:'PASS'});
 try{
  const createContext=async ()=>{
   const context=await b.newContext({offline:true,viewport:{width:1390,height:910},reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']});
   context.on('weberror',e=>errors.push(String(e.error())));
   context.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url())});
   return context;
  };
  const newPage=async (context,file)=>{
   const p=await context.newPage();p.setDefaultTimeout(11000);
   await p.goto(pathToFileURL(file).href);
   await p.waitForFunction(()=>window.WESVisualAssets?.available());
   return p;
  };
  if(prior){
   const baselineContext=await createContext();
   const old=await newPage(baselineContext,prior);await setup(old);
   const payload=await inspect(await copyBody(old),old);
   assert.deepEqual(payload.named,names.slice(1));
   await baselineContext.close();
   pass('Preview 28 clipboard reproduced: two gallery photos, no anchored standalone photo');
  }
  const c=await createContext();
  const p=await newPage(c,candidate);await setup(p);
  const original=await p.evaluate(()=>snapshot());
  const html=await copyBody(p);
  const output=await inspect(html,p);
  assert(output.embedded);assert.deepEqual(output.named,names);
  assert(output.sequence.includes('散步清单'));
  assert(html.indexOf('远处仍然亮着')<html.indexOf('01-Canal.png'));
  assert(html.indexOf('01-Canal.png')<html.indexOf('最值得留住'));
  assert(html.indexOf('左滑看看')<html.indexOf('02-Bridge.png'));
  assert.deepEqual(await p.evaluate(()=>snapshot()),original);
  assert.deepEqual(await p.evaluate(async array=>Promise.all(array.map(async src=>{const i=new Image();i.src=src;await i.decode();return i.naturalWidth>0})),output.sources),[true,true,true]);
  pass('Actual clipboard has three decodable, embedded images in editorial order and unchanged draft source');
  await p.evaluate(()=>{
   const target=document.createElement('div');
   target.id='localPasteProbe';target.contentEditable='true';
   target.style.cssText='position:fixed;inset:10px auto auto 10px;width:365px;height:420px;z-index:50000;overflow:auto;background:white';
   document.body.append(target);target.focus();
  });
  await p.keyboard.press('Control+v');
  await p.waitForFunction(()=>document.querySelectorAll('#localPasteProbe img[alt$=".png"]').length===3);
  assert.deepEqual(await p.locator('#localPasteProbe img[alt$=".png"]').evaluateAll(nodes=>nodes.map(i=>i.alt)),names);
  await p.locator('#localPasteProbe').evaluate(node=>node.remove());
  pass('Chromium paste into a local editable surface retains standalone and gallery images');


  await p.locator('#navQA').click();
  await p.locator('#qaImageHandoff > summary').click();
  await p.locator('#qaImageMarkers').check();
  const fallback=await inspect(await copyBody(p,false),p);
  assert.deepEqual(fallback.named,names.slice(1));assert.match(fallback.sequence,/待替换图片 01/);
  pass('Optional manual marker copy substitutes the standalone image and preserves the gallery');

  await p.locator('#wesDeliveryOpen').click();
  await p.locator('#wesDeliverPhone').click();
  assert(await p.locator('#wesDeliveryCenter').evaluate(n=>n.open));
  const options=[['iphone-16','iPhone 16'],['iphone-390','iPhone 14'],['iphone-14-pro-max','iPhone 14 Pro Max'],['android-412','Pixel 7'],['android-360','Galaxy S24'],['pixel-5','Pixel 5']];
  await p.locator('#mobilePreviewDialog').waitFor();
  assert.match(await p.locator('#mobilePreviewClock').textContent(),/^\d\d:\d\d$/);
  if(process.env.WES_SHOTS){
   await p.locator('#mobilePreviewDialog').screenshot({path:path.join(process.env.WES_SHOTS,'phone.png')});
  }
  for(const [width,height] of [[1390,910],[390,740]]){
   await p.setViewportSize({width,height});
   for(const [id,device] of options){
    await p.selectOption('#mobilePreviewDevice',id);
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const measured=await p.evaluate(()=>{
     const frame=$('mobilePreviewFrame'),reader=$('mobilePreviewReader'),outer=frame.getBoundingClientRect();
     const fit=frame.parentElement.getBoundingClientRect();
     return {width:reader.clientWidth,rawWidth:frame.offsetWidth,rawHeight:frame.offsetHeight,
      scaledWidth:outer.width,scaledHeight:outer.height,
      fitWidth:fit.width,fitHeight:fit.height,bodyWidth:document.body.scrollWidth,innerWidth,
      outerLine:getComputedStyle(frame).borderTopWidth,
      innerLine:getComputedStyle(frame.firstElementChild).outlineWidth};
    });
    const expected=devices[device].viewport.width;
    assert.equal(measured.width,expected,id);
    assert(Math.abs(measured.scaledWidth/measured.rawWidth-measured.scaledHeight/measured.rawHeight)<.002,id);
    assert(measured.scaledWidth<=measured.fitWidth+.1&&measured.scaledHeight<=measured.fitHeight+.1,id);
    assert(measured.bodyWidth<=measured.innerWidth,id);
    assert.equal(measured.outerLine,'1px');
    assert.equal(measured.innerLine,'1px');
   }
  }
  await p.selectOption('#mobilePreviewScheme','dark');
  assert.equal(await p.locator('#mobilePreviewFrame').getAttribute('data-scheme'),'dark');
  assert.equal(await p.locator('#mobilePreviewArticleBody [data-mobile-placed-image]').count(),1);
  assert.equal(await p.locator('#mobilePreviewArticleBody [data-wes-reader-gallery]').count(),1);
  await p.locator('#mobilePreviewClose').click();
  assert(await p.locator('#wesDeliverPhone').evaluate(n=>n===document.activeElement));
  await p.locator('#wesDeliveryClose').click();
  assert.deepEqual(await p.evaluate(()=>snapshot()),original);
  pass('Six measured CSS widths, proportional frame, device clock, dark mode and delivery focus return');

  if(process.env.WES_DEMO_BACKUP){
   await p.setViewportSize({width:1390,height:910});
   await p.locator('#workspaceTools').click();
   const [file]=await Promise.all([p.waitForEvent('download'),p.locator('#workspaceBackup').click()]);
   await file.saveAs(process.env.WES_DEMO_BACKUP);
   const json=JSON.parse(await fs.readFile(process.env.WES_DEMO_BACKUP,'utf8'));
   const state=json.drafts.drafts.find(d=>d.id===json.drafts.active).state;
   assert.equal(state.title,original.title);
   assert.equal(state.galleries[0].cards.length,2);
   assert.equal(json.groups[json.drafts.active].assets.length,3);
   await p.locator('#workspaceRecoveryFile').setInputFiles(process.env.WES_DEMO_BACKUP);
   await p.locator('#workspaceRestore').click();
   const link=p.locator('#workspaceRecoveryDialog a[href^="#workspace="]');
   await link.waitFor();
   const restored=await c.newPage();
   await restored.goto(await link.evaluate(n=>n.href));
   await restored.waitForFunction(()=>WESVisualAssets.available());
   assert.equal(await restored.evaluate(()=>snapshot().body),original.body);
   assert.equal(await restored.evaluate(()=>WESPreviewAssets().length),3);
   assert.equal(await restored.evaluate(()=>snapshot().galleries[0].cards.length),2);
   pass('Packaged sample backup restores with its body, standalone image and two gallery photos');
  }
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  console.log(JSON.stringify({chromium:b.version(),results},null,2));
 }finally{await b.close()}
}

run().catch(error=>{console.error(error);process.exitCode=1});
