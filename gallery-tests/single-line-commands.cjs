'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const translations = {
  zh: {save:'保存当前草稿', saved:'当前草稿已保存', auto:'已自动保存', wait:'等待自动保存', fresh:'有新版本', version:'版本历史', import:'导入内容', copy:'复制排版正文'},
  en: {save:'Save current draft', saved:'Current draft saved', auto:'Autosaved', wait:'Waiting for autosave', fresh:'New version', version:'Version history', import:'Import content', copy:'Copy formatted body'},
  fr: {save:'Enregistrer le brouillon actif', saved:'Brouillon actif enregistré', auto:'Enregistré automatiquement', wait:'En attente de l’enregistrement automatique', fresh:'Nouvelle version', version:'Historique des versions', import:'Importer du contenu', copy:'Copier le texte mis en forme'}
};

async function main(){
  const artifact=path.resolve(process.argv[2]||path.join(__dirname,'..','studio-template-p0-dev.html'));
  const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
  const results=[],errors=[];
  const pass=name=>results.push({name,status:'PASS'});
  try{
    const page=await browser.newPage({viewport:{width:1163,height:900},offline:true,acceptDownloads:true});
    page.setDefaultTimeout(7500);
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(pathToFileURL(artifact).href);
    const setLanguage=language=>page.locator('#uiLanguage').selectOption(language,{force:true});
    const more=page.locator('#moreMenu > summary');
    const historyMenu=page.locator('#historyMenu > summary');
    const unread=page.locator('.wes-version-unread');
    const read=()=>page.locator('#storageState').innerText();
    const focused=locator=>locator.evaluate(node=>document.activeElement===node);
    let layouts=0;
    for(const style of ['Classic','Focus']) for(const theme of ['light','dark']){
      await page.locator('#wesEditorStyle'+style).evaluate(n=>n.click());
      await page.evaluate(theme=>WESAppearance.set(theme),theme);
      for(const width of [320,360,390,540,679,680,760,960,1163,1272,1440]){
        await page.setViewportSize({width,height:900});
        for(const [language,labels] of Object.entries(translations)){
          await setLanguage(language);
          const layout=await page.locator('.commandbar').evaluate(row=>{
            const visible=node=>node.getClientRects().length>0;
            const controls=[...row.querySelectorAll('button,summary')].filter(n=>visible(n)&&!n.closest('.menu,#leftVersions'));
            const group=selector=>row.querySelector(selector).getBoundingClientRect();
            const r=row.getBoundingClientRect(), l=group('.wes-author-actions'),d=group('.wes-verify-actions');
            return {
              rowCenters:controls.map(n=>Math.round(n.getBoundingClientRect().top+n.getBoundingClientRect().height/2)),
              gap:d.left-l.right,
              fits:row.scrollWidth<=row.clientWidth+1&&d.right<r.right,
              withText:controls.filter(n=>[...n.children].some(child=>child.tagName==='SPAN'&&visible(child)&&child.textContent.trim())).map(n=>n.id),
              named:controls.every(n=>(n.ariaLabel||n.title)?.trim()),
              count:controls.length
            };
          });
          const reason=JSON.stringify({width,language,theme,style,layout});
          assert.equal(new Set(layout.rowCenters).size,1,reason);
          assert(layout.fits&&layout.gap>=12&&layout.named,reason);
          assert.deepEqual(layout.withText,['gptImport','copy'],reason);
          assert.equal(layout.count,width<680?6:13,reason);
          for(const [id,key] of [['gptImport','import'],['saveDraft','save'],['copy','copy']]){
            assert.equal(await page.locator('#'+id).getAttribute('aria-label'),labels[key]);
          }
          layouts++;
        }
      }
    }
    pass(`${layouts} one-line layouts keep two labeled commands across locales, themes, densities and widths`);

    await page.setViewportSize({width:390,height:900});
    await setLanguage('fr');
    assert(await page.locator('#openCanvasStudio').isHidden());
    await more.press('ArrowDown');
    assert(await focused(page.locator('#openCanvasStudio')));
    assert(await page.locator('#openCanvasStudio svg').isVisible());
    await page.keyboard.press('Escape');
    assert(await focused(more));
    for(const [action,dialog,close] of [
      ['wesDeliveryOpen','wesDeliveryCenter','wesDeliveryClose'],
      ['navQA','qaDialog','qaClose'],
      ['articleOperationHistory','operationHistoryDialog','operationHistoryClose']
    ]){
      await more.click();
      await page.locator('#'+action).click();
      assert(await page.locator('#'+dialog).isVisible(),action);
      await page.locator('#'+close).click();
      await page.waitForFunction(()=>document.activeElement===document.querySelector('#moreMenu > summary'));
    }
    await more.click();
    await page.locator('#wesArticleFileOptions > summary').click();
    const [download]=await Promise.all([
      page.waitForEvent('download'),
      page.locator('#export').click()
    ]);
    assert(download.suggestedFilename().endsWith('.html'));
    assert.equal(await download.failure(),null);
    pass('Narrow-view grouped commands, dialog focus, Escape and HTML export work through the original controls');

    assert(await unread.isHidden());
    await historyMenu.click();
    page.once('dialog',dialog=>dialog.dismiss());
    await page.locator('#saveVersion').click();
    await page.waitForFunction(()=>!document.getElementById('historyMenu').open);
    assert(await unread.isHidden());
    await historyMenu.click();
    page.once('dialog',dialog=>dialog.accept('Toolbar acceptance snapshot'));
    await page.locator('#saveVersion').click();
    await page.waitForFunction(()=>!document.getElementById('historyMenu').open&&!document.querySelector('.wes-version-unread').hidden);
    assert(await unread.isVisible());
    await setLanguage('en');
    assert.match(await historyMenu.getAttribute('aria-label'),/New version/);
    await setLanguage('fr');
    assert.match(await historyMenu.getAttribute('aria-label'),/Nouvelle version/);
    await historyMenu.press('Enter');
    assert(await unread.isHidden());
    assert.match(await page.locator('#versionList option').first().textContent(),/Toolbar acceptance snapshot/);
    await page.keyboard.press('Escape');
    assert(await focused(historyMenu));
    pass('Only a saved snapshot adds a localized unread indicator, which is cleared when the versions are viewed');

    await page.setViewportSize({width:1163,height:900});
    for(const [language,labels] of Object.entries(translations)){
      await setLanguage(language);
      await page.locator('#articleMeta > summary').click();
      await page.locator('#title').fill('中文测试标题 · Workspace locale '+language);
      await page.waitForFunction(expected=>document.getElementById('storageState').textContent.startsWith(expected),labels.wait);
      await page.waitForFunction(expected=>document.getElementById('storageState').textContent.startsWith(expected),labels.auto);
      await page.locator('#articleMeta > summary').click();
      assert((await read()).startsWith(labels.auto));
      assert.equal(await page.locator('#storageState').getAttribute('title'),await read());
      assert(await page.locator('#storageState').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
      await page.keyboard.press('Control+s');
      await page.waitForFunction(expected=>document.getElementById('storageState').textContent===expected,labels.saved);
      assert.equal(await page.locator('#activeDraftName').innerText(),'中文测试标题 · Workspace locale '+language);
      assert((await historyMenu.getAttribute('aria-label')).startsWith(labels.version));
    }
    pass('Pending, successful autosave and manual save display the active language without translating the draft');

    for(const language of ['en','fr']){
      await setLanguage(language);
      for(const [open,close] of [
        [null,null],
        ['#historyMenu > summary',null],
        ['#moreMenu > summary',null],
        ['#wesSettingsButton','#wesSettingsClose'],
        ['#workspaceTools','#workspaceRecoveryClose'],
        ['#gptImport','#gptCancel'],
        ['#navQA','#qaClose'],
        ['#wesDeliveryOpen','#wesDeliveryClose']
      ]){
        if(open)await page.locator(open).click();
        const leftovers=await page.evaluate(()=>{
          const scope=document.querySelector('dialog[open]')||document.body;
          const selectors='title,aria-label,aria-description,data-wes-tooltip,placeholder'.split(',');
          return [...scope.querySelectorAll(selectors.map(a=>'['+a+']').join(','))].filter(node=>
            node.getClientRects().length&&!node.closest('#preview,#activeDraftName,#blocks,#assetList,#versionList,#qaArticleTitle')
          ).flatMap(node=>selectors.map(a=>[node.id||node.tagName,a,node.getAttribute(a)]).filter(row=>/\p{Script=Han}/u.test(row[2]||'')));
        });
        assert.deepEqual(leftovers,[],JSON.stringify({language,open,leftovers}));
        if(close&&await page.locator(close).count())await page.locator(close).click();
        else if(open)await page.keyboard.press('Escape');
      }
    }
    pass('EN and FR auxiliary labels and tooltips have no Chinese fallback across eight workflow surfaces');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({browser:browser.version(),protocol:'file:',offline:true,layouts,results},null,2));
  }finally{await browser.close();}
}

main().catch(error=>{console.error(error);process.exitCode=1;});
