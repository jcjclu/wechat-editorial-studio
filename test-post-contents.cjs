const assert = require('node:assert/strict');
const { test } = require('node:test');
const delivery = require('./delivery-plan-engine.js');
const visual = require('./visual-engine.js');

const body = 'First paragraph\nSecond paragraph';
const png = { id: 'hero', mime: 'image/png', anchor: visual.position(body, 1, 'before', 0) };
const jpeg = { id: 'detail', mime: 'image/jpeg', anchor: visual.position(body, 0, 'after', 0) };
const webp = { id: 'extra', mime: 'image/webp' };

test('a text-only Post ZIP lists all eight handoff documents', () => {
  assert.deepEqual(delivery.postDocuments, [
    'draft.json', 'title.txt', 'digest.txt', 'body.txt', 'body.html', 'qa.json', 'README.txt', 'assets.json'
  ]);
  assert.deepEqual(delivery.postImages(delivery.build('Fictional article')), []);
});

test('asset paths follow article order, with unplaced images at the end', () => {
  const plan = delivery.build(body, [webp, png, jpeg]);
  assert.deepEqual(delivery.postImages(plan), [
    { asset: jpeg, path: 'assets/01.jpg', placement: 'placed', order: 1, number: '01', locations: [{side:'after',paragraph:1}] },
    { asset: png, path: 'assets/02.png', placement: 'placed', order: 2, number: '02', locations: [{side:'before',paragraph:2}] },
    { asset: webp, path: 'assets/03.webp', placement: 'unplaced', order: 3, number: '03', locations: [] }
  ]);
});

test('missing references and unsupported image formats remain detectable', () => {
  assert.equal(delivery.build('Fictional article', [], [{ assetId: 'missing' }]).missing, 1);
  const plan = delivery.build('Fictional article', [{ id: 'unsupported', mime: 'image/gif' }]);
  assert.throws(() => delivery.postImages(plan), /Unsupported image format/);
});

test('only image-bearing packages include the readable manifest', () => {
  assert.equal(delivery.postFilePaths([]).length,8);
  const files=delivery.postImages(delivery.build(body,[{...png,name:'photo.png'}, {...webp,name:'extra\nname.webp'}]));
  assert.equal(delivery.postFilePaths(files).at(-1),'assets.txt');
  assert.deepEqual(delivery.postImageText(files,'zh').trimEnd().split('\r\n').slice(1),[
    'assets/01.png | 已定位 | photo.png',
    'assets/02.webp | 待定位 | extra name.webp'
  ]);
});
