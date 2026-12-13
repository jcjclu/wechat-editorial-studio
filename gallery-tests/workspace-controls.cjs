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
  const themes=['sand','deep-sea','mist','light','dark','system'];
  const setTheme=k=>p.evaluate(k=>WESAppearance.set(k),k);
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const style=id=>p.locator(id).evaluate(n=>{
   const s=getComputedStyle(n),r=n.getBoundingClientRect();
   const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
   const lum=v=>{
    ctx.fillStyle=v;ctx.fillRect(0,0,1,1);
    return [...ctx.getImageData(0,0,1,1).data].slice(0,3).map(c=>c/255)
     .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((a,c,i)=>a+c*[.2126,.7152,.0722][i],0);
   };
   const a=lum(s.backgroundColor),b=lum(s.color);
   return {bg:s.backgroundColor,edge:s.borderTopColor,shadow:s.boxShadow,ink:s.color,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),rect:[r.x,r.y,r.width,r.height]};
  });
  await p.click('.paragraph-actions > summary');
  for(const k of ['zh','fr','en']){
   await lang(k);
   for(const palette of themes){
    await setTheme(palette);await settle();
    const rows=await p.locator('#rightBlock .wes-paragraph-grid button').evaluateAll(ns=>ns.map(n=>{
     const {x,y,width,height}=n.getBoundingClientRect();
     return {id:n.id,x,y,width,height,text:n.innerText,over:n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1,icon:n.querySelector('svg')?.getBoundingClientRect().width};
    }));
    assert.deepEqual(rows.map(n=>n.id),['styleBlockReset','copySelected','addRule','removeRule']);
    const [a,z,d,f]=rows;
    assert(a.x===d.x&&z.x===f.x&&a.y===z.y&&d.y===f.y&&d.y>a.y+a.height&&z.x>a.x+a.width,JSON.stringify(rows));
    assert(rows.every(n=>n.height>=38&&Math.abs(n.width-a.width)<1&&!n.over&&n.icon>=18&&n.text&&(k==='zh'||!/[\u4e00-\u9fff]/.test(n.text))),JSON.stringify(rows));
   }
   pass(k+' paragraph actions in two aligned rows, six palettes, icons and complete labels');
  }
  await lang('zh');await p.click('.paragraph-actions > summary');await click('navTemplates');
  const controls=['#historyMenu>summary','#moreMenu>summary','#articleMeta>summary','#articleOperationHistory','#openCanvasStudio','#wesSettingsButton','#wesDeliveryOpen','#jointPreview','#openMobilePreview','#galleryAdd','#visualInsert','#navQA'];
  const failures=[];
  for(const palette of themes){
   await setTheme(palette);await settle();
   for(const selector of controls){
    await p.mouse.move(0,0);
    const before=await style(selector);
    await p.hover(selector);await settle();
    const after=await style(selector);
    assert.deepEqual(before.rect,after.rect,palette+selector);
    if(before.bg===after.bg||before.edge===after.edge&&before.shadow===after.shadow)failures.push([palette,selector,before.bg,after.bg,before.edge,after.edge]);
    if(selector==='#historyMenu>summary'&&palette==='sand')await shot('hoverHistory','.workspace-header');
   }
   await p.mouse.move(0,0);
   const main=await style('#copy');
   await p.click('#historyMenu>summary');
   const save=await style('#saveVersion');
   await p.click('#historyMenu>summary');
   const recipe=await style('#recipeApply'),apply=await style('#applyText');
   await click('wesDeliveryOpen');const copy=await style('#wesDeliverCopy');
   await p.hover('#wesDeliverCopy');await settle();const hover=await style('#wesDeliverCopy');
   assert.notEqual(copy.bg,hover.bg);
   assert([save,recipe,apply,copy].every(s=>s.bg===main.bg),JSON.stringify({palette,main,save,recipe,apply,copy}));
   const min=Math.min(...[main,save,recipe,apply,copy,hover].map(s=>s.ratio));
   assert(min>=4.5,palette+' '+min);
   await click('wesDeliveryClose');
   pass(palette+' primary surfaces and text contrast, minimum '+min.toFixed(2));
  }
  assert.deepEqual(failures,[]);
  pass(controls.length+' hover targets x 6 palettes, visible edge and fill, stable dimensions');
  await p.mouse.move(0,0);await p.focus('#historyMenu>summary');await p.keyboard.press('Tab');await p.keyboard.press('Shift+Tab');
  assert(await p.locator('#historyMenu>summary').evaluate(n=>n.matches(':focus-visible')&&getComputedStyle(n).boxShadow!=='none'));
  await p.keyboard.press('Enter');assert(await p.isVisible('#saveVersion'));await p.keyboard.press('Enter');
  pass('History keyboard focus, opening and closing');
  await setTheme('sand');await p.selectOption('#recipeSelect','GEN-T02');
  p.once('dialog',d=>d.accept());await click('recipeCreate');
  await p.waitForFunction(()=>active().mediaPlan?.length===2&&!dirty);await ready();
  await click('lock');
  const content=()=>p.evaluate(()=>{const {selected,...rest}=snapshot();return {rest,plan:active().mediaPlan,undo:history.length,redo:future.length}});
  const original=await content();
  const locate=async(panel,index,k)=>{
   await click(panel==='qa'?'navQA':'wesDeliveryOpen');
   const root=p.locator('#'+panel+'MediaReview');
   await root.locator('summary').click();
   const btn=root.locator('.wes-media-locate').nth(index);
   assert.equal(await btn.innerText(),{zh:'定位',en:'Locate',fr:'Localiser'}[k]);
   if(k==='zh'&&panel==='delivery')await shot('media','#wesDeliveryCenter');
   await btn.click();
   await p.waitForFunction(i=>!document.querySelector('dialog[open]')&&selected===i&&document.activeElement.dataset.visualLine===String(i),index?4:0,{timeout:3500});
   assert.deepEqual(await content(),original);
  };
  for(const k of ['zh','en','fr']){
   await lang(k);await click('sourcetab');
   await locate('delivery',1,k);await locate('qa',0,k);
   pass(k+' media location from QA and Delivery, no change to content or lock');
  }
  await p.setViewportSize({width:840,height:790});await settle();
  await locate('delivery',1,'fr');pass('Compact workspace returns to the expected paragraph');
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  console.log(JSON.stringify({chromium:b.version(),results},null,2));
 }finally{await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
