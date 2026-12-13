'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

async function run() {
  const name = process.argv[2] || path.join(__dirname, '../studio-template-p0-dev.html');
  const html = await fs.readFile(name);
  const server = http.createServer((request, response) => {
    response.writeHead(request.url === '/' ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(request.url === '/' ? html : '');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const launch = process.env.WES_CHROMIUM_PATH ? { executablePath: process.env.WES_CHROMIUM_PATH } : {};
  const browser = await chromium.launch(launch);
  const cases = [
    { name: 'native estimate', locale: 'zh', native: true },
    { name: 'normal estimate', locale: 'en', usage: 24, quota: 64, remaining: '40 MiB' },
    { name: 'split estimate', locale: 'zh', usage: 24, quota: 64, remaining:'40 MiB', details:{indexedDB:10485760,caches:5242880,fileSystem:4194304} },
    { name: 'inconsistent details', locale: 'en', usage: 24, quota:64, remaining:'40 MiB', details:{indexedDB:30000000} },
    { name: 'zero quota', locale:'en', usage:0, quota:0, remaining:'0 B', warning:/estimated space is low/i },
    { name: 'low estimate', locale: 'fr', usage: 15, quota: 16, remaining: '1 Mio', warning: /espace estimé est faible/i },
    { name: 'usage exceeds quota', locale: 'en', usage: 2, quota: 1, remaining: '0 B', warning: /estimated space is low/i },
    { name: 'partial estimate', locale: 'en', usage: 2, remaining: 'Unknown', warning: /did not provide a complete/i },
    { name: 'invalid estimate', locale: 'en', usage: -1, quota: '64', remaining: 'Unknown', warning: /did not provide a complete/i },
    { name: 'rejected estimate', locale: 'en', reject: true, remaining: 'Unknown', warning: /did not provide a complete/i },
    { name: 'API unavailable', locale: 'en', absent: true, remaining: 'Unknown', warning: /did not provide a complete/i },
  ];
  try {
    const results = [];
    for (const test of cases) {
      const context = await browser.newContext({ viewport: { width: 900, height: 700 }, acceptDownloads: true });
      try {
        const page = await context.newPage();
        const errors = [], external = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('request', request => {
          if (!request.url().startsWith(origin) && /^https?:/.test(request.url())) external.push(request.url());
        });
        if (!test.native) {
          await page.addInitScript(test => {
            window.storageHealthEstimateCalls = 0;
            if (test.absent) {
              Object.defineProperty(navigator.storage, 'estimate', { value: undefined });
              return;
            }
            navigator.storage.estimate = async () => {
              window.storageHealthEstimateCalls++;
              if (test.reject) throw Error('Synthetic estimate rejection');
              return {
                usageDetails: test.details,
                usage: typeof test.usage === 'number' ? test.usage * 1048576 : test.usage,
                quota: typeof test.quota === 'number' ? test.quota * 1048576 : test.quota,
              };
            };
          }, { ...test, warning: undefined });
        }
        await page.goto(origin);
        assert.match(await page.title(), /T0\.6-preview\.35/);
        await page.click('#wesSettingsButton');
        await page.click('#wesSetting-general');
        await page.selectOption('#uiLanguage', test.locale);
        const started = await page.evaluate(() => ({
          storage: JSON.stringify(localStorage),
          estimateCalls: window.storageHealthEstimateCalls,
        }));
        await page.click('#wesSetting-data');
        await page.waitForFunction(() => {
          const v = document.querySelector('#wesStorage-remaining');
          return !!v.textContent && !document.querySelector('#wesStorageEstimateStatus').textContent.endsWith('…') &&
            (v.textContent !== 'Unknown' || !!document.querySelector('#wesStorageEstimateStatus').textContent);
        });
        assert.equal(await page.locator('#wesStorageHealth').getAttribute('open'), null);
        const meter = page.locator('#wesStorageHealth summary .wes-storage-meter');
        assert(await meter.isVisible());
        const segments=await meter.locator('.wes-storage-bar span').evaluateAll(nodes=>nodes.map(n=>[n.dataset.kind,n.style.width]));
        if(test.name==='split estimate')assert.deepEqual(segments,[['indexedDB','15.625%'],['caches','7.8125%'],['fileSystem','6.25%'],['other','7.8125%'],['free','62.5%']]);
        if(test.name==='normal estimate'||test.name==='inconsistent details')assert.deepEqual(segments,[['used','37.5%'],['free','62.5%']]);
        if(test.remaining==='Unknown'||test.quota===0)assert.deepEqual(segments,[]);
        if(test.name==='low estimate')assert(await meter.locator('.wes-low-space').isVisible());
        if(test.quota>0&&test.remaining!=='Unknown'){
          assert((await meter.innerText()).includes(test.remaining));
          assert.equal(await meter.locator('.wes-storage-bar [data-kind=free]').evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(80, 174, 129)');
        }
        await page.locator('#wesStorageHealth summary').press('Enter');
        const remaining = await page.locator('#wesStorage-remaining').innerText();
        const message = await page.locator('#wesStorageEstimateStatus').innerText();
        const labels = await page.locator('#wesStorageHealth dl dt').allTextContents();
        assert.equal(labels.length, 3);
        assert.match(await page.locator('#wesStorageHealth').innerText(), /30.*40.*12/s);
        if (test.native) {
          assert.match(labels[0], /已用空间/);
          assert.match(remaining, /^[\d,.]+ (MiB|KiB|B)$/);
        } else {
          assert.equal(started.estimateCalls, 0);
          assert.equal(remaining, test.remaining);
          assert.equal(await page.evaluate(() => window.storageHealthEstimateCalls), test.absent ? 0 : 1);
          if (test.warning) assert.match(message, test.warning);
          else assert.equal(message, '');
        }
        if (test.name === 'partial estimate') {
          assert.equal(await page.locator('#wesStorage-usage').innerText(), '2 MiB');
          assert.equal(await page.locator('#wesStorage-quota').innerText(), 'Unknown');
        }
        assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), started.storage);
        await page.click('#wesSettingsClose');
        assert.equal(await page.locator('#wesStorageHealth').getAttribute('open'), null);
        if(test.name==='split estimate'){
          await page.setViewportSize({width:320,height:780});
          await page.click('#wesSettingsButton');
          await page.waitForFunction(()=>window.storageHealthEstimateCalls===2);
          assert(await meter.isVisible());
          assert(await meter.evaluate(n=>n.scrollWidth<=n.clientWidth+1&&n.closest('summary').scrollWidth<=n.closest('summary').clientWidth+1));
          await page.locator('#wesStorageHealth summary').press('Space');
          assert.equal(await page.evaluate(()=>window.storageHealthEstimateCalls),2);
          assert(await meter.isVisible());
          await page.click('#wesSettingsClose');
        }
        if (test.native) {
          await page.click('#wesSettingsButton');
          await page.click('#wesSetting-data');
          await page.click('#wesBackupSetting');
          const [download] = await Promise.all([page.waitForEvent('download'), page.click('#workspaceBackup')]);
          const backup = JSON.parse(await fs.readFile(await download.path(), 'utf8'));
          assert.equal(backup.schema, 'wes-workspace-v1');
        }
        assert.deepEqual(errors, []);
        assert.deepEqual(external, []);
        results.push({ test: test.name, locale: test.locale, remaining, message });
      } finally {
        await context.close();
      }
    }
    console.log(JSON.stringify({ status: 'PASS', chromium: browser.version(), scope: 'localhost HTTP', cases: results }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
