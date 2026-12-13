'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const current = path.resolve(process.argv[2] || path.join(__dirname, '../studio-template-p0-dev.html'));

async function open(page) {
  await page.goto(pathToFileURL(current).href);
  await page.waitForFunction(() => WESVisualAssets.available());
}

async function download(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator(selector).click()]);
  return fs.readFile(await file.path());
}

function zipEntry(bytes, name) {
  for (let offset = 0; bytes.readUInt32LE(offset) === 0x04034b50;) {
    assert.equal(bytes.readUInt16LE(offset + 8), 0);
    const size = bytes.readUInt32LE(offset + 18);
    const nameSize = bytes.readUInt16LE(offset + 26);
    const dataStart = offset + 30 + nameSize + bytes.readUInt16LE(offset + 28);
    if (bytes.toString('utf8', offset + 30, offset + 30 + nameSize) === name) {
      return bytes.subarray(dataStart, dataStart + size);
    }
    offset = dataStart + size;
  }
  assert.fail('Missing ZIP entry: ' + name);
}

function checkPublicRecord(record) {
  assert.equal(record.schema, 'wes-qa-2');
  assert.equal(record.total, 5);
  for (const key of ['collection', 'profile', 'publishBlocks']) assert(!Object.hasOwn(record, key), key);
  assert.deepEqual(record.checks.map(item => item.id).sort(), ['approval', 'assets', 'links', 'mobile', 'source']);
}

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.WES_CHROMIUM_PATH });
  const errors = [], results = [];
  const pass = name => results.push({ name, status: 'PASS' });
  try {
    const context = await browser.newContext({
      offline: true,
      permissions: ['clipboard-read', 'clipboard-write'],
      reducedMotion: 'reduce',
      viewport: { width: 1390, height: 900 }
    });
    context.on('weberror', err => errors.push(String(err.error())));
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    await open(page);
    for (const theme of ['sand', 'deep-sea', 'mist', 'light', 'dark', 'system']) {
      await page.evaluate(theme => WESAppearance.set(theme), theme);
      await page.locator('#gptImport').click();
      const colors = await page.locator('#gptDialog input[type=checkbox]').evaluateAll(inputs => inputs.map(input => getComputedStyle(input).accentColor));
      assert(colors.length >= 5 && colors.every(color => color === colors[0] && color !== 'auto'), theme + ' ' + colors);
      await page.locator('#smartImport').uncheck();
      await page.locator('#smartImport').check();
      await page.locator('#gptCancel').click();
    }
    pass('Native import checkboxes follow all six themes and toggle normally');

    await page.evaluate(() => WESAppearance.set('sand'));
    for (const width of [1390, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const lang of ['zh', 'en', 'fr']) {
        await page.selectOption('#uiLanguage', lang, { force: true });
        // The narrow toolbar puts some launchers inside its More menu.
        await page.locator('#navQA').evaluate(button => button.click());
        assert.equal(await page.locator('#qaChecklist input').count(), 3);
        await page.locator('#qaPreDetails summary').click();
        await page.locator('#qaPostSwitch').click();
        const checklist = page.locator('#qaPostChecklist');
        assert.equal(await checklist.locator('.qa-check').count(), 2);
        assert.equal(await page.locator('#qaDialog [id*="Collection"],#qaDialog [id*="qaProfile"],#qa_collection').count(), 0);
        const sizes = await checklist.locator('label').evaluateAll(labels => labels.map(label => {
          const box = label.getBoundingClientRect();
          return { top: box.top, bottom: box.bottom, height: box.height,
            clipped: label.scrollWidth > label.clientWidth + 1 };
        }));
        assert(sizes.every(size => !size.clipped && size.height >= 28), JSON.stringify(sizes));
        assert(sizes[1].top - sizes[0].bottom <= 4);
        await checklist.locator('label').first().click();
        assert(await checklist.locator('input').first().isChecked());
        await checklist.locator('label').first().click();
        assert.match(await page.locator('#qaPostHeading').innerText(), /0\/2/);
        await page.locator('#qaClose').click();
      }
    }
    pass('Two publication checks, compact clickable rows, all three languages at desktop and narrow widths');

    await page.setViewportSize({ width: 1390, height: 900 });
    await page.selectOption('#uiLanguage', 'zh', { force: true });
    await page.locator('#navQA').click();
    await page.locator('#qaPreDetails summary').click();
    for (const checkbox of await page.locator('#qaChecklist input').all()) await checkbox.check();
    await page.locator('#qaPostSwitch').click();
    for (const checkbox of await page.locator('#qaPostChecklist input').all()) await checkbox.check();
    assert.match(await page.locator('#qaPostHeading').innerText(), /2\/2/);
    await page.locator('#qaAdvanced summary').click();
    const qa = JSON.parse(await download(page, '#qaReport'));
    checkPublicRecord(qa);
    assert.equal(qa.publishReady, true);
    assert.equal(qa.checked, 5);
    await page.locator('#qaCopyMeta').click();
    const info = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(info, /发布前 QA/);
    assert(!/合集|Collection/i.test(info));
    if (await page.locator('#qaDialog').evaluate(node => node.open)) await page.locator('#qaClose').click();
    await page.locator('#wesDeliveryOpen').click();
    const zip = await download(page, '#wesDeliverPost');
    checkPublicRecord(JSON.parse(zipEntry(zip, 'qa.json')));
    assert.equal(zipEntry(zip, 'body.txt').toString(), await page.evaluate(() => snapshot().body));
    pass('Standalone QA report, clipboard and Post ZIP omit retired fields and retain source');

    await page.locator('#navTemplates').click();
    for (const lang of ['zh', 'en', 'fr']) {
      await page.selectOption('#uiLanguage', lang, { force: true });
      await page.selectOption('#recipeSelect', 'GEN-T02');
      const hint = page.locator('#recipeMediaHint');
      assert.match(await hint.innerText(), { zh: /交付与导出.*发布前检查.*定位/, en: /Delivery & export.*Publication checks.*Locate/, fr: /Livraison et export.*Vérifications de publication.*Localiser/ }[lang]);
      assert(await hint.isVisible());
      assert.equal(await page.locator('#recipeCreate').getAttribute('aria-describedby'), 'recipeMediaHint');
    }
    pass('Template media guidance is visible and connected to the create control in three languages');
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ chromium: browser.version(), results }, null, 2));
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
