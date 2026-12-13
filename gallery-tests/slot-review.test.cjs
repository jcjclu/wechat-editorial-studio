'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const D=require('../draft-engine.js');
const P=require('../delivery-plan-engine.js');
const state={title:'Testing',digest:'Summary',body:'Intro\n\nClosing',blockIds:['one','blank','two'],template:'standard',roles:{},marks:{},locked:null,selected:0};
const req={label:'Opening',required:true,blockId:'one',type:'image'};
const picture={id:'a',anchor:{line:2,side:'before',text:'Closing'}};
const statuses=(s,m,a)=>P.review(s,m,a).map(x=>x.status);
test('Stable IDs follow reordered text. A stale paragraph does not imply a missing image elsewhere',()=>{
 assert.deepEqual(statuses(state,[req],[picture]),['candidate']);
 const [row]=P.review({...state,blockIds:['two','blank','one']},[req],[picture]);
 assert.equal(row.gap,2);assert.equal(row.status,'empty');
 assert.deepEqual(statuses({...state,blockIds:['first','blank','two']},[req],[picture]),['detached']);
});
test('Required slots get priority over optional ones and cannot reuse a placement',()=>{
 assert.deepEqual(statuses(state,[{...req,required:false},req,req],[picture]),['empty','candidate','empty']);
 assert.deepEqual(statuses(state,[{...req,blockId:null}],[{...picture,anchor:{line:0,text:'Intro',side:'before'}}]),['candidate']);
 assert.deepEqual(statuses(state,[req],[{...picture,anchor:null}]),['empty']);
});
test('Manual video, QR and GIF checks do not infer media type from an ordinary image',()=>{
 assert.deepEqual(statuses(state,['gif','video','qr'].map(type=>({...req,type})),[picture]),['manual','manual','manual']);
});
test('Gallery cards count once per group. Broken references remain visible and distinct from template gaps',()=>{
 const s={...state,galleries:[{blockId:'one',cards:[{assetId:'a'},{assetId:'b'}]}]};
 assert.deepEqual(statuses(s,[req,req],[{id:'a'},{id:'b'}]),['candidate','empty']);
 assert.deepEqual(statuses(s,[req],[{id:'a'}]),['empty']);
 assert.deepEqual(P.forArticle(s,[{id:'a'}]).missingIds,['b']);
 assert.equal(P.forArticle(s,[{id:'b'},picture]).placed.length,2);
});
test('Old drafts remain unchanged, bounded checklist survives versions, invalid plans are rejected',()=>{
 const d=D.makeDraft('Example',state,'test','2026-12-13T10:00:00Z');
 assert(!Object.hasOwn(d,'mediaPlan'));
 const plan=[req],n=D.addVersion({...d,mediaPlan:plan},'Save','v1',d.created);
 assert.deepEqual(D.restoreVersion(n,'v1','v2',d.created).mediaPlan,plan);
 for(const mediaPlan of [null,[null],Array(101).fill(req),[{...req,label:'x'.repeat(181)}],[{...req,type:'html'}],[{...req,blockId:' '}]])assert.throws(()=>D.draft({...d,mediaPlan}));
});
