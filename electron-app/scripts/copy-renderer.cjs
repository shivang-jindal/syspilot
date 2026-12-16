// Copies the built frontend into the Electron app so the packaged window can
// load it from disk (the dev-server URL does not exist for end users).
const fs = require('node:fs');
const path = require('node:path');

const from = path.resolve(__dirname, '..', '..', 'dist');
const to = path.resolve(__dirname, '..', 'renderer');

if (!fs.existsSync(path.join(from, 'index.html'))) {
  console.error(`No built frontend at ${from}. Run "npm run build" in the repository root first.`);
  process.exit(1);
}
fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(from, to, { recursive: true });
console.log(`Copied ${from} -> ${to}`);
