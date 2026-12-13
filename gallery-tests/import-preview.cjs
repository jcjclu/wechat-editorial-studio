'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
 const results=[],errors=[],network=[];
 const pass=name=>results.push({name,status:'PASS'});
 try{
  const context=await browser.newContext({offline:true,viewport:{width:1370,height:890}});
  context.on('weberror',event=>errors.push(String(event.error())));
  context.on('request',request=>{if(/^https?:/.test(request.url()))network.push(request.url());});
  const page=await context.newPage();
  page.setDefaultTimeout(12000);
  const localFile=path.resolve(process.argv[2]||path.join(__dirname,'../studio-template-p0-dev.html'));
  const url=pathToFileURL(localFile).href;
  const ready=()=>page.waitForFunction(()=>window.WESVisualAssets?.available());
  const toggle=page.locator('#jointPreview');
  const inlineImage=page.locator('#preview img[data-wes-preview-image]');
  const gallery=page.locator('#preview [data-wes-gallery] img').first();
  const click=id=>page.locator('#'+id).click();
  const theme=name=>page.evaluate(name=>WESAppearance.set(name),name);
  const screenshot=async(name,id)=>{
   if(process.env.WES_SHOTS)await page.locator('#'+id).screenshot({path:path.join(process.env.WES_SHOTS,name+'.png')});
  };

  await page.goto(url);
  await ready();
  assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  await click('jointPreview');
  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  const scope=await page.evaluate(()=>WESGetMediaSample());
  await page.goto(url+'#workspace='+scope);
  await page.waitForFunction(()=>typeof WESScope!=='undefined'&&WESScope.id&&window.WESVisualAssets?.available());
  assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  await inlineImage.waitFor();
  await gallery.waitFor();
  pass('Fresh editor and multimedia sample open with illustrated preview enabled');

  await click('jointPreview');
  await inlineImage.waitFor({state:'hidden'});
  await click('gptImport');
  await click('gptCancel');
  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  const png=await fs.readFile(path.join(__dirname,'../sample-media/01-Canal.png'));
  const html='<h1>导入图片测试</h1><p>图片前的正文。</p>'+
   '<img src="data:image/png;base64,'+png.toString('base64')+'" alt="河面示例">'+
   '<img src="https://audit.invalid/image.png" alt="外链示例">'+
   '<img src="data:image/webp;base64,AAAA" alt="格式示例"><p>图片后的正文。</p>';
  const fixture=process.argv[3]||{name:'import-review.html',mimeType:'text/html',buffer:Buffer.from(html)};
  await click('gptImport');
  await page.locator('#gptFile').setInputFiles(fixture);
  await page.locator('#wordImageOffer').waitFor();
  await click('wordImageSkip');
  assert.deepEqual(await page.locator('.gpt-media-actions button:visible').allTextContents(),['按原位置提取并预览','查看可下载原图']);
  assert(await page.locator('#gptMediaResults').isHidden());
  await click('gptMediaExtract');
  const row=page.locator('#gptMediaResults .docx-media-row');
  await row.waitFor();
  const [download]=await Promise.all([page.waitForEvent('download'),row.getByRole('button',{name:/下载原图/}).click()]);
  assert.equal(download.suggestedFilename(),'河面示例.png');
  assert.deepEqual(await fs.readFile(await download.path()),png);
  await theme('sand');
  await screenshot('import-media-sand','gptMediaPane');
  await click('gptMediaAuto');
  await click('wordImageAccept');
  await page.locator('#gptPreview .word-import-image img').waitFor();
  const warning=page.locator('#gptImageReview');
  assert.deepEqual(await warning.locator('li').allTextContents(),[
   '1 · 外链或本地路径未读取，可从图片工作台补入原文件。',
   '1 · 内嵌图片格式不受支持，请用 PNG 或 JPEG 补入。'
  ]);
  assert.equal(await warning.locator('strong').innerText(),'图片导入提醒');
  pass('The two labeled controls download an original and extract one body image at its original position');

  for(const name of ['light','sand','mist','dark','deep-sea','system']){
   await theme(name);
   const appearance=await warning.evaluate(el=>{
    const css=getComputedStyle(el),footer=getComputedStyle(el.closest('dialog'));
    const luminance=color=>color.match(/[\d.]+/g).slice(0,3).map(Number)
     .map(c=>c/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
     .reduce((a,c,i)=>a+c*[.2126,.7152,.0722][i],0);
    const bg=luminance(css.backgroundColor),fg=luminance(css.color);
    return {ratio:(Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05),dialog:footer.backgroundColor,surface:css.backgroundColor,edge:css.borderInlineStartWidth};
   });
   assert(appearance.ratio>=4.5&&appearance.dialog!==appearance.surface&&appearance.edge==='3px',JSON.stringify({name,...appearance}));
  }
  await theme('sand');
  await screenshot('import-warning-sand','gptImageReview');
  await theme('deep-sea');
  await screenshot('import-warning-deep-sea','gptImageReview');
  await page.setViewportSize({width:390,height:840});
  for(const id of ['gptMediaPane','gptImageReview']){
   assert(await page.locator('#'+id).evaluate(el=>{
    const r=el.getBoundingClientRect();
    return r.left>=0&&r.right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1;
   }));
  }
  await screenshot('import-warning-390','gptImageReview');
  await page.setViewportSize({width:1370,height:890});
  pass('Warning reasons stay readable in all six themes and fit at 390px');

  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  await page.locator('#gptReview').check();
  await click('gptApply');
  await ready();
  await inlineImage.waitFor();
  assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  assert.equal(await inlineImage.getAttribute('alt'),'河面示例.png');
  await click('jointPreview');
  await click('gptImport');
  await page.locator('#gptFile').setInputFiles({name:'text.txt',mimeType:'text/plain',buffer:Buffer.from('一段新导入的文字。\n继续保留预览。')});
  await page.waitForFunction(()=>$('gptBody').value.includes('一段新导入的文字。')&&!$('gptApply').disabled);
  assert(await warning.isHidden());
  await click('gptApply');
  await page.waitForFunction(()=>!$('gptDialog').open&&snapshot().body.includes('继续保留预览。'));
  assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  pass('Import success restores illustrated preview after both illustrated and text files, while cancel leaves the toggle alone');

  assert.deepEqual(errors,[]);
  assert.deepEqual(network,[]);
  console.log(JSON.stringify({chromium:browser.version(),results},null,2));
 }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
