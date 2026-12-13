'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');

function unzip(bytes){
 const files=new Map();
 for(let offset=0;bytes.readUInt32LE(offset)===0x04034b50;){
  assert.equal(bytes.readUInt16LE(offset+8),0);
  const size=bytes.readUInt32LE(offset+18),length=bytes.readUInt16LE(offset+26);
  const from=offset+30+length+bytes.readUInt16LE(offset+28);
  files.set(bytes.toString('utf8',offset+30,offset+30+length),bytes.subarray(from,from+size));
  offset=from+size;
 }
 return files;
}
async function download(page,id){
 const [file]=await Promise.all([page.waitForEvent('download'),page.locator(id).click()]);
 return unzip(await fs.readFile(await file.path()));
}
async function clipboard(page,plain,html){
 await page.evaluate(async ({plain,html})=>{
  await navigator.clipboard.write([new ClipboardItem({
   'text/plain':new Blob([plain],{type:'text/plain'}),
   'text/html':new Blob([html],{type:'text/html'})
  })]);
 },{plain,html});
}

async function run(){
 const browser=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
 const results=[],errors=[],network=[];
 const pass=name=>results.push({name,status:'PASS'});
 try{
  const c=await browser.newContext({offline:true,viewport:{width:1370,height:890},permissions:['clipboard-read','clipboard-write']});
  c.on('weberror',error=>errors.push(String(error.error())));
  c.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url())});
  const p=await c.newPage();p.setDefaultTimeout(9000);
  const url=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../studio-template-p0-dev.html'))).href;
  await p.goto(url);await p.waitForFunction(()=>WESVisualAssets.available());
  const scope=await p.evaluate(()=>WESGetMediaSample());
  await p.goto(url+'#workspace='+scope);
  await p.waitForFunction(()=>WESScope.id&&WESVisualAssets.available());
  await p.evaluate(()=>{select(9);WESSelectPreviewAsset(WESPreviewAssets()[0].id);$('assetAnchor').click()});
  await p.waitForFunction(()=>WESPreviewAssets()[0].anchor?.line===9&&!dirty);
  const source=await p.evaluate(()=>snapshot());
  await p.locator('#wesDeliveryOpen').click();
  assert(await p.locator('#wesDeliverCopy').isVisible());
  assert(await p.locator('#wesDeliverPost').isVisible());
  assert(await p.locator('#wesDeliverPhone').isVisible());
  assert(await p.locator('#wesDeliverImages').isHidden());
  assert(await p.locator('#wesDeliverMarkers').isHidden());
  assert(await p.locator('#wesDeliverCompat').isHidden());
  await p.locator('#wesDeliveryFallback > summary').click();
  assert(await p.locator('#wesDeliverImages').isVisible());
  assert(await p.locator('#wesDeliverCompat').isVisible());
  const names=await p.locator('#wesDeliveryChecklist strong').allTextContents();
  assert.deepEqual(names,['01 · 02-Bridge.png','02 · 03-Lanterns.png','03 · 01-Canal.png']);
  assert.match(await p.locator('#wesDeliveryChecklist small').first().textContent(),/图集 1 · 第 1 张/);
  const images=await download(p,'#wesDeliverImages');
  const manifest=JSON.parse(images.get('manifest.json'));
  assert.deepEqual(manifest.images.map(x=>x.number),['01','02','03']);
  for(const entry of manifest.images)assert(images.has(entry.path)&&entry.path.includes('/'+entry.number+'-'));
  assert.deepEqual(manifest.images[0].locations,[{side:'gallery',paragraph:6,gallery:1,card:1}]);
  assert.deepEqual(manifest.images[2].locations,[{side:'after',paragraph:10}]);
  await p.locator('#wesDeliveryOpen').click();assert(await p.locator('#wesDeliverImages').isHidden());
  await p.locator('#wesDeliveryFallback > summary').click();
  await p.locator('#wesDeliverMarkers').click();
  assert(await p.locator('#qaImageMarkers').isChecked());
  await p.locator('#imageDeliveryOrder > summary').click();
  await p.locator('#imageDeliveryOrder strong').first().waitFor();
  assert.deepEqual(await p.locator('#imageDeliveryOrder strong').allTextContents(),names);
  await p.locator('#qaCopy').click();
  await p.waitForFunction(async()=> (await navigator.clipboard.readText()).includes('待替换图片 03：01-Canal.png'));
  assert.deepEqual(await p.evaluate(()=>snapshot()),source);
  await p.locator('#wesDeliveryOpen').click();
  const post=await download(p,'#wesDeliverPost');
  assert.match(post.get('body.html').toString(),/alt="01-Canal.png"/);
  assert.deepEqual(JSON.parse(post.get('assets.json')).assets.map(x=>String(x.deliveryOrder).padStart(2,'0')+' · '+x.name),names);
  pass('Folded fallback, gallery-first numbering, preview and both ZIP manifests agree without changing the source');

  const duplicate=await p.evaluate(()=>{
   const s=snapshot(),assets=WESPreviewAssets();
   s.galleries[0].cards.push({...s.galleries[0].cards[0],id:'reused-test-card',assetId:assets[0].id});
   return WESDeliveryPlan.forArticle(s,assets).rows.at(-1);
  });
  assert.equal(duplicate.number,'03');
  assert.deepEqual(duplicate.locations,[{side:'gallery',paragraph:6,gallery:1,card:3},{side:'after',paragraph:10}]);
  pass('A reused image has one file number and all of its positions');

  const png=(await fs.readFile(path.join(__dirname,'../sample-media/01-Canal.png'))).toString('base64');
  const rich='<h1>导入图片测试</h1><p>测试正文</p>'+
   '<img src="data:image/png;base64,'+png+'" alt="canal">'+
   '<img src="https://audit.invalid/file.png" alt="外部图">'+
   '<img src="data:image/webp;base64,AAAA" alt="暂不支持的图"><p>结尾</p>';
  async function openImport(){
   if(await p.locator('#gptDialog').evaluate(n=>n.open))await p.locator('#gptCancel').click();
   await p.locator('#gptImport').click();
  }
  await openImport();
  await clipboard(p,'测试正文\n结尾',rich);
  await p.locator('#gptReadClipboard').click();
  await p.locator('#wordImageOffer').waitFor();
  await p.locator('#wordImageAccept').click();
  const note=p.locator('#gptImageReview');
  await p.waitForFunction(()=>$('gptMediaResults').textContent.includes('已提取 1'));
  assert.match(await note.textContent(),/外链或本地路径未读取/);
  assert.match(await note.textContent(),/内嵌图片格式不受支持/);
  assert(!/尚未确认提取/.test(await note.textContent()));
  await p.locator('#gptReview').check();
  await p.locator('#gptApply').click();
  await p.waitForFunction(()=>!$('gptDialog').open&&WESVisualAssets.available());
  assert.deepEqual(await p.evaluate(()=>WESPreviewAssets().map(a=>a.name)),['canal.png']);
  pass('Import review explains external and unsupported images before saving the supported one');

  await openImport();
  await clipboard(p,'测试正文\n结尾',rich);
  await p.locator('#gptReadClipboard').click();
  await p.locator('#wordImageSkip').click();
  assert.match(await note.textContent(),/尚未确认提取/);

  await openImport();
  const largeImage=await p.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=800;canvas.height=640;
   const ctx=canvas.getContext('2d'),image=ctx.createImageData(800,640);
   let seed=31;
   for(let i=0;i<image.data.length;i+=4){
    for(let j=0;j<3;j++){seed=Math.imul(seed,1664525)+1013904223;image.data[i+j]=seed>>>24;}
    image.data[i+3]=255;
   }
   ctx.putImageData(image,0,0);
   return canvas.toDataURL('image/png');
  });
  const largeHtml='<p>大图前的正文</p><img alt="本地图" src="'+largeImage+'"><p>大图后的正文</p>';
  assert(largeHtml.length>1500000);
  const draftId=await p.evaluate(()=>active().id);
  await clipboard(p,'大图前的正文\n大图后的正文',largeHtml);
  await p.locator('#gptReadClipboard').click();
  await p.waitForFunction(()=>$('gptBody').value.includes('大图后的正文'));
  assert.match(await note.textContent(),/HTML 超过解析上限，当前只导入文字/);
  assert.equal(await p.evaluate(()=>active().id),draftId);
  await openImport();
  assert(await note.isHidden());
  await p.locator('#gptFile').setInputFiles({name:'large.html',mimeType:'text/html',buffer:Buffer.from(largeHtml)});
  await p.locator('#gptErrorDialog').waitFor();
  assert.match(await p.locator('#gptSourceError').textContent(),/HTML 超过解析上限，正文和图片未导入/);
  assert.equal(await p.evaluate(()=>active().id),draftId);
  pass('Clipboard fallback and file rejection report oversized HTML before changing a draft');

  await p.locator('#gptErrorClose').click();
  await openImport();
  await p.locator('#gptRaw').fill('现有文字');
  await p.selectOption('#gptSourceMode','plain');
  await p.evaluate(html=>{
   const field=$('gptRaw'),data=new DataTransfer();
   field.setSelectionRange(field.value.length,field.value.length);
   data.setData('text/plain','\\n追加文字');data.setData('text/html',html);
   field.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
  },rich);
  assert.match(await note.textContent(),/粘贴只插入文字，图片未带入/);
  await openImport();
  await p.evaluate(async base64=>{
   const bytes=Uint8Array.from(atob(base64),char=>char.charCodeAt(0));
   await navigator.clipboard.write([new ClipboardItem({'image/png':new Blob([bytes],{type:'image/png'})})]);
  },png);
  await p.locator('#gptReadClipboard').click();
  await p.waitForFunction(()=>$('gptClipboardStatus').textContent.includes('只有图片'));
  assert.match(await p.locator('#gptClipboardStatus').textContent(),/图片工作台导入/);
  pass('Partial text paste and an image-only clipboard identify the missing image and the image import route');

  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  console.log(JSON.stringify({chromium:browser.version(),results},null,2));
 }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
