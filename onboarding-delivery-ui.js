/* T0.3.1 — optional first-run tour and discoverable delivery. Reuses all existing actions. */
(()=>{
 'use strict';
 const el=id=>document.getElementById(id),tr=(zh,en,fr)=>({zh,en,fr}[WESLocale.language]||en);
 function make(tag,id,owner){const n=document.createElement(tag);if(id)n.id=id;n.dataset.wesLiteral='';if(owner)owner.append(n);return n}
 const button=(id,owner)=>{const b=make('button',id,owner);b.type='button';return b};
 const delivery=make('dialog','wesDeliveryCenter',document.body);delivery.className='wes-delivery-center';delivery.setAttribute('aria-labelledby','wesDeliveryTitle');
 const hd=make('div','',delivery);hd.className='wes-guide-head';const dt=make('h2','wesDeliveryTitle',hd),dc=button('wesDeliveryClose',hd);
 const intro=make('p','wesDeliveryIntro',delivery),stat=make('p','wesDeliveryAssets',delivery);stat.className='wes-delivery-count';stat.setAttribute('role','status');
 const list=make('div','',delivery);list.className='wes-delivery-cards';
 function action(id,icon){const b=button(id,list);b.className='wes-delivery-card';b.append(WESIcons.create(icon,22));const col=make('span','',b),name=make('strong','',col),desc=make('small','',col);return {b,name,desc}}
 const text=action('wesDeliverCopy','copy'),images=action('wesDeliverImages','image'),post=action('wesDeliverPost','package');
 text.b.classList.add('wes-delivery-primary');
 const exports=make('div','wesDeliveryDownloads',list);exports.className='wes-delivery-downloads';exports.append(images.b,post.b);
 const preview=make('details','wesPostContents',delivery);preview.className='wes-post-contents';
 const previewTitle=make('summary','',preview);
 const previewNote=make('p','',preview);previewNote.className='hint';
 const previewFiles=make('ul','wesPostFiles',preview);
 const qa=button('wesDeliverQA',delivery);qa.className='wes-delivery-qa';const manual=make('p','wesDeliveryNote',delivery);manual.className='hint';
 const launch=button('wesDeliveryOpen');launch.className='wes-icon-action wes-delivery-entry';launch.append(WESIcons.create('package',17),make('span'));launch.setAttribute('aria-haspopup','dialog');launch.setAttribute('aria-controls',delivery.id);el('copy').before(launch);
 function refresh(){
  dt.textContent=tr('交付与导出','Delivery & export','Livraison et export');dc.textContent=tr('关闭','Close','Fermer');launch.lastChild.textContent=tr('交付','Delivery','Livraison');launch.title=dt.textContent;
  intro.textContent=tr('选择需要的交付方式。正文与本地图片分别处理。','Choose an output. Formatted text and local images are delivered separately.','Choisissez un format. Le texte et les images locales sont livrés séparément.');
  text.name.textContent=tr('复制排版正文','Copy formatted body','Copier le texte mis en forme');text.desc.textContent=tr('复制富文本，不含标题、摘要和本地图片。','Rich text only; excludes title, summary and local images.','Texte enrichi ; sans titre, résumé ni images locales.');
  images.name.textContent=tr('下载图片 ZIP','Download image ZIP','Télécharger les images ZIP');images.desc.textContent=tr('按文章顺序保存图片与位置清单。','Images in article order, with a placement manifest.','Images dans l’ordre du texte, avec manifeste.');
  post.name.textContent=tr('导出完整 Post ZIP','Export full Post ZIP','Exporter le dossier Post ZIP');post.desc.textContent=tr('正文、标题、摘要、图片及交付记录。','Body, title, summary, assets and handoff records.','Texte, titre, résumé, images et dossier de livraison.');
  qa.textContent=tr('查看发布前检查（推荐）','Review publication checks (recommended)','Vérifications avant publication (recommandées)');
  manual.textContent=tr('微信公众号：粘贴正文后，在微信后台手动上传图片并核对位置。下载 ZIP 并不代表已发布。','For WeChat: paste the body, manually upload images and verify placement. Downloading a ZIP does not publish anything.','Pour WeChat : collez le texte, importez les images et vérifiez leur placement. Le ZIP ne publie rien.');
  previewTitle.textContent=tr('查看 Post ZIP 文件清单','Preview Post ZIP contents','Aperçu du contenu du Post ZIP');
  previewFiles.replaceChildren();
  previewNote.textContent=tr('素材库尚未就绪，暂时无法预览。','Preview unavailable while the asset library is loading.','Aperçu indisponible pendant le chargement des images.');
  try{
   const plan=WESDeliveryPlan.build(el('body').value,WESPreviewAssets(),stableAnchors||[]);
   const ready=WESVisualAssets.available();
   stat.dataset.state=!ready?'info':plan.missing?'danger':plan.unplaced.length?'warning':'info';
   stat.textContent=ready?tr(`已定位 ${plan.placed.length} · 待定位 ${plan.unplaced.length} · 缺失 ${plan.missing}`,`${plan.placed.length} placed · ${plan.unplaced.length} unplaced · ${plan.missing} missing`,`${plan.placed.length} placées · ${plan.unplaced.length} non placées · ${plan.missing} manquantes`):tr('素材库尚未就绪','Asset library not ready','Médiathèque indisponible');
   images.b.disabled=!ready||!plan.all.length||!!plan.missing||el('imageDownloadAll').disabled;
   if(!ready||!preview.open)return;
   if(plan.missing){
    previewNote.textContent=tr('请先恢复缺失的关联图片，再导出 Post ZIP。','Restore missing linked images before exporting the Post ZIP.','Restaurez les images liées manquantes avant d’exporter le Post ZIP.');
    return;
   }
   const imageFiles=WESDeliveryPlan.postImages(plan);
   previewNote.textContent=tr('预览当前稿件的文件。已定位图片按正文顺序排列，待定位图片列在末尾。','Files for the current draft. Placed images follow article order, with unplaced images last.','Fichiers du brouillon actuel. Les images placées suivent l’ordre du texte, puis viennent les images non placées.');
   for(const path of WESDeliveryPlan.postFilePaths(imageFiles))make('li','',previewFiles).textContent=path;
   for(const {asset,path,placement} of imageFiles){
    const status=placement==='placed'?tr('已定位','Placed','Placée'):tr('待定位','Unplaced','Non placée');
    make('li','',previewFiles).textContent=`${path} · ${asset.name||''} · ${status}`;
   }
  }catch{
   stat.dataset.state='warning';stat.textContent=tr('暂时无法读取素材清单','Asset list unavailable','Liste des images indisponible');
   previewNote.textContent=stat.textContent;
   images.b.disabled=true;
  }
 }
 launch.onclick=()=>{if(document.querySelector('dialog[open]'))return;window.WESQARefresh?.();refresh();delivery.showModal();dc.focus()};
 preview.addEventListener('toggle',()=>{if(preview.open&&delivery.open)refresh()});
 dc.onclick=()=>delivery.close();delivery.addEventListener('close',()=>{if(!document.querySelector('dialog[open]'))launch.focus({preventScroll:true})});
 function run(id){delivery.close();el(id).click()}
 text.b.onclick=()=>run('copy');images.b.onclick=()=>run('imageDownloadAll');post.b.onclick=()=>run('exportPost');qa.onclick=()=>run('navQA');
 // Optional product tour. Highlight current real control, no automatic document operations.
 const KEY='wes.onboarding.tour.v1',tour=make('dialog','wesProductTour',document.body);tour.className='wes-product-tour';tour.setAttribute('aria-labelledby','wesTourTitle');
 const spotlight=make('div','wesTourSpotlight',tour);spotlight.setAttribute('aria-hidden','true');
 const card=make('div','wesTourCard',tour),tourHead=make('div','',card);tourHead.className='wes-tour-head';
 const step=make('div','wesTourStep',tourHead),closeTour=button('wesTourClose',tourHead);
 closeTour.append(WESIcons.create('close',18));closeTour.setAttribute('aria-haspopup','dialog');
 const title=make('h2','wesTourTitle',card),body=make('p','wesTourDescription',card);
 const completionHint=make('p','wesTourCompletionHint',card);completionHint.className='hint';
 const controls=make('div','',card);controls.className='wes-tour-controls';const prev=button('wesTourBack',controls),next=button('wesTourNext',controls);next.className='primary';
 const tryBtn=button('wesTourTry',card);tryBtn.className='wes-tour-try';
 const exit=make('dialog','wesTourExitConfirm',document.body);exit.className='wes-tour-confirm';
 exit.setAttribute('aria-labelledby','wesTourExitTitle');exit.setAttribute('aria-describedby','wesTourExitHint');
 closeTour.setAttribute('aria-controls',exit.id);
 const exitTitle=make('h2','wesTourExitTitle',exit),exitHint=make('p','wesTourExitHint',exit);
 const exitActions=make('div','',exit);exitActions.className='wes-tour-confirm-actions';
 const stay=button('wesTourStay',exitActions),leave=button('wesTourLeave',exitActions);
 stay.className='primary';
 const replayHint=()=>tr('想再学一遍，点击顶部的圆圈问号。','To replay the tour, click the circled question mark at the top.','Pour revoir la visite, cliquez sur le point d’interrogation entouré en haut.');
 const steps=[
  ['gptImport',['导入文章','Import an article','Importer un article'],['从 Word、Markdown 或文本导入；也可以在帮助中试用示例。','Import Word, Markdown or text, or try a sample from Help.','Importez Word, Markdown ou du texte, ou essayez un exemple dans Aide.'],true],
  ['navTemplates',['模板和组件','Templates & components','Modèles et composants'],['从模板新建独立草稿，或仅应用样式；组件用于复用标题、引用和排版区块。','Create a separate draft from a template or apply styles only. Reuse headings, quotes and layout blocks with components.','Créez un brouillon depuis un modèle ou appliquez uniquement les styles. Réutilisez titres, citations et blocs.'],true],
  ['navAssets',['图片工作台','Image workspace','Espace images'],['导入、调整并定位图片。完整工作区保留专业编辑工具。','Import, adjust and position images. Full workspace retains advanced editing tools.','Importez, ajustez et placez les images. L’espace complet conserve les outils avancés.'],true],
  ['lock',['保护原文','Protect source text','Protéger le texte'],['锁定标题、摘要及正文顺序。仍可修改排版和图片；点击同一按钮解锁。','Lock title, summary and body order. Formatting and images remain editable; use the same button to unlock.','Verrouillez le titre, le résumé et l’ordre du texte. Les styles et images restent modifiables.'],false],
  ['saveDraft',['保存与版本','Save & versions','Enregistrer et versions'],['保存当前草稿；顶部版本菜单可创建和恢复版本。建议定期备份工作区。','Save the draft. The Versions menu creates and restores versions; back up the workspace regularly.','Enregistrez le brouillon. Le menu Versions crée et restaure les versions ; sauvegardez régulièrement.'],false],
  ['wesDeliveryOpen',['交付文章','Deliver your article','Livrer votre article'],['正文复制、图片 ZIP 和完整 Post ZIP 都在这里。微信图片需手动上传。','Copy formatted text, download image ZIPs or export a full Post ZIP. Upload images manually in WeChat.','Copiez le texte, téléchargez les images ou exportez le Post ZIP. Importez les images manuellement dans WeChat.'],true]
 ];
 let i=0,returnFocus=null,confirmFocus=null,exitTool=null;
 const welcome=make('div','wesTourWelcome');welcome.className='wes-tour-welcome';document.querySelector('.workspace-header').after(welcome);const wt=make('span','',welcome),sample=button('wesTourSample',welcome),start=button('wesTourStart',welcome),later=button('wesTourLater',welcome);
 function record(){try{WESScope.storage.setItem(KEY,'seen')}catch{}welcome.hidden=true}
 function first(){try{return WESScope.storage.getItem(KEY)!=='seen'}catch{return false}}
 welcome.hidden=!first();
 const replay=button('wesTourReplay',el('quickHelpPanel'));const settingsHelp=el('wesHelpDemo')?.parentNode;const replay2=settingsHelp?button('wesTourSettingsReplay',settingsHelp):null;
 const helpHint=settingsHelp?make('p','wesTourSettingsHint',settingsHelp):null;if(helpHint)helpHint.className='hint';
 const helpTrigger=el('quickHelpTrigger');helpTrigger.setAttribute('aria-haspopup','dialog');helpTrigger.setAttribute('aria-controls',tour.id);
 function label(){wt.textContent=tr('导入一篇文章开始编辑，或先试用示例。','Import an article to start, or try a sample.','Importez un article ou essayez un exemple.');sample.textContent=tr('试用示例','Try sample','Essayer un exemple');start.textContent=tr('操作引导','Take a tour','Visite guidée');later.textContent=tr('跳过','Skip','Ignorer');replay.textContent=tr('重新学习操作引导','Replay product tour','Revoir la visite');if(replay2)replay2.textContent=replay.textContent;if(helpHint)helpHint.textContent=replayHint();
  closeTour.title=tr('退出引导','Exit tour','Quitter la visite');closeTour.setAttribute('aria-label',closeTour.title);
  helpTrigger.title=tr('打开操作引导','Open product tour','Ouvrir la visite guidée');helpTrigger.setAttribute('aria-label',helpTrigger.title);
  stay.textContent=tr('继续学习','Continue tour','Continuer la visite');labelExit();
  refresh();if(tour.open)render()}
 function place(){
  if(!tour.open)return;const t=el(steps[i][0]),r=t?.getBoundingClientRect();const visible=r&&r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;
  spotlight.hidden=!visible;
  if(visible){let x=Math.max(2,r.left-5),y=Math.max(2,r.top-5),right=Math.min(innerWidth-2,r.right+5),bottom=Math.min(innerHeight-2,r.bottom+5);Object.assign(spotlight.style,{left:x+'px',top:y+'px',width:(right-x)+'px',height:(bottom-y)+'px'});}
  const w=card.offsetWidth,h=card.offsetHeight,clamp=(v,max)=>Math.max(8,Math.min(v,Math.max(8,max-8)));
  let x=visible?clamp(r.left,innerWidth-w):clamp((innerWidth-w)/2,innerWidth-w),y=visible&&r.bottom+h+16<=innerHeight?r.bottom+12:visible&&r.top-h-16>=0?r.top-h-12:clamp((innerHeight-h)/2,innerHeight-h);
  // If target is a rail item, prefer right-side card at desktop.
  if(visible&&r.width<65&&r.right+w+20<innerWidth&&r.top>110){x=r.right+12;y=clamp(r.top,innerHeight-h)}
  Object.assign(card.style,{left:x+'px',top:clamp(y,innerHeight-h)+'px'});
 }
 function render(){
  const [id,n,d,action]=steps[i],last=i===steps.length-1;
  step.textContent=`${i+1} / ${steps.length}`;title.textContent=tr(...n);body.textContent=tr(...d);
  prev.textContent=tr('上一步','Back','Précédent');prev.disabled=i===0;
  next.textContent=last?tr('完成','Done','Terminé'):tr('下一步','Next','Suivant');
  tryBtn.textContent=tr('打开此功能','Open this tool','Ouvrir cet outil');tryBtn.hidden=!action||!el(id)?.getClientRects().length;
  completionHint.hidden=!last;completionHint.textContent=replayHint();place();
 }
 function begin(){if(document.querySelector('dialog[open]'))return;returnFocus=document.activeElement;i=0;record();el('quickHelpPanel').hidden=true;tour.showModal();render();next.focus()}
 function finish(){record();tour.close()}
 function labelExit(){
  exitTitle.textContent=exitTool?tr('退出引导并打开此功能？','Exit the tour and open this tool?','Quitter la visite et ouvrir cet outil ?'):tr('退出操作引导？','Exit the tour?','Quitter la visite ?');
  exitHint.textContent=replayHint();
  leave.textContent=exitTool?tr('退出并打开','Exit and open','Quitter et ouvrir'):closeTour.title;
 }
 function askExit(tool=null){if(!tour.open||exit.open)return;exitTool=tool;confirmFocus=document.activeElement;labelExit();exit.showModal();stay.focus();}
 function keepLearning(){
  const focus=confirmFocus||closeTour;exitTool=null;confirmFocus=null;
  exit.close();focus.focus({preventScroll:true});
 }
 sample.onclick=()=>{record();el('quickHelpDemo').click()};start.onclick=begin;later.onclick=record;replay.onclick=begin;helpTrigger.onclick=begin;if(replay2)replay2.onclick=()=>{el('wesSettings').close();begin()};
 prev.onclick=()=>{if(i>0){i--;render();next.focus()}};next.onclick=()=>{if(i===steps.length-1)finish();else{i++;render();next.focus()}};
 closeTour.onclick=()=>askExit();stay.onclick=keepLearning;
 exit.addEventListener('cancel',event=>{event.preventDefault();keepLearning();});
 leave.onclick=()=>{
  const tool=exitTool?el(exitTool):null;exitTool=null;confirmFocus=null;
  if(tool)returnFocus=tool;
  exit.close();finish();tool?.click();
 };
 tryBtn.onclick=()=>{const [id,,,action]=steps[i];if(action)askExit(id);};
 tour.addEventListener('cancel',e=>{e.preventDefault();askExit()});tour.addEventListener('close',()=>{if(!document.querySelector('dialog[open]'))(returnFocus?.isConnected&&!returnFocus.closest('[hidden]')?returnFocus:helpTrigger).focus({preventScroll:true})});
 window.addEventListener('resize',place);document.addEventListener('scroll',place,true);el('uiLanguage').addEventListener('change',label);label();
})();
