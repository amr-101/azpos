// Interactive release: bump version, write notes, then choose "upload only" or "publish to all customers".
// Usage: npm run release
const fs = require('fs'), path = require('path'), rl = require('readline').createInterface({ input: process.stdin, output: process.stdout });
const { execSync } = require('child_process'); const ask = q => new Promise(r => rl.question(q, r));
const pkgFile = path.join(__dirname, '..', 'package.json'), pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
(async () => {
  const [a, b, c] = pkg.version.split('.').map(Number), next = `${a}.${b}.${c + 1}`;
  console.log(`\nالإصدار الحالي: ${pkg.version}`);
  const isNew = (await ask('هل ده تحديث جديد؟ (y/n) [y]: ')).trim().toLowerCase() !== 'n';
  const version = isNew ? ((await ask(`رقم الإصدار الجديد [${next}]: `)).trim() || next) : pkg.version;
  const notes = (await ask('ملاحظات التحديث (تظهر للعميل): ')).trim() || 'تحسينات وإصلاحات';
  const mode = (await ask('1) رفع فقط (بناء بدون إرسال للعملاء)\n2) نشر التحديث لكل العملاء\nاختيارك [1]: ')).trim() === '2' ? 'publish' : 'upload';
  rl.close();
  pkg.version = version; fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');
  fs.mkdirSync(path.join(__dirname, '..', 'build'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, '..', 'build', 'release-notes.md'), notes + '\n');
  const log = path.join(__dirname, '..', 'CHANGELOG.md');
  fs.writeFileSync(log, `## v${version} — ${new Date().toISOString().slice(0, 10)}${mode === 'publish' ? '' : ' (رفع فقط)'}\n- ${notes}\n\n` + (fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''));
  const msg = `v${version}: ${notes}${mode === 'publish' ? ' [publish]' : ''}`;
  execSync('npm run build:html', { stdio: 'inherit' });
  execSync(`git add -A && git commit -m ${JSON.stringify(msg)} && git push`, { stdio: 'inherit' });
  console.log(mode === 'publish' ? `\n✅ v${version} اترفع، وGitHub هيبنيه وينشره، والعملاء هيوصلهم إشعار التحديث.` : `\n✅ v${version} اترفع بس (من غير ما يتبعت للعملاء). الملفات هتلاقيها في Actions ← Artifacts.`);
})();
