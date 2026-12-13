'use strict';

const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

const approvedMarks=new Map([
  [16,'f7703d3682f884e4900b980492ea15caebbd55f9f37b526214251cced8130ba3'],
  [32,'fea467aac32a536cfb67330a856ab28c337bef720c638bf194ab929eca278b7e']
]);

async function main(){
  const artifact=path.resolve(process.argv[2]||path.join(__dirname,'..','studio-template-p0-dev.html'));
  const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
  const external=[],errors=[],results=[];
  const pass=name=>results.push({name,status:'PASS'});
  try{
    const page=await browser.newPage({viewport:{width:1163,height:900},offline:true});
    page.setDefaultTimeout(7500);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',req=>{if(/^https?:/.test(req.url()))external.push(req.url());});
    await page.goto(pathToFileURL(artifact).href);
    const files=await page.locator('head link[rel=icon]').evaluateAll(async links=>Promise.all(links.map(async link=>{
      const image=new Image();
      image.src=link.href;
      await image.decode();
      return {width:image.naturalWidth,height:image.naturalHeight,sizes:link.sizes.value,uri:link.href};
    })));
    assert.equal(files.length,approvedMarks.size);
    for(const {width,height,sizes,uri} of files){
      assert.equal(width,height);
      assert.equal(sizes,`${width}x${width}`);
      assert.match(uri,/^data:image\/png;base64,/);
      assert.equal(createHash('sha256').update(Buffer.from(uri.split(',')[1],'base64')).digest('hex'),approvedMarks.get(width));
    }
    pass('Both embedded favicon sizes decode offline and match approved Option A byte for byte');

    const trigger=page.locator('#historyMenu > summary');
    const choices=page.locator('#wesVersionChoices');
    const radios=choices.getByRole('radio');
    const currentTitle=page.locator('#activeDraftName');
    const panel=page.locator('#leftVersions');
    const oldTitle=await currentTitle.innerText();
    await trigger.click();
    assert(await choices.isHidden());
    assert(await page.locator('#saveVersion').isVisible());
    const longName='A'.repeat(145)+'终稿版 A';
    page.once('dialog',dialog=>dialog.accept(longName));
    await page.locator('#saveVersion').click();
    await page.waitForFunction(()=>!document.getElementById('historyMenu').open);
    await page.locator('#articleMeta > summary').click();
    await page.locator('#title').fill('Version history changed headline');
    await page.locator('#articleMeta > summary').click();
    await trigger.click();
    await page.locator('#uiLanguage').selectOption('en',{force:true});
    page.once('dialog',async dialog=>{
      assert.equal(dialog.defaultValue(),'Version');
      await dialog.accept('Version');
    });
    await page.locator('#saveVersion').click();
    await page.waitForFunction(()=>!document.getElementById('historyMenu').open);
    await trigger.click();
    assert.equal(await radios.count(),2);
    assert(await page.locator('#versionList').isHidden());
    assert.equal(await choices.locator('.wes-version-name').last().textContent(),longName);
    assert.equal(await choices.locator('time').count(),2);
    pass('New and older names retain their text, with creation times rendered on a separate line');

    let layouts=0;
    for(const width of [320,390,680,1163]) for(const language of ['zh','en','fr']) for(const theme of ['light','dark']){
      await page.setViewportSize({width,height:700});
      await page.locator('#uiLanguage').selectOption(language,{force:true});
      await page.evaluate(theme=>WESAppearance.set(theme),theme);
      const fit=await panel.evaluate(panel=>{
        const list=panel.querySelector('#wesVersionChoices'),outer=panel.getBoundingClientRect();
        const names=[...list.querySelectorAll('.wes-version-name,time')];
        return {
          withinViewport:outer.left>=0&&outer.right<=innerWidth+1&&outer.bottom<=innerHeight+1,
          noHorizontalScroll:[panel,list,...names].every(n=>n.scrollWidth<=n.clientWidth+1),
          namesWithinPanel:names.every(n=>n.getBoundingClientRect().right<=outer.right+1)
        };
      });
      assert(Object.values(fit).every(Boolean),JSON.stringify({width,language,theme,fit}));
      layouts++;
    }
    pass(`${layouts} layout checks keep 150-character names and timestamps inside the panel`);

    await radios.first().focus();
    await page.keyboard.press('Space');
    assert(await radios.first().isChecked());
    await page.keyboard.press('ArrowDown');
    assert(await radios.last().isChecked());
    assert.equal(await page.locator('#versionList').inputValue(),await radios.last().inputValue());
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#restoreVersion').click();
    await page.waitForFunction(title=>document.getElementById('activeDraftName').textContent===title,oldTitle);
    await page.waitForFunction(()=>!document.getElementById('historyMenu').open);
    await trigger.click();
    assert.equal(await radios.count(),3);
    assert.equal(await choices.locator('.wes-version-name').last().textContent(),longName);
    await page.keyboard.press('Escape');
    assert(await trigger.evaluate(n=>document.activeElement===n&&!n.parentElement.open));
    pass('Keyboard selection restores the chosen draft snapshot and records a pre-restore backup');

    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    console.log(JSON.stringify({browser:browser.version(),protocol:'file:',offline:true,layouts,results},null,2));
  }finally{await browser.close();}
}

main().catch(error=>{console.error(error);process.exitCode=1;});
