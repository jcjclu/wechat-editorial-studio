'use strict';
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {fileURLToPath,pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

async function main() {
  const launcher = pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','studio-template-p0-dev.html'))).href;
  const folder = await fs.mkdtemp(path.join(os.tmpdir(),'wes-folder-test-'));
  const alternateFolder = path.join(folder,'restore-only');
  const diskPath = name => path.join(folder,name);
  const read = name => fs.readFile(diskPath(name));
  const names = () => fs.readdir(folder);
  const records = async () => (await Promise.all((await names()).filter(name=>name.endsWith('.commit.json'))
    .map(async name=>(await read(name)).toString()))).filter(Boolean).map(data=>JSON.parse(data));
  const payload = id => 'wes-backup-'+id+'.json';
  const hash = data => createHash('sha256').update(data).digest('hex');
  const browser = await chromium.launch({executablePath:process.env.WES_CHROMIUM_PATH});
  const results = [];
  const errors = [];
  const onlineRequests = [];
  const pass = name => results.push({name,status:'PASS'});

  try {
    await fs.writeFile(diskPath('owner-file.txt'),'untouched');
    await fs.mkdir(alternateFolder);
    let activeWriters = 0;
    let maximumWriters = 0;
    let writingPayloads = 0;
    let unblockWriters;
    const bothWriting = new Promise(resolve=>{unblockWriters = resolve;});
    async function open(state = {}) {
      const context = await browser.newContext({offline:true,acceptDownloads:true});
      await context.route(/^https?:\/\//,route=>{
        onlineRequests.push(route.request().url());
        return route.abort();
      });
      state.picks = [];
      state.permissionRequests = [];
      state.permissionChecks = [];
      if (!state.unsupported) await context.exposeBinding('testFolder', async (_source, action, name, bytes, mode) => {
        assert(!name || /^wes-backup-[a-f0-9]{32}(\.commit)?\.json$/.test(name),name);
        if (action === 'pick') {
          state.picks.push(mode);
          return {};
        }
        if (action === 'permission') {
          state.permissionRequests.push(mode);
          return {permission:state.writePermission || 'granted'};
        }
        if (action === 'checkPermission') {
          state.permissionChecks.push(mode);
          return {permission:state.passivePermission || 'granted'};
        }
        if (state.revoked) return {error:'NotAllowedError'};
        const directory = state.alternateRestore && mode === 'read' ? alternateFolder : folder;
        const filePath = name ? path.join(directory,name) : null;
        if (action === 'ls') return {names:await fs.readdir(directory)};
        if (action === 'create') {
          await fs.writeFile(filePath,'',{flag:'wx'}).catch(error=>{if(error.code!=='EEXIST')throw error});
          return {};
        }
        if (action === 'write') {
          if (state.failCommit && name.endsWith('.commit.json')) return {error:'QuotaExceededError'};
          activeWriters++;
          maximumWriters = Math.max(maximumWriters,activeWriters);
          try {
            if (state.concurrent && !name.endsWith('.commit.json')) {
              if (++writingPayloads === 2) unblockWriters();
              await bothWriting;
            }
            const staged = filePath+'.temporary';
            await fs.writeFile(staged,Buffer.from(bytes,'base64'));
            await fs.rename(staged,filePath);
            return {};
          } finally {
            activeWriters--;
          }
        }
        try { return {base64:(await fs.readFile(filePath)).toString('base64')}; }
        catch (error) {
          if (error.code !== 'ENOENT') throw error;
          return {error:'NotFoundError'};
        }
      });
      await context.addInitScript(({unsupported,cancel,alternateRestore})=>{
        if (unsupported) {
          window.showDirectoryPicker = undefined;
          return;
        }
        window.showDirectoryPicker = async ({mode}) => {
          if (!navigator.userActivation.isActive) throw new DOMException('Gesture required','SecurityError');
          if (cancel) throw new DOMException('Picker cancelled','AbortError');
          await window.testFolder('pick',null,null,mode);
          async function disk(action,name,bytes) {
            const value = await window.testFolder(action,name,bytes,mode);
            if (value.error) throw new DOMException(value.error,value.error);
            return value;
          }
          return {
            name: alternateRestore && mode === 'read' ? 'Other read-only folder' : 'WES test folder',
            async queryPermission({mode:access}) {
              if (access !== mode) throw new DOMException('Permission mode mismatch','NotAllowedError');
              return (await disk('checkPermission')).permission;
            },
            async requestPermission({mode:access}) {
              if (!navigator.userActivation.isActive || access !== mode)
                throw new DOMException('Explicit write gesture required','SecurityError');
              return (await disk('permission')).permission;
            },
            async *entries() {
              for (const name of (await disk('ls')).names) yield [name,{kind:'file'}];
            },
            async getFileHandle(name,{create=false}={}) {
              if (create && mode !== 'readwrite') throw new DOMException('Read-only','NotAllowedError');
              await disk(create?'create':'read',name);
              return {
                async getFile() {
                  const {base64} = await disk('read',name);
                  return new File([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],name);
                },
                async createWritable() {
                  let buffer;
                  return {
                    async write(contents) {
                      buffer = btoa(String.fromCharCode(...new Uint8Array(await new Blob([contents]).arrayBuffer())));
                    },
                    close() { return disk('write',name,buffer); },
                    async abort() {}
                  };
                }
              };
            }
          };
        };
      },{unsupported:state.unsupported,cancel:state.cancel,alternateRestore:state.alternateRestore});
      const page = await context.newPage();
      if (state.clock) await page.clock.install();
      const track = p=>p.on('pageerror',error=>errors.push(error.message));
      track(page);
      context.on('page',track);
      await page.goto(launcher);
      await page.waitForFunction(()=>window.WESVisualAssets?.available());
      return {context,page,state};
    }

    async function nameDraft(page,title) {
      if (!await page.locator('#articleMeta').evaluate(el=>el.open))
        await page.locator('#articleMeta > summary').click();
      await page.locator('#title').fill(title);
      await page.locator('#saveDraft').click();
    }
    const tools = page => page.locator('#workspaceTools').click();
    const notice = page => page.locator('#workspaceFolderRestoreNotice').innerText();
    const done = (page,text,id='workspaceFolderNotice') => page.waitForFunction(({text,id})=>
      document.getElementById(id).textContent.includes(text),{text,id});
    async function save(page) {
      await page.locator('#workspaceFolderSave').click();
      await done(page,'工作区备份已保存并校验');
    }
    const choose = page => page.locator('#workspaceFolderOpen').click();
    const ready = page => page.waitForFunction(()=>!document.getElementById('workspaceRestore').disabled);
    const chosen = page => page.locator('#workspaceFolderChoices input:checked').inputValue();
    const pickVersion = (page,id) => page.locator(`#workspaceFolderChoices input[value="${id}"]`).click();

    const {context:origin,page:first} = await open();
    const title = 'Folder test – original draft';
    await nameDraft(first,title);
    const images = await Promise.all(['A','B'].map(async letter=>({
      name:letter+'.png',mimeType:'image/png',buffer:await fs.readFile(path.join(__dirname,'4x3-'+letter+'.png'))
    })));
    await first.locator('#assetFiles').setInputFiles(images);
    await first.waitForFunction(()=>WESPreviewAssets().length===2);
    await first.locator('#galleryAdd').click();
    for (const check of await first.locator('#galleryChoices input').all()) await check.check();
    await first.locator('#galleryInsert').click();
    await first.locator('#lock').click();
    const original = await first.evaluate(()=>({body:snapshot().body,ratio:snapshot().galleries[0].cards[0].ratio,
      bytes:WESPreviewAssets().map(asset=>asset.data)}));
    await tools(first);
    await save(first);
    const receipt = first.locator('#workspaceFolderNotice');
    assert.equal(await receipt.getAttribute('data-tone'),'success');
    assert.equal(await receipt.locator('strong').innerText(),'工作区备份已保存并校验');
    assert.match(await receipt.locator('span').innerText(),/WES test folder \/ wes-backup-/);
    assert.equal(await first.locator('#workspaceRecoveryFile').isVisible(),false);
    const [saved] = await records();
    assert.equal((await records()).length,1);
    const backup = await read(payload(saved.id));
    assert.equal(hash(backup),saved.sha256);
    assert.equal(backup.length,saved.bytes);
    assert.match(JSON.parse(backup).schema,/^wes-workspace-v[12]$/);
    assert.equal(await read('owner-file.txt').then(data=>data.toString()),'untouched');
    pass('Folder save writes the existing unified backup and verifies its bytes without changing unrelated files');
    await origin.close();

    const {context:fresh,page:reader} = await open();
    assert.notEqual(await reader.locator('#title').inputValue(),title);
    const freshTitle = await reader.locator('#title').inputValue();
    await tools(reader);
    await choose(reader);
    await ready(reader);
    assert.equal(await chosen(reader),saved.id);
    assert.match(await reader.locator('#workspaceFolderLabel').innerText(),/WES test folder · 1/);
    assert.equal(await reader.locator('#workspaceFolderChoices time').isVisible(),true);
    assert.equal(await reader.locator('#title').inputValue(),freshTitle);
    await reader.locator('#workspaceRestore').click();
    const link = reader.locator('#workspaceRecoveryDialog a[href^="#workspace="]');
    await link.waitFor();
    const opened = fresh.waitForEvent('page');
    await link.click();
    const copy = await opened;
    await copy.waitForFunction(()=>window.WESVisualAssets?.available()&&WESPreviewAssets().length===2);
    assert.match(copy.url(),/#workspace=/);
    assert.equal(await copy.locator('#title').inputValue(),title);
    const restored = await copy.evaluate(()=>({body:snapshot().body,ratio:snapshot().galleries[0].cards[0].ratio,
      bytes:WESPreviewAssets().map(asset=>asset.data)}));
    assert.deepEqual(restored,original);
    assert(await copy.locator('#body').evaluate(input=>input.readOnly));
    assert.equal(await reader.locator('#title').inputValue(),freshTitle);
    const [post] = await Promise.all([copy.waitForEvent('download'),copy.evaluate(()=>$('exportPost').click())]);
    const zip = await fs.readFile(await post.path());
    assert.equal(zip.readUInt32LE(0),0x04034b50);
    assert(zip.includes(Buffer.from(original.body)));
    assert(images.every(image=>zip.includes(image.buffer)));
    pass('Fresh browser context restores text, Source Lock, gallery and original image bytes, then exports a full Post ZIP');
    const incomplete = JSON.parse(backup);
    incomplete.groups[incomplete.drafts.active].assets.pop();
    await reader.locator('#workspaceRecoveryFile').setInputFiles({
      name:'incomplete.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(incomplete))
    });
    await ready(reader);
    await reader.locator('#workspaceRestore').click();
    await link.waitFor();
    const partialOpened = fresh.waitForEvent('page');
    await link.click();
    const partial = await partialOpened;
    await partial.waitForFunction(()=>window.WESVisualAssets?.available());
    await tools(partial);
    const diskBeforePartial = await names();
    await partial.locator('#workspaceFolderSave').click();
    await done(partial,'有缺失或无法读取的图片');
    assert.deepEqual(await names(),diskBeforePartial);
    assert(await partial.locator('#workspaceBackup').isEnabled());
    pass('Folder save refuses missing gallery assets and leaves portable partial backup available');
    await fresh.close();

    const interrupted = await open({failCommit:true});
    await nameDraft(interrupted.page,'Interrupted save');
    await tools(interrupted.page);
    await interrupted.page.locator('#workspaceFolderSave').click();
    await done(interrupted.page,'可用空间不足');
    assert.equal((await records()).length,1,'empty commit marker is not a recorded version');
    assert.deepEqual(await read(payload(saved.id)),backup);
    await choose(interrupted.page);
    await ready(interrupted.page);
    assert.equal(await chosen(interrupted.page),saved.id);
    assert.match(await notice(interrupted.page),/跳过/);
    assert.equal(await interrupted.page.locator('#workspaceFolderRestoreNotice').getAttribute('data-tone'),'warning');
    pass('Interrupted commit leaves prior snapshot recoverable and reports ignored incomplete files');
    await interrupted.context.close();

    const revoked = await open({revoked:true});
    await tools(revoked.page);
    const before = await names();
    await revoked.page.locator('#workspaceFolderSave').click();
    await done(revoked.page,'无法访问');
    assert.deepEqual(await names(),before);
    revoked.state.revoked = false;
    await choose(revoked.page);
    await ready(revoked.page);
    assert.equal(await chosen(revoked.page),saved.id);
    pass('Permission refusal preserves the directory and recovery works after access returns');
    await revoked.context.close();

    const writers = await Promise.all([open({concurrent:true}),open({concurrent:true})]);
    for (const [index,{page}] of writers.entries()) {
      await nameDraft(page,'Independent draft '+index);
      await tools(page);
    }
    await Promise.all(writers.map(({page})=>save(page)));
    assert(maximumWriters >= 2);
    const savedByBoth = (await records()).filter(record=>record.id!==saved.id);
    assert.equal(savedByBoth.length,2);
    const savedNames = await Promise.all(savedByBoth.map(async record=>JSON.parse(await read(payload(record.id))).drafts.drafts[0].state.title));
    assert.deepEqual(savedNames.sort(),['Independent draft 0','Independent draft 1']);
    assert.deepEqual(await read(payload(saved.id)),backup);
    const newest = savedByBoth.sort((a,b)=>Date.parse(b.created)-Date.parse(a.created)||a.id.localeCompare(b.id))[0];
    const corrupted = await read(payload(newest.id));
    corrupted[0] ^= 1;
    await fs.writeFile(diskPath(payload(newest.id)),corrupted);
    const verify = writers[0].page;
    await choose(verify);
    await ready(verify);
    assert.notEqual(await chosen(verify),newest.id);
    assert.equal(await verify.locator('#workspaceFolderChoices input').count(),3);
    await verify.locator('#workspaceFolderChoices input:checked').press('ArrowDown');
    await ready(verify);
    assert.equal(await chosen(verify),saved.id);
    await pickVersion(verify,newest.id);
    await done(verify,'备份校验失败','workspaceFolderRestoreNotice');
    assert(await verify.locator('#workspaceRestore').isDisabled());
    await pickVersion(verify,saved.id);
    await ready(verify);
    pass('Concurrent writers keep independent versions, digest damage falls back, and selecting a damaged version blocks restore');
    await Promise.all(writers.map(({context})=>context.close()));

    const cancelled = await open({cancel:true});
    await tools(cancelled.page);
    const after = await names();
    await cancelled.page.locator('#workspaceFolderSave').click();
    await done(cancelled.page,'已取消');
    assert.deepEqual(await names(),after);
    await cancelled.context.close();
    const unsupported = await open({unsupported:true});
    await tools(unsupported.page);
    assert(!await unsupported.page.locator('#workspaceFolderSave').isVisible());
    assert(await unsupported.page.locator('#workspaceBackup').isEnabled());
    const filePicker = unsupported.page.waitForEvent('filechooser');
    await unsupported.page.locator('#workspaceOpenJson').click();
    await (await filePicker).setFiles({name:'verification.commit.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))});
    await done(unsupported.page,'这是校验记录','workspaceRecoverySummary');
    assert(await unsupported.page.locator('#workspaceRestore').isDisabled());
    await unsupported.page.locator('#workspaceRecoveryFile').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:backup});
    await ready(unsupported.page);
    pass('Picker cancellation writes nothing and browsers without folder access still use portable JSON');
    await unsupported.page.locator('#workspaceClose').click();

    await unsupported.page.setViewportSize({width:390,height:720});
    for (const draft of ['Protected draft','Disposable draft','Current draft']) {
      unsupported.page.once('dialog',dialog=>dialog.accept(draft));
      await unsupported.page.locator('#newDraft').evaluate(node=>node.click());
      if (draft==='Protected draft' && !await unsupported.page.locator('#body').evaluate(input=>input.readOnly))
        await unsupported.page.locator('#lock').evaluate(node=>node.click());
    }
    await unsupported.page.locator('#manageDrafts').evaluate(node=>node.click());
    const close = unsupported.page.locator('#batchDraftClose');
    assert.equal(await close.getAttribute('aria-label'),'关闭');
    const icon = await close.locator('svg').boundingBox();
    const control = await close.boundingBox();
    assert.equal(control.width,control.height);
    assert(Math.abs(icon.x+icon.width/2-control.x-control.width/2)<1);
    assert(Math.abs(icon.y+icon.height/2-control.y-control.height/2)<1);
    const protectedRow = unsupported.page.locator('.batch-row').filter({hasText:'Protected draft'});
    const disposable = unsupported.page.locator('.batch-row').filter({hasText:'Disposable draft'});
    assert(await protectedRow.locator('input').isDisabled());
    await disposable.locator('input').check();
    assert(!await unsupported.page.locator('#batchDraftWarning').isHidden());
    const remove = unsupported.page.locator('#batchDraftDelete');
    const dangerColors = [];
    for (const theme of ['light','dark']) {
      await unsupported.page.evaluate(theme=>WESAppearance.set(theme),theme);
      dangerColors.push(await remove.evaluate(node=>getComputedStyle(node).color));
      assert(await unsupported.page.locator('#batchDraftDialog').evaluate(node=>node.scrollWidth<=node.clientWidth+1));
    }
    assert.notEqual(dangerColors[0],dangerColors[1]);
    unsupported.page.once('dialog',dialog=>dialog.dismiss());
    await remove.click();
    assert.equal(await disposable.count(),1);
    await close.click();
    assert.equal(await unsupported.page.locator('#batchDraftDialog').evaluate(node=>node.open),false);
    pass('Narrow draft manager has a centered close icon, protected drafts and visible destructive intent in both themes');

    for (const name of [payload(saved.id),`wes-backup-${saved.id}.commit.json`])
      await fs.copyFile(diskPath(name),path.join(alternateFolder,name));
    const {context:session,page:connected,state:connection} = await open({alternateRestore:true});
    const connectionLabel = connected.locator('#workspaceFolderConnectionLabel');
    const disconnect = connected.locator('#workspaceFolderDisconnect');
    const saveToFolder = connected.locator('#workspaceFolderSave');
    const initialFiles = await names();
    await tools(connected);
    assert(await disconnect.isHidden());
    await save(connected);
    assert.match(await connectionLabel.innerText(),/WES test folder/);
    assert.equal((await names()).length,initialFiles.length+2);
    assert.deepEqual(connection.picks,['readwrite']);
    await connected.locator('#workspaceClose').click();
    const afterFirst = await names();
    await nameDraft(connected,'Changed with browser save only');
    await tools(connected);
    assert.deepEqual(await names(),afterFirst);
    await choose(connected);
    await ready(connected);
    assert.match(await connected.locator('#workspaceFolderLabel').innerText(),/Other read-only folder/);
    assert.match(await connectionLabel.innerText(),/WES test folder/);
    const restoreFiles = await fs.readdir(alternateFolder);
    await save(connected);
    assert.deepEqual(connection.picks,['readwrite','read']);
    assert.deepEqual(connection.permissionRequests,['readwrite']);
    assert.equal((await names()).length,afterFirst.length+2);
    assert.deepEqual(await fs.readdir(alternateFolder),restoreFiles);
    pass('Repeated explicit save reuses the verified target, even after browsing a different restore folder');

    const beforeInterruptedRetry = await records();
    connection.failCommit = true;
    await saveToFolder.click();
    await done(connected,'可用空间不足');
    assert.deepEqual(await records(),beforeInterruptedRetry);
    assert(await disconnect.isVisible());
    connection.failCommit = false;
    pass('An interrupted save in the connected folder leaves the verified version history intact for retry');

    connection.writePermission = 'denied';
    const afterSecond = await names();
    await saveToFolder.click();
    await done(connected,'无法访问');
    assert(await disconnect.isHidden());
    assert(await connected.locator('#workspaceBackup').isEnabled());
    assert.deepEqual(connection.picks,['readwrite','read']);
    assert.deepEqual(connection.permissionRequests,['readwrite','readwrite','readwrite']);
    assert.deepEqual(await names(),afterSecond);
    connection.writePermission = 'granted';
    await save(connected);
    assert.deepEqual(connection.picks,['readwrite','read','readwrite']);
    pass('Revoked connection clears after explicit denial, preserves all files and can be reselected');

    const afterRecovery = await names();
    await connected.setViewportSize({width:390,height:780});
    await connected.locator('#uiLanguage').selectOption('fr',{force:true});
    assert.match(await connectionLabel.innerText(),/Dossier connecté.*WES test folder/);
    assert.equal(await disconnect.innerText(),'Déconnecter');
    assert(await connected.locator('#workspaceRecoveryDialog').evaluate(node=>node.scrollWidth<=node.clientWidth+1));
    const warningStyle = () => disconnect.evaluate(node => {
      const style = getComputedStyle(node), sample = document.createElement('span');
      sample.style.color = 'var(--wes-warningText,#814600)';
      sample.style.backgroundColor = 'var(--wes-warningSurface,#fff2dd)';
      node.append(sample);
      const warning = getComputedStyle(sample);
      const result = {
        actual:[style.color,style.backgroundColor,style.borderTopColor],
        expected:[warning.color,warning.backgroundColor,warning.color]
      };
      sample.remove();
      return result;
    });
    for (const theme of ['light','dark']) {
      await connected.evaluate(theme=>WESAppearance.set(theme),theme);
      await connected.locator('#workspaceRecoveryTitle').hover();
      const idle = await warningStyle();
      assert.notDeepEqual(idle.actual,idle.expected);
      await disconnect.hover();
      const hovered = await warningStyle();
      assert.deepEqual(hovered.actual,hovered.expected);
      await connected.locator('#workspaceRecoveryTitle').hover();
      await disconnect.press('Shift+Tab');
      await connected.keyboard.press('Tab');
      assert(await disconnect.evaluate(node=>node.matches(':focus-visible')));
      const focused = await warningStyle();
      assert.deepEqual(focused.actual,focused.expected);
      await connected.locator('#workspaceRecoveryTitle').focus();
    }
    pass('Disconnect uses theme warning colors on hover and keyboard focus in light and dark mode');
    await disconnect.press('Enter');
    assert(await disconnect.isHidden());
    assert(await saveToFolder.evaluate(node=>document.activeElement===node));
    assert.deepEqual(await names(),afterRecovery);
    await connected.locator('#uiLanguage').selectOption('zh',{force:true});
    await save(connected);
    await connected.reload();
    await tools(connected);
    assert(await disconnect.isHidden());
    assert.equal(await saveToFolder.innerText(),'保存备份到文件夹');
    assert.deepEqual(connection.picks,['readwrite','read','readwrite','readwrite']);
    await session.close();
    pass('Disconnect and reload clear the in-tab destination while leaving verified backups on disk');

    const originPrivate = await browser.newContext({offline:true});
    await originPrivate.addInitScript(() => {
      window.showDirectoryPicker = async () => {
        if (!navigator.userActivation.isActive) throw new DOMException('Gesture required','SecurityError');
        return (await navigator.storage.getDirectory()).getDirectoryHandle('wes-session-check',{create:true});
      };
    });
    const opfs = await originPrivate.newPage();
    opfs.on('pageerror',error=>errors.push(error.message));
    // This Chromium configuration exposes OPFS at a secure loopback origin, but refuses it at file:.
    // Playwright fulfills the test page directly while the browser remains offline.
    const privateOrigin = 'http://127.0.0.1:7777/wes-session.html';
    await opfs.route(privateOrigin,route=>route.fulfill({
      path:fileURLToPath(launcher),
      contentType:'text/html; charset=utf-8'
    }));
    await opfs.goto(privateOrigin);
    await opfs.waitForFunction(()=>window.WESVisualAssets?.available());
    await tools(opfs);
    await save(opfs);
    await save(opfs);
    const privateFolder = await opfs.evaluate(async () => {
      const handle = await (await navigator.storage.getDirectory()).getDirectoryHandle('wes-session-check');
      const {records,skipped} = await WESWorkspaceFolder.list(handle);
      for (const record of records) await WESWorkspaceFolder.read(handle,record);
      return {native:handle instanceof FileSystemDirectoryHandle,count:records.length,skipped};
    });
    assert.deepEqual(privateFolder,{native:true,count:2,skipped:0});
    await opfs.reload();
    await tools(opfs);
    assert(await opfs.locator('#workspaceFolderDisconnect').isHidden());
    await choose(opfs);
    await ready(opfs);
    assert.equal(await opfs.locator('#workspaceFolderChoices input').count(),2);
    await originPrivate.close();
    pass('Chromium private filesystem verifies two native-handle writes and reads them again after reload');

    const {context:autoContext,page:autoPage,state:autoState} = await open({clock:true});
    const ticker = autoPage.locator('#workspaceFolderAutoToggle');
    const autoNotice = autoPage.locator('#workspaceFolderAutoStatus');
    const toast = autoPage.locator('#workspaceFolderAutoToast');
    const autoClose = autoPage.locator('#workspaceClose');
    const total = async () => (await records()).length;
    const autoBaseline = await total();
    await tools(autoPage);
    assert(await ticker.isDisabled());
    await save(autoPage);
    assert(!await ticker.isChecked());
    assert.equal(await total(),autoBaseline+1);
    await autoPage.clock.fastForward(120000);
    assert.deepEqual(autoState.permissionChecks,[]);
    await ticker.check();
    await autoClose.click();
    await autoPage.clock.fastForward(120000);
    await autoPage.waitForFunction(()=>!document.getElementById('workspaceFolderSave').disabled);
    assert.equal(await total(),autoBaseline+1);
    pass('Folder auto backup starts off and skips a snapshot already verified by manual save');

    await nameDraft(autoPage,'Synthetic quiet-window check 1');
    await autoPage.clock.fastForward(119000);
    await nameDraft(autoPage,'Synthetic quiet-window check 2');
    await autoPage.clock.fastForward(119000);
    assert.equal(await total(),autoBaseline+1);
    await autoPage.clock.runFor(1000);
    await autoPage.waitForFunction(()=>document.getElementById('workspaceFolderAutoStatus').textContent.includes('1/10'));
    assert.equal(await total(),autoBaseline+2);
    pass('A subsequent edit restarts the two-minute quiet window before verified writing');

    autoState.passivePermission = 'prompt';
    await nameDraft(autoPage,'Synthetic permission prompt');
    await autoPage.clock.fastForward(120000);
    await autoPage.waitForFunction(()=>document.getElementById('workspaceFolderAutoStatus').textContent.includes('重新确认目录权限'));
    assert.equal(await total(),autoBaseline+2);
    assert.deepEqual(autoState.permissionRequests,[]);
    assert(!await ticker.isChecked());
    autoState.passivePermission = 'granted';
    await tools(autoPage);
    await save(autoPage);
    await ticker.check();
    await autoClose.click();
    pass('A background permission check pauses and a manual save reauthorizes without consuming the automatic count');

    autoState.failCommit = true;
    await nameDraft(autoPage,'Synthetic failed automatic write');
    await autoPage.clock.fastForward(120000);
    await autoPage.waitForFunction(()=>document.getElementById('workspaceFolderAutoStatus').textContent.includes('快照校验或写入失败'));
    assert.equal(await total(),autoBaseline+3);
    autoState.failCommit = false;
    await tools(autoPage);
    await ticker.check();
    await autoClose.click();
    await autoPage.clock.fastForward(120000);
    await autoPage.waitForFunction(()=>document.getElementById('workspaceFolderAutoStatus').textContent.includes('2/10'));
    assert.equal(await total(),autoBaseline+4);
    pass('An interrupted automatic write keeps prior records and does not advance the count');

    for (let count=3;count<=10;count++) {
      if (count===3) {
        await autoPage.locator('#assetFiles').setInputFiles(images[0]);
        await autoPage.waitForFunction(()=>WESAssetBackupState()==='ready'&&WESPreviewAssets().length===1&&!dirty);
      } else await nameDraft(autoPage,'Synthetic verified automatic backup '+count);
      await autoPage.clock.fastForward(120000);
      await autoPage.waitForFunction(count=>document.getElementById('workspaceFolderAutoStatus').textContent.includes(count+'/10'),count);
    }
    assert.equal(await total(),autoBaseline+12);
    await toast.waitFor();
    assert.match(await toast.innerText(),/已暂停 · 10\/10/);
    assert(!await autoPage.locator('#workspaceRecoveryDialog').isVisible());
    await autoPage.locator('#workspaceFolderAutoView').click();
    assert(await autoNotice.isVisible());
    assert.match(await autoNotice.innerText(),/已暂停 · 10\/10/);
    assert(await toast.isHidden());
    assert(await ticker.isDisabled() && !await ticker.isChecked());
    await save(autoPage);
    assert.equal(await total(),autoBaseline+13);
    await autoClose.click();
    await nameDraft(autoPage,'Synthetic edit after the session limit');
    await autoPage.clock.fastForward(240000);
    assert.equal(await total(),autoBaseline+13);
    assert(await toast.isHidden());
    assert.match(await autoPage.locator('#storageState').innerText(),/当前草稿已保存/);
    await autoPage.reload();
    await tools(autoPage);
    assert(await ticker.isDisabled() && !await ticker.isChecked());
    assert(await autoNotice.isHidden());
    await autoContext.close();
    pass('Ten verified auto snapshots pause once, retain the panel status and leave manual and browser save available');

    const {context:conflictContext,page:conflictPage,state:conflictState} = await open({clock:true});
    await tools(conflictPage);
    await save(conflictPage);
    await conflictPage.locator('#workspaceFolderAutoToggle').check();
    await conflictPage.locator('#workspaceClose').click();
    await nameDraft(conflictPage,'Changed before disconnect');
    await tools(conflictPage);
    await conflictPage.locator('#workspaceFolderDisconnect').click();
    const disconnectBaseline = await total();
    await conflictPage.clock.fastForward(120000);
    assert.deepEqual(conflictState.permissionChecks,[]);
    assert.equal(await total(),disconnectBaseline);
    pass('Disconnect cancels a queued automatic snapshot and the per-tab permission check');
    await save(conflictPage);
    await conflictPage.locator('#workspaceFolderAutoToggle').check();
    await conflictPage.locator('#workspaceClose').click();
    const peer = await conflictContext.newPage();
    await peer.goto(launcher);
    const conflictBaseline = await total();
    await nameDraft(peer,'Changed in another tab');
    await conflictPage.waitForFunction(()=>document.getElementById('workspaceFolderAutoStatus').textContent.includes('发生冲突'));
    await conflictPage.clock.fastForward(120000);
    assert.deepEqual(conflictState.permissionChecks,[]);
    assert.equal(await total(),conflictBaseline);
    await conflictContext.close();
    pass('A same-workspace save from another tab pauses before any background permission check or disk write');

    assert.deepEqual(errors,[]);
    assert.deepEqual(onlineRequests,[]);
    console.log(JSON.stringify({chromium:browser.version(),protocol:'file: and intercepted loopback (OPFS)',offline:true,folder:'temporary OS files and native browser-private filesystem handles through simulated pickers',results},null,2));
  } finally {
    await browser.close();
    await fs.rm(folder,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
