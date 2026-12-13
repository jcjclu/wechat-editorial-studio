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
  const blocked = qa.evaluate({ state, mode:'locked-pr' });
  assert.equal(blocked.exportReady, false);
  const locked = { ...state, locked:{ title:state.title, digest:state.digest, body:state.body } };
  assert.equal(qa.evaluate({ state:locked, mode:'locked-pr' }).exportReady, true);
});

test('public QA completes with the five generic checks and ignores legacy collection data', () => {
  const state = { title:'Fictional webinar', digest:'Summary', body:'A test paragraph', locked:null, template:'standard' };
  const mode = qa.recommendMode(state);
  assert.equal(mode, 'standard');
  const checks = {source:true, assets:true, links:true, approval:true, mobile:true, collection:false};
  const report = qa.report({state, mode, checks, collection:'Legacy collection', brand:'organization'});
  assert.equal(report.publishReady, true);
  assert.equal(report.total, 5);
  assert.deepEqual(report.checks.map(check=>check.id).sort(), ['approval','assets','links','mobile','source']);
  for (const key of ['collection','profile','publishBlocks']) assert.equal(Object.hasOwn(report,key),false);
  assert.deepEqual(qa.evaluate({state, mode, checks:{...checks,mobile:false}}).publishMissing.map(check=>check.id),['mobile']);
});
