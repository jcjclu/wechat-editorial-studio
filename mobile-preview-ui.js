/* Read-only phone preview using the current article renderer and placement order. */
(()=>{
 const el=id=>document.getElementById(id);
 const make=(tag,id,cls)=>{
  const node=document.createElement(tag);node.dataset.wesLiteral='';
  if(id)node.id=id;if(cls)node.className=cls;return node;
 };
 const labels=[];
 const localized=(node,words)=>{
  labels.push(()=>node.textContent=words[{zh:0,en:1,fr:2}[WESLocale.language]??0]);
  return node;
 };
 const button=(id,words,action)=>{
  const node=localized(make('button',id),words);node.type='button';node.onclick=action;return node;
 };
 function field(id,tag,words){
  const label=make('label'),control=make(tag,id);
  label.htmlFor=id;label.append(localized(make('span'),words),control);
  return {label,control};
 }
 function addOption(select,value,words){
  const option=localized(make('option'),words);option.value=value;select.append(option);
  return option;
 }
 const devices={
  'iphone-390':{type:'iphone',width:390,height:844},'iphone-375':{type:'iphone',width:375,height:812},
  'iphone-14-pro-max':{type:'iphone',name:'iPhone 14 Pro Max',width:430,height:932},
  'android-412':{type:'android',width:412,height:892},'android-360':{type:'android',width:360,height:800},
  'pixel-5':{type:'android',name:'Pixel 5',width:393,height:851},
 };
 const fonts={
  article:{label:['跟随文章','Article font','Police de l’article'],family:''},
  sans:{label:['无衬线','Sans serif','Sans empattement'],family:'system-ui, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'},
  serif:{label:['衬线 / 宋体','Serif','Avec empattement'],family:'Georgia, "Songti SC", SimSun, "Noto Serif CJK SC", serif'},
 };
 const scales=['85','90','95','100','105','110','115','120','125','130','140','150'];
 const storageKey='wes.ui.mobile-preview.v1',hexdigit=/^#[\da-f]{6}$/i;
 const prefs={device:'iphone-390',scheme:'light',scale:'100',font:'article',paper:{}};
 try {
  const saved=JSON.parse(WESScope.storage.getItem(storageKey));
  if(Object.hasOwn(devices,saved?.device))prefs.device=saved.device;
  if(['light','dark'].includes(saved?.scheme))prefs.scheme=saved.scheme;
  if(scales.includes(saved?.scale))prefs.scale=saved.scale;
  if(Object.hasOwn(fonts,saved?.font))prefs.font=saved.font;
  for(const name of ['light','dark'])if(hexdigit.test(saved?.paper?.[name]||''))prefs.paper[name]=saved.paper[name];
 } catch {}
 function persist(){try{WESScope.storage.setItem(storageKey,JSON.stringify(prefs))}catch{}}

 const dialog=make('dialog','mobilePreviewDialog','mobile-preview');
 dialog.setAttribute('aria-labelledby','mobilePreviewTitle');
 const header=make('header',null,'mobile-preview-header');
 const heading=localized(make('h2','mobilePreviewTitle'),['手机阅读预览','Phone reader preview','Aperçu de lecture mobile']);
 const close=button('mobilePreviewClose',['返回编辑','Back to editing','Revenir à l’édition'],()=>dialog.close());
 header.append(heading,close);dialog.append(header);
 const settings=make('div',null,'mobile-preview-settings');
 const device=field('mobilePreviewDevice','select',['手机框架','Phone frame','Cadre du téléphone']);
 for(const [id,entry] of Object.entries(devices)){
  const name=entry.name||(entry.type==='iphone'?'iPhone':'Android'),option=make('option');
  option.value=id;option.textContent=`${name} · ${entry.width} px`;device.control.append(option);
 }
 const scheme=field('mobilePreviewScheme','select',['手机模式','Phone appearance','Apparence du téléphone']);
 addOption(scheme.control,'light',['浅色','Light','Clair']);
 addOption(scheme.control,'dark',['深色','Dark','Sombre']);
 const font=field('mobilePreviewFont','select',['阅读字体','Reading font','Police de lecture']);
 for(const [id,entry] of Object.entries(fonts))addOption(font.control,id,entry.label);
 const scale=field('mobilePreviewScale','select',['阅读字号','Reading text size','Taille du texte']);
 for(const value of scales){
  const option=make('option');option.value=value;option.textContent=value+' %';scale.control.append(option);
 }
 const resetTypography=button('mobilePreviewResetTypography',['重置','Reset','Réinit.'],()=>{
  prefs.font='article';prefs.scale='100';persist();syncDisplay();
 });
 labels.push(()=>resetTypography.setAttribute('aria-label',[
  '恢复默认阅读字体和字号','Reset reading font and size','Réinitialiser la police et la taille de lecture',
 ][{zh:0,en:1,fr:2}[WESLocale.language]??0]));
 const sizeGroup=make('div',null,'mobile-preview-paper');sizeGroup.append(scale.label,resetTypography);
 const paper=field('mobilePreviewBackground','input',['阅读背景','Reading background','Fond de lecture']);
 paper.control.type='color';
 const reset=button('mobilePreviewResetBackground',['默认','Default','Par défaut'],()=>{
  delete prefs.paper[prefs.scheme];persist();refreshContent();
 });
 const paperGroup=make('div',null,'mobile-preview-paper');paperGroup.append(paper.label,reset);
 const content=field('mobilePreviewContent','select',['预览内容','Preview content','Contenu de l’aperçu']);
 const articleOption=addOption(content.control,'article',['当前文章','Current article','Article actuel']);
 settings.append(device.label,scheme.label,content.label,font.label,sizeGroup,paperGroup);
 dialog.append(settings);
 const viewport=make('div',null,'mobile-preview-stage');
 const frame=make('div','mobilePreviewFrame','mobile-preview-frame');
 const top=make('div',null,'mobile-preview-frame-top'),bottom=make('div',null,'mobile-preview-frame-bottom');
 top.setAttribute('aria-hidden','true');bottom.setAttribute('aria-hidden','true');
 const reader=make('div','mobilePreviewReader','mobile-preview-reader');
 reader.tabIndex=0;reader.setAttribute('role','region');reader.setAttribute('aria-labelledby','mobilePreviewTitle');
 const article=make('article','mobilePreviewArticle'),title=make('h2','mobilePreviewArticleTitle'),body=make('div','mobilePreviewArticleBody');
 article.append(title,body);
 const assetImage=make('img','mobilePreviewAsset'),assetView=make('figure',null,'mobile-preview-asset');
 assetView.append(assetImage);
 reader.append(article,assetView);frame.append(top,reader,bottom);viewport.append(frame);dialog.append(viewport);
 const note=localized(make('p',null,'mobile-preview-note'),[
  '本地近似预览。手机模式、字号和背景仅在此处生效。请在微信手机端核对发布效果。',
  'Local approximation. Phone appearance, text size and background apply here. Verify the final result on a phone in WeChat.',
  'Simulation locale. L’apparence, la taille et le fond s’appliquent ici. Vérifiez le résultat sur un téléphone dans WeChat.',
 ]);
 dialog.append(note);document.body.append(dialog);
 const open=button('openMobilePreview',['手机预览','Phone preview','Aperçu mobile'],()=>{
  if(dialog.open)return;
  refreshAssets();syncDisplay();refreshContent();reader.scrollTop=0;dialog.showModal();close.focus();
 });
 open.setAttribute('aria-haspopup','dialog');open.setAttribute('aria-controls',dialog.id);
 el('jointPreview').after(open);
 dialog.addEventListener('close',()=>open.focus({preventScroll:true}));
 dialog.addEventListener('keydown',event=>{
  if((event.ctrlKey||event.metaKey)&&['z','y','s','o'].includes(event.key.toLowerCase()))event.stopPropagation();
 });

 const byId=()=>new Map(WESPreviewAssets().map(asset=>[asset.id,asset]));
 function refreshAssets(){
  const before=content.control.value||'article',options=[articleOption];
  for(const asset of WESPreviewAssets()){
   const option=make('option');option.value=asset.id;option.textContent=asset.name;options.push(option);
  }
  content.control.replaceChildren(...options);
  content.control.value=options.some(option=>option.value===before)?before:'article';
 }
 function color(raw){
  if(hexdigit.test(raw||''))return raw.toLowerCase();
  const match=/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(raw||'');
  return match?'#'+match.slice(1).map(value=>Number(value).toString(16).padStart(2,'0')).join(''):'';
 }
 function readable(foreground,background){
  if(WESVisual.contrast(foreground,background)>=4.5)return foreground;
  const end=WESVisual.contrast('#ffffff',background)>WESVisual.contrast('#000000',background)?255:0;
  const channels=foreground.slice(1).match(/../g).map(value=>parseInt(value,16));
  for(let weight=1;weight<=8;weight++){
   const tint='#'+channels.map(value=>Math.round(value+(end-value)*weight/8).toString(16).padStart(2,'0')).join('');
   if(WESVisual.contrast(tint,background)>=4.5)return tint;
  }
  return end?'#ffffff':'#000000';
 }
 function addImages(fragment,rendered,assets){
  const raw=el('body').value;
  const blocks=[...(rendered.advanced?fragment.querySelectorAll('[data-wes-line]'):fragment.children)];
  const nodes=new Map(WESVisual.slots(raw).map((line,index)=>[line,blocks[index]])),tails=new Map();
  for(const entry of WESVisual.sequence(raw,[...assets.values()])){
   if(entry.kind!=='image')continue;
   const asset=assets.get(entry.id),anchor=asset.anchor,block=nodes.get(anchor.line);
   if(!block)continue;
   const image=make('img');image.dataset.mobilePlacedImage=asset.id;
   image.src=asset.data;image.alt=asset.name;image.width=asset.w;image.height=asset.h;
   if(anchor.side==='before')block.before(image);
   else{(tails.get(block)||block).after(image);tails.set(block,image)}
  }
 }
 function refreshContent(){
  const assets=byId(),asset=assets.get(content.control.value);
  const rendered=current;
  const authoredPaper=color(styleConfig?.global?.paper)||'#ffffff';
  const background=prefs.paper[prefs.scheme]||(prefs.scheme==='dark'?'#171717':authoredPaper);
  reader.style.setProperty('--reader-paper',background);
  reader.style.setProperty('--reader-ink',readable('#222222',background));
  paper.control.value=background;reset.disabled=!prefs.paper[prefs.scheme];
  assetView.hidden=!asset;article.hidden=!!asset;
  if(asset){
   assetImage.src=asset.data;assetImage.alt=asset.name;assetImage.width=asset.w;assetImage.height=asset.h;
   return;
  }
  assetImage.removeAttribute('src');
  const fragment=document.createElement('template');fragment.innerHTML=rendered.html;
  title.textContent=el('title').value;title.hidden=!title.textContent;
  for(const link of fragment.content.querySelectorAll('a[href]')){link.removeAttribute('href');link.style.textDecoration='underline'}
  for(const node of fragment.content.querySelectorAll('[style]')){
   const size=node.style.fontSize;
   if(/^\d+(?:\.\d+)?px$/.test(size))node.style.fontSize=`calc(${size} * var(--reader-scale))`;
   if(background===authoredPaper)continue;
   if(color(node.style.backgroundColor)===authoredPaper){
    node.style.removeProperty('background-color');node.removeAttribute('bgcolor');
   }
   const foreground=color(node.style.color);
   if(foreground){
    let fill=node;
    while(fill&&!color(fill.style.backgroundColor))fill=fill.parentElement;
    if(!fill)node.style.color=readable(foreground,background);
   }
  }
  addImages(fragment.content,rendered,assets);
  const scroll=reader.scrollTop;body.replaceChildren(fragment.content);reader.scrollTop=scroll;
 }
 function syncDisplay(){
  const selected=devices[prefs.device];
  frame.dataset.device=selected.type;frame.dataset.scheme=prefs.scheme;
  frame.style.setProperty('--reader-width',selected.width+'px');
  frame.style.setProperty('--reader-height',selected.height+'px');
  reader.style.setProperty('--reader-scale',String(Number(prefs.scale)/100));
  article.dataset.readingFont=prefs.font;
  article.style.setProperty('--reader-font',fonts[prefs.font].family);
  font.control.value=prefs.font;
  resetTypography.disabled=prefs.font==='article'&&prefs.scale==='100';
  device.control.value=prefs.device;scheme.control.value=prefs.scheme;scale.control.value=prefs.scale;
 }
 for(const [control,key] of [[device.control,'device'],[scheme.control,'scheme'],[scale.control,'scale'],[font.control,'font']]){
  control.addEventListener('change',()=>{
   prefs[key]=control.value;persist();syncDisplay();
   if(key==='scheme')refreshContent();
  });
 }
 paper.control.addEventListener('input',()=>{
  prefs.paper[prefs.scheme]=paper.control.value;persist();refreshContent();
 });
 content.control.addEventListener('change',()=>{refreshContent();reader.scrollTop=0});
 const update=new MutationObserver(()=>{
  if(!dialog.open)return;
  refreshAssets();refreshContent();
 });
 for(const id of ['preview','previewTitle','assetList'])update.observe(el(id),{childList:true});
 function localize(){labels.forEach(translate=>translate())}
 el('uiLanguage').addEventListener('change',localize);
 localize();
})();
