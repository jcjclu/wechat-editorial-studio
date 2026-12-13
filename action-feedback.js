/* Feedback is requested at successful action boundaries, including keyboard history. */
(()=>{
 const words={undo:['已撤销','Undone','Action annulée'],redo:['已重做','Redone','Action rétablie'],
  reset:['已重置','Reset applied','Réinitialisation effectuée'],restore:['版本已恢复','Version restored','Version restaurée']};
 const direction={undo:-32,redo:32,reset:-360,restore:-360};
 const effects=new WeakMap();
 const running=new Set();
 const status=document.createElement('div');status.id='wesActionFeedback';status.dataset.wesLiteral='';
 status.setAttribute('role','status');status.setAttribute('aria-atomic','true');document.body.append(status);
 let statusTimer;
 function show(id,kind){
  const control=$(id);if(!control)return;
  const modal=control.closest('dialog[open]');
  if(status.parentElement!==(modal||document.body))(modal||document.body).append(status);
  status.textContent=words[kind][{zh:0,en:1,fr:2}[WESLocale.language]??0];
  clearTimeout(statusTimer);statusTimer=setTimeout(()=>{status.textContent=''},1700);
  const visible=control.getClientRects().length?control:$('moreMenu').querySelector(':scope > summary');
  const old=effects.get(visible);if(old){old.animation?.cancel();clearTimeout(old.timer);}
  visible.classList.add('wes-action-complete');
  const entry={timer:setTimeout(()=>{visible.classList.remove('wes-action-complete');effects.delete(visible)},900)};
  effects.set(visible,entry);
  if(WESMotion.reduced()||visible!==control)return;
  // Start after controls rebuilt by the action and after the current layout has painted.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   const current=$(id);
   if(WESMotion.reduced()||effects.get(visible)!==entry||!current?.getClientRects().length)return;
   let graphic=current.querySelector(':scope > svg');
   if(!graphic){
    graphic=WESIcons.create(kind==='undo'||kind==='redo'?kind:'restoreCycle',15);
    graphic.classList.add('wes-action-glyph');current.prepend(graphic);
   }
   if(!graphic.getClientRects().length)return;
   const step=`rotate(${direction[kind]}deg)`;
   const keyframes=kind==='undo'||kind==='redo'?[{transform:'none'},{transform:step,offset:.58},{transform:'none'}]:
     [{transform:'none'},{transform:step}];
   const animation=graphic.animate(keyframes,{duration:kind==='undo'||kind==='redo'?360:650,easing:'ease-in-out'});
   entry.animation=animation;running.add(animation);
   animation.finished.then(()=>running.delete(animation),()=>running.delete(animation));
  }));
 }
 function after(id,read,action){
  const before=JSON.stringify(read());const result=action();
  if(result!==false&&before!==JSON.stringify(read()))show(id,'reset');
  return result;
 }
 WESMotion.onChange(()=>{if(WESMotion.reduced())for(const animation of running)animation.cancel();});
 window.WESActionFeedback=Object.freeze({show,after});
})();
