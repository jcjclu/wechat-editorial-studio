/* An editor-only style preference, independent of desktop and reader color modes. */
(()=>{
 'use strict';
 const key='wes.ui.editor-style.v1';
 const choices=[
  {id:'wesEditorStyleClassic',value:'classic',label:['经典','Classic','Classique']},
  {id:'wesEditorStyleFocus',value:'focus',label:['简约','Minimal','Épuré']},
 ];
 const section=document.getElementById('wesTheme-light').closest('.wes-settings-section');
 const html=document.documentElement;
 const labels=[];
 const translate=(words)=>words[{zh:0,en:1,fr:2}[WESLocale.language]??0];
 let preferred='classic',persistenceError=false;
 try{if(WESScope.storage.getItem(key)==='focus')preferred='focus'}catch{}

 const panel=document.createElement('section');
 panel.className='wes-editor-style-panel';
 panel.dataset.wesLiteral='';
 function label(tag,words){
  const node=document.createElement(tag);
  node.dataset.wesLiteral='';
  labels.push(()=>node.textContent=translate(words));
  return node;
 }
 const heading=label('h4',['界面风格','Interface style','Style de l’interface']);
 heading.id='wesEditorStyleHeading';
 const help=label('p',[
   '简约风格以黑白灰为主，互动时显示操作颜色。亮暗模式可独立选择。',
   'Minimal uses a grayscale palette with color for interaction. Set light or dark separately.',
   'Le style épuré utilise des gris et réserve les couleurs aux interactions. Le mode clair ou sombre se règle séparément.',
 ]);
 help.className='hint';
 const group=document.createElement('div');
 group.className='wes-theme-options wes-editor-style-options';
 group.setAttribute('role','group');
 group.setAttribute('aria-labelledby',heading.id);
 for(const {id,value,label:words} of choices){
  const option=label('button',words);
  option.id=id;
  option.type='button';
  option.dataset.style=value;
  option.addEventListener('click',()=>selectStyle(value));
  group.append(option);
 }
 const feedback=document.createElement('p');
 feedback.className='hint';
 feedback.dataset.wesLiteral='';
 feedback.setAttribute('role','status');
 panel.append(heading,help,group,feedback);
 section.append(panel);

 function refresh(){
  html.dataset.wesEditorStyle=preferred;
  for(const button of group.children)button.setAttribute('aria-pressed',String(button.dataset.style===preferred));
  feedback.textContent=persistenceError?translate([
   '本次会话已切换风格。浏览器未能保存偏好。',
   'Style changed for this session. The browser could not save the preference.',
   'Style modifié pour cette session. Le navigateur n’a pas pu enregistrer la préférence.',
  ]):'';
 }
 function selectStyle(value){
  preferred=value;
  try{WESScope.storage.setItem(key,value);persistenceError=false}catch{persistenceError=true}
  refresh();
 }
 function localize(){labels.forEach(apply=>apply());refresh()}
 document.getElementById('uiLanguage').addEventListener('change',localize);
 localize();
})();
