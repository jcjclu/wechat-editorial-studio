/* Progressive disclosure: keeps existing IDs and actions. */
(()=>{
 const tr=(zh,en,fr)=>({zh,en,fr}[WESLocale.language]||zh);
 const header=document.querySelector('.workspace-header'),versions=$('leftVersions');
 const historyMenu=document.createElement('details');historyMenu.id='historyMenu';historyMenu.className='history-menu';const trigger=document.createElement('summary');trigger.dataset.wesLiteral='';trigger.innerHTML='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-7L3 8m0-5v5h5m4-2v6l4 2"/></svg><span></span><span class="history-count"></span><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" aria-hidden="true"><path d="m3 4 3 3 3-3"/></svg>';historyMenu.append(trigger,versions);header.querySelector('.locale-picker').before(historyMenu);header.classList.add('compact-history-header');
 const menu=$('moreMenu').querySelector('.menu');for(const id of ['importDraft','exportLibrary']){const b=$(id);const label=document.createElement('span');label.dataset.wesLiteral='';b.append(label);b.classList.add('menu-labeled');menu.prepend(b);}
 function labels(){trigger.querySelector('span').textContent=tr('版本','Versions','Versions');trigger.querySelector('.history-count').textContent=String($('versionList').options.length);trigger.title=tr('查看或创建历史版本','View or create versions','Consulter ou créer des versions');$('importDraft').lastElementChild.textContent=tr('导入备份 JSON','Import JSON backup','Importer une sauvegarde JSON');$('exportLibrary').lastElementChild.textContent=tr('备份草稿库','Back up drafts','Sauvegarder les brouillons');}
 // A local workspace preference, not a document setting. Full mode retains existing actions.
 const mode=document.createElement('button');mode.id='workspaceDensity';mode.type='button';mode.dataset.wesLiteral='';mode.className='density-toggle';historyMenu.before(mode);let full=false;try{full=WESScope.storage.getItem('wes.workspace.density.v1')==='full';}catch{}
 const visualTools=document.querySelector('.visual-actions'),directBar=document.querySelector('.direct-bar'),advanced=document.createElement('details'),advSummary=document.createElement('summary');advanced.id='visualAdvanced';advanced.className='visual-disclosure';advSummary.dataset.wesLiteral='';advanced.append(advSummary);visualTools.before(advanced);advanced.append(visualTools,directBar);
 const insert=$('visualInsert');if(insert){insert.classList.add('compact-insert');const ib=document.createElementNS('http://www.w3.org/2000/svg','svg');ib.setAttribute('viewBox','0 0 24 24');ib.setAttribute('width','16');ib.setAttribute('height','16');ib.setAttribute('fill','none');ib.setAttribute('stroke','currentColor');ib.setAttribute('stroke-width','1.7');ib.setAttribute('aria-hidden','true');const path=document.createElementNS(ib.namespaceURI,'path');path.setAttribute('d','M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M16 8h.01');ib.append(path);insert.prepend(ib);$('sourcetab').after(insert);}
 function densityLabels(){mode.textContent=full?tr('完整工作区','Full workspace','Espace complet'):tr('简洁工作区','Simple workspace','Espace simplifié');mode.title=full?tr('切换为简洁工作区','Switch to simple workspace','Passer à l’espace simplifié'):tr('切换为完整工作区','Switch to full workspace','Passer à l’espace complet');mode.setAttribute('aria-pressed',String(full));advSummary.textContent=tr('编辑工具','Editing tools','Outils d’édition');}
 function density(v,initial=false){full=v;$('workspace').classList.toggle('simple-workspace',!full);advanced.open=full||$('directMode').getAttribute('aria-pressed')==='true';if(!initial||!full){const closed=$('workspace').classList.contains('left-collapsed');if(full&&closed||!full&&!closed)$('toggleLeft').click();}densityLabels();if(!initial)try{WESScope.storage.setItem('wes.workspace.density.v1',full?'full':'simple');}catch{}}
 mode.onclick=()=>density(!full);density(full,true);$('uiLanguage').addEventListener('change',densityLabels);
 // Put structured preview before editable text and warnings; no fields removed.
 const preview=$('gptPreview'),previewLabel=document.querySelector('label[for=gptPreview]'),reviewPane=$('gptReviewPane');$('gptMediaPane').after(previewLabel,preview);preview.style.maxHeight='330px';
 // Supplemental help belongs in the header, not in the article canvas.
 const help=document.createElement('div');help.id='gettingStarted';help.className='header-help';help.dataset.wesLiteral='';
 const hs=document.createElement('button');hs.id='quickHelpTrigger';hs.type='button';hs.innerHTML='<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></svg>';
 const hp=document.createElement('div');hp.id='quickHelpPanel';hp.className='quick-help-panel';hp.hidden=true;const htitle=document.createElement('strong'),hbody=document.createElement('p');const demo=document.createElement('button');demo.id='quickHelpDemo';demo.type='button';demo.className='quick-help-demo';demo.dataset.wesLiteral='';hp.append(htitle,hbody,demo);help.append(hs,hp);header.querySelector('.brandrow h1').after(help);
 function reveal(show){
  hp.hidden=!show||!!document.querySelector('dialog[open]');if(hp.hidden)return;
  const r=hs.getBoundingClientRect();hp.style.left=Math.max(8,Math.min(r.left,innerWidth-hp.offsetWidth-8))+'px';hp.style.top=(r.bottom+7)+'px';
 }
 help.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')reveal(true)});help.addEventListener('pointerleave',()=>{if(!help.contains(document.activeElement))reveal(false)});hs.addEventListener('focus',()=>reveal(true));help.addEventListener('focusout',e=>{if(!help.contains(e.relatedTarget))reveal(false)});document.addEventListener('pointerdown',e=>{if(!help.contains(e.target))reveal(false)});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!hp.hidden){reveal(false);e.stopPropagation();}},true);window.addEventListener('resize',()=>{if(!hp.hidden)reveal(true)});
 demo.onclick=()=>{
  reveal(false);$('gptImport').click();if(!$('gptDialog').open)return;
  const raw=$('gptRaw');raw.value=WESSampleArticles.markdown(WESLocale.language);
  raw.dispatchEvent(new Event('input',{bubbles:true}));
 };
 function helpLabels(){demo.textContent=tr('试用模拟文章（预览）','Try a sample article (preview)','Essayer un exemple (aperçu)');const title=tr('快速上手 · 导入 → 编辑 → 检查 → 复制','Quick start · Import → Edit → Check → Copy','Démarrage · Importer → Modifier → Vérifier → Copier');hs.setAttribute('aria-label',title);htitle.textContent=title;hbody.textContent=tr('1. 内容导入：添加文案。\n2. 编辑：点击预览段落调整排版，使用插入图片选择素材，或先打开图片工作台导入。\n3. 检查：核对原文、排版和素材。\n4. 交付：复制正文，在微信按清单手动上传图片并核对手机预览。','1. Content import: add your article.\n2. Edit: select a paragraph in the preview, format it, and choose Insert image (import assets in the image workspace first).\n3. Check: review text, formatting and assets.\n4. Handoff: copy the body, upload images manually in WeChat and check the mobile preview.','1. Importez le contenu.\n2. Sélectionnez un paragraphe, appliquez les styles et insérez les images (importez-les d’abord dans l’espace médias).\n3. Vérifiez le texte, les styles et les médias.\n4. Copiez le corps, importez les images manuellement dans WeChat et vérifiez l’aperçu mobile.');}
 // Put secondary paragraph operations behind a disclosure. Basic type, color, size and bold stay in view.
 const row=$('styleBlockReset').parentNode,more=document.createElement('details'),summary=document.createElement('summary');more.className='style-disclosure paragraph-actions';summary.dataset.wesLiteral='';row.before(more);more.append(summary,row);
 function refresh(){labels();helpLabels();summary.textContent=tr('更多段落操作','More paragraph actions','Autres actions de paragraphe');}
 $('uiLanguage').addEventListener('change',refresh);new MutationObserver(labels).observe($('versionList'),{childList:true});new MutationObserver(labels).observe($('lockState'),{childList:true,characterData:true,subtree:true});
 // Keep history popover inside the viewport in every locale and at narrow widths.
 function placeHistory(){if(!historyMenu.open)return;const r=trigger.getBoundingClientRect(),width=Math.min(330,innerWidth-20),top=Math.min(r.bottom+6,Math.max(8,innerHeight-90));versions.style.left=Math.max(10,Math.min(r.right-width,innerWidth-width-10))+'px';versions.style.top=top+'px';versions.style.maxHeight=Math.max(60,innerHeight-top-10)+'px';}
 historyMenu.addEventListener('toggle',placeHistory);window.addEventListener('resize',placeHistory);$('uiLanguage').addEventListener('change',()=>requestAnimationFrame(placeHistory));
 historyMenu.addEventListener('click',e=>{if(e.target.closest('#restoreVersion,#saveVersion'))setTimeout(()=>historyMenu.open=false,0);});document.addEventListener('click',e=>{if(!historyMenu.contains(e.target))historyMenu.open=false;});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&historyMenu.open){historyMenu.open=false;trigger.focus();}});refresh();
})();

/* one contextual paragraph inspector; whole-text editing remains separate. */
(()=>{
 const tr=(zh,en,fr)=>({zh,en,fr}[WESLocale.language]||zh);
 const pane=$('rightBlock'), text=$('rightText'), toolbar=$('inlineToolbar'), textarea=$('paraText');
 const meta=$('selectedLabel');meta.after(text);pane.classList.add('unified-inspector');text.classList.add('paragraph-content');$('editSelection').hidden=true;
 // Text is immediately below its commit row. Selection tools follow the selected text.
 textarea.after(toolbar);
 const layout=document.createElement('h3');layout.id='paragraphLayoutHeading';layout.dataset.wesLiteral='';pane.querySelector('label[for="role"]').before(layout);
 const note=document.createElement('p');note.className='inspector-scope-hint';note.dataset.wesLiteral='';layout.after(note);
 const help=text.querySelector(':scope > p.hint');if(help)help.hidden=true;
 const more=toolbar.querySelector('.inline-more'),sum=more.querySelector('summary');
 // Keep More in a full-width row when expanded, without relocating its summary.
 const bottom=toolbar.querySelector('.inline-bottom');bottom.classList.add('stable-more');
 bottom.append($('inlineReset'));
 const label=(el,zh,en,fr)=>{el.dataset.wesLiteral='';el.textContent=tr(zh,en,fr);};
 function refresh(){label(pane.querySelector('.pane-title'),'段落编辑','Paragraph editor','Éditeur de paragraphe');label($('tabBlock'),'当前段落','Paragraph','Paragraphe');label($('tabGlobal'),'整篇样式','Article style','Style de l’article');label(layout,'段落排版','Paragraph layout','Mise en page du paragraphe');label(note,'只调整当前段落的默认样式；上方文字格式可选择应用范围。','Default style for this paragraph only. Text formatting above has its own scope.','Style par défaut de ce paragraphe uniquement. La mise en forme du texte ci-dessus a sa propre portée.');label($('visualtab'),'文章预览','Article preview','Aperçu de l’article');label($('sourcetab'),'全文原文','Full article text','Texte intégral');$('visualtab').title=$('visualtab').textContent;$('sourcetab').title=$('sourcetab').textContent;label($('editParagraph'),'返回段落编辑','Back to paragraph','Retour au paragraphe');label($('editWhole'),'全文原文','Full article text','Texte intégral');label(sum,'更多文字操作','More text actions','Autres actions de texte');}
 $('uiLanguage').addEventListener('change',refresh);refresh();
})();
