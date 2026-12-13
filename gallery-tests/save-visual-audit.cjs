'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

async function main() {
  const file = path.resolve(process.argv[2] || path.join(__dirname,'..','studio-template-p0-dev.html'));
  const browser = await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
  const evidence = {browser:browser.version(),save:[],disclosure:[],surfaces:[]};
  const errors = [];
  try {
    const page = await browser.newPage({acceptDownloads:true});
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(()=>window.WESAppearance&&window.WESIcons);
    const focus = name => page.locator('#'+name).focus();
    const click = name => page.locator('#'+name).evaluate(node=>node.click());
    const selectLanguage = language => page.locator('#uiLanguage').evaluate((node,value)=>{
      node.value=value;
      node.dispatchEvent(new Event('change',{bubbles:true}));
    },language);
    const expected = {
      zh:['保存当前草稿','当前草稿已保存','工作区备份与恢复'],
      en:['Save current draft','Current draft saved','Workspace backup & restore'],
      fr:['Enregistrer le brouillon actif','Brouillon actif enregistré','Sauvegarde de l’espace']
    };
    for (const [language,labels] of Object.entries(expected)) {
      await selectLanguage(language);
      assert.equal(await page.locator('#saveDraft').getAttribute('aria-label'),labels[0]);
      assert.equal(await page.locator('#workspaceTools').getAttribute('aria-label'),labels[2]);
      for (const trigger of ['button','Control+s','Meta+s']) {
        await page.locator('#title').evaluate((input,value)=>{
          input.value=value;
          input.dispatchEvent(new Event('input',{bubbles:true}));
        },language+' '+trigger);
        if (trigger==='button') await click('saveDraft');
        else {
          await focus('saveDraft');
          await page.keyboard.press(trigger);
        }
        assert.equal(await page.locator('#storageState').textContent(),labels[1]);
        const title = await page.evaluate(()=>JSON.parse(WESScope.storage.getItem(WESDrafts.KEY)).drafts
          .find(draft=>draft.id===lib.active).state.title);
        assert.equal(title,language+' '+trigger);
        assert.equal(await page.locator('#workspaceRecoveryDialog').evaluate(node=>node.open),false);
        evidence.save.push({language,trigger,status:'PASS'});
      }
    }
    await selectLanguage('zh');
    await click('workspaceTools');
    const [backup]=await Promise.all([page.waitForEvent('download'),click('workspaceBackup')]);
    assert.match(backup.suggestedFilename(),/^wechat-workspace-/);
    assert.equal(await page.locator('#workspaceFolderNotice').getAttribute('data-tone'),'info');
    assert.match(await page.locator('#workspaceFolderNotice').innerText(),/已发起下载工作区备份.*浏览器下载列表/s);
    evidence.save.push({trigger:'download',filename:backup.suggestedFilename(),status:'PASS'});
    const summary=page.locator('.workspace-backup-details>summary');
    for (const reducedMotion of ['no-preference','reduce']) {
      await page.emulateMedia({reducedMotion});
      const before=await summary.boundingBox();
      const icon=summary.locator('svg');
      assert.equal(await icon.getAttribute('aria-hidden'),'true');
      assert.equal(await icon.evaluate(node=>getComputedStyle(node).transitionDuration),reducedMotion==='reduce'?'0s':'0.16s');
      await summary.press('Enter');
      assert(await summary.evaluate(node=>node.parentElement.open));
      const after=await summary.boundingBox();
      assert(Math.abs(before.height-after.height)<1);
      await summary.press('Space');
      assert(!await summary.evaluate(node=>node.parentElement.open));
      evidence.disclosure.push({reducedMotion,keyboard:['Enter','Space'],rowHeight:after.height,status:'PASS'});
    }
    await click('workspaceClose');

    const surfaces = [
      ['editor',null,'#editor'],
      ['assets','navAssets','#visualAssets'],
      ['settings','wesSettingsButton','#wesSettings'],
      ['backup','workspaceTools','#workspaceRecoveryDialog'],
      ['drafts','manageDrafts','#batchDraftDialog'],
      ['phone preview','openMobilePreview','#mobilePreviewDialog'],
      ['QA','navQA','#qaDialog'],
      ['delivery','wesDeliveryOpen','#wesDeliveryCenter']
    ];
    for (const width of [390,960,1440]) for (const language of Object.keys(expected)) for (const theme of ['light','dark']) {
      await page.setViewportSize({width,height:900});
      await selectLanguage(language);
      await page.evaluate(theme=>WESAppearance.set(theme),theme);
      if(width>=960) assert(await page.locator('#workspaceTools > span').isVisible());
      for (const [surface,trigger,selector] of surfaces) {
        if (trigger) await click(trigger);
        const panel=page.locator(selector);
        assert(await panel.isVisible(),`${surface} ${width} ${language} ${theme}`);
        const metrics=await panel.evaluate(node=>{
          const visible=element=>element.getClientRects().length>0;
          const controls=[...node.querySelectorAll('button,summary')].filter(visible);
          const iconOnlyWithoutLabel=controls.filter(element=>element.querySelector('svg')&&
            !element.innerText.trim()&&!element.getAttribute('aria-label')&&!element.getAttribute('aria-labelledby'));
          return {
            renderedWidth:Math.round(node.getBoundingClientRect().width),
            horizontalOverflow:Math.max(0,node.scrollWidth-node.clientWidth),
            unlabeledIconControls:iconOnlyWithoutLabel.map(element=>element.id||element.className),
            nativeDisclosures:[...node.querySelectorAll('summary')].filter(visible).length,
            sharedDisclosures:[...node.querySelectorAll('summary.wes-shared-disclosure')].filter(visible).length
          };
        });
        evidence.surfaces.push({surface,width,language,theme,...metrics});
        if (surface==='assets') await click('navAssets');
        else if (selector!=='#editor') await panel.evaluate(node=>node.close());
      }
    }
    assert.deepEqual(errors,[]);
    evidence.pageErrors=errors;
    console.log(JSON.stringify(evidence,null,2));
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
