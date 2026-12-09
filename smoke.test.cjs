const assert = require('node:assert/strict');
const { test } = require('node:test');
const studio = require('./studio-engine.js');
const qa = require('./qa-engine.js');

test('editable and exported text retains the draft source', () => {
  const body = 'A fictional article\n\nSecond paragraph & its reference';
  const formatted = studio.render(body, 'standard', { 2:'quote' });
  assert.equal(formatted.plain, body);
  assert.match(formatted.html, /paragraph &amp; its reference/);
});

test('publication checks require a source lock for locked-source mode', () => {
  const state = { title:'Fictional article', digest:'', body:'A test paragraph', locked:null, template:'standard' };
  const blocked = qa.evaluate({ state, mode:'locked-pr', collection:'' });
  assert.equal(blocked.exportReady, false);
  const locked = { ...state, locked:{ title:state.title, digest:state.digest, body:state.body } };
  assert.equal(qa.evaluate({ state:locked, mode:'locked-pr', collection:'' }).exportReady, true);
});

test('generic and organization profiles use different collection rules', () => {
  const state = { title:'示例线上研讨会', digest:'', template:'standard' };
  assert.equal(qa.recommend(state).collection, '');
  assert.equal(qa.recommend(state, 'organization').collection, '活动与研讨会');
});
