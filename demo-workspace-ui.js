/* presentation and manual image handoff; no content/storage schema changes. */
(()=>{
 const tr=(zh,en,fr)=>({zh,en,fr}[WESLocale.language]||zh);
 const el=id=>document.getElementById(id),make=(tag,cls)=>{const x=document.createElement(tag);if(cls)x.className=cls;return x};
 const literal=x=>{x.dataset.wesLiteral='';return x};
 const localized=(x,fn)=>{literal(x);labels.push(()=>{const t=fn();if(x.textContent!==t)x.textContent=t});return x};const labels=[];
 const svg=(d,size=18)=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');for(const [k,v] of Object.entries({width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))s.setAttribute(k,v);const p=document.createElementNS(s.namespaceURI,'path');p.setAttribute('d',d);s.append(p);return s};
 const imageIcon='M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M16 8h.01';
 // Version next to the product name, details on hover/focus, not in version history.
 const title=document.querySelector('.brandrow h1'),badge=document.querySelector('.brandrow .version');title.after(badge);badge.tabIndex=0;badge.classList.add('release-badge');badge.dataset.wesLiteral='';
 function versionLabels(){const version=document.title.split(' · ').at(-1);const s=tr(`试用版本 ${version}`,`Trial build ${version}`,`Version d’essai ${version}`);badge.title=s;badge.setAttribute('aria-label',s);title.title=s;}
 const list=el('versionList'),panel=el('leftVersions');
 const heading=panel.querySelector('.version-label');
 heading.id='wesVersionHistoryHeading';
 panel.classList.add('history-refined');
 const empty=localized(make('p','history-empty'),()=>tr('还没有历史版本。创建一个版本，保留当前文章快照。','No versions yet. Create a snapshot of the current article.','Aucune version. Créez un instantané de l’article.'));
 // The draft controller still owns the version IDs and the selected version.
 // Native select popups can outgrow their CSS width, so present the choices inside the panel.
 const choicesList=literal(make('div','wes-version-choices'));
 choicesList.id='wesVersionChoices';
 choicesList.setAttribute('role','radiogroup');
 choicesList.setAttribute('aria-labelledby',heading.id);
 list.before(empty,choicesList);
 list.hidden=true;
 let versionChoiceSignature='';
 function syncVersionSelection(){
  for(const radio of choicesList.querySelectorAll('input'))radio.checked=radio.value===list.value;
 }
 function historyState(){
  const versions=active()?.versions||[];
  const no=versions.length===0;
  panel.classList.toggle('history-is-empty',no);
  empty.hidden=!no;choicesList.hidden=no;el('restoreVersion').hidden=no;
  const signature=JSON.stringify([WESLocale.language,versions.map(({id,label,created})=>[id,label,created])]);
  if(signature===versionChoiceSignature){syncVersionSelection();return;}
  versionChoiceSignature=signature;
  const focused=choicesList.contains(document.activeElement)?document.activeElement.value:null;
  const scrollTop=choicesList.scrollTop;
  const rows=versions.map(version=>{
   const row=make('label','wes-version-choice'),radio=make('input'),name=make('span','wes-version-name'),time=make('time');
   radio.type='radio';radio.name='wes-version-choice';radio.value=version.id;radio.checked=version.id===list.value;
   name.textContent=version.label;time.dateTime=version.created;
   time.textContent=new Date(version.created).toLocaleString(document.documentElement.lang);
   row.append(radio,name,time);
   return row;
  });
  choicesList.replaceChildren(...rows);
  if(focused)rows.find(row=>row.firstElementChild.value===focused)?.firstElementChild.focus({preventScroll:true});
  choicesList.scrollTop=scrollTop;
 }
 choicesList.addEventListener('change',event=>{
  list.value=event.target.value;
  list.dispatchEvent(new Event('change'));
 });
 list.addEventListener('change',syncVersionSelection);
 el('uiLanguage').addEventListener('change',historyState);
 new MutationObserver(historyState).observe(list,{childList:true});
 historyState();
 // Image picker: a gallery, accessible file names, explicit footer and close.
 const picker=el('visualInsertDialog'),ph=picker.querySelector('h2'),choices=picker.querySelector('.visual-image-choices'),oldClose=picker.querySelector('button'),head=make('div','media-dialog-head'),foot=make('div','media-dialog-foot'),hint=localized(make('p','media-dialog-hint'),()=>tr('选择图片，插入或移动至当前选中段落之后。','Choose an image to insert or move it after the selected paragraph.','Insérez ou déplacez une image après le paragraphe sélectionné.'));
 const x=literal(make('button','media-close wes-image-dialog-close'));x.id='visualInsertClose';x.type='button';x.append(svg('M6 6l12 12M18 6L6 18'));x.onclick=()=>picker.close();head.append(ph,x);picker.prepend(head,hint);foot.append(oldClose);picker.append(foot);ph.id='visualInsertTitle';picker.setAttribute('aria-labelledby',ph.id);oldClose.classList.add('media-cancel');picker.addEventListener('close',()=>{if(!el('visualAssets').classList.contains('hidden'))return;el('visualInsert').focus({preventScroll:true})});
 function decoratePicker(){const buttons=[...choices.querySelectorAll('button')].filter(b=>b.querySelector('img'));choices.classList.toggle('media-empty',!buttons.length);hint.hidden=!buttons.length;for(const b of buttons){const name=b.querySelector('span')?.textContent||'',a=WESPreviewAssets().find(x=>x.id===b.dataset.assetId),placed=!!a&&WESVisual.anchorValid(a.anchor,$('body').value);b.classList.add('media-tile');const state=placed?tr('已插入 · 点击移动','Placed · click to move','Insérée · déplacer'):tr('未插入','Not placed','Non insérée');const meta=a?`${a.w} × ${a.h} px · ${a.mime.split('/')[1].toUpperCase()}`:'';b.title=[name,meta,state].filter(Boolean).join(' · ');b.setAttribute('aria-label',b.title);let details=b.querySelector('.picker-details');if(!details){details=literal(make('small','picker-details'));b.append(details)}const detailText=[meta,state].filter(Boolean).join(' · ');if(details.textContent!==detailText)details.textContent=detailText;b.classList.toggle('is-placed',placed);}
 const go=el('visualOpenAssets');if(go&&!go.querySelector('svg')){go.prepend(svg(imageIcon));go.classList.add('media-empty-action');const p=choices.querySelector('p');if(p&&!choices.querySelector('.media-empty-icon')){const i=make('div','media-empty-icon');i.append(svg(imageIcon,34));choices.prepend(i);}}
 }
 // openInsert builds synchronously, so decoration runs before the next paint.
 el('visualInsert').addEventListener('click',decoratePicker);new MutationObserver(decoratePicker).observe(choices,{childList:true});
 // Reorganise existing asset workspace, retaining the same IDs and event handlers.
 const grid=document.querySelector('#visualAssets .asset-grid'),[library,meta,tools]=[...grid.children];grid.classList.add('media-workspace-grid');library.classList.add('media-library');meta.classList.add('media-inspector');const h=library.querySelector('h3'),mh=meta.querySelector('h3');localized(h,()=>tr('当前草稿素材','Draft images','Images du brouillon'));localized(mh,()=>tr('图片与插图位置','Image & placement','Image et emplacement'));
 const native=el('assetList'),gallery=literal(make('div','media-gallery'));gallery.id='mediaGallery';gallery.setAttribute('role','group');native.before(gallery);const listDisclosure=make('details','media-disclosure');const ls=localized(make('summary'),()=>tr('列表视图与恢复素材','List view & recover assets','Vue liste et récupération'));native.before(listDisclosure);listDisclosure.append(ls,native,el('assetRecover'));
 const selected=make('div','media-selected');selected.id='mediaSelected';const selectedName=literal(make('strong'));selectedName.id='mediaSelectedName';selected.append(selectedName,el('assetThumb'),el('assetDetails'));mh.after(selected);
 const row=el('assetUp').parentElement;row.classList.add('media-action-row');selected.append(row);const placement=el('assetPlacementCard');selected.after(placement);
 function disclosure(parent,titleFn,nodes){const d=make('details','media-disclosure');d.append(localized(make('summary'),titleFn));for(const n of nodes)if(n)d.append(n);parent.append(d);return d;}
 // Source and permission metadata remain available, but not required for routine placement.
 const field=id=>[meta.querySelector(`label[for="${id}"]`),el(id)];disclosure(meta,()=>tr('来源、授权与备注','Source, rights & notes','Source, droits et notes'),['assetSource','assetRights','assetNote'].flatMap(field));
 const backupHead=[...meta.querySelectorAll('h3')].find(a=>a!==mh),backupRow=el('assetManifest').parentElement;backupHead?.remove();meta.querySelector('.divider')?.remove();disclosure(meta,()=>tr('素材备份与交付','Backup & export','Sauvegarde et export'),[backupRow]);
 const stitchLabel=el('assetInclude').closest('label');const toolsTitle=tools.querySelector('h3');toolsTitle?.remove();const toolDisclosure=disclosure(meta,()=>tr('高级图片工具 · 尺寸 / 裁切 / 长图','Advanced image tools · Resize / Crop / Stitch','Outils avancés · Taille / Recadrage / Assemblage'),[stitchLabel,tools]);toolDisclosure.classList.add('media-tools-disclosure');
 // Gallery mirrors existing native selection, not a second data model.
 let signature='';window.WESMediaGalleryRefresh=()=>{const assets=WESPreviewAssets(),key=assets.map(a=>`${a.id}:${a.name}:${a.w}:${a.h}`).join('|')+'|'+native.value+'|'+native.disabled+'|'+WESLocale.language;const a=assets.find(a=>a.id===native.value);selectedName.textContent=a?.name||tr('未选择图片','No image selected','Aucune image sélectionnée');if(key===signature)return;signature=key;const focus=gallery.contains(document.activeElement)?document.activeElement.dataset.assetId:null;gallery.replaceChildren();gallery.setAttribute('aria-label',tr('当前草稿图片','Draft images','Images du brouillon'));if(!assets.length){const e=make('div','gallery-empty');e.append(svg(imageIcon,30),document.createTextNode(tr('导入图片后，在这里选择并定位。','Import images, then select and place them here.','Importez puis sélectionnez les images ici.')));gallery.append(e);}for(const a of assets){const b=make('button','media-tile');b.type='button';b.dataset.assetId=a.id;b.title=`${a.name} · ${a.w}×${a.h}`;b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(a.id===native.value));b.disabled=native.disabled;const im=make('img');im.src=a.data;im.alt='';const cap=make('span');cap.textContent=a.name;b.append(im,cap);b.onclick=()=>{if(native.disabled)return;native.value=a.id;native.dispatchEvent(new Event('change',{bubbles:true}));};gallery.append(b);if(focus===a.id)b.focus({preventScroll:true});}};
 // Refresh after the asset transaction and language changes. Observe only the native list.
 new MutationObserver(()=>window.WESMediaGalleryRefresh()).observe(native,{childList:true,attributes:true,attributeFilter:['disabled']});
 // Render both handoff lists from the same numbering and file order as the ZIP.
 const handoff=el('qaImageHandoff'),order=literal(make('details','media-disclosure handoff-order'));order.id='imageDeliveryOrder';
 const os=localized(make('summary'),()=>tr('图片交付清单','Image delivery checklist','Liste des images à livrer'));
 const ol=make('div','handoff-rows');order.append(os,ol);handoff.append(order);
 window.WESRenderImageDeliveryList=(host,plan)=>{
  host.replaceChildren();
  for(const {asset,number,locations} of plan.rows){
   const row=make('div','handoff-image-row'),image=make('img');image.src=asset.data;image.alt='';image.loading='lazy';
   const label=make('div'),name=make('strong'),where=make('small');
   name.textContent=number+' · '+asset.name;
   where.textContent=WESDeliveryPlan.locationText(locations,WESLocale.language);
   label.append(name,where);
   const download=make('button');download.type='button';download.textContent=tr('下载原图','Download original','Télécharger l’original');
   download.setAttribute('aria-label',download.textContent+' · '+number+' · '+asset.name);
   download.onclick=()=>{const link=make('a');link.href=asset.data;link.download=asset.name;link.click()};
   row.append(image,label,download);host.append(row);
  }
 };
 const oldRefresh=window.WESImageHandoffRefresh;
 window.WESImageHandoffRefresh=()=>{
  oldRefresh();
  const plan=WESDeliveryPlan.forArticle(snapshot(),WESPreviewAssets());
  order.hidden=!plan.rows.length;
  if(order.open)WESRenderImageDeliveryList(ol,plan);
 };
 order.addEventListener('toggle',()=>{if(order.open)window.WESImageHandoffRefresh()});
 function refresh(){for(const f of labels)f();versionLabels();if(window.WESIcons&&!x.querySelector('[data-wes-icon]'))x.replaceChildren(WESIcons.create('close',18));x.setAttribute('aria-label',tr('关闭','Close','Fermer'));x.title=x.getAttribute('aria-label');window.WESMediaGalleryRefresh();window.WESImageHandoffRefresh();}
 el('uiLanguage').addEventListener('change',refresh);refresh();
})();
