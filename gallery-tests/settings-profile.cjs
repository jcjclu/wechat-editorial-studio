'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const app=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'..','studio-template-p0-dev.html'))).href;
const colors={
 light:['#f4f6f9','#203248'],dark:['#1b2028','#e5eaf0'],mist:['#e8f0f8','#182b43'],
 sand:['#f2ebe0','#322820'],'deep-sea':['#121c29','#e7f0f7']
};
const channels=hex=>hex.slice(1).match(/../g).map(x=>parseInt(x,16));
const rgb=hex=>'rgb('+channels(hex).join(', ')+')';
function luminance(hex){
 const [r,g,b]=channels(hex).map(x=>x/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*r+.7152*g+.0722*b;
}
async function run(){
 const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
 const results=[],errors=[],network=[];
 const pass=name=>results.push({name,status:'PASS'});
 try{
  const c=await browser.newContext({offline:true,viewport:{width:1280,height:840}});
  c.on('weberror',e=>errors.push(String(e.error())));
  c.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
  const p=await c.newPage();p.setDefaultTimeout(15000);
  const shot=async(id,locator)=>{if(process.env.WES_SHOTS)await locator.screenshot({path:path.join(process.env.WES_SHOTS,id+'.png')})};
  await p.goto(app);await p.waitForFunction(()=>window.WESVisualAssets?.available());
  const before=await p.evaluate(()=>snapshot());
  await p.selectOption('#uiLanguage','zh',{force:true});
  await p.click('#wesSettingsButton');
  await p.click('#wesSetting-appearance');
  const dialog=p.locator('#wesSettings');
  assert.equal(await dialog.locator('#wesTheme-system svg[data-wes-icon=sunMoon]').count(),1);
  for(const system of ['dark','light']){
   await p.emulateMedia({colorScheme:system});
   for(const style of ['Classic','Focus']){
    await p.click('#wesEditorStyle'+style);
    for(const theme of ['system',...Object.keys(colors)]){
     await p.click('#wesTheme-'+theme);
     await p.mouse.move(0,0);
     await p.evaluate(()=>Promise.all(document.querySelector('.wes-palette-grid').getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));
     const cards=await dialog.locator('.wes-palette-grid button').evaluateAll(nodes=>nodes.map(b=>({
      name:b.dataset.theme,bg:getComputedStyle(b).backgroundColor,fg:getComputedStyle(b.querySelector('span:not(.wes-theme-swatch)')).color,
      pressed:b.getAttribute('aria-pressed'),tick:getComputedStyle(b.querySelector('.wes-theme-tick')).visibility
     })));
     assert.equal(cards.length,6);
     for(const {name,bg,fg,pressed,tick} of cards){
      const [surface,text]=colors[name==='system'?system:name];
      assert.deepEqual([bg,fg],[rgb(surface),rgb(text)],JSON.stringify({name,bg,fg,system,style,theme}));
      const [a,b]=[luminance(surface),luminance(text)].sort((x,y)=>x-y);
      assert((b+.05)/(a+.05)>=4.5);
      assert.equal(pressed,String(name===theme));assert.equal(tick,name===theme?'visible':'hidden');
     }
     if(style==='Classic'&&theme==='deep-sea')await shot('appearance-'+system,dialog);
    }
    pass(system+' system, '+style+' style: all 36 active and preview pairs, label contrast and checkmarks');
   }
  }
  await p.click('#wesEditorStyleClassic');await p.click('#wesTheme-sand');
  await shot('appearance',dialog);
  await p.click('#wesSetting-author');await shot('author',dialog);
  await p.click('#wesSetting-data');
  await p.waitForFunction(()=>document.querySelector('.wes-storage-bar [data-kind=free]'));
  await shot('data',dialog);
  await p.click('#wesSettingsClose');
  await p.click('#navTemplates');
  const extra=p.locator('#recipeExtraActions');
  await extra.locator('summary').press('Enter');
  for(const lang of ['zh','en','fr']){
   await p.selectOption('#uiLanguage',lang,{force:true});
   const sizes=await extra.locator('.recipe-action-group button:visible').evaluateAll(nodes=>nodes.map(n=>[n.offsetHeight,n.scrollWidth-n.clientWidth,n.scrollHeight-n.clientHeight]));
   assert(sizes.length>=5,JSON.stringify(sizes));
   assert(sizes.every(([h,x,y])=>h>=28&&x<=1&&y<=1),JSON.stringify(sizes));
   if(lang==='zh'){assert(sizes.every(([h])=>h<32),JSON.stringify(sizes));await shot('menu',extra)}
   pass(lang+' template actions fit without clipping, minimum '+Math.min(...sizes.map(v=>v[0]))+'px');
  }
  assert.deepEqual(await p.evaluate(()=>snapshot()),before);
  assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
  pass('No document changes, remote requests or page errors');
  console.log(JSON.stringify({chromium:browser.version(),results},null,2));
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
