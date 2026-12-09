/* isolated IndexedDB store, compare-and-swap writes. No network. */
const WESAssetStore=(()=>{
 const DB='wes.visual.assets.v1', KEY='workspace';
 const databaseName=scope=>scope?'wes.template.p06.preview.'+DB+'.'+scope:'wes.template.p06.preview.'+DB;
 function open(scope=typeof WESScope==='undefined'?'':WESScope.id){return new Promise((resolve,reject)=>{if(!globalThis.indexedDB){reject(Error('IndexedDB 不可用'));return}const r=indexedDB.open(databaseName(scope),1);r.onupgradeneeded=()=>r.result.createObjectStore('records');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||Error('无法打开素材存储'));r.onblocked=()=>reject(Error('素材存储被其他窗口阻塞'))})}
 function read(db){return new Promise((resolve,reject)=>{const t=db.transaction('records','readonly'),r=t.objectStore('records').get(KEY);r.onsuccess=()=>resolve(r.result||{rev:0,groups:{}});r.onerror=()=>reject(r.error)})}
 function write(db,expected,groups){return new Promise((resolve,reject)=>{const t=db.transaction('records','readwrite'),s=t.objectStore('records'),r=s.get(KEY);let err,rev; r.onsuccess=()=>{const old=r.result||{rev:0};if(old.rev!==expected){err=Error('其他窗口已修改素材库；停止覆盖，请备份后重开');t.abort();return}rev=expected+1;s.put({rev,groups},KEY)};t.oncomplete=()=>resolve(rev);t.onabort=()=>reject(err||t.error||Error('素材保存失败'));t.onerror=()=>{err=err||t.error}})}
 function discard(scope){if(scope)indexedDB.deleteDatabase(databaseName(scope));}
 return {open,read,write,discard};
})();
