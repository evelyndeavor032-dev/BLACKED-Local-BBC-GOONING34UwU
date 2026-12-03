'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'node_modules', 'plyr', 'dist');
const destination = path.join(root, 'public', 'vendor', 'plyr');
const files = ['plyr.min.js', 'plyr.css'];

if (!fs.existsSync(source)) {
  console.error('[Plyr] Package distribution was not found. Run npm install again.');
  process.exitCode = 1;
} else {
  fs.mkdirSync(destination, { recursive: true });
  for (const name of files) {
    const from = path.join(source, name);
    if (!fs.existsSync(from)) {
      console.error('[Plyr] Required distribution file is missing: ' + from);
      process.exitCode = 1;
      continue;
    }
    fs.copyFileSync(from, path.join(destination, name));
  }
  if (!process.exitCode) console.log('[Plyr] Local browser assets copied to public/vendor/plyr.');
}
