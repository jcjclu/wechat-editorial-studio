const fs = require('node:fs');
const path = require('node:path');

const version = 'T0.6-preview.22';
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const joinSources = names => names.map(read).join('\n');
const scriptsAtMarkers = [
  ['/*STYLE_ENGINE*/', 'style-engine.js'],
  ['/*ENGINE*/', 'studio-engine.js'],
  ['/*DRAFT_ENGINE*/', 'draft-engine.js'],
  ['/*STYLE_UI*/', 'style-ui.js'],
  ['/*DRAFT_UI*/', 'draft-ui.js'],
  ['/*QA_ENGINE*/', 'qa-engine.js'],
  ['/*QA_UI*/', 'qa-ui.js'],
  ['/*ASSET_ENGINE*/', 'asset-engine.js'],
  ['/*ASSET_STORE*/', 'asset-store.js'],
  ['/*ASSET_ADVANCED*/', 'asset-advanced-engine.js'],
  ['/*ASSET_UI*/', 'asset-ui.js'],
  ['/*WORKSPACE_UI*/', 'workspace-ui.js'],
  ['/*GPT_ENGINE*/', 'gpt-import-engine.js'],
  ['/*GPT_UI*/', 'import-workspace-ui.js'],
  ['/*TEMPLATE_ENGINE*/', 'template-engine.js'],
  ['/*TEMPLATE_UI*/', 'template-ui.js'],
];
const editorScripts = [
  'color-palette-engine.js',
  'component-engine.js',
  'visual-engine.js',
  'delivery-plan-engine.js',
  'phase11-ui.js',
  'visual-ui.js',
  'ux-ui.js',
  'scroll-progress-ui.js',
  'motion-ui.js',
  'canvas-engine.js',
  'visual-layout-engine.js',
  'polish-ui.js',
  'canvas-ui.js',
  'e1-engine.js',
  'formatting-scope-engine.js',
  'e1b-ui.js',
  'inline-ui.js',
  'direct-engine.js',
  'direct-ui.js',
  'floating-ui.js',
  'formatting-scope-ui.js',
  'image-handoff-ui.js',
  'beginner-ui.js',
  'multi-ui.js',
  'presentation-ui.js',
  'demo-workspace-ui.js',
  'draft-picker-ui.js',
  'batch-draft-ui.js',
  'image-processing-ui.js',
  'unified-image-ui.js',
  'manual-batch-ui.js',
  'image-save-ui.js',
  'quick-adjust-ui.js',
  'compose-engine.js',
  'compose-ui.js',
  'image-output-ui.js',
  'operation-history-ui.js',
  'design-system-ui.js',
  'delivery-menu-ui.js',
  'outline-reorder-ui.js',
  'recipe-engine.js',
  'recipe-catalog-data.js',
  'library-preview-ui.js',
  'recipe-catalog-ui.js',
  'component-library-ui.js',
  'onboarding-delivery-ui.js',
  'design-kit-engine.js',
  'logo-trim-engine.js',
  'logo-trim-ui.js',
  'cover-layout-ui.js',
  'design-kit-ui.js',
  'editor-style-ui.js',
  'mobile-preview-ui.js',
  'experience-ui.js',
];

function insert(template, marker, source) {
  if (!template.includes(marker)) throw new Error(`Missing build marker: ${marker}`);
  return template.replace(marker, () => source);
}

const translations = Object.fromEntries(read('i18n.tsv').trim().split(/\r?\n/)
  .filter(line => line.includes('\t'))
  .map(line => line.split('\t').map(text => text.replaceAll('\\n', '\n'))));
const french = JSON.parse(read('fr.json'));
const locale = insert(insert(read('locale-ui.js'), '/*LOCALE_DICT*/{}', JSON.stringify(translations)),
  '/*FR_DICT*/{}', JSON.stringify(french));

let html = read('index-template.html');
for (const [marker, name] of scriptsAtMarkers) html = insert(html, marker, read(name));
html = insert(html, '/*POLISH_CSS*/', joinSources([
  'polish.css', 'design-system.css', 'editor-style.css', 'mobile-preview.css', 'experience.css',
]));
html = insert(html, '/*SAFE_IMPORT*/', joinSources([
  'safe-import-engine.js', 'file-import-engine.js', 'smart-import-engine.js', 'source-audit-engine.js',
  'import-transaction-engine.js',
]));
html = insert(html, 'const WES = (()=>{', joinSources([
  'ux-engine.js', 'selection-engine.js', 'rich-engine.js', 'inline-engine.js',
]) + '\nconst WES = (()=>{');
html = insert(html, 'const WESDrafts=(()=>{', read('anchor-ledger.js') + '\nconst WESDrafts=(()=>{');
html = insert(html, '/*LOCALE_UI*/', locale);
html = insert(html, '/*SAMPLE_ARTICLE*/', read('sample-article.js'));
html = insert(html, '<script>', '<script>' + read('scope.js') + '\n');
html = insert(html, '</script></body></html>', joinSources(editorScripts) + '</script></body></html>');
fs.writeFileSync(path.join(__dirname, 'studio-template-p0-dev.html'), html.replaceAll('__WES_BUILD_VERSION__', version));
