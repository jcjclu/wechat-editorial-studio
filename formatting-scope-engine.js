/* deterministic scoped inline formatting; no text, style, role or anchor mutation. */
const WESFormattingScope=(()=>{
 const R=typeof WESRich!=='undefined'?WESRich:require('./rich-engine.js'), E=typeof WESE1!=='undefined'?WESE1:require('./e1-engine.js'), U=typeof WESUX!=='undefined'?WESUX:require('./ux-engine.js');
 const fail=m=>{throw Error(m)}, copy=structuredClone;
 function targets(d,scope,id=d.selectedId,ids=[]){const b=d.blocks.find(x=>x.id===id);if(!b||!['block','type','article','multi'].includes(scope))fail('Invalid formatting scope');return d.blocks.filter(x=>x.text.length&&(scope==='article'||(scope==='multi'?ids.includes(x.id):scope==='block'?x.id===id:(x.role||'body')===(b.role||'body'))));}
 function ranges(b,k){return k==='bold'?R.fromLegacy(b.text,U.normalize(b.marks||[],b.text.length)).bold||[]:(b.inline||{})[k]||[];}
 function full(b,k){const a=ranges(b,k);return !!a.length&&a[0][0]===0&&a.at(-1)[1]===b.text.length&&a.every((r,i)=>!i||a[i-1][1]===r[0]);}
 function resolve(d,scope,id,k,v,overwrite,ids=[]){const bs=targets(d,scope,id,ids);if(!bs.length)fail('No target paragraphs');if(k==='reset')return null;if(!R.keys.includes(k))fail('Unknown format');if(v==='toggle'){if(!['bold','italic','underline','strike'].includes(k))fail('Invalid toggle');return overwrite&&bs.every(b=>full(b,k))?null:true;}return v===null?null:R.format('x',{},0,1,k,v)[k][0][2];}
 function apply(doc,{scope,id=doc.selectedId,key,value,overwrite=false,ids=[]}){E.validate(doc);const d=copy(doc),bs=targets(d,scope,id,ids),v=resolve(d,scope,id,key,value,overwrite,ids);for(const b of bs){const t=b.text;if(key==='reset'){delete b.marks;delete b.inline;continue;}let m=key==='bold'?R.fromLegacy(t,U.normalize(b.marks||[],t.length)):R.normalize(t,b.inline||{});if(v===null||overwrite)m=R.format(t,m,0,t.length,key,v);else{const a=[...(m[key]||[])],gaps=[];let pos=0;for(const [x,y] of a){if(x>pos)gaps.push([pos,x,v]);pos=y;}if(pos<t.length)gaps.push([pos,t.length,v]);if(gaps.length)m=R.normalize(t,{...m,[key]:[...a,...gaps]});}
 if(key==='bold'){if(m.bold?.length)b.marks=m.bold.map(([a,z])=>[a,z]);else delete b.marks;}else{if(Object.keys(m).length)b.inline=m;else delete b.inline;}}
 E.validate(d);return d;}
 return {targets,resolve,apply,full};
})();if(typeof module!=='undefined')module.exports=WESFormattingScope;
