/* T0.3 — local reusable editable components. Masters read-only; user content stripped on capture. */
(()=>{
 const C=WESComponents,masters=C.builtins(),host=$('leftTemplates');
 const tr=(zh,en,fr)=>({zh,en,fr}[WESLocale.language]||en);
 const panel=document.createElement('details');panel.id='componentLibrary';panel.className='custom-library';panel.dataset.wesLiteral='';panel.open=false;
 const summary=document.createElement('summary');summary.id='componentsTitle';panel.append(summary);
 const content=document.createElement('div');content.className='stack wes-component-content';panel.append(content);
 function el(tag,id,owner=content){const a=document.createElement(tag);if(id)a.id=id;owner.append(a);return a}
 const note=el('p','componentHint'),search=el('input','componentSearch'),filter=el('select','componentFilter'),select=el('select','componentSelect'),detail=el('p','componentDetail');detail.style.whiteSpace='pre-wrap';
 const mini=el('div','componentMiniPreview');mini.className='wes-library-preview';content.insertBefore(mini,detail);
 const row=el('div','componentActions');row.className='row';
 const insert=el('button','componentInsert',row),save=el('button','componentCapture',row);insert.classList.add('primary');
 const management=el('details','componentManagement'),manageLabel=el('summary','componentManagementLabel',management);
 const manageActions=el('div','componentManageActions',management);manageActions.className='row';
 const edit=el('button','componentEdit',manageActions),duplicate=el('button','componentDuplicate',manageActions),rename=el('button','componentRename',manageActions),remove=el('button','componentDelete',manageActions);
 const tools=el('div','componentTransfer',management);tools.className='row';
 const imp=el('button','componentImport',tools),exp=el('button','componentExport',tools),expAll=el('button','componentExportLibrary',tools);
 const file=el('input','componentFile');file.type='file';file.accept='.json,application/json';file.hidden=true;
 const message=el('p','componentStatus');message.setAttribute('role','status');message.className='hint';
 host.insertBefore(panel,$('recipeCatalog'));
 let raw=WESScope.storage.getItem(C.KEY),custom=[],failed=false;const msg=s=>message.textContent=s;
 try{custom=raw===null?[]:C.library(JSON.parse(raw)).components;if(custom.some(x=>masters.some(m=>m.id===x.id)))throw Error('Built-in master ID collision')}catch(e){failed=true;custom=[];msg(e.message)}
 const all=()=>[...masters,...custom],get=()=>all().find(x=>x.id===select.value),own=c=>custom.some(x=>x.id===c?.id);
 const nextId=()=>('CUSTOM-CMP-'+uid()).replace(/[^A-Za-z0-9_-]/g,'').slice(0,100);
 function commit(next,id){if(failed)throw Error('Unreadable component library; export backup before changes');if(next.some(x=>masters.some(b=>b.id===x.id)))throw Error('Built-in master cannot be overwritten');raw=C.write(WESScope.storage,{schema:C.LIB,components:next},raw);custom=C.library(JSON.parse(raw)).components;search.value='';filter.value='all';list();if(id)select.value=id;inspect()}
 function inspect(){const c=get();try{WESLibraryPreview.show(mini,c?{body:c.blocks.map(b=>b.text).join('\n'),template:'standard',roles:Object.fromEntries(c.blocks.map((b,i)=>[i,b.role])),marks:{},style:{global:{},blocks:Object.fromEntries(c.blocks.flatMap((b,i)=>b.style?[[i,b.style]]:[])),leading:0}}:null)}catch{mini.replaceChildren()};const isOwn=own(c);insert.disabled=!c;for(const b of [edit,rename,remove])b.disabled=!isOwn||failed;duplicate.disabled=!c||failed;exp.disabled=!c;
 detail.textContent=c?tr(`${c.blocks.length} 个文字区块 · ${c.mediaSlots.length} 个素材槽位`,`${c.blocks.length} text blocks · ${c.mediaSlots.length} media slots`,`${c.blocks.length} blocs texte · ${c.mediaSlots.length} emplacements média`):'';}
 function list(){const old=select.value,q=search.value.toLowerCase(),f=filter.value;select.replaceChildren();for(const c of all().filter(x=>(x.name+' '+x.id+' '+x.category).toLowerCase().includes(q)&&(f==='all'||f==='custom'&&own(x)||f===x.category))){const o=new Option(c.name+(own(c)?tr(' · 自定义',' · Custom',' · Personnel'):tr(' · 内置',' · Built-in',' · Intégré')),c.id);select.append(o)}if([...select.options].some(o=>o.value===old))select.value=old;inspect()}
 function labels(){summary.textContent=tr('组件库','Component library','Bibliothèque de composants');manageLabel.textContent=tr('管理组件','Manage components','Gérer les composants');note.textContent=tr('插入到当前段落之后。素材槽位需手动放图。','Inserts after the current paragraph. Fill media slots manually.','Insertion après le paragraphe actuel. Ajoutez les médias manuellement.');search.placeholder=tr('搜索组件','Search components','Rechercher un composant');search.setAttribute('aria-label',search.placeholder);
  const chosen=filter.value||'all';filter.replaceChildren(new Option(tr('所有类别','All categories','Toutes les catégories'),'all'),new Option(tr('自定义','Custom','Personnalisés'),'custom'),...['Heading','Quote','Highlight','Media','Data','Profile','Awards','CTA','Brand','Comparison'].map(x=>new Option(x,x)));filter.value=chosen;
  for(const [b,z,e,f] of [[insert,'插入组件','Insert component','Insérer'],[save,'保存选中段落为组件','Save selected style','Enregistrer le style'],[edit,'编辑组件文字','Edit component text','Modifier le texte'],[duplicate,'复制组件','Duplicate','Dupliquer'],[rename,'重命名','Rename','Renommer'],[remove,'删除','Delete','Supprimer'],[imp,'导入 JSON','Import JSON','Importer JSON'],[exp,'导出组件','Export component','Exporter'],[expAll,'导出自定义库','Export custom library','Exporter la bibliothèque']]){b.textContent=tr(z,e,f);b.type='button'}list()}
 function download(name,value){const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
 const safe=()=>!imageHistoryBusy&&!window.WESMulti?.active()&&!$('preview').classList.contains('direct-mode')&&$('visualPaint').getAttribute('aria-pressed')!=='true'&&pendingGuard();
 insert.onclick=()=>{try{const c=get();if(!c||!safe())return;const before=snapshot(),ids=c.blocks.map(()=>uid()),result=C.insert(before,c,selected,ids);
  $('body').value=result.body;roles=result.roles;marks=result.marks;inlineMarks=result.inlineMarks||{};stableIds=result.blockIds;stableAnchors=result.assetAnchors;styleConfig=result.style||null;selected=result.selected;
  update();checkpoint();window.WESAnchorSync?.();msg(tr('组件已插入，正文可编辑。请手动添加相关图片。','Component inserted; edit its text and insert media manually.','Composant inséré. Modifier le texte et ajouter les médias manuellement.'));
 }catch(e){msg(e.message)}};
 save.onclick=()=>{try{if(!safe())return;const name=prompt(tr('组件名称（默认不保存原文）','Component name (source text will NOT be saved)','Nom du composant (texte non conservé)'),tr('自定义组件','Custom component','Composant personnalisé'));if(name===null)return;const c=C.capture(snapshot(),name,nextId());commit([...custom,c],c.id);msg(tr('仅保存样式与段落角色，不含原文与素材。','Saved structure only, without article text or assets.','Structure enregistrée, sans texte ni ressources.'))}catch(e){msg(e.message)}};
 duplicate.onclick=()=>{try{const c=get();if(!c)return;const id=nextId();const copy=C.validate({...c,id,name:c.name+' Copy',status:'Draft'});commit([...custom,copy],id)}catch(e){msg(e.message)}};
 rename.onclick=()=>{try{const c=get();if(!own(c))return;const name=prompt(tr('组件名称','Component name','Nom du composant'),c.name);if(name===null)return;commit(custom.map(x=>x.id===c.id?C.validate({...x,name}):x),c.id)}catch(e){msg(e.message)}};
 edit.onclick=()=>{try{const c=get();if(!own(c))return;const text=prompt(tr('逐段编辑文字（换行分隔）','Edit block text (one line per block)','Texte de chaque bloc (une ligne par bloc)'),c.blocks.map(b=>b.text).join('\n'));if(text===null)return;const lines=text.replaceAll('\r','').split('\n');if(lines.length!==c.blocks.length)throw Error('Keep the same number of blocks / 保持段落数量');commit(custom.map(x=>x.id===c.id?C.validate({...x,blocks:x.blocks.map((b,i)=>({...b,text:lines[i]}))}):x),c.id)}catch(e){msg(e.message)}};
 remove.onclick=()=>{try{const c=get();if(!own(c)||!confirm(tr('永久删除此自定义组件？','Permanently delete this custom component?','Supprimer définitivement ce composant ?')))return;commit(custom.filter(x=>x.id!==c.id));msg('Deleted')}catch(e){msg(e.message)}};
 imp.onclick=()=>file.click();file.onchange=async()=>{try{const f=file.files[0];if(!f)return;if(f.size>650000)throw Error('Component file exceeds size limit');const x=JSON.parse(await f.text()),incoming=x.schema===C.LIB?C.library(x).components:[C.validate(x)];if(new Set(incoming.map(x=>x.id)).size!==incoming.length||incoming.some(x=>all().some(y=>y.id===x.id)))throw Error('Duplicate component ID');commit([...custom,...incoming],incoming[0]?.id);msg(tr('已导入自定义组件','Custom components imported','Composants importés'))}catch(e){msg(e.message)}finally{file.value=''}};
 exp.onclick=()=>{const c=get();if(c)download(c.id+'.component.json',c)};
 expAll.onclick=()=>download('wes-custom-components.json',C.library({schema:C.LIB,components:custom}));
 window.WESComponentLibrary=Object.freeze({selected:()=>get()?structuredClone(get()):null,add:c=>commit([...custom,C.validate(c)],c.id)});
 search.oninput=list;filter.onchange=list;select.onchange=inspect;$('uiLanguage').addEventListener('change',labels);labels();
})();
