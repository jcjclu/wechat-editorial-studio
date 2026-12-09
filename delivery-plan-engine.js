/* Shared ordered delivery plan. No mutation, image encoding or uploads. */
const WESDeliveryPlan=(()=>{
 const V=typeof module!=='undefined'&&module.exports?require('./visual-engine.js'):WESVisual;
 function build(body,assets=[],refs=[]){
  const byId=new Map();for(const a of assets){if(!a?.id||byId.has(a.id))throw Error('Invalid or duplicate image ID');byId.set(a.id,a);}
  const sequence=V.sequence(body,assets),placed=sequence.filter(x=>x.kind==='image').map(x=>byId.get(x.id));
  const ids=new Set(placed.map(a=>a.id)),unplaced=assets.filter(a=>!ids.has(a.id)),missing=[...new Set((refs||[]).map(r=>r.assetId).filter(id=>!byId.has(id)))];
  return {sequence,placed,unplaced,missing:missing.length,missingIds:missing,all:[...placed,...unplaced]};
 }
 const postDocuments=Object.freeze(['draft.json','title.txt','digest.txt','body.txt','body.html','qa.json','README.txt','assets.json']);
 const imageExtensions=Object.freeze({'image/png':'png','image/jpeg':'jpg','image/webp':'webp'});
 function postImages(plan){
  return plan.all.map((asset,index)=>{
   const extension=imageExtensions[asset.mime];
   if(!extension||!Object.hasOwn(imageExtensions,asset.mime))throw Error('Unsupported image format');
   return {
    asset,
    path:`assets/${String(index+1).padStart(2,'0')}.${extension}`,
    placement:index<plan.placed.length?'placed':'unplaced',
    order:index+1
   };
  });
 }
 function postFilePaths(images){
  return images.length?[...postDocuments,'assets.txt']:postDocuments;
 }
 function postImageText(images,language){
  const [heading,placed,unplaced]={
   zh:['ZIP 路径 | 定位状态 | 原文件名','已定位','待定位'],
   en:['ZIP path | Placement | Original filename','Placed','Unplaced'],
   fr:['Chemin ZIP | Placement | Nom d’origine','Placée','Non placée']
  }[language]||['ZIP path | Placement | Original filename','Placed','Unplaced'];
  return [heading,...images.map(file=>{
   const name=String(file.asset.name||'').replace(/[\r\n\t|]/g,' ');
   return `${file.path} | ${file.placement==='placed'?placed:unplaced} | ${name}`;
  })].join('\r\n')+'\r\n';
 }
 return Object.freeze({build,postDocuments,postImages,postFilePaths,postImageText});
})();if(typeof module!=='undefined'&&module.exports)module.exports=WESDeliveryPlan;else window.WESDeliveryPlan=WESDeliveryPlan;
