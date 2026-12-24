#!/usr/bin/env node
// Patches ReadiumCSS-after.css so explicit --USER__colCount: 2 works on iPhone Duo
// unfolded inner screens (~867pt after vertical bar inset, below ReadiumCSS's 60em/960px floor).
const fs = require('node:fs');
const path = require('node:path');

const navigatorRoot = process.argv[2];
if (!navigatorRoot) {
  console.error('Usage: node readium-duo-columns.cjs <ReadiumNavigatorPodRoot>');
  process.exit(1);
}

const cssFiles = [
  path.join(navigatorRoot, 'Sources/Navigator/EPUB/Assets/Static/readium-css/ReadiumCSS-after.css'),
  path.join(navigatorRoot, 'Sources/Navigator/EPUB/Assets/Static/readium-css/rtl/ReadiumCSS-after.css'),
];

const target =
  '@media screen and (min-width: 60em), screen and (min-device-width: 36em) and (max-device-width: 47em) and (orientation: landscape) {\n  :root[style*="--USER__colCount: 1"],';
const replacement =
  '@media screen and (min-width: 34em), screen and (min-device-width: 36em) and (max-device-width: 47em) and (orientation: landscape) {\n  :root[style*="--USER__colCount: 1"],';

let patched = 0;
for (const file of cssFiles) {
  if (!fs.existsSync(file)) continue;
  const content = fs.readFileSync(file, 'utf8');
  if (content.includes(replacement)) {
    patched += 1;
    continue;
  }
  if (!content.includes(target)) continue;
  fs.writeFileSync(file, content.replace(target, replacement), 'utf8');
  patched += 1;
}

if (patched === 0) {
  console.warn('readium-duo-columns: no ReadiumCSS-after.css files matched');
}
