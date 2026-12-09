/* Existing commands retain their handlers. Only their visual and semantic grouping changes. */
(()=>{
 const el=id=>document.getElementById(id);
 const tr=(zh,en,fr)=>({zh,en,fr}[WESLocale.language]||zh);
 const make=(tag,cls)=>{const node=document.createElement(tag);node.className=cls;node.dataset.wesLiteral='';return node};
 const group=document.createElement('div');
 group.className='wes-verify-actions';group.setAttribute('role','group');
 const protect=el('lock');
 protect.before(group);
 group.append(protect,el('navQA'),el('wesDeliveryOpen'),el('copy'),el('moreMenu'));
 const utilities=make('div','wes-header-utilities');
 const backup=el('workspaceTools');
 backup.before(utilities);utilities.append(backup,el('wesSettingsButton'));
 const saveSlot=document.createElement('div');saveSlot.className='wes-save-status-slot';
 el('historyMenu').after(saveSlot);saveSlot.append(el('storageState'));
 el('rail').prepend(el('toggleLeft'));

 const editorbar=document.querySelector('.editorbar');
 const editViews=make('div','wes-editor-views'),previewTools=make('div','wes-preview-tools');
 const modes=make('div','wes-editor-modes');
 editViews.setAttribute('role','group');previewTools.setAttribute('role','group');
 const meta=el('articleMeta'),metaTrigger=meta.querySelector(':scope > summary');
 const width=el('width'),widthLabel=editorbar.querySelector('label[for=width]');
 const widthControl=make('div','wes-preview-width');
 widthControl.append(widthLabel,width);
 modes.append(el('visualtab'),el('sourcetab'));
 editViews.append(modes,el('visualInsert'));
 previewTools.append(el('jointPreview'),el('openMobilePreview'),widthControl);
 editorbar.prepend(meta);editorbar.append(editViews,previewTools);
 meta.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||event.isComposing||!meta.open)return;
  event.preventDefault();event.stopPropagation();meta.open=false;metaTrigger.focus();
 });
 document.addEventListener('pointerdown',event=>{if(meta.open&&!meta.contains(event.target))meta.open=false});

 const draftPicker=el('draftPickerTrigger').parentElement;
 const draftSelection=document.createElement('div');draftSelection.className='wes-draft-selection';
 draftPicker.before(draftSelection);
 const draftActions=document.createElement('details');
 draftActions.className='wes-draft-actions';draftActions.id='wesDraftActions';
 const draftActionTrigger=make('summary','wes-draft-actions-trigger');
 draftActionTrigger.append(WESIcons.create('more',20));
 const draftCommands=el('deleteDraft').closest('.row');
 draftCommands.id='wesDraftCommands';
 draftActionTrigger.setAttribute('aria-controls',draftCommands.id);
 draftCommands.append(el('leftDrafts').querySelector(':scope > .hint'));
 draftActions.append(draftActionTrigger,draftCommands);
 draftSelection.append(draftPicker,draftActions);
 draftActions.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||!draftActions.open)return;
  event.preventDefault();event.stopPropagation();draftActions.open=false;draftActionTrigger.focus();
 });
 document.addEventListener('pointerdown',event=>{
  if(draftActions.open&&!draftActions.contains(event.target))draftActions.open=false;
 });
 draftCommands.addEventListener('click',event=>{
  if(!event.target.closest('button:not(:disabled)'))return;
  draftActions.open=false;
  if(!document.querySelector('dialog[open]'))draftActionTrigger.focus({preventScroll:true});
 });
 el('batchDraftDialog').addEventListener('close',()=>{
  if(draftActionTrigger.getClientRects().length)draftActionTrigger.focus({preventScroll:true});
 });

 const toolLabels=[
  ['visualtab','layout',['排版','Layout','Mise en page']],
  ['sourcetab','text',['全文','Full text','Texte intégral']],
  ['visualInsert','image',['插入图片','Insert image','Insérer une image']],
  ['jointPreview','compare',['图文预览','Preview with images','Aperçu avec images'],true],
  ['openMobilePreview','phone',['手机预览','Phone preview','Aperçu mobile'],true],
  ['openCanvasStudio','image',['视觉工作台','Visual Studio','Studio visuel'],true],
 ];
 function toolLabel(node,icon,words,compact=false){
  const name=tr(...words);
  let label=node.querySelector(':scope > .wes-tool-label');
  if(!label){
   label=make('span','wes-tool-label');
   node.replaceChildren(WESIcons.create(icon,16),label);
  }
  label.textContent=name;node.title=name;node.setAttribute('aria-label',name);
  node.dataset.wesLiteral='';node.dataset.wesTooltip=name;
  node.classList.add('wes-tool-control');
  if(compact)node.classList.add('wes-tool-compact');
 }
 function glyph(node,icon,words){
  const name=tr(...words);
  if(!node.querySelector(':scope > svg'))node.replaceChildren(WESIcons.create(icon,16));
  node.title=name;node.setAttribute('aria-label',name);
  node.dataset.wesLiteral='';
 }

 const profile=el('qaProfileControl');
 el('qaIntro').after(profile);

 const assets=el('visualAssets');
 const assetTitle=assets.querySelector('h2'),assetHelp=assets.querySelector(':scope > .hint');
 assetTitle.dataset.wesLiteral=assetHelp.dataset.wesLiteral='';
 const files=el('assetFiles'),fileLabel=assets.querySelector('label[for=assetFiles]'),limits=files.nextElementSibling;
 const assetActions=make('div','wes-asset-actions');
 const importButton=make('button','primary wes-icon-action');
 importButton.id='assetPickFiles';importButton.type='button';
 const importName=make('span','wes-asset-action-label');
 importButton.append(WESIcons.create('import',16),importName);
 importButton.addEventListener('click',()=>{if(!files.disabled)files.click()});
 const syncPicker=()=>{importButton.disabled=files.disabled};
 new MutationObserver(syncPicker).observe(files,{attributes:true,attributeFilter:['disabled']});
 fileLabel.before(assetActions);
 assetActions.append(importButton,el('newVisualFromAssets'));
 files.hidden=fileLabel.hidden=true;
 limits.classList.add('wes-asset-limits');
 const assetMetadata=document.createElement('div');
 assetMetadata.className='wes-asset-metadata';
 el('mediaGallery').after(assetMetadata);
 assetMetadata.append(el('assetScope'),el('assetCount'),el('assetPersist'));
 const selected=el('mediaSelectedName'),selectionHead=make('div','wes-asset-selection-head');
 selected.before(selectionHead);selectionHead.append(selected,el('editAssetInStudio'));
 syncPicker();

 const library=el('leftTemplates');
 const resources=document.createElement('div');
 resources.className='wes-resource-tools';
 const kits=el('designKitLibrary');
 kits.before(resources);
 resources.append(kits,el('componentLibrary'));
 const custom=el('customTemplateList').closest('.custom-library');
 const customDisclosure=make('details','wes-custom-style-library');
 customDisclosure.id='wesCustomStyleLibrary';
 const customLabel=make('summary','wes-custom-style-heading');
 const originalCustomHeading=custom.querySelector(':scope > h3');
 custom.before(customDisclosure);customDisclosure.append(customLabel,custom);
 if(originalCustomHeading)originalCustomHeading.hidden=true;

 const visualTools=document.querySelector('#visualAdvanced .visual-actions');
 const direct=el('directMode');
 visualTools.append(direct);
 direct.setAttribute('aria-describedby','directHint');

 function localize(){
  group.setAttribute('aria-label',tr('核对和交付','Verify and deliver','Vérifier et livrer'));
  editViews.setAttribute('aria-label',tr('编辑视图与插入','Editing views and insert','Vues d’édition et insertion'));
  previewTools.setAttribute('aria-label',tr('预览','Preview','Aperçu'));
  for(const [id,icon,words,compact] of toolLabels)toolLabel(el(id),icon,words,compact);
  toolLabel(metaTrigger,'list',['文章信息','Article details','Détails de l’article']);
  metaTrigger.title=tr('编辑标题与摘要','Edit title and summary','Modifier le titre et le résumé');
  const widthName=WESLocale.text('预览宽度');
  widthLabel.textContent=widthName;width.setAttribute('aria-label',widthName);
  width.title=widthName;
  const draftActionsName=tr('草稿操作','Draft actions','Actions du brouillon');
  draftActionTrigger.title=draftActionsName;draftActionTrigger.setAttribute('aria-label',draftActionsName);
  for(const [key,words] of [
   ['color',[['文字色板','Text color palette','Palette de texte'],['应用文字色','Apply text color','Appliquer la couleur du texte'],['清除文字色','Clear text color','Effacer la couleur du texte']]],
   ['background',[['背景色板','Highlight palette','Palette de surlignage'],['应用背景色','Apply highlight','Appliquer le surlignage'],['清除背景色','Clear highlight','Effacer le surlignage']]],
  ]){
   glyph(el('inline-'+key+'-palette-toggle'),'palette',words[0]);
   glyph(el('inline-'+key),'checkmark',words[1]);
   glyph(el('inline-'+key+'-reset'),'reset',words[2]);
  }
  const moreText=document.querySelector('#inlineToolbar .inline-more > summary');
  toolLabel(moreText,'chevronRight',['更多文字操作','More text actions','Autres actions de texte']);
  toolLabel(el('componentManagementLabel'),'chevronRight',['管理组件','Manage components','Gérer les composants']);
  assetTitle.textContent=tr('图片素材库','Image library','Médiathèque');
  assetHelp.textContent=tr('管理当前草稿的素材、插图位置和原文件。','Manage this draft’s images, their placement, and original files.','Gérez les images du brouillon, leur placement et les fichiers d’origine.');
  importName.textContent=tr('导入图片','Import images','Importer des images');
  customLabel.textContent=tr('自定义样式模板','Custom style templates','Modèles de style personnels');
  library.setAttribute('aria-label',tr('模板和设计资源','Templates and design resources','Modèles et ressources de design'));
 }
 el('uiLanguage').addEventListener('change',localize);
 localize();
})();
