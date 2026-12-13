'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

async function main() {
  const launcher = pathToFileURL(path.resolve(process.argv[2] ||
    path.join(__dirname,'..','studio-template-p0-dev.html'))).href;
  const browser = await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
  const context = await browser.newContext({offline:true,viewport:{width:1250,height:850}});
  const page = await context.newPage();
  const results = [], errors = [], external = [];
  const pass = name => results.push({name,status:'PASS'});
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',req=>{if(/^https?:/.test(req.url()))external.push(req.url());});
  const body = page.locator('#body');
  const snapshot = () => page.evaluate(()=>window.snapshot());
  async function reset(text,options={}) {
    await page.evaluate(({text,options})=>{
      restore({...window.snapshot(),title:'Synthetic title',digest:'Synthetic summary',body:text,roles:{},
        marks:{},locked:null,selected:0,blockIds:text.split('\n').map(()=>uid()),assetAnchors:[],galleries:[],
        inlineVersion:undefined,inlineMarks:undefined,style:undefined,...options});
      history=[];future=[];buttons();
    },{text,options});
  }
  async function fullText() {
    await page.locator('#sourcetab').click();
    assert(await body.isVisible());
  }
  async function clearBy(key) {
    await body.press('Control+a');
    assert(await body.evaluate(input=>input.selectionStart===0&&input.selectionEnd===input.value.length));
    await body.press(key);
  }

  try {
    page.setDefaultTimeout(7500);
    await page.goto(launcher);
    await page.waitForFunction(()=>window.WESVisualAssets?.available());
    await page.locator('#uiLanguage').selectOption('en',{force:true});

    for (const [key,text] of [['Delete','”'],['Backspace','Styled first line\nEmoji 👩‍💻 and a final ”']]) {
      await reset(text,{roles:{0:'heading'},marks:{0:[[0,1]]},
        style:{global:{size:16},blocks:{0:{align:'center',rules:1}},leading:1}});
      const before = await snapshot();
      await fullText();
      await clearBy(key);
      assert.equal(await body.inputValue(),'');
      const cleared = await snapshot();
      assert.equal(cleared.body,'');
      assert.equal(cleared.blockIds.length,1);
      assert.deepEqual(cleared.roles,{});
      assert.deepEqual(cleared.marks,{});
      assert.deepEqual(cleared.style,{global:{size:16},blocks:{},leading:0});
      assert.equal(cleared.title,before.title);
      assert.equal(cleared.digest,before.digest);
      assert.equal(cleared.template,before.template);
      await body.press('Control+z');
      assert.deepEqual(await snapshot(),before);
      await body.press('Control+Shift+z');
      assert.equal(await body.inputValue(),'');
      assert.equal(await body.evaluate(input=>input.selectionStart+input.selectionEnd),0);
    }
    pass('Delete and Backspace clear styled punctuation or multiline text in one undoable edit');

    await reset('Styled first\nOrdinary second\nLast',{style:{global:{},blocks:{0:{align:'center'}},leading:0}});
    await fullText();
    await body.evaluate(input=>{input.focus();input.setSelectionRange(0,input.value.lastIndexOf('Last'));});
    await body.press('Delete');
    assert.equal(await body.inputValue(),'Styled first\nOrdinary second\nLast');
    assert.match(await page.locator('#status').innerText(),/Complex edit intersects formatting/);
    pass('A partial cross-paragraph edit still uses the existing formatting protection');

    await reset('Image anchor text\nGallery anchor text');
    await page.locator('#assetFiles').setInputFiles(['4x3-A.png','4x3-B.png'].map(file=>path.join(__dirname,file)));
    await page.waitForFunction(()=>WESPreviewAssets().length===2&&WESAssetBackupState()==='ready');
    await page.locator('#assetAnchor').evaluate(node=>node.click());
    await page.locator('#galleryAdd').click();
    for(const input of await page.locator('#galleryChoices input').all())await input.check();
    await page.locator('#galleryInsert').click();
    const mediaState = () => page.evaluate(()=>({records:WESVisualAssets.read(),bytes:WESPreviewAssets().map(asset=>asset.data)}));
    const withMedia = await snapshot();
    const original = await mediaState();
    assert.equal(withMedia.galleries.length,1);
    assert(original.records[0].anchor);
    await fullText();
    await body.press('End');
    await body.press('!');
    assert.notEqual(await body.inputValue(),withMedia.body);
    assert.deepEqual((await snapshot()).galleries,withMedia.galleries);
    await body.press('Control+z');
    assert.equal(await body.inputValue(),withMedia.body);
    await clearBy('Delete');
    const withoutText = await snapshot();
    const detached = await mediaState();
    assert.equal(withoutText.body,'');
    assert.deepEqual(withoutText.galleries,withMedia.galleries);
    assert.deepEqual(detached.bytes,original.bytes);
    assert(detached.records.every(asset=>asset.anchor===null));
    assert(withoutText.assetAnchors.every(asset=>asset.status==='unplaced'));
    await body.press('Control+z');
    assert.deepEqual(await snapshot(),withMedia);
    assert.deepEqual(await mediaState(),original);
    await body.press('Control+Shift+z');
    assert.equal(await body.inputValue(),'');
    assert.deepEqual(await mediaState(),detached);
    await page.waitForFunction(()=>WESAssetBackupState()==='ready'&&!dirty);
    await page.reload();
    await page.waitForFunction(()=>window.WESVisualAssets?.available());
    await fullText();
    assert.equal(await body.inputValue(),'');
    assert.deepEqual((await snapshot()).galleries,withMedia.galleries);
    assert.deepEqual(await mediaState(),detached);
    pass('Gallery drafts accept text edits and clear the body while preserving media bytes, undo and saved reload state');

    await reset('Source Lock text\nkeep this line');
    await page.locator('#lock').click();
    await fullText();
    assert(await body.evaluate(input=>input.readOnly));
    const lockedDraft = await snapshot();
    await clearBy('Delete');
    await clearBy('Backspace');
    assert.deepEqual(await snapshot(),lockedDraft);
    assert.equal(await body.inputValue(),lockedDraft.body);
    pass('Source Lock still blocks Delete and Backspace');

    assert.deepEqual(external,[]);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({chromium:browser.version(),protocol:'file:',offline:true,results},null,2));
  } finally {await browser.close();}
}

main().catch(error=>{console.error(error);process.exitCode=1;});
