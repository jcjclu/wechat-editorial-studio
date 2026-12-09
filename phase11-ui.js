
(() => {
  const schema = 'wes-workspace-v1';
  const language = 'wes.ui.language.v1';
  const widths = 'wes.workspace.widths.v1';
  const previewWidth = 'wes.preview.width.v1';
  const bilingual = (zh, en) => WESLocale.pair(zh,en);
  const validId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
  const json = value => JSON.stringify(value, null, 2);
  const download = (name, blob) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  const notify = message => $('status').textContent = message;
  function button(id, label, parent, action) {
    const node = document.createElement('button');
    node.id = id;
    node.type = 'button';
    node.textContent = label;
    node.onclick = action;
    parent.append(node);
    return node;
  }
  function preferences() {
    return {
      language: WESLocale.language,
      qaProfile: WESQA.profile(WESScope.storage.getItem(WESQA.PROFILE_KEY)),
      widths: JSON.parse(WESScope.storage.getItem(widths) || 'null'),
      previewWidth: $('width').value,
      ...(window.WESAppearance?{appearance:WESAppearance.get()}:{}),
      ...(window.WESVisualPreferences?{visual:WESVisualPreferences.read()}: {})
    };
  }
  function validatePreferences(p) {
    if (!p || !['zh','en','fr'].includes(p.language) || !['360','375','390'].includes(p.previewWidth))
      throw Error('Invalid preferences / 无效偏好');
    if (p.widths !== null && (!p.widths || !Number.isFinite(p.widths.left) ||
        !Number.isFinite(p.widths.right) || p.widths.left<160 || p.widths.left>420 ||
        p.widths.right<260 || p.widths.right>520)) throw Error('Invalid panel widths / 无效面板宽度');
    if(p.qaProfile!==undefined&&!WESQA.PROFILES.includes(p.qaProfile))throw Error('Invalid QA profile');
    if(p.appearance!==undefined&&!['light','dark','system'].includes(p.appearance))throw Error('Invalid appearance preference');
    if(p.visual!==undefined) WESVisualPreferences.validate(p.visual);
  }
  function validateComponentLibrary(input){const c=WESComponents.library(input??WESComponents.empty());if(c.components.some(x=>WESComponents.builtins().some(y=>y.id===x.id)))throw Error('Built-in component ID collision');return c;}
  function validateRecipeLibrary(input){const r=WESRecipes.library(input??{schema:WESRecipes.LIB,recipes:[]});WESRecipes.mergeRecipes(WESRecipeCatalog,r.recipes);return r;}
  function workspace() {
    if (blocked) throw Error('Draft storage could not be read / 无法读取完整草稿库');
    capture();
    const templates = JSON.parse(WESScope.storage.getItem(WESTemplates.KEY) ||
      '{"schema":"wes-templates-v1","templates":[]}');
    return {
      schema:WESDrafts.library(lib).schema===8?'wes-workspace-v2':schema, created: now(), drafts: WESDrafts.library(lib),
      templates: WESTemplates.library(templates), groups: WESWorkspaceAssets(),
      recipes: validateRecipeLibrary(JSON.parse(WESScope.storage.getItem(WESRecipes.KEY)||'{"schema":"wes-article-recipe-library-v1","recipes":[]}')),
      components:validateComponentLibrary(JSON.parse(WESScope.storage.getItem(WESComponents.KEY)||'{"schema":"wes-component-library-v1","components":[]}')),
      designKits:WESDesignKits.library(JSON.parse(WESScope.storage.getItem(WESDesignKits.KEY)||JSON.stringify(WESDesignKits.empty()))),
      preferences: preferences()
    };
  }
  async function imageBytes(asset) {
    const encoded = asset.data.slice(('data:'+asset.mime+';base64,').length);
    if (encoded.length > Math.ceil(WESAssets.MAX_FILE/3)*4 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length%4)
      throw Error('Invalid base64 image / 图片数据无效');
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    if (bytes.length !== asset.bytes) throw Error('Image size mismatch / 图片大小不符');
    return bytes;
  }
  async function preflight(input) {
    if (![schema,'wes-workspace-v2'].includes(input?.schema) || !Number.isFinite(Date.parse(input.created)))
      throw Error('Unsupported backup / 不支持的备份');
    const drafts = migrateIds(WESDrafts.library(input.drafts));
    const templates = WESTemplates.library(input.templates);
    const groups = WESAssetAdvanced.validateGroups(input.groups);
    validatePreferences(input.preferences);
    for (const group of Object.values(groups)) {
      for (const asset of group.assets) {
        if (!validId(asset.id)) throw Error('Invalid image ID / 无效素材编号');
        await imageBytes(asset);
        const img = new Image();
        img.src = asset.data;
        await img.decode();
        if (img.naturalWidth !== asset.w || img.naturalHeight !== asset.h)
          throw Error('Image dimensions mismatch / 图片尺寸不符');
      }
    }
    return {drafts, templates, groups, recipes:validateRecipeLibrary(input.recipes), components:validateComponentLibrary(input.components), designKits:input.designKits===undefined?WESDesignKits.empty():WESDesignKits.library(input.designKits), preferences: input.preferences};
  }
  function remap(bundle) {
    const ids = new Map(bundle.drafts.drafts.map(d => [d.id,uid()]));
    const groupIds = new Map(Object.keys(bundle.groups).map(id => [id,ids.get(id) || uid()]));
    const assetIds=new Map();for(const g of Object.values(bundle.groups))for(const a of g.assets){if(assetIds.has(a.id))throw Error('Duplicate image ID');assetIds.set(a.id,uid());}
    const remapState=s=>{const out=clone(s);if(out.assetAnchors)out.assetAnchors=out.assetAnchors.map(r=>{if(!assetIds.has(r.assetId))assetIds.set(r.assetId,uid());return {...r,assetId:assetIds.get(r.assetId)}});return out;};
    const drafts = WESDrafts.library({...bundle.drafts,
      active: ids.get(bundle.drafts.active) || null,
      drafts: bundle.drafts.drafts.map(d => ({...d, id: ids.get(d.id),
        state:remapState(d.state),versions: d.versions.map(v => ({...v,id:uid(),state:remapState(v.state)}))}))
    });
    const templates = WESTemplates.library({...bundle.templates,
      templates: bundle.templates.templates.map(t => ({...t,id:uid()}))});
    const groups = Object.fromEntries(Object.entries(bundle.groups).map(([oldId,group]) => [
      groupIds.get(oldId), {...group,assets:group.assets.map(asset => ({
        ...asset,id:assetIds.get(asset.id),
        placement: asset.placement.replace(/^(草稿：[^\n]*（)([a-zA-Z0-9_-]+)(）\n在第 )/,
          (match, start, id, end) => {
            const mapped = ids.get(id) || groupIds.get(id);
            return mapped ? start + mapped + end : match;
          })
      }))}
    ]));
    return {drafts,templates,groups,recipes:bundle.recipes,components:bundle.components,designKits:bundle.designKits,preferences:bundle.preferences};
  }
  async function restoreCopy(bundle) {
    const result = remap(bundle);
    const scope = uid();
    const key = WESScope.key(scope);
    if (localStorage.getItem(key) !== null) throw Error('Workspace ID collision / 工作区编号冲突');
    const p = result.preferences;
    const records = {
      [WESDrafts.KEY]: JSON.stringify(result.drafts),
      [WESTemplates.KEY]: JSON.stringify(result.templates),
      [WESRecipes.KEY]: JSON.stringify(result.recipes),
      [WESComponents.KEY]: JSON.stringify(result.components),
      [WESDesignKits.KEY]: JSON.stringify(result.designKits),
      [language]: p.language,
      [WESQA.PROFILE_KEY]: WESQA.profile(p.qaProfile),
      [widths]: JSON.stringify(p.widths),
      [previewWidth]: p.previewWidth,
      ...(p.appearance?{'wes.ui.appearance.v1':p.appearance}:{}),
      ...(p.visual?{[WESVisualPreferences.KEY]:JSON.stringify(p.visual)}:{})
    };
    const db = await WESAssetStore.open(scope);
    let created = false;
    try {
      await WESAssetStore.write(db,0,result.groups);
      created = true;
      if (localStorage.getItem(key) !== null) throw Error('Workspace ID collision / 工作区编号冲突');
      localStorage.setItem(key, JSON.stringify(records));
    } catch (error) {
      db.close();
      if (created) WESAssetStore.discard(scope);
      throw error;
    } finally {
      db.close();
    }
    return scope;
  }

  const menu = $('moreMenu').querySelector('.menu');
  const panel = document.createElement('section');
  const dialog = document.createElement('dialog');
  dialog.style.maxWidth = 'min(560px, 90vw)';
  dialog.style.padding = '20px';
  dialog.append(panel);
  document.body.append(dialog);
  const title = document.createElement('h2');
  title.textContent = '工作区备份与恢复';
  panel.append(title);
  dialog.id='workspaceRecoveryDialog';dialog.setAttribute('aria-labelledby','workspaceRecoveryTitle');title.id='workspaceRecoveryTitle';
  const scopeHint=document.createElement('p');scopeHint.id='workspaceRecoveryScope';scopeHint.dataset.wesLiteral='';panel.append(scopeHint);
  const summary = document.createElement('p');
  summary.setAttribute('role','status');
  summary.dataset.wesLiteral = '';
  panel.append(summary);
  const file = document.createElement('input');
  file.id='workspaceRecoveryFile';file.type = 'file';
  file.accept = '.json,application/json';
  file.setAttribute('aria-label','选择工作区备份');
  panel.append(file);
  const actions = document.createElement('div');
  actions.className = 'row';
  panel.append(actions);
  const destination = document.createElement('a');
  destination.hidden = true;
  destination.target = '_blank';
  destination.rel = 'noopener';
  destination.textContent = '打开恢复副本';
  panel.append(destination);
  let checked, working = false;
  const action = button('workspaceRestore','恢复为独立副本',actions,async () => {
    if (!checked || working) return;
    working = true;closeRecovery.disabled=true;
    file.disabled = action.disabled = true;
    try {
      const scope = await restoreCopy(checked);
      checked = null;
      destination.href = '#workspace='+scope;
      destination.hidden = false;
      summary.textContent = bilingual('恢复完成。请打开独立工作区。','Restore complete. Open the workspace copy.');
    } catch (e) {
      summary.textContent = e.message;
    } finally {
      working = file.disabled = closeRecovery.disabled = false;
      action.disabled = !checked;
    }
  });
  action.disabled = true;
  const closeRecovery=button('workspaceClose','关闭',actions,() => {if(!working)dialog.close()});
  dialog.addEventListener('cancel',e=>{if(working)e.preventDefault()});
  file.onchange = async () => {
    const selectedFile = file.files[0];
    if (working || !selectedFile) return;
    working = file.disabled = action.disabled = closeRecovery.disabled = true;
    checked = null;
    destination.hidden = true;
    try {
      if (selectedFile.size > 72*1024*1024) throw Error('Backup exceeds 72 MiB / 备份超过 72 MiB');
      summary.textContent = bilingual('正在预检…','Checking backup…');
      checked = await preflight(JSON.parse(await selectedFile.text()));
      const d = checked.drafts.drafts;
      const orphan = Object.entries(checked.groups).filter(([id]) => !d.some(x => x.id === id));
      const count = Object.values(checked.groups).reduce((n,g) => n + g.assets.length,0);
      const versions = d.reduce((n,x) => n + x.versions.length,0);
      const locks = d.filter(x => x.state.locked).length;
      summary.textContent = bilingual(
        `${d.length} 篇草稿 · ${versions} 个版本 · ${locks} 篇锁定 · ${checked.templates.templates.length} 套模板 · ${count} 张图片 · ${orphan.length} 个未关联分组 · 保留偏好`,
        `${d.length} drafts · ${versions} versions · ${locks} locked · ${checked.templates.templates.length} templates · ${count} images · ${orphan.length} unlinked groups · preferences included`);
    } catch (e) {
      summary.textContent = e.message;
    } finally {
      working = file.disabled = closeRecovery.disabled = false;
      action.disabled = !checked;
      file.value = '';
    }
  };
  button('workspaceTools','工作区备份与恢复',menu,() => {
    $('moreMenu').open = false;
    const lang=WESLocale.language;scopeHint.textContent=({zh:'统一备份包含草稿、文章版本、模板、图片素材和插图位置。恢复会创建独立工作区，不覆盖当前内容。视觉设计工程请在设计画布单独导出 JSON；未应用的图片编辑和会话撤销历史不在备份中。',en:'Includes drafts, article versions, templates, image assets and placements. Restore creates an independent workspace, not an overwrite. Export design projects separately from the canvas. Unapplied image edits and session undo history are not included.',fr:'Inclut brouillons, versions, modèles, images et emplacements. La restauration crée un espace indépendant. Exportez les projets de design séparément depuis le canevas. Les retouches non appliquées et l’historique de session sont exclus.'})[lang]||'';
    dialog.showModal();
  });
  button('workspaceBackup','导出统一备份',actions,() => {
    try {
      if (!pendingGuard()) return;
      const blob = new Blob([JSON.stringify(workspace())],{type:'application/json'});
      if (blob.size > 72*1024*1024) throw Error('Backup exceeds 72 MiB / 备份超过 72 MiB');
      download('wechat-workspace-'+now().slice(0,10)+'.json',blob);
      summary.textContent = bilingual('已请求下载备份。','Backup download requested.');
    } catch (e) { summary.textContent = e.message; }
  });
  if (WESScope.id) {
    const home = document.createElement('a');
    home.href = location.href.split('#')[0];
    home.textContent = '返回主工作区';
    panel.append(' ',home);
  }

  const search = document.createElement('input');
  search.id = 'draftSearch';
  search.type = 'search';
  search.placeholder = '搜索草稿标题或正文';
  search.setAttribute('aria-label', search.placeholder);
  const resultCount = document.createElement('small');
  resultCount.dataset.wesLiteral = '';
  $('draftList').before(search,resultCount);
  window.WESDraftMatches = d => {
    const query = search.value.trim().normalize('NFKC').toLowerCase();
    return !query || [d.name,d.state.title,d.state.digest,d.state.body].some(
      field => field.normalize('NFKC').toLowerCase().includes(query));
  };
  search.oninput = () => {
    renderLibrary();
    const hits = lib.drafts.filter(WESDraftMatches).length;
    resultCount.textContent = search.value.trim() ? bilingual(`${hits} 篇匹配`,`${hits} matches`) : '';
  };
  $('uiLanguage').addEventListener('change',search.oninput);
  try {
    const savedWidth = WESScope.storage.getItem(previewWidth);
    if (['360','375','390'].includes(savedWidth)) {
      $('width').value = savedWidth;
      $('width').dispatchEvent(new Event('change'));
    }
  } catch {}
  $('width').addEventListener('change',() => {
    try { WESScope.storage.setItem(previewWidth,$('width').value); } catch {}
  });

  const imageToggle = button('jointPreview','图文预览',$('width').parentElement,() => {
    imageToggle.setAttribute('aria-pressed',String(imageToggle.getAttribute('aria-pressed') !== 'true'));
    WESRefreshImages();
  });
  imageToggle.setAttribute('aria-pressed','false');
  const imageInfo = document.createElement('small');
  imageInfo.dataset.wesLiteral = '';
  $('phone').after(imageInfo);
  let lastImageRender=null;
  const joinedMargins=new Map();
  function restoreImageMargins(){for(const [node,style] of joinedMargins){node.style.marginTop=style.top;node.style.marginBottom=style.bottom;}joinedMargins.clear();}
  function joinImageEdges(blockMap){restoreImageMargins();if(styleConfig?.global?.joinBackground===false)return;
    const fills=new Map();for(const [i,node] of blockMap){const b=WESStyle.blockStyle(styleConfig?.global||{},roles[i]||'body',styleConfig?.blocks?.[i]);if(!node||b.tableRow||b.rules||roles[i]==='quote'||!b.box)continue;fills.set(node,current.advanced?node.firstElementChild:node);}
    const zero=(node,edge)=>{if(!node)return;if(!joinedMargins.has(node))joinedMargins.set(node,{top:node.style.marginTop,bottom:node.style.marginBottom});node.style[edge]='0px';};
    // Evaluate each actual sibling edge once, after all images have been inserted.
    // Only image/image and image/explicit-fill edges join; structural and normal text spacing remains intact.
    const isImage=node=>node?.hasAttribute('data-wes-preview-image');
    const edgeNode=node=>isImage(node)?node:fills.get(node);
    for(const img of $('preview').querySelectorAll('[data-wes-preview-image]')){
      const prev=img.previousElementSibling,next=img.nextElementSibling;
      if(edgeNode(prev)){zero(edgeNode(prev),'marginBottom');zero(img,'marginTop');}
      if(fills.has(next)){zero(img,'marginBottom');zero(edgeNode(next),'marginTop');}
    }
  }
  window.WESRefreshImages = () => {
    const preview = $('preview'),pane=$('visualpane'),scroll=pane.scrollTop;
    const oldImages=[...preview.querySelectorAll('[data-wes-preview-image]')];
    const restoreScroll=()=>{pane.scrollTop=scroll;};
    const on = imageToggle.getAttribute('aria-pressed') === 'true';
    imageInfo.hidden = !on;
    if (!on){restoreImageMargins();oldImages.forEach(node=>node.remove());lastImageRender=null;restoreScroll();return;}
    const body=$('body').value;
    const visible=WESVisual.slots(body);
    const blocks = [...(current.advanced ? preview.querySelectorAll('[data-wes-line]') : preview.children)].filter(n=>!n.hasAttribute('data-wes-preview-image'));
    const blockMap=new Map(visible.map((i,j)=>[i,blocks[j]]));
    const assets=WESPreviewAssets();const byId=new Map(assets.map(a=>[a.id,a]));
    const sequence=WESVisual.sequence(body,assets);
    const pending=assets.filter(a=>!WESVisual.anchorValid(a.anchor,body)).length;const missing=(stableAnchors||[]).filter(r=>!byId.has(r.assetId)).length;
    // Do not tear down images twice after a synchronous full render. Compare the
    // actual block nodes and asset values, not a large serialized data URL string.
    const signature=sequence.filter(x=>x.kind==='image').map(x=>{const a=byId.get(x.id);return [a.id,a.data,a.name,a.w,a.h,a.anchor.line,a.anchor.side,a.anchor.order]});
    const same=lastImageRender&&blocks.length===lastImageRender.blocks.length&&blocks.every((n,i)=>n===lastImageRender.blocks[i])&&signature.length===lastImageRender.signature.length&&signature.every((v,i)=>v.every((x,j)=>x===lastImageRender.signature[i][j]))&&oldImages.length===signature.length;
    if(!same){restoreImageMargins();oldImages.forEach(node=>node.remove());
    const tails=new Map();
    for(const item of sequence){if(item.kind!=='image')continue;const asset=byId.get(item.id),anchor=asset.anchor,block=blockMap.get(anchor.line);if(!block)continue;
      const image=document.createElement('img');image.dataset.wesPreviewImage=asset.id;image.src=asset.data;image.alt=asset.name;if(asset.w>0&&asset.h>0){image.width=asset.w;image.height=asset.h;image.style.aspectRatio=asset.w+' / '+asset.h;}image.style.cssText='display:block;width:100%;height:auto;margin:8px 0';if(asset.w>0&&asset.h>0)image.style.aspectRatio=asset.w+' / '+asset.h;
      if(anchor.side==='before')block.before(image);else{(tails.get(block)||block).after(image);tails.set(block,image);}
    }
    lastImageRender={blocks,signature};joinImageEdges(blockMap);restoreScroll();}
    imageInfo.textContent = bilingual(
      `本地预览 · ${pending} 张图片待确认位置 · ${missing} 张缺失`,
      `Local preview · ${pending} images need placement confirmation · ${missing} missing`);
  };
  // Re-render after Phase 10 replaces paragraph nodes.
  new MutationObserver(records => {
    const relevant = node => node.nodeType !== 1 || !node.hasAttribute('data-wes-preview-image');
    if (records.some(record => [...record.addedNodes,...record.removedNodes].some(relevant)))
      WESRefreshImages();
  }).observe($('preview'),{childList:true});
  $('uiLanguage').addEventListener('change',WESRefreshImages);

  function zip(entries) {
    const encoder = new TextEncoder();
    const local = [], central = [];
    let offset = 0, centralSize = 0;
    const header = size => new DataView(new ArrayBuffer(size));
    const word = (h,i,value) => h.setUint16(i,value,true);
    const long = (h,i,value) => h.setUint32(i,value,true);
    const table = Uint32Array.from({length:256},(_,n) => {
      for (let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0);
      return n;
    });
    for (const [path, content] of entries) {
      const name = encoder.encode(path);
      const bytes = typeof content === 'string' ? encoder.encode(content) : content;
      let crc = 0xffffffff;
      for (const byte of bytes) crc = (crc>>>8)^table[(crc^byte)&255];
      crc ^= 0xffffffff;
      const l = header(30), c = header(46);
      long(l,0,0x04034b50); word(l,4,20); word(l,6,0x800); word(l,12,33);
      long(l,14,crc); long(l,18,bytes.length); long(l,22,bytes.length); word(l,26,name.length);
      long(c,0,0x02014b50); word(c,4,20); word(c,6,20); word(c,8,0x800); word(c,14,33);
      long(c,16,crc); long(c,20,bytes.length); long(c,24,bytes.length); word(c,28,name.length); long(c,42,offset);
      local.push(l.buffer,name,bytes); central.push(c.buffer,name);
      offset += 30 + name.length + bytes.length;
      centralSize += 46 + name.length;
    }
    const end = header(22);
    long(end,0,0x06054b50); word(end,8,entries.length); word(end,10,entries.length);
    long(end,12,centralSize); long(end,16,offset);
    return new Blob([...local,...central,end.buffer],{type:'application/zip'});
  }
  window.WESDeliveryZip = Object.freeze({zip,imageBytes,download});
  button('exportPost','导出当前 Post 交付包',menu,async () => {
    try {
      if (!pendingGuard() || !update()) return;
      capture();
      const draft = WESDrafts.draft(active());
      const assets = WESWorkspaceAssets()[draft.id]?.assets || [];
      const q = qaRender();
      const plan=WESDeliveryPlan.build(draft.state.body,assets,draft.state.assetAnchors);
      if(plan.missing)throw Error('Missing linked images; restore them before Post ZIP export / 请先恢复缺失关联图片');
      const documents = {
        'draft.json':json({schema:WESDrafts.hasRich(draft)?8.1:4.1,kind:'draft',draft}),
        'title.txt':draft.state.title,
        'digest.txt':draft.state.digest,
        'body.txt':draft.state.body,
        'body.html':'<!doctype html><meta charset="utf-8"><main>'+current.html+'</main>',
        'qa.json':json(WESQA.report({...q,draftName:draft.name,created:now()})),
        'README.txt':'Post handoff / 文章交付\nLocal editorial material. Human review and WeChat preview required.\n图片含本地原图及权限记录。定位图片按文章顺序排列，待定位图片在末尾且清单单独标记。正文 HTML 不包含本地图片。对外共享前请核对权限。'
      };
      const manifest = [];
      const imageEntries = [];
      const imageFiles=WESDeliveryPlan.postImages(plan);
      for (const {asset,path,placement,order} of imageFiles) {
        const {data,...metadata} = asset;
        imageEntries.push([path,await imageBytes(asset)]);
        manifest.push({...metadata,path,deliveryPlacement:placement,deliveryOrder:order});
      }
      documents['assets.json']=json({draftId:draft.id,placed:plan.placed.length,unplaced:plan.unplaced.length,missing:plan.missing,assets:manifest});
      const entries = WESDeliveryPlan.postDocuments
        .filter(path=>path!=='assets.json')
        .map(path=>[path,documents[path]])
        .concat(imageEntries,[['assets.json',documents['assets.json']]]);
      if(imageFiles.length)entries.push(['assets.txt',WESDeliveryPlan.postImageText(imageFiles,WESLocale.language)]);
      download('wechat-post-'+draft.id+'.zip',zip(entries));
    } catch (e) { notify(e.message); }
  });
})();
