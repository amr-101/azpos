// Runs a script with Electron's embedded Node (so native modules built for Electron load)
const { spawnSync } = require('child_process');
const r = spawnSync(require('electron'), process.argv.slice(2), { stdio: 'inherit', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
process.exit(r.status ?? 1);
