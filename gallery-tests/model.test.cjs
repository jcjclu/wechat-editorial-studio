'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const G=require('../gallery-model.js');
const D=require('../delivery-plan-engine.js');
const draft={body:'First paragraph\nSecond paragraph',blockIds:['one','two'],galleries:G.galleries([{
  id:'gallery',blockId:'one',cards:[{id:'one-card',assetId:'photo-A',caption:'Example A',ratio:'9:16'},{id:'two-card',assetId:'photo-B',caption:'Example B'}],
}])};

test('Gallery references survive a scope move without changing card or paragraph identity',()=>{
  const moved=G.remap(draft.galleries,id=>'copy-'+id);
  assert.deepEqual(G.references({...draft,galleries:moved}),['copy-photo-A','copy-photo-B']);
  assert.equal(moved[0].blockId,'one');
  assert.deepEqual(moved[0].cards.map(c=>c.id),['one-card','two-card']);
});
test('Presets preserve the asset, text and slot order of a differently sized gallery',()=>{
  const {styles:[style]}=G.saveStyle(G.library(),'Preset',draft.galleries[0]);
  assert.doesNotMatch(JSON.stringify(style),/assetId|caption":|Example/);
  const target=G.galleries([{id:'other',blockId:null,cards:[
    {id:'c0',assetId:'another',caption:'Another'}, {id:'c1',assetId:'next'}, {id:'c2',assetId:'last'},
  ]}]);
  const [changed]=G.applyStyle(target,'other',style);
  assert.deepEqual(changed.cards.map(c=>[c.assetId,c.ratio,c.caption]),[['another','9:16','Another'],['next','original',''],['last','original','']]);
});
test('Delivery uses the first gallery location, deduplicates images and reports missing references',()=>{
  const [a,b]=['photo-A','photo-B'].map(id=>({id,mime:'image/png'}));
  const result=D.build(draft.body,[b,a],G.references(draft).map(assetId=>({assetId})),G.placements(draft));
  assert.deepEqual(result.placed.map(a=>a.id),[a.id,b.id]);
  const missing=D.build(draft.body,[b],G.references(draft).map(assetId=>({assetId})),G.placements(draft));
  assert.deepEqual(missing.missingIds,[a.id]);
  assert.equal(G.placements({...draft,blockIds:['changed','two']})[0].line,2);
});
test('Removing cards can leave one image or remove the empty gallery without mutating the source state',()=>{
  const [single]=G.removeCards(draft.galleries,'gallery',new Set(['one-card']));
  assert.deepEqual(single.cards.map(card=>card.assetId),['photo-B']);
  assert.deepEqual(G.removeCards([single],'gallery',new Set(['two-card'])),[]);
  assert.equal(draft.galleries[0].cards.length,2);
});
