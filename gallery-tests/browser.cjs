'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

function entries(bytes) {
  const files = new Map();
  for (let offset=0; bytes.readUInt32LE(offset)===0x04034b50;) {
    assert.equal(bytes.readUInt16LE(offset+8),0);
    const size=bytes.readUInt32LE(offset+18), name=bytes.readUInt16LE(offset+26), extra=bytes.readUInt16LE(offset+28);
    const start=offset+30+name+extra;
    files.set(bytes.toString('utf8',offset+30,offset+30+name),bytes.subarray(start,start+size));
    offset=start+size;
  }
  return files;
}
async function main() {
  const launcher=await fs.readFile(process.argv[2]||path.join(__dirname,'..','studio-template-p0-dev.html'));
  const fixture=async name=>({name:name+'.png',mimeType:'image/png',buffer:await fs.readFile(path.join(__dirname,'4x3-'+name+'.png'))});
  const pngs=await Promise.all(['A','B','C'].map(fixture));
  const server=http.createServer((req,res)=>{res.setHeader('content-type','text/html; charset=utf-8');res.end(launcher);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
  const results=[], errors=[], external=[];
  try {
    const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
    await context.grantPermissions(['clipboard-read','clipboard-write'],{origin});
    await context.route('**/*',route=>{
      if(route.request().url().startsWith(origin+'/'))return route.continue();
      external.push(route.request().url());return route.abort();
    });
    const page=await context.newPage();
    page.setDefaultTimeout(7500);
    const track=p=>p.on('pageerror',error=>errors.push(error.message));track(page);
    const open=async p=>{await p.goto(origin+'/');await p.waitForFunction(()=>window.WESVisualAssets?.available());};
    const record=name=>{
      results.push({name,status:'PASS'});
      if(process.env.WES_TEST_TRACE)console.error('PASS',name);
    };
    await open(page);
    await page.locator('#articleMeta > summary').click();
    await page.locator('#title').fill('Gallery integration article');
    await page.locator('#digest').fill('Private synthetic test fixture');
    const body=await page.locator('#body').inputValue();
    assert(body.length>60);
    await page.locator('#assetFiles').setInputFiles(pngs);
    await page.waitForFunction(()=>WESVisualAssets.available()&&WESPreviewAssets().length===3);
    const originals=await page.evaluate(()=>WESPreviewAssets().map(a=>[a.id,a.name,a.data]));
    const addGallery=async()=>{
      await page.locator('#galleryAdd').click();
      for(const check of await page.locator('#galleryChoices input').all())await check.check();
      await page.locator('#galleryInsert').click();
    };
    await addGallery();
    const gallery=page.locator('#preview [data-wes-gallery]').first();
    const cards=gallery.locator('.gallery-rail > section');
    const config=(index=0)=>page.evaluate(i=>snapshot().galleries[i],index);
    const checkWidths=()=>cards.evaluateAll(nodes=>nodes.map(node=>node.style.width));
    await cards.first().waitFor();
    const first=await config();
    assert.equal(first.blockId,await page.evaluate(()=>snapshot().blockIds[selected]));
    assert.equal(await gallery.evaluate(node=>node.previousElementSibling.textContent),body.split('\n')[0]);
    await page.locator('#lock').click();
    await cards.nth(1).click();
    await page.locator('#galleryRatio').selectOption('9:16');
    await page.waitForFunction(()=>document.querySelectorAll('.gallery-rail > section')[1]?.style.width==='92%');
    await page.locator('#galleryCaption').fill('Preserve this caption');
    await page.locator('#galleryCaption').press('Tab');
    assert.equal((await config()).cards[1].caption,'Preserve this caption');
    assert.deepEqual(await checkWidths(),['82%','92%','82%']);
    assert.equal(await page.locator('#body').inputValue(),body);
    assert(await page.locator('#body').evaluate(input=>input.readOnly));
    assert.deepEqual(await page.evaluate(()=>WESPreviewAssets().map(a=>[a.id,a.name,a.data])),originals);
    record('Insert after the selected paragraph and directly edit one image while preserving Source Lock and original bytes');

    await cards.nth(1).focus();
    await page.keyboard.press('Control+a');
    assert.equal(await page.locator('#gallerySelectionCount').textContent(),'已选 3 张');
    assert.equal(await page.locator('#galleryRatio').inputValue(),'');
    await cards.first().click({button:'right'});
    await page.locator('#galleryContextActions').waitFor();
    assert.equal(await page.locator('#gallerySelectionCount').textContent(),'已选 3 张');
    await page.keyboard.press('Escape');
    await page.locator('#galleryFit').selectOption('cover');
    assert((await config()).cards.every(card=>card.fit==='cover'));
    assert.deepEqual((await config()).cards.map(card=>card.ratio),['original','9:16','original']);
    await page.locator('#undo').click();
    assert((await config()).cards.every(card=>card.fit==='contain'));
    await page.locator('#redo').click();
    assert((await config()).cards.every(card=>card.fit==='cover'));
    await page.locator('#galleryMulti').click();
    await page.locator('#galleryCaption').focus();
    await page.keyboard.press('Control+a');
    assert.equal(await page.locator('#gallerySelectionCount').count(),0);
    record('Scoped keyboard selection, right-click preservation, mixed values and one-step batch undo/redo');

    const preset='Portrait photo cards';
    await page.locator('#galleryPresets summary').click();
    page.once('dialog',dialog=>dialog.accept(preset));
    await page.locator('#gallerySaveStyle').click();
    const styles=await page.evaluate(()=>JSON.parse(WESScope.storage.getItem(WESGalleryModel.KEY)));
    assert.equal(styles.styles[0].name,preset);
    assert.doesNotMatch(JSON.stringify(styles),/Preserve this caption|assetId|blockId|data:image/);
    await addGallery();
    const second=page.locator('#preview [data-wes-gallery]').nth(1);
    await second.locator('[data-gallery-card]').nth(1).click();
    await page.locator('#galleryCaption').fill('Keep the second gallery text');
    await page.locator('#galleryCaption').press('Tab');
    const beforeStyle=await config(1);
    const details=page.locator('#galleryPresets');
    if (!await details.evaluate(node=>node.open)) await details.locator('summary').click();
    await page.locator('#galleryPreset').selectOption(preset);
    await page.locator('#galleryApplyStyle').click();
    const afterStyle=await config(1);
    assert.deepEqual(afterStyle.cards.map(c=>[c.id,c.assetId,c.caption]),beforeStyle.cards.map(c=>[c.id,c.assetId,c.caption]));
    assert.equal(afterStyle.cards[1].ratio,'9:16');
    assert((await config(0)).cards.every(card=>card.fit==='cover'));
    record('Style capture excludes content and applying it uses the target gallery’s own images and captions');

    await page.locator('#saveDraft').click();
    await page.reload();
    await page.waitForFunction(()=>window.WESVisualAssets?.available());
    await cards.nth(1).waitFor();
    assert.deepEqual(await config(1),afterStyle);
    assert.equal(await page.evaluate(()=>JSON.parse(WESScope.storage.getItem(WESGalleryModel.KEY)).styles[0].name),preset);
    record('Gallery edits and style presets survive reloading the editor');

    await page.locator('#openMobilePreview').click();
    await page.locator('#mobilePreviewScheme').selectOption('dark');
    const reading=page.locator('#mobilePreviewArticleBody [data-wes-reader-gallery]');
    await reading.first().waitFor();
    assert.equal(await reading.count(),2);
    const darkGuide=reading.first().locator('img[src^="data:image/gif"]');
    assert.equal(await darkGuide.evaluate(img=>getComputedStyle(img).width),'28px');
    const rail=reading.first().locator('section').first();
    assert(await rail.evaluate(node=>node.scrollWidth>node.clientWidth));
    assert.equal(await reading.locator('button').count(),0);
    await page.keyboard.press('Escape');
    record('Read-only dark mobile preview retains the small transparent GIF and horizontally scrollable cards');

    await gallery.locator('.gallery-edit').click();
    await page.locator('#galleryCopy').click();
    const waitForClipboard=async expected=>{
      for(let attempt=0;attempt<30;attempt++){
        const html=await page.evaluate(async()=>{
          try{
            const item=(await navigator.clipboard.read()).find(item=>item.types.includes('text/html'));
            return item?await (await item.getType('text/html')).text():'';
          }catch(error){if(error.name==='InvalidStateError')return '';throw error;}
        });
        if(html.includes(expected))return html;
        await page.waitForTimeout(100);
      }
      throw Error('Clipboard did not receive expected content: '+expected);
    };
    const isolated=await waitForClipboard('Preserve this caption');
    assert.equal((isolated.match(/data:image\/gif;base64/g)||[]).length,1);
    assert.doesNotMatch(isolated,/data-gallery-card|gallery-edit|Keep the second gallery text/);
    await page.locator('#copy').click();
    if (await page.locator('#qaDialog').evaluate(dialog=>dialog.open)) {
      await page.locator('#qaSkip').click();await page.locator('#qaSkipProceed').click();
    }
    const copiedArticle=await waitForClipboard('Keep the second gallery text');
    assert.equal((copiedArticle.match(/data:image\/gif;base64/g)||[]).length,2);
    record('Actual Chromium clipboard includes self-contained gallery markup in standalone and article copy');

    const [post]=await Promise.all([page.waitForEvent('download'),page.evaluate(()=>$('exportPost').click())]);
    const files=entries(await fs.readFile(await post.path()));
    const html=files.get('body.html').toString('utf8');
    assert.match(html,/Keep the second gallery text/);
    assert.doesNotMatch(html,/data-gallery-card|gallery-edit|<script/);
    assert.equal(files.get('body.txt').toString('utf8'),body);
    const manifest=JSON.parse(files.get('assets.json')).assets;
    assert.deepEqual(manifest.map(a=>a.deliveryPlacement),['placed','placed','placed']);
    for (const asset of manifest)assert.deepEqual(files.get(asset.path),pngs.find(a=>a.name===asset.name).buffer);
    record('Post ZIP embeds the edited gallery and includes unchanged source images and original article text');

    await page.locator('#workspaceTools').click();
    const [backup]=await Promise.all([page.waitForEvent('download'),page.locator('#workspaceBackup').click()]);
    const backupBytes=await fs.readFile(await backup.path());
    const json=JSON.parse(backupBytes);
    assert.equal(json.galleryStyles.styles[0].name,preset);
    const beforeRestore=await config(1);
    await page.locator('#workspaceRecoveryFile').setInputFiles({name:'gallery-backup.json',mimeType:'application/json',buffer:backupBytes});
    await page.locator('#workspaceRestore').waitFor();
    await page.locator('#workspaceRestore').click();
    const link=page.locator('#workspaceRecoveryDialog a[href*="#workspace="]').first();
    await link.waitFor();
    const restored=await context.newPage();track(restored);
    await restored.goto(await link.evaluate(node=>node.href));
    await restored.waitForFunction(()=>window.WESVisualAssets?.available()&&document.querySelectorAll('[data-wes-gallery] .gallery-rail').length===2);
    const restoredData=await restored.evaluate(()=>({gallery:snapshot().galleries[1],assets:WESPreviewAssets().map(a=>[a.id,a.name,a.data]),preset:JSON.parse(WESScope.storage.getItem(WESGalleryModel.KEY)).styles[0].name}));
    assert.equal(restoredData.preset,preset);
    assert.notEqual(restoredData.gallery.cards[0].assetId,beforeRestore.cards[0].assetId);
    assert.deepEqual(restoredData.gallery.cards.map(c=>[c.ratio,c.caption]),beforeRestore.cards.map(c=>[c.ratio,c.caption]));
    assert.deepEqual(restoredData.assets.map(a=>a.slice(1)),originals.map(a=>a.slice(1)));
    record('Workspace backup restores galleries, presets and asset links in an independent scope');

    const damaged=JSON.parse(backupBytes), group=damaged.groups[damaged.drafts.active];
    group.assets=group.assets.filter(asset=>asset.id!==beforeRestore.cards[1].assetId);
    await page.locator('#workspaceRecoveryFile').setInputFiles({name:'gallery-backup-missing.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(damaged))});
    const partialAction=page.locator('#workspaceRestore').filter({hasText:'恢复可用内容为独立副本'});
    await partialAction.waitFor();
    assert.match(await page.locator('#workspaceRestoreCoverage').textContent(),/缺少 1 个关联图片/);
    await partialAction.click();
    await link.waitFor();
    const partial=await context.newPage();track(partial);
    await partial.goto(await link.evaluate(node=>node.href));
    await partial.waitForFunction(()=>window.WESVisualAssets?.available());
    const broken=partial.locator('#preview [data-wes-gallery]').first();
    await broken.getByText('图集有缺失图片，请先补回。').waitFor();
    assert.equal(await partial.evaluate(async()=>{try{await WESGalleryArticle();return false;}catch{return true;}}),true);
    await partial.locator('#assetFiles').setInputFiles(pngs[1]);
    await partial.waitForFunction(()=>WESPreviewAssets().some(a=>a.name==='B.png'));
    await broken.locator('[data-gallery-card]').nth(1).click();
    const replacement=await partial.evaluate(()=>WESPreviewAssets().find(a=>a.name==='B.png').id);
    await partial.locator('#galleryRelink').selectOption(replacement);
    await broken.locator('.gallery-rail > section').nth(1).waitFor();
    assert.equal(await broken.locator('.gallery-rail > section').nth(1).locator('p').textContent(),'Preserve this caption');
    record('Missing gallery images surface during partial recovery and relinking retains card order and caption');

    await page.bringToFront();
    await page.locator('#workspaceClose').click();
    await page.setViewportSize({width:820,height:900});
    await page.evaluate(()=>WESAppearance.set('dark'));
    if(await page.locator('#galleryInspector').isVisible())await page.locator('#galleryClose').click();
    await gallery.locator('.gallery-edit').click();
    await page.locator('#galleryMotion summary').click();
    const sample=page.locator('#galleryGifImage');
    await page.waitForFunction(()=>document.querySelector('#galleryGifImage')?.naturalWidth>0);
    const beforeFrame=await sample.screenshot();
    let animated=false;
    for(let i=0;i<5&&!animated;i++){
      await page.waitForTimeout(180);
      animated=!beforeFrame.equals(await sample.screenshot());
    }
    assert(animated,'The GIF sample must visibly change frames');
    const src=await sample.getAttribute('src');
    await page.locator('#galleryReplayGif').click();
    assert.notEqual(await sample.getAttribute('src'),src);
    await page.waitForFunction(()=>document.querySelector('#galleryGifImage')?.naturalWidth>0);
    const layout=await page.locator('#galleryInspector').evaluate(panel=>{
      const heading=panel.querySelector('#galleryInspectorHeading').getBoundingClientRect();
      const close=panel.querySelector('#galleryClose').getBoundingClientRect();
      const body=panel.querySelector('#galleryControls');
      return {within:panel.getBoundingClientRect().right<=innerWidth,overflow:body.scrollWidth>body.clientWidth+1,
        closeAtRight:heading.right-close.right<16,closeSize:close.height};
    });
    assert.deepEqual(layout,{within:true,overflow:false,closeAtRight:true,closeSize:32});
    assert(await gallery.locator('.gallery-preview-cue').evaluate(el=>
      el.getBoundingClientRect().right<=el.parentElement.getBoundingClientRect().right-4));
    if(process.env.WES_GALLERY_SCREENSHOT)await page.locator('#galleryInspector').screenshot({path:process.env.WES_GALLERY_SCREENSHOT});
    await page.locator('#galleryHint').selectOption('static');
    assert.equal((await config()).hint,'static');
    assert.equal(await sample.count(),0);
    const gifs=async()=>page.evaluate(async()=>((await WESGalleryArticle()).html.match(/data:image\/gif;base64/g)||[]).length);
    assert.equal(await gifs(),1);
    await page.locator('#galleryHint').selectOption('off');
    assert.equal(await gifs(),1);
    await page.locator('#galleryHint').selectOption('gif');
    assert.equal(await gifs(),2);
    await page.setViewportSize({width:600,height:850});
    // Let the inspector's resize observer place the panel before measuring its bounds.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    assert(await page.locator('#galleryInspector').evaluate(panel=>{
      const controls=panel.querySelector('#galleryControls'),close=panel.querySelector('#galleryClose');
      return controls.scrollWidth<=controls.clientWidth+1&&close.getBoundingClientRect().right<=innerWidth;
    }));
    await page.locator('#galleryClose').click();
    await page.locator('#galleryInspector').waitFor({state:'hidden'});
    assert(await gallery.locator('.gallery-edit').evaluate(el=>el===document.activeElement));
    await gallery.locator('.gallery-edit').click();
    await page.locator('#galleryClose').focus();
    await page.keyboard.press('Escape');
    await page.locator('#galleryInspector').waitFor({state:'hidden'});
    record('600 and 820 px dark layouts keep the top-right close control and expose an animated, replayable GIF sample');

    await cards.first().click();
    await gallery.locator('.gallery-rail').evaluate(el=>{el.scrollLeft=el.scrollWidth;});
    const selected=()=>cards.evaluateAll(nodes=>nodes.map(node=>node.getAttribute('aria-pressed')));
    await cards.nth(2).click({modifiers:['Control']});
    assert.deepEqual(await selected(),['true','false','true']);
    await cards.nth(1).click({modifiers:['Meta']});
    assert.deepEqual(await selected(),['true','true','true']);
    await cards.nth(1).click({modifiers:['Meta']});
    assert.deepEqual(await selected(),['true','false','true']);
    const menu=page.locator('#galleryContextActions');
    await cards.nth(2).click({button:'right'});
    await menu.getByRole('menuitem',{name:/批量设比例/}).click();
    await menu.getByRole('menuitem',{name:'3:4',exact:true}).click();
    assert.deepEqual((await config()).cards.map(card=>card.ratio),['3:4','9:16','3:4']);
    if(!await page.locator('#undo').isVisible())await page.locator('#moreMenu > summary').click();
    await page.locator('#undo').click();
    assert.deepEqual((await config()).cards.map(card=>card.ratio),['original','9:16','original']);
    await cards.nth(1).click({button:'right'});
    await menu.getByRole('menuitem',{name:'编辑图注',exact:true}).click();
    assert.deepEqual(await selected(),['false','true','false']);
    assert(await page.locator('#galleryCaption').evaluate(el=>el===document.activeElement));
    await cards.nth(1).focus();
    await page.keyboard.press('Shift+F10');
    await menu.getByRole('menuitem',{name:/图片适配/}).click();
    await menu.getByRole('menuitem',{name:'完整显示',exact:true}).click();
    assert.deepEqual((await config()).cards.map(card=>card.fit),['cover','contain','cover']);
    record('Ctrl and Cmd toggle selection across scrolling; contextual ratio, fit and caption actions use the correct selection');

    await page.setViewportSize({width:980,height:850});
    const beforeEdit=await gallery.locator('.gallery-edit').boundingBox();
    const previewScroll=()=>page.locator('#visualpane').evaluate(el=>el.scrollTop);
    await page.locator('#galleryClose').click();
    await gallery.locator('.gallery-edit').scrollIntoViewIfNeeded();
    const originalScroll=await previewScroll();
    const originalBounds=await gallery.locator('.gallery-edit').boundingBox();
    await gallery.locator('.gallery-edit').click();
    assert.equal(await previewScroll(),originalScroll,'Opening the editor must not move the vertical preview');
    assert.equal((await gallery.locator('.gallery-edit').boundingBox()).y,originalBounds.y);
    assert(beforeEdit);
    const galleryRail=gallery.locator('.gallery-rail');
    await galleryRail.evaluate(el=>{
      el.scrollLeft=el.scrollLeft+el.children[1].getBoundingClientRect().left-el.getBoundingClientRect().left;
    });
    const secondCard=await cards.nth(1).getAttribute('data-gallery-card');
    const currentFirst=()=>galleryRail.evaluate(el=>{
      const left=el.getBoundingClientRect().left;
      return [...el.children].find(card=>card.getBoundingClientRect().right>left+1)?.dataset.galleryCard;
    });
    assert.equal(await currentFirst(),secondCard);
    if(!await page.locator('#galleryLayout').evaluate(el=>el.open))await page.locator('#galleryLayout summary').click();
    for (const [protect,width] of [[false,'82%'],[true,'92%']]) {
      await page.locator('#galleryPortrait').setChecked(protect);
      await page.waitForFunction(value=>document.querySelector('.gallery-rail').children[1].style.width===value,width);
      assert.equal(await currentFirst(),secondCard,'Portrait width changes must preserve the visible card');
    }
    record('Opening the inspector preserves vertical position and both portrait-width changes preserve the second visible card');

    const motion=page.locator('#galleryMotion');
    if(!await motion.evaluate(el=>el.open))await motion.locator('summary').click();
    assert.equal(await page.locator('#galleryMotionStyle option').count(),7);
    const delivered=new Set();
    for (const style of ['guide','double','track','cards','steps','wave3','wave4']) {
      await page.locator('#galleryMotionStyle').selectOption(style);
      const data=await page.evaluate(async()=>{
        const html=(await WESGalleryArticle()).html;
        const template=document.createElement('template');template.innerHTML=html;
        return template.content.querySelector('img[src^="data:image/gif"]').getAttribute('src');
      });
      assert.equal(data,await sample.evaluate(el=>el.src.replace(/;preview=\d+;/,';')));
      delivered.add(data);
    }
    assert.equal(delivered.size,7);
    record('All seven styles have distinct GIF payloads and the sample exactly matches the exported GIF');

    await page.locator('#galleryClose').click();
    await cards.nth(1).click({button:'right'});
    await menu.getByRole('menuitem',{name:'移除此图',exact:true}).click();
    assert.equal((await config()).cards.length,2);
    await cards.last().waitFor();
    await cards.first().focus();
    await page.keyboard.press('Control+a');
    await page.locator('#galleryRemoveCards').click();
    assert.equal(await page.evaluate(()=>snapshot().galleries.length),1);
    assert.equal(await page.evaluate(()=>WESPreviewAssets().length),3);
    await page.locator('#undo').click();
    assert.equal((await config()).cards.length,2);
    await page.locator('#undo').click();
    assert.equal((await config()).cards.length,3);
    record('Single and batch removal are scoped to the gallery, preserve the original assets and are undoable');

    let logoEvidence=null;
    if(process.env.WES_GALLERY_TEST_LOGO){
      const logo=await fs.readFile(process.env.WES_GALLERY_TEST_LOGO);
      await page.locator('#assetFiles').setInputFiles({name:'Logo_Transparent.png',mimeType:'image/png',buffer:logo});
      await page.waitForFunction(()=>WESPreviewAssets().some(a=>a.name==='Logo_Transparent.png'));
      await page.locator('#galleryAdd').click();
      await page.locator('#galleryChoices label').filter({hasText:'Logo_Transparent.png'}).locator('input').check();
      await page.locator('#galleryChoices label').filter({hasText:'A.png'}).locator('input').check();
      await page.locator('#galleryInsert').click();
      const logoGroup=page.locator('#preview [data-wes-gallery]').last();
      const logoCard=logoGroup.locator('[data-gallery-card]').filter({has:page.locator('img[alt="Logo_Transparent.png"]')});
      await logoCard.click();
      const inspect=page.locator('#galleryImageOutput');
      await inspect.locator('summary').click();
      const versions=[];
      for (const [variant,alpha] of [['original',0],['png',0],['opaque',255]]) {
        await page.locator('#galleryOutputEncoding').selectOption(variant);
        await page.evaluate(()=>navigator.clipboard.writeText('Pending gallery image copy'));
        await page.locator('#galleryCopyCard').click();
        let result;
        for(let attempts=0;attempts<30&&!result;attempts++){
          result=await page.evaluate(async()=>{
          let html;
          try{
            const item=(await navigator.clipboard.read()).find(item=>item.types.includes('text/html'));
            if(!item)return false;
            html=await (await item.getType('text/html')).text();
          }catch{return false;}
          const t=document.createElement('template');
          t.innerHTML=html;
          const images=t.content.querySelectorAll('img');
          const img=new Image();img.src=images[0].src;await img.decode();
          const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
          const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
          return {count:images.length,src:img.src,w:img.width,h:img.height,pixel:Array.from(ctx.getImageData(0,0,1,1).data)};
          });
          if(!result)await page.waitForTimeout(100);
        }
        assert(result,'The gallery image must reach the rich clipboard');
        assert.equal(result.count,1);
        assert.deepEqual([result.w,result.h,result.pixel[3]],[240,160,alpha]);
        const bytes=Buffer.from(result.src.split(',')[1],'base64');
        if(variant==='original')assert.deepEqual(bytes,logo);
        if(variant==='opaque')assert.deepEqual(result.pixel,[255,255,255,255]);
        const colorType=bytes[25];
        assert.equal(colorType,variant==='opaque'?2:6,'The opaque variant must be encoded without an alpha channel');
        versions.push({variant,length:bytes.length,width:result.w,height:result.h,pngColorType:colorType,corner:result.pixel});
      }
      const preserved=await page.evaluate(()=>WESPreviewAssets().find(a=>a.name==='Logo_Transparent.png').data);
      assert.deepEqual(Buffer.from(preserved.split(',')[1],'base64'),logo);
      await page.locator('#galleryOutputEncoding').selectOption('original');
      await page.locator('#galleryRatio').selectOption('9:16');
      if(!await page.locator('#galleryLayout').evaluate(el=>el.open))await page.locator('#galleryLayout summary').click();
      const payloads=[];
      for (const enabled of [false,true]) {
        await page.locator('#galleryPortrait').setChecked(enabled);
        payloads.push(await page.evaluate(async()=>{
          const template=document.createElement('template');
          template.innerHTML=(await WESGalleryArticle()).html;
          const image=template.content.querySelector('img[alt="Logo_Transparent.png"]');
          return {data:image.src,width:image.parentElement.style.width};
        }));
      }
      assert.equal(payloads[0].data,payloads[1].data);
      assert.deepEqual(payloads.map(p=>p.width),['82%','92%']);
      await page.locator('#galleryRatio').selectOption('original');
      await page.locator('#galleryOutputEncoding').selectOption('opaque');
      const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#galleryDownloadCard').click()]);
      assert.equal(download.suggestedFilename(),'Logo_Transparent-white.png');
      const png=await fs.readFile(await download.path());
      assert.equal(png[25],2);
      assert.equal(png.length,versions[2].length);
      logoEvidence={inputBytes:logo.length,variants:versions,portraitWidthProof:{sameEncodedBytes:true,cardWidths:payloads.map(p=>p.width)}};
      record('Supplied 240 × 160 PNG copies independently in Chromium, preserving its original bytes and two encoded alternatives');
      record('Single image native PNG download bypasses rich clipboard and retains the selected RGB encoding');
    }

    const pickerContext=await browser.newContext({viewport:{width:820,height:900},acceptDownloads:true});
    const design=await pickerContext.newPage();track(design);
    design.setDefaultTimeout(7500);
    await open(design);
    await design.evaluate(()=>WESAppearance.set('dark'));
    const help=design.locator('#quickHelpTrigger');
    await help.focus();
    const dimensions=await help.evaluate(el=>{
      const {width,height}=el.getBoundingClientRect();
      return {width,height,radius:getComputedStyle(el).borderRadius};
    });
    assert.equal(dimensions.width,dimensions.height);
    assert.equal(dimensions.radius,'50%');
    await design.locator('#galleryAdd').click();
    const pick=design.locator('#galleryChoices');
    const scope=(name)=>pick.locator('label').filter({hasText:name}).locator('input');
    await design.locator('#galleryImportFiles').setInputFiles([pngs[0],pngs[1]]);
    await scope('B.png').waitFor();
    await scope('A.png').uncheck();
    await scope('A.png').check();
    assert.match(await design.locator('#galleryPickerStatus').textContent(),/2 \/ 6/);
    await design.locator('#galleryInsert').click();
    const readGallery=()=>design.evaluate(()=>snapshot().galleries[0]);
    const names=()=>design.evaluate(()=>{
      const assets=new Map(WESPreviewAssets().map(a=>[a.id,a.name]));
      return snapshot().galleries[0].cards.map(c=>assets.get(c.assetId));
    });
    assert.deepEqual(await names(),['B.png','A.png']);
    const board=design.locator('#preview [data-wes-gallery]').first();
    const append=board.locator('.gallery-add-card');
    await append.waitFor();
    await design.locator('#galleryClose').click();
    await append.waitFor({state:'hidden'});
    await board.locator('.gallery-edit').click();
    await append.click();
    assert.equal(await design.locator('#galleryPickerTitle').textContent(),'加入此图集');
    assert.equal(await pick.locator('input').count(),0);
    await design.locator('#galleryImportFiles').setInputFiles(pngs[2]);
    await scope('C.png').waitFor();
    await design.locator('#galleryInsert').click();
    assert.deepEqual(await names(),['B.png','A.png','C.png']);
    assert.equal(await design.locator('#galleryPicker').evaluate(dialog=>dialog.open),false);
    assert.equal(await design.locator('#preview [data-wes-gallery]').count(),1);
    await board.locator('img[alt="C.png"]').waitFor();
    const anchor=(await readGallery()).cards[2];
    assert(await design.evaluate(()=>!!document.activeElement?.dataset.galleryCard));
    await design.locator('#galleryCaption').fill('保留此卡片图注');
    await design.locator('#galleryCaption').press('Tab');
    await design.locator('#galleryReplaceCard').click();
    await design.locator('#galleryImportFiles').setInputFiles({...pngs[0],name:'D.png'});
    await scope('D.png').waitFor();
    await design.locator('#galleryInsert').click();
    assert.deepEqual(await names(),['B.png','A.png','D.png']);
    const replacementCard=(await readGallery()).cards[2];
    assert.equal(replacementCard.id,anchor.id);
    assert.equal(replacementCard.caption,'保留此卡片图注');
    assert(await design.evaluate(()=>WESPreviewAssets().some(a=>a.name==='C.png')));
    assert.doesNotMatch(await design.evaluate(async()=>(await WESGalleryArticle()).html),/gallery-add-card|替换图片|gallery-picker/i);
    record('Create, append and replace use the in-place picker with selection order and preserve existing cards, assets and export markup');

    await design.locator('#galleryMore summary').click();
    const trigger=design.locator('#galleryMore summary');
    const marker=trigger.locator(':scope > svg[data-wes-icon="chevronRight"]');
    assert.equal(await marker.count(),1);
    assert(await marker.isVisible());
    assert.equal(await trigger.getAttribute('aria-expanded'),'true');
    assert(await trigger.evaluate(el=>{
      const arrow=el.querySelector('svg').getBoundingClientRect(),box=el.getBoundingClientRect();
      return getComputedStyle(el).display==='flex' && getComputedStyle(el,'::after').content==='none' &&
        arrow.width>=15 && arrow.left>=box.x+box.width/2 && arrow.right<=box.right+1;
    }));
    if(!await design.locator('#galleryPresets').evaluate(el=>el.open))await design.locator('#galleryPresets summary').click();
    if(await design.locator('#galleryMoreMenu').isHidden())await design.locator('#galleryMore summary').click();
    for (const theme of ['dark','light']) {
      await design.evaluate(value=>WESAppearance.set(value),theme);
      const rgb=selector=>design.locator(selector).evaluate(el=>getComputedStyle(el).color.match(/[0-9]+/g).map(Number));
      const [cr,cg]=await rgb('#galleryClose');
      const [rr,rg]=await rgb('#galleryRemove');
      const [sr,sg]=await rgb('#gallerySaveStyle');
      const [ar,,ab]=await rgb('#galleryReplaceCard');
      assert(cr>cg && rr>rg && sg>sr && ab>ar,theme+' operation colors');
    }
    record('Quick start is circular, the More indicator is on the right, and action intentions are distinct in both themes');
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    console.log(JSON.stringify({browser:browser.version(),origin:'loopback',results,logoEvidence,externalRequests:external.length},null,2));
  } finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
