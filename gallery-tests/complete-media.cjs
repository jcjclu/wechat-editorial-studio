'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
async function main(){
 const b=await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
 const results=[],errors=[];
 try{
  const c=await b.newContext({offline:true,viewport:{width:1366,height:850}});
  c.on('weberror',e=>errors.push(String(e.error())));
  const p=await c.newPage();p.setDefaultTimeout(22000);
  await p.goto(pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'..','studio-template-p0-dev.html'))).href);
  await p.waitForFunction(()=>window.WESVisualAssets?.available());
  const title='河岸书屋的周末',digest='一场关于旧书的小型摄影展。';
  const lines=['周末，书屋把临街的橱窗留给了街坊们的照片。','一封夹在旧书里的信','故事从一本旧地图册开始。','一位读者在里面找到了一封没有寄出的信。','他拍下了信封上那枚蓝色的邮票。','从一张照片到一面墙','更多读者陆续带来了他们的故事。','我们把照片和旧书放在了一起。','下次来书屋时，也欢迎带上你的故事。'];
  const actions=id=>p.locator('#'+id).evaluate(n=>n.click());
  for(const id of ['GEN-T01','GEN-T02','GEN-T05']){
   await actions('navTemplates');await p.selectOption('#recipeSelect',id,{force:true});
   p.once('dialog',d=>d.accept());await actions('recipeCreate');
   await p.waitForFunction(()=>active()?.mediaPlan?.length>0&&WESVisualAssets.available()&&!dirty);
   const count=await p.evaluate(({title,digest,lines})=>{
    const r=WESRecipeLibrary.selected();
    const values=Object.fromEntries(r.fields.map((f,i)=>[f.id,[title,digest,...lines][i]]));
    const {state}=WESRecipes.compile(r,values,{includeOptional:true});
    restore(state);checkpoint();persist();
    return active().mediaPlan.filter(x=>x.required).length;
   },{title,digest,lines});
   assert.equal(count,{'GEN-T01':0,'GEN-T02':2,'GEN-T05':4}[id]);
   await actions('lock');
   const original=await p.evaluate(()=>snapshot().locked);
   assert.equal(original.title,title);assert.equal(original.digest,digest);assert(!original.body.includes('【'));
   const slots=await p.evaluate(()=>active().mediaPlan.filter(x=>x.required));
   for(const [i,slot] of slots.entries()){
    await p.evaluate(s=>{selected=s.blockId===null?0:snapshot().blockIds.indexOf(s.blockId);update()},slot);
    await p.locator('#assetFiles').setInputFiles(path.join(__dirname,'4x3-'+['A','B','C','A'][i]+'.png'));
    await p.waitForFunction(n=>WESPreviewAssets().length===n&&WESAssetBackupState()==='ready',i+1);
    await actions(slot.blockId===null?'assetAnchorBefore':'assetAnchor');
    await p.waitForFunction(n=>WESPreviewAssets().filter(a=>a.anchor).length===n,i+1);
   }
   await actions('wesDeliveryOpen');
   const list=p.locator('#deliveryMediaReview');await list.locator('summary').click();
   assert.equal(await list.getAttribute('data-warn'),'false',await list.innerText());
   assert.equal(await list.locator('[data-status=candidate]').count(),count);
   assert.equal(await list.locator('[data-status=empty]').count(),id==='GEN-T02'?0:1);
   await actions('wesDeliveryClose');
   const article=await p.evaluate(async()=>{const el=document.createElement('template');el.innerHTML=(await WESGalleryArticle()).html;return el.content.textContent});
   for(const line of original.body.split('\n'))assert(article.includes(line));
   assert.deepEqual(await p.evaluate(()=>snapshot().locked),original);
   results.push({name:id+' synthetic filled draft, '+count+' required placements, optional gaps do not warn, source integrity and WeChat HTML preparation',status:'PASS'});
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({chromium:b.version(),results},null,2));
 }finally{await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
