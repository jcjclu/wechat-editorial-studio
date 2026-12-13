'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');

const next = path.resolve(process.argv[2] || path.join(__dirname, '../studio-template-p0-dev.html'));
const previous = path.resolve(process.argv[3] || path.join(__dirname, '../../WES_Preview27_Workspace_2026-12-13/WES-Preview27.html'));

const ready = page => page.waitForFunction(() => WESVisualAssets.available());
async function open(page, filename) {
  await page.goto(pathToFileURL(filename).href);
  await ready(page);
}
async function download(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator(selector).click()]);
  return fs.readFile(await file.path());
}
async function article(page) {
  return page.evaluate(() => {
    const { title,digest,body,locked,blockIds } = snapshot();
    return { title,digest,body,locked,blockIds,mediaPlan:active().mediaPlan,
      versions:active().versions.map(v=>v.label),
      assets:WESPreviewAssets().map(a=>({name:a.name,data:a.data,anchor:a.anchor})) };
  });
}
async function restore(page, context, backup) {
  await page.locator('#workspaceTools').click();
  await page.locator('#workspaceRecoveryFile').setInputFiles({ name:'workspace.json', mimeType:'application/json', buffer:backup });
  await page.locator('#workspaceRestore').click();
  const link = page.locator('#workspaceRecoveryDialog a[href^="#workspace="]');
  await link.waitFor();
  const copy = await context.newPage();
  await copy.goto(await link.evaluate(n => n.href));
  await ready(copy);
  return copy;
}

async function run() {
  const browser = await chromium.launch({ executablePath:process.env.WES_CHROMIUM_PATH });
  const errors = [], results = [];
  const pass = name => results.push({ name, status:'PASS' });
  try {
    const context = await browser.newContext({ offline:true, viewport:{ width:1390, height:890 } });
    context.on('weberror', err => errors.push(String(err.error())));
    const old = await context.newPage();
    await open(old, previous);
    await old.locator('#navQA').click();
    await old.selectOption('#qaProfile','organization');
    await old.locator('#qaPostSwitch').click();
    await old.fill('#qaCollection','Legacy collection');
    await old.check('#qa_collection');
    await old.locator('#qaClose').click();
    await old.locator('#navTemplates').click();
    await old.selectOption('#recipeSelect','GEN-T02');
    old.once('dialog', d=>d.accept());
    await old.locator('#recipeCreate').click();
    await old.waitForFunction(() => active().mediaPlan?.length===2 && !dirty);
    await old.locator('#lock').click();
    await old.locator('#assetFiles').setInputFiles(path.join(__dirname,'4x3-A.png'));
    await old.waitForFunction(() => WESPreviewAssets().length===1 && WESAssetBackupState()==='ready');
    await old.locator('#assetAnchor').evaluate(node => node.click());
    await old.waitForFunction(() => WESPreviewAssets()[0].anchor);
    await old.locator('#historyMenu > summary').click();
    old.once('dialog', d=>d.accept('Before public QA'));
    await old.locator('#saveVersion').click();
    const before = await article(old);
    assert.deepEqual(before.versions,['Before public QA']);
    await old.locator('#workspaceTools').click();
    const archive = await download(old,'#workspaceBackup');
    assert.equal(JSON.parse(archive).preferences.qaProfile,'organization');

    const candidate = await context.newPage();
    await open(candidate,next);
    const copy = await restore(candidate,context,archive);
    assert.deepEqual(await article(copy),before);
    await copy.locator('#navQA').click();
    await copy.locator('#qaPostSwitch').click();
    assert.match(await copy.locator('#qaPostHeading').innerText(),/0\/2/);
    assert.equal(await copy.locator('#qaCollection,#qaProfile').count(),0);
    await copy.locator('#qaClose').click();
    pass('Real Preview 27 organization workspace restores lock snapshot, text, history, media slots and anchored image');

    await copy.locator('#workspaceTools').click();
    const currentBackup = await download(copy,'#workspaceBackup');
    assert(!Object.hasOwn(JSON.parse(currentBackup).preferences,'qaProfile'));
    const rollback = await context.newPage();
    await open(rollback,previous);
    const rolledBack = await restore(rollback,context,currentBackup);
    assert.deepEqual(await article(rolledBack),before);
    pass('New workspaces omit the retired preference and an actual Preview 27 rollback preserves draft data');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({chromium:browser.version(),results},null,2));
  } finally { await browser.close(); }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
