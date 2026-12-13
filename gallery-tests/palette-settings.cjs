'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

async function run(){
 const app=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'..','studio-template-p0-dev.html'))).href;
 const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
 const results=[],errors=[],network=[];
 const pass=name=>results.push({name,status:'PASS'});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1250,height:840}});
  page.setDefaultTimeout(9000);
  page.on('pageerror',err=>errors.push(err.message));
  page.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
  await page.goto(app);
  const ready=()=>page.waitForFunction(()=>window.WESVisualAssets?.available());
  const click=id=>page.locator('#'+id).click();
  await ready();
  const baseline=await page.evaluate(()=>snapshot());
  await click('wesSettingsButton');
  let layouts=0;
  for(const width of [320,390,540,705,1250]){
   await page.setViewportSize({width,height:width===705?385:785});
   for(const language of ['zh','en','fr']){
    const problems=await page.evaluate(lang=>{
     const select=document.getElementById('uiLanguage');
     select.value=lang;select.dispatchEvent(new Event('change',{bubbles:true}));
     const dialog=document.querySelector('#wesSettings');
     const faults=[];
     for(const nav of dialog.querySelectorAll('nav button')){
      nav.click();
      for(const node of dialog.querySelectorAll('.wes-settings-content,section,button,label,summary,.wes-settings-card')){
       if(node.clientWidth&&node.scrollWidth>node.clientWidth+1)faults.push([nav.id,node.id||node.tagName,node.clientWidth,node.scrollWidth]);
      }
     }
     document.querySelector('#wesSetting-appearance').click();
     return faults;
    },language);
    assert.deepEqual(problems,[],JSON.stringify({width,language,problems}));layouts+=6;
   }
  }
  pass(layouts+' settings section layouts in three languages fit at five widths including short landscape');
  const palettes=await page.evaluate(()=>{
   const reports=[];
   for(const b of document.querySelectorAll('.wes-palette-grid button')){
    b.click();
    const dots=[...b.querySelectorAll('i')].map(i=>{
     const rect=i.getBoundingClientRect();
     return {color:getComputedStyle(i).backgroundColor,round:rect.height===rect.width&&rect.width>0&&getComputedStyle(i).borderRadius==='50%'};
    });
    const expected=['canvas','selected','accentText'].map(k=>getComputedStyle(document.documentElement).getPropertyValue('--wes-'+k).trim());
    reports.push({name:b.dataset.theme,dots,expected,checked:b.getAttribute('aria-pressed')});
   }
   return reports;
  });
  assert.equal(palettes.length,6);
  for(const {name,dots,expected,checked} of palettes){
   assert.equal(checked,'true');
   if(name==='system'){assert.equal(dots.length,0);continue;}
   assert.equal(dots.length,3);assert.equal(new Set(dots.map(d=>d.color)).size,3);
   for(const [i,dot] of dots.entries()){
    assert(dot.round);
    if(expected[i])assert.equal(dot.color,'rgb('+expected[i].slice(1).match(/../g).map(c=>parseInt(c,16)).join(', ')+')');
   }
  }
  pass('Five palettes have three round color samples each. Defined tokens match the active workspace, including dark mode');
  await click('wesSetting-data');
  const summary=page.locator('#wesStorageHealth summary');
  await summary.press('Enter');
  await page.waitForFunction(()=>document.querySelector('#wesStorageHealth').open);
  assert.equal(await summary.locator('svg').count(),1);
  await page.locator('.wes-settings-advanced').last().locator('summary').press('Space');
  await page.waitForFunction(()=>document.querySelectorAll('.wes-settings-advanced[open]').length===2);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.activeElement?.id==='wesSettingsButton');
  await click('wesSettingsButton');
  const check=async()=>{
   assert.equal(await page.locator('#wesSetting-data').getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('.wes-settings-advanced[open]').count(),2);
  };
  await check();
  await page.reload();await ready();await click('wesSettingsButton');await check();
  assert.deepEqual(await page.evaluate(()=>snapshot()),baseline);
  pass('Settings tab and both disclosures survive Escape and reload. Keyboard returns to opener and article is unchanged');
  await page.evaluate(()=>WESMotion.set('reduce'));
  assert.equal(await summary.locator('svg').evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
  await summary.press('Enter');await click('wesSettingsClose');
  await page.evaluate(()=>WESMotion.set('system'));
  await click('galleryAdd');
  await page.locator('#galleryImportFiles').setInputFiles(['A','B'].map(k=>path.join(__dirname,'4x3-'+k+'.png')));
  await page.waitForFunction(()=>!document.getElementById('galleryInsert').disabled);
  await click('galleryInsert');
  if(!await page.locator('#galleryInspector').isVisible())await page.locator('[data-wes-gallery] .gallery-edit').click();
  const toggle=page.locator('#galleryMotion summary'), sample=page.locator('#galleryGifImage');
  await toggle.press('Enter');
  await page.locator('#galleryMotionStyle').selectOption('wave4');
  assert.match(await sample.getAttribute('src'),/^data:image\/gif/);
  assert.equal(await page.locator('.gallery-loop-label').innerText(),'GIF en boucle');
  for(const width of [320,390,625,1250]){
   await page.setViewportSize({width,height:840});
   await page.waitForFunction(()=>document.querySelector('#galleryInspector').getBoundingClientRect().right<=innerWidth);
   assert(await page.locator('#galleryControls').evaluate(el=>el.scrollWidth<=el.clientWidth+1),String(width));
  }
  await toggle.press('Enter');
  assert.match(await sample.getAttribute('src'),/^data:image\/png/);
  await toggle.press('Space');await page.evaluate(()=>WESMotion.set('reduce'));
  assert(await page.locator('.gallery-loop-label').isHidden());
  assert.match(await sample.getAttribute('src'),/^data:image\/png/);
  await page.evaluate(()=>WESMotion.set('system'));
  assert.match(await sample.getAttribute('src'),/^data:image\/gif/);
  assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
  pass('French gallery cue fits at four widths. Collapse and reduced motion stop the sample, normal motion resumes it offline');
  console.log(JSON.stringify({chromium:browser.version(),results},null,2));
 }finally{await browser.close();}
}
run().catch(err=>{console.error(err);process.exitCode=1;});
