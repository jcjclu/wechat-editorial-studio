'use strict';

const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

function fingerprint(bundle) {
  // The format stamps every exported bundle with a fresh creation time.
  const {created, ...content} = bundle;
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

async function main() {
  const launcher = pathToFileURL(path.resolve(process.argv[2] ||
    path.join(__dirname, '..', 'studio-template-p0-dev.html'))).href;
  const browser = await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
  const lockName = 'wes-test-autosave-folder';
  const results = [];
  const online = [];
  const errors = [];
  async function createContext() {
    const context = await browser.newContext({offline:true, acceptDownloads:true});
    await context.route(/^https?:\/\//,route=>{
      online.push(route.request().url());
      return route.abort();
    });
    context.on('page',page=>page.on('pageerror',error=>errors.push(error.message)));
    return context;
  }
  async function open(context) {
    const page = await context.newPage();
    await page.goto(launcher);
    await page.waitForFunction(()=>window.WESVisualAssets?.available());
    return page;
  }
  async function exportWorkspace(page) {
    await page.locator('#workspaceTools').click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#workspaceBackup').click()
    ]);
    const bytes = await fs.readFile(await download.path());
    await page.locator('#workspaceClose').click();
    return {bundle:JSON.parse(bytes), bytes:bytes.length};
  }

  try {
    const first = await createContext();
    const page = await open(first);
    const before = await exportWorkspace(page);
    const repeated = await exportWorkspace(page);
    assert.notEqual(before.bundle.created,repeated.bundle.created);
    assert.equal(fingerprint(before.bundle),fingerprint(repeated.bundle));

    await page.locator('#articleMeta > summary').click();
    await page.locator('#title').fill('Synthetic autosave feasibility check');
    await page.locator('#articleMeta > summary').click();
    const edited = await exportWorkspace(page);
    assert.notEqual(fingerprint(repeated.bundle),fingerprint(edited.bundle));
    assert.equal(edited.bundle.drafts.drafts.find(draft=>draft.id===edited.bundle.drafts.active).state.title,
      'Synthetic autosave feasibility check');

    await page.locator('#assetFiles').setInputFiles(path.join(__dirname,'4x3-A.png'));
    await page.waitForFunction(()=>WESPreviewAssets().length===1);
    const withImage = await exportWorkspace(page);
    assert.notEqual(fingerprint(edited.bundle),fingerprint(withImage.bundle));
    const activeDraft = bundle => bundle.drafts.drafts.find(draft=>draft.id===bundle.drafts.active);
    assert.equal(activeDraft(edited.bundle).state.body,activeDraft(withImage.bundle).state.body);
    const [storedImage] = Object.values(withImage.bundle.groups).flatMap(group=>group.assets);
    assert(activeDraft(withImage.bundle).state.assetAnchors.some(anchor=>anchor.assetId===storedImage.id));
    const inputImage = await fs.readFile(path.join(__dirname,'4x3-A.png'));
    assert.deepEqual(Buffer.from(storedImage.data.split(',')[1],'base64'),inputImage);
    results.push({name:'Existing exports admit a timestamp-independent fingerprint that detects draft and original-image changes',
      status:'PASS', bytes:{base:before.bytes,afterTitle:edited.bytes,afterImage:withImage.bytes}});

    const sameContext = await open(first);
    const independent = await open(await createContext());
    await page.evaluate(name=>new Promise((resolve,reject)=>{
      navigator.locks.request(name,()=>{
        resolve();
        return new Promise(()=>{});
      }).catch(reject);
    }), lockName);
    const canAcquire = peer => peer.evaluate(name=>
      navigator.locks.request(name,{ifAvailable:true},lock=>Boolean(lock)), lockName);
    assert.equal(await canAcquire(sameContext),false);
    assert.equal(await canAcquire(independent),true);
    await page.close();
    await sameContext.evaluate(name=>
      navigator.locks.request(name,{signal:AbortSignal.timeout(5000)},()=>{}), lockName);
    results.push({name:'Browser lock excludes a same-context tab, releases when its owner closes, and does not exclude a separate storage context',
      status:'PASS'});

    assert.deepEqual(errors,[]);
    assert.deepEqual(online,[]);
    console.log(JSON.stringify({chromium:browser.version(),protocol:'file:',offline:true,results},null,2));
  } finally {
    await browser.close();
  }
}

main().catch(error=>{console.error(error);process.exitCode=1;});
