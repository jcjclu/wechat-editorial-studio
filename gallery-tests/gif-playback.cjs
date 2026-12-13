'use strict';
// Observe painted pixels, not just GIF headers. Use the same embedded assets as the offline app.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {MOTION_ASSETS}=require('../gallery-model.js');
async function main(){
 const file=path.resolve(process.argv[2]||path.join(__dirname,'..','studio-template-p0-dev.html'));
 const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
 try{
  const context=await browser.newContext({offline:true,viewport:{width:520,height:280},reducedMotion:'no-preference'});
  const page=await context.newPage();
  await page.goto(pathToFileURL(file).href);
  const assets=await page.evaluate(()=>WESGalleryMotion);
  const viewer=await context.newPage();
  await viewer.setContent('<style>body{margin:0}img{background:#202837;display:block;width:48px;height:34px;object-fit:contain;}</style>'+
   MOTION_ASSETS.map(id=>'<img id="'+id+'" alt="" src="'+assets[id].gif+'">').join(''));
  await viewer.evaluate(()=>Promise.all(Array.from(document.images,img=>img.decode())));
  const start=Date.now();
  await viewer.waitForTimeout(20100);
  const elapsed=Date.now()-start;
  const first=new Map(),moving=new Set();
  for(let i=0;i<12&&moving.size<MOTION_ASSETS.length;i++){
   for(const [j,id] of MOTION_ASSETS.entries()){
    if(moving.has(id))continue;
    const frame=await viewer.screenshot({clip:{x:0,y:j*34,width:48,height:34}});
    if(!first.has(id))first.set(id,frame);
    else if(!first.get(id).equals(frame))moving.add(id);
   }
   await viewer.waitForTimeout(115);
  }
  assert.deepEqual([...moving].sort(),[...MOTION_ASSETS].sort());
  console.log(JSON.stringify({chromium:browser.version(),elapsed,scope:'Local Chromium, not WeChat',results:MOTION_ASSETS.map(id=>({name:id+' GIF changes pixels after 20s',status:'PASS'}))},null,2));
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
