'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

const variants={
 'text-only':[],
 'standalone-only':['01-Canal.png'],
 'gallery-only':['02-Bridge.png','03-Lanterns.png'],
 'complete':['01-Canal.png','02-Bridge.png','03-Lanterns.png']
};
const widths=[320,375,390,393,430];

async function prepare(context,url,variant){
 const page=await context.newPage();
 page.setDefaultTimeout(12000);
 await page.goto(url);
 await page.waitForFunction(()=>window.WESVisualAssets?.available());
 await page.selectOption('#uiLanguage','en',{force:true});
 const scope=await page.evaluate(()=>WESGetMediaSample());
 await page.goto(url+'#workspace='+scope);
 await page.waitForFunction(scope=>typeof WESScope!=='undefined'&&WESScope.id===scope&&window.WESVisualAssets?.available(),scope);
 await page.evaluate(variant=>{
  const s=snapshot();
  if(variant==='text-only'||variant==='gallery-only'){
   const asset=WESVisualAssets.read().find(a=>a.anchor);
   WESVisualAssets.apply([{...asset,anchor:null,placement:''}]);
   s.assetAnchors=[];
  }
  if(variant==='text-only'||variant==='standalone-only')s.galleries=[];
  restore(s);
 },variant);
 await page.waitForFunction(()=>window.WESVisualAssets?.available()&&WESAssetBackupState()==='ready');
 await page.evaluate(()=>{
  const original=navigator.clipboard.write.bind(navigator.clipboard);
  navigator.clipboard.write=async items=>{
   const html=await items[0].getType('text/html');
   window.deliveryWrite={html:await html.text(),plain:await (await items[0].getType('text/plain')).text()};
   return original(items);
  };
  document.addEventListener('paste',event=>{
   if(event.target.id==='localArticle')window.deliveryPaste=event.clipboardData.getData('text/html');
  },true);
 });
 return page;
}

async function capture(page,out,variant){
 const snapshotBefore=await page.evaluate(()=>snapshot());
 assert.equal(snapshotBefore.title,'A slow walk by the river');
 const article=await page.evaluate(()=>WESGalleryArticle());
 await page.locator('#wesDeliveryOpen').click();
 const placement=await page.getByText(/\d placed · \d unplaced · \d missing files/).first().textContent();
 if(variant==='complete')assert.equal(placement,'3 placed · 0 unplaced · 0 missing files');
 await page.locator('#wesDeliverCopy').click();
 await page.waitForFunction(()=>window.deliveryWrite);
 await page.waitForFunction(async()=>!!(await navigator.clipboard.read()).find(item=>item.types.includes('text/html')));
 const actual=await page.evaluate(async()=>{
  const rich=(await navigator.clipboard.read()).find(item=>item.types.includes('text/html'));
  return {write:window.deliveryWrite,read:await (await rich.getType('text/html')).text()};
 });
 assert.deepEqual(actual.write,article);
 assert.deepEqual(await page.evaluate(()=>snapshot()),snapshotBefore);
 await page.evaluate(()=>{
  const probe=document.createElement('main');
  probe.id='localArticle';
  probe.contentEditable='true';
  probe.style.cssText='position:fixed;inset:0 auto auto 0;width:375px;height:95vh;overflow:auto;z-index:50000;background:white;color:#202020;';
  document.body.append(probe);
  probe.focus();
 });
 await page.keyboard.press('Control+v');
 await page.waitForFunction(()=>window.deliveryPaste&&document.getElementById('localArticle').children.length);
 const received=await page.evaluate(()=>({event:window.deliveryPaste,inserted:document.getElementById('localArticle').innerHTML}));
 const articleNames=await page.evaluate(html=>{
  const t=document.createElement('template');t.innerHTML=html;
  return Array.from(t.content.querySelectorAll('img[alt$=".png"]'),img=>img.alt);
 },received.inserted);
 assert.deepEqual(articleNames,variants[variant]);
 await Promise.all(Object.entries({generated:article.html,clipboard:actual.read,'paste-event':received.event,inserted:received.inserted,plain:article.plain})
  .map(([kind,contents])=>fs.writeFile(path.join(out,variant+'.'+kind+(kind==='plain'?'.txt':'.html')),contents)));
 return {placement,received};
}

async function measure(page,received,out,variant){
 const results=[];
 for(const profile of ['clipboard','chromium-paste','rail-without-overflow-x']){
  for(const width of widths){
   await page.setViewportSize({width,height:800});
   const html=profile==='chromium-paste'?received.inserted:received.event;
   await page.setContent('<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;color:#242429;background:#fcfcfc}main{margin:0 16px;font-family:Arial,sans-serif}</style><main id="lab">'+html+'</main>');
   const details=await page.evaluate(async profile=>{
    const article=document.getElementById('lab');
    const rail=Array.from(article.querySelectorAll('section')).find(section=>getComputedStyle(section).overflowX==='auto');
    if(rail&&profile==='rail-without-overflow-x')rail.style.removeProperty('overflow-x');
    const images=await Promise.all(Array.from(article.querySelectorAll('img'),async img=>{
     await img.decode();
     return {name:img.alt,width:img.naturalWidth,height:img.naturalHeight,rendered:img.getBoundingClientRect().width};
    }));
    const sections=Array.from(article.querySelectorAll('section'));
    const rect=node=>{
     const {left,right,width}=node.getBoundingClientRect();
     return {left,right,width};
    };
    const x=rect(article);
    const nodes=Array.from(article.children,(node,i)=>({
     top:i+1,tag:node.tagName,section:sections.indexOf(node)+1||null,
     firstText:node.textContent.trim().slice(0,64),style:node.getAttribute('style'),
     ...rect(node)
    }));
    const sectionMap=sections.map((node,i)=>({
     section:i+1,top:nodes.find(n=>article.children[n.top-1]===node||article.children[n.top-1].contains(node))?.top,
     contains:Array.from(node.querySelectorAll('img'),img=>img.alt||'(GIF cue)'),
     text:node.textContent.trim().slice(0,64),style:node.getAttribute('style'),
     bounds:rect(node)
    }));
    let swipeTravel=0;
    if(rail){
     rail.scrollLeft=rail.scrollWidth;
     swipeTravel=rail.scrollLeft;
     rail.scrollLeft=0;
    }
    const illegal=Array.from(article.querySelectorAll('*')).filter(node=>!(rail&&node!==rail&&rail.contains(node)&&getComputedStyle(rail).overflowX==='auto'))
     .filter(node=>node.getBoundingClientRect().right>x.right+1||node.getBoundingClientRect().left<x.left-1)
     .map(node=>({tag:node.tagName,section:sections.indexOf(node)+1,...rect(node)}));
    return {
     articleWidth:article.clientWidth,articleScrollWidth:article.scrollWidth,
     pageWidth:document.documentElement.clientWidth,pageScrollWidth:document.documentElement.scrollWidth,
     rail:rail&&{...rect(rail),overflowX:getComputedStyle(rail).overflowX,clientWidth:rail.clientWidth,scrollWidth:rail.scrollWidth,swipeTravel},
     nodes,sectionMap,images,illegal
    };
   },profile);
   results.push({profile,width,...details});
   if(width===320&&variant==='complete'){
    const clip=page.locator('#lab');
    await clip.screenshot({path:path.join(out,'complete-320-'+profile+'.png'),animations:'disabled'});
   }
  }
 }
 return results;
}

async function main(){
 const [build=path.join(__dirname,'../studio-template-p0-dev.html'),out=path.join(require('node:os').tmpdir(),'wes-wechat-width-results')]=process.argv.slice(2);
 await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
 try{
  const variantsReport={};
  for(const variant of Object.keys(variants)){
   const errors=[],network=[];
   const context=await browser.newContext({offline:true,viewport:{width:1370,height:890},permissions:['clipboard-read','clipboard-write']});
   context.on('weberror',error=>errors.push(String(error.error())));
   context.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
   const page=await prepare(context,pathToFileURL(path.resolve(build)).href,variant);
   const {placement,received}=await capture(page,out,variant);
   const measurement=await context.newPage();
   const measurements=await measure(measurement,received,out,variant);
   assert.deepEqual(network,[]);
   assert.deepEqual(errors,[]);
   for(const width of widths){
    const [clipboard,paste]=['clipboard','chromium-paste'].map(profile=>
     measurements.find(m=>m.width===width&&m.profile===profile));
    for(const result of [clipboard,paste]){
     assert.equal(result.articleScrollWidth,result.articleWidth,variant+' '+width+' article width');
     assert.equal(result.pageScrollWidth,result.pageWidth,variant+' '+width+' page width');
     assert.deepEqual(result.illegal,[]);
     if(variant.includes('gallery')||variant==='complete'){
      assert(result.rail.swipeTravel>0);
      assert.equal(result.rail.clientWidth,result.articleWidth);
     }
    }
    assert.equal(paste.rail?.swipeTravel,clipboard.rail?.swipeTravel,variant+' '+width+' swipe range');
    for(const [index,image] of clipboard.images.entries()){
     assert(Math.abs(image.rendered-paste.images[index].rendered)<1,variant+' '+width+' '+image.name+' pasted image width');
    }
   }
   variantsReport[variant]={placement,measurements};
   await context.close();
   console.log(variant+' '+placement+' · '+measurements.length+' measurements');
  }
  await fs.writeFile(path.join(out,'measurements.json'),JSON.stringify({browser:browser.version(),variants:variantsReport},null,2));
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
