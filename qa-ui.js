// Session-only publication QA; never modify the persisted draft schema.
let qaChecks={},qaId=null,qaSignature=null,qaPublishSignature=null,qaMode='standard',qaCollection='',qaRecommendation=null,qaManualMode=false,qaManualCollection=false;
const qaTr=(zh,en,fr)=>({zh,en,fr}[window.WESLocale?.language]||zh);
function qaProfileLabels(){
 $('qaProfileLabel').textContent=qaTr('检查配置','Checks profile','Profil de vérification');
 $('qaProfileGeneric').textContent=qaTr('通用','Generic','Générique');
 $('qaProfileOrganization').textContent=qaTr('机构','Organization','Organisation');
 $('qaProfile').setAttribute('aria-label',qaTr('品牌配置','Brand profile','Profil de marque'));
}
const qaIssueFrench={
 'Unresolved template fields':'Champs du modèle à renseigner',
 'Asset library not ready':'Médiathèque indisponible',
 'Missing linked images':'Images liées manquantes',
 'Unplaced images':'Images non placées',
 'Verify image rights':'Vérifier les droits des images',
};
function qaIssueText(issue){
 const [zh,en]=issue.split(' / ',2);
 if(!en)return issue;
 const [label,count]=en.split(': ',2),fr=qaIssueFrench[label];
 if(!fr)return issue;
 const suffix=count?` · ${count}`:'';
 return qaTr(zh+suffix,en,fr+suffix);
}
let qaStage='export';let qaBrand='generic';try{qaBrand=WESQA.profile(WESScope.storage.getItem(WESQA.PROFILE_KEY))}catch{}
function qaMedia(s){const assets=window.WESPreviewAssets?.()||[],available=!!window.WESVisualAssets?.available();const plan=window.WESDeliveryPlan?.build(s.body,assets,s.assetAnchors||[]);return {signature:[available,WESQA.mediaSignature(assets)],summary:{available,missing:plan?.missing||0,unplaced:plan?.unplaced.length||0,unknownRights:assets.filter(a=>a.rights==='unknown').length}};}
function qaRender(){
 const s=snapshot(),id=active()?.id||'';const rec=WESQA.recommend(s,qaBrand),m=qaMedia(s);
 if(id!==qaId){qaId=id;qaStage='export';qaSignature=null;qaPublishSignature=null;qaChecks={};qaManualMode=false;qaManualCollection=false;}
 if(!qaManualMode)qaMode=rec.mode;if(!qaManualCollection)qaCollection=rec.collection;
 qaRecommendation=rec;$('qaArticleTitle').textContent=s.title;
 const sig=WESQA.signature(id,s,qaMode,"",m.signature,qaBrand);if(qaSignature!==sig){qaChecks={};qaSignature=sig;qaStage='export';}const pub=JSON.stringify([sig,qaCollection]);if(qaPublishSignature!==pub){for(const k of WESQA.POST)delete qaChecks[k];qaPublishSignature=pub;}
 $('qaProfile').value=qaBrand;$('qaCollections').replaceChildren(...(qaBrand==='organization'?['合作公告','活动与研讨会']:[]).map(v=>{const o=document.createElement('option');o.value=v;return o}));$('qaMode').value=qaMode;$('qaCollection').value=qaCollection==='无需合集'?(window.WESLocale?.pair('无需合集','No collection needed')||qaCollection):qaCollection;
 $('qaSuggestion').textContent='推荐：'+(rec.collection||'待人工选择')+' · '+rec.reason+'。仅为推荐，须确认微信后台实际存在。';
 const pending=$('paraText').value!==(WES.bodyLines(s.body)[selected]??'');
 let renderValid=false;try{renderValid=WES.validateRendered(WES.render(s.body,s.template,s.roles,s.marks,s.style,s.inlineMarks||{}),document)}catch{}
 const result=WESQA.evaluate({state:s,mode:qaMode,collection:qaCollection,checks:qaChecks,renderValid,pending,media:m.summary});
 const counts=`标题 ${result.counts.title}/64 · 摘要 ${result.counts.digest}/120 · 正文 ${result.counts.body} 字符（参考计数）`;
 $('qaCounts').textContent=window.WESLocale?.text(counts)||counts;
 const post=qaStage==='publish';$('qaDialogTitle').textContent=qaTr('发布前检查','Publication checks','Vérifications de publication');$('qaIntro').textContent=qaTr('自动检查与可选核对。正式发布前建议完成，工具不代表审批。','Automatic checks and optional review. Recommended before publication; not approval.','Contrôles automatiques et vérifications facultatives. Recommandés avant publication ; sans approbation.');
 qaProfileLabels();$('qaProfile').title=qaTr('品牌配置：通用或可选品牌模式','Brand profile: generic or optional brand mode','Profil de marque : générique ou optionnel');
 $('qaProgress').textContent=result.blocks.length?qaTr(`发现 ${result.blocks.length} 项需处理问题`,` ${result.blocks.length} issue(s) to address`,`${result.blocks.length} problème(s) à traiter`):qaTr('自动检查未发现阻断问题，可复制','No automatic blockers; ready to copy','Aucun blocage automatique ; copie possible');
 $('qaProgress').dataset.statusKind=result.blocks.length?'danger':'success';$('qaMeter').value=result.checked;
 $('qaPreHeading').textContent=qaTr(`导出前人工核对（可选 · ${3-result.exportMissing.length}/3）`,`Optional review before export · ${3-result.exportMissing.length}/3`,`Vérification facultative avant export · ${3-result.exportMissing.length}/3`);
 $('qaPostSwitch').textContent=post?qaTr('返回导出前检查','Back to export checks','Retour aux contrôles avant export'):qaTr('已转移到微信？发布前核对','Transferred to WeChat? Review before publishing','Transféré vers WeChat ? Vérifier avant publication');
 $('qaPostPanel').hidden=!post;$('qaPreDetails').hidden=post;$('qaPostHeading').textContent=qaTr(`发布前人工核对（推荐 · ${3-result.publishMissing.length}/3）`,`Recommended review before publishing · ${3-result.publishMissing.length}/3`,`Vérification recommandée avant publication · ${3-result.publishMissing.length}/3`);$('qaCollectionLabel').textContent=qaTr('合集（按需填写）','Collection (if relevant)','Collection (si nécessaire)');$('qaAdvancedLabel').textContent=qaTr('更多选项与检查报告','More options & QA report','Options et rapport');$('qaCopy').textContent=qaTr('复制正文','Copy body','Copier le texte');$('qaSkip').textContent=qaTr('仍然复制草稿','Copy draft anyway','Copier le brouillon quand même');$('qaSkip').hidden=!result.blocks.length;
 $('qaIssues').replaceChildren();for(const [kind,issue] of [...result.blocks.map(x=>['block',x]),...result.warnings.filter(x=>!x.startsWith('Source Lock')).map(x=>['warning',x]),...(post?result.publishBlocks.map(x=>['warning',x]):[])]){const p=document.createElement('div');p.dataset.kind=kind;p.textContent=qaIssueText(issue);$('qaIssues').append(p)}
 $('qaSuggestion').hidden=qaBrand==='generic'||!rec.collection;
 for(const [key] of WESQA.ITEMS){$('qa_'+key).checked=qaChecks[key]===true;}
 $('qaCopy').disabled=!result.exportReady;window.WESImageHandoffRefresh?.();return {state:s,mode:qaMode,collection:qaCollection,checks:qaChecks,renderValid,pending,media:m.summary,brand:qaBrand,result};
}
for(const phase of [WESQA.PRE,WESQA.POST]){const host=phase===WESQA.PRE?$('qaChecklist'):$('qaPostChecklist');for(const [key,label] of WESQA.ITEMS.filter(([k])=>phase.includes(k))){const l=document.createElement('label');l.className='qa-check';const c=document.createElement('input');c.type='checkbox';c.id='qa_'+key;l.append(c,document.createTextNode(' '+label));host.append(l);c.onchange=()=>{const val=c.checked;qaRender();qaChecks[key]=val;qaRender()};}}
$('qaPostSwitch').onclick=()=>{qaStage=qaStage==='publish'?'export':'publish';qaRender()};
$('qaProfile').onchange=()=>{const next=WESQA.profile($('qaProfile').value);try{WESScope.storage.setItem(WESQA.PROFILE_KEY,next);qaBrand=next;qaManualMode=false;qaManualCollection=false;qaRender()}catch(e){$('qaActionStatus').textContent=e.message;qaRender()}};
$('uiLanguage').addEventListener('change',()=>qaRender());
$('qaMode').onchange=()=>{qaManualMode=true;qaMode=$('qaMode').value;qaRender()};
$('qaCollection').oninput=()=>{qaManualCollection=true;qaCollection=['No collection needed','Aucune collection nécessaire','无需合集'].includes($('qaCollection').value)?'无需合集':$('qaCollection').value;qaRender()};
$('qaAuto').onclick=()=>{qaManualMode=false;qaManualCollection=false;qaRender()};
$('qaNone').onclick=()=>{qaManualCollection=true;qaCollection='无需合集';qaRender()};
$('qaReset').onclick=()=>{qaChecks={};qaRender()};
const qaDialog=$('qaDialog');
function openQA(){if(qaDialog.open)return;qaStage='export';$('qaPreDetails').open=false;$('qaAdvanced').open=false;$('qaImageMarkers').checked=false;qaRender();$('qaActionStatus').textContent='';qaDialog.showModal();$('qaClose').focus();}
const qaSkipConfirm=$('qaSkipConfirm');
function closeQA(){if(qaSkipConfirm.open)qaSkipConfirm.close();if(qaDialog.open)qaDialog.close();}
function openSkipConfirm(){if(!qaDialog.open||qaSkipConfirm.open)return;qaSkipConfirm.showModal();$('qaSkipBack').focus();}
function closeSkipConfirm(){if(qaSkipConfirm.open)qaSkipConfirm.close();if(qaDialog.open)$('qaSkip').focus();}
qaSkipConfirm.addEventListener('cancel',e=>{e.preventDefault();closeSkipConfirm()});
qaDialog.addEventListener('close',()=>{if(qaSkipConfirm.open)qaSkipConfirm.close()});
function copyThroughQA(reviewed){
 $('qaActionStatus').textContent='';
 if(reviewed&&!qaRender().result.exportReady){$('qaActionStatus').textContent='自动检查发现需处理的问题。';return;}
 if(!pendingGuard()){$('qaActionStatus').textContent='复制已取消；请先完成未提交的文字修改或输入法组字。';return;}
 if(!update()){$('qaActionStatus').textContent='正文校验未通过，无法复制。请返回编辑器处理。';return;}
 if(!WES.assertLocked(locked,$('title').value,$('body').value,$('digest').value)||!WES.validateRendered(current,document)){$('qaActionStatus').textContent='正文校验未通过，无法复制。';return;}
 if(reviewed&&!qaRender().result.exportReady){$('qaActionStatus').textContent='自动检查发现需处理的问题。';return;}
 let payload={html:current.html,plain:current.plain};try{if($('qaImageMarkers').checked&&!$('qaImageHandoff').hidden)payload=window.WESImageHandoffPayload();}catch(e){$('qaActionStatus').textContent=e.message;return;}closeQA();copy(payload.html,payload.plain,false,'rich');
}
$('copy').onclick=()=>{if(!qaRender().result.exportReady){openQA();return;}$('qaImageMarkers').checked=false;copyThroughQA(true)};$('navQA').onclick=openQA;
$('qaClose').onclick=$('qaCancel').onclick=closeQA;
$('qaSkip').onclick=openSkipConfirm;$('qaSkipBack').onclick=closeSkipConfirm;
$('qaSkipProceed').onclick=()=>{if(!qaDialog.open||!qaSkipConfirm.open)return;closeSkipConfirm();copyThroughQA(false)};$('qaCopy').onclick=()=>copyThroughQA(true);
// Keep global document shortcuts out of the modal; native input undo remains available.
document.addEventListener('keydown',e=>{if(!qaDialog.open||!(e.ctrlKey||e.metaKey)||e.altKey)return;const k=e.key.toLowerCase();if(!['s','o','z','y','b','i','u'].includes(k))return;e.stopImmediatePropagation();if(['s','o'].includes(k)||!e.target.matches('input,textarea,select'))e.preventDefault();},true);

$('qaReport').onclick=()=>{const q=qaRender();save('wechat-publication-qa.json',JSON.stringify(WESQA.report({...q,draftName:active()?.name||'',created:now()}),null,2),'application/json')};
$('qaCopyMeta').onclick=()=>{const q=qaRender();const s=q.state;copy(null,`标题：${s.title}\n摘要：${s.digest}\n合集：${q.collection||'待确认'}\n排版：${WES.presets[s.template].name}\n导出前 QA：${q.result.exportReviewed?'人工核对完成':q.result.exportReady?'自动检查无阻断（人工核对可选）':'存在需处理问题'}\n发布前 QA：${q.result.publishReady?'本地确认完成':'未完成'}（非发布批准）`)};
// Explicit refresh hooks run after all mutations (including history, template and draft switch).
window.WESQARefresh=qaRender;
window.WESQAReset=()=>{qaChecks={};qaSignature=null;qaPublishSignature=null;qaRender()};
$('paraText').addEventListener('input',qaRender);
qaRender();
