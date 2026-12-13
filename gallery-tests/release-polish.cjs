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

  const help=p.locator('#quickHelpTrigger'),panel=p.locator('#quickHelpPanel');
  for(const [width,lang] of [[1370,'en'],[390,'zh'],[320,'fr']]){
   await p.setViewportSize({width,height:890});
   await p.selectOption('#uiLanguage',lang,{force:true});
   await help.click();
   assert(await panel.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    const actions=Array.from(el.querySelectorAll('button'));
    return rect.width===276&&rect.left>=8&&rect.right<=innerWidth-8&&rect.bottom<=innerHeight
     &&actions.length===2&&actions.every(node=>node.clientWidth>=node.scrollWidth&&node.offsetHeight>=36);
   }),width+' '+lang);
   await p.keyboard.press('Escape');
   assert(await panel.isHidden());
   assert(await help.evaluate(el=>document.activeElement===el));
  }
  pass('276 px help popover fits 320 px in French and retains both actions and focus return');

  await p.setViewportSize({width:1370,height:890});
  await p.selectOption('#uiLanguage','en',{force:true});
  await p.evaluate(()=>{
   const s=snapshot();
   const body=Array.from({length:44},(_,i)=>'Example paragraph '+(i+1)+' for the scroll-position check.').join('\n');
   restore({...s,body,blockIds:body.split('\n').map(()=>uid()),roles:{},marks:{},selected:0});
  });
  const hud=p.locator('#previewScrollProgress');
  const label=hud.locator('.progress-label');
  const backgrounds=new Set();
  for(const [i,[theme,scheme]] of [
   ['light','light'],['mist','light'],['sand','light'],['dark','dark'],
   ['deep-sea','dark'],['system','light'],['system','dark']
  ].entries()){
   await p.emulateMedia({colorScheme:scheme});
   await p.evaluate(theme=>WESAppearance.set(theme),theme);
   await p.evaluate(i=>{
    const pane=$('visualpane');
    pane.scrollTop=(pane.scrollHeight-pane.clientHeight)*(i+1)/10;
   },i);
   await p.waitForFunction(()=>document.querySelector('#previewScrollProgress').classList.contains('is-visible'));
   assert.equal(await label.textContent(),'Position');
   const hudStyle=await hud.evaluate(el=>{
    const style=getComputedStyle(el),fill=getComputedStyle(el.querySelector('.progress-fill'));
    const context=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    const luminance=color=>{
     context.clearRect(0,0,1,1);
     context.fillStyle=color;
     context.fillRect(0,0,1,1);
     return Array.from(context.getImageData(0,0,1,1).data).slice(0,3).map(c=>c/255)
      .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
      .reduce((a,c,i)=>a+c*[.2126,.7152,.0722][i],0);
    };
    const ratio=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    const bg=luminance(style.backgroundColor);
    return {bg:style.backgroundColor,text:ratio(bg,luminance(style.color)),progress:ratio(bg,luminance(fill.backgroundColor))};
   });
   assert(hudStyle.text>=4.5&&hudStyle.progress>=3,JSON.stringify({theme,scheme,...hudStyle}));
   if(theme!=='system')backgrounds.add(hudStyle.bg);
   assert.equal(await hud.locator('.progress-value').innerText(),(i+1)*10+'%');
  }
  assert.equal(backgrounds.size,5);
  await p.waitForFunction(()=>!document.querySelector('#previewScrollProgress').classList.contains('is-visible'));
  assert(await hud.isHidden());
  pass('The scroll-only badge fits all five fixed themes and both system themes with readable labels and fill');

  assert.deepEqual(errors,[]);
  assert.deepEqual(network,[]);
  console.log(JSON.stringify({chromium:browser.version(),results},null,2));
 }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
