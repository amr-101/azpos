// When building the Windows app on Linux/macOS, swap the SQLite native module for the official Windows prebuilt binary.
const { execFileSync } = require('child_process'); const path = require('path'); const fs = require('fs');
exports.default = async function (ctx) {
  if (ctx.electronPlatformName !== 'win32' || process.platform === 'win32') return;
  const dir = path.join(ctx.appOutDir, 'resources', 'app.asar.unpacked', 'node_modules', 'better-sqlite3');
  const electronVersion = require('electron/package.json').version;
  fs.rmSync(path.join(dir, 'build'), { recursive: true, force: true });
  execFileSync(process.execPath, [require.resolve('prebuild-install/bin.js'), '--platform', 'win32', '--arch', 'x64', '--runtime', 'electron', '--target', electronVersion], { cwd: dir, stdio: 'inherit' });
  const f = path.join(dir, 'build', 'Release', 'better_sqlite3.node');
  if (fs.readFileSync(f).slice(0, 2).toString() !== 'MZ') throw new Error('better_sqlite3.node is not a Windows binary');
  console.log('  • Windows SQLite binary installed');
};
