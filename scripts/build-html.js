// Bundles app/ into ONE self-contained file: dist/index.html (used by the desktop app and usable alone in a browser)
const fs=require('fs'),path=require('path');const A=path.join(__dirname,'..','app');
const order=['core','orders','print','pos','session','back','settings','app'];
const js=order.map(n=>`/* ===== ${n}.js ===== */\n`+fs.readFileSync(path.join(A,'js',n+'.js'),'utf8')).join('\n');
const version=require('../package.json').version;
const css=fs.readFileSync(path.join(A,'styles.css'),'utf8');
const html=fs.readFileSync(path.join(A,'index.template.html'),'utf8').replace('/*CSS*/',()=>css).replace('/*JS*/',()=>js.replace('__VERSION__',version).replace(/<\/script/gi,'<\\/script'));
fs.mkdirSync(path.join(__dirname,'..','dist'),{recursive:true});fs.writeFileSync(path.join(__dirname,'..','dist','index.html'),html);
fs.copyFileSync(path.join(__dirname,'..','dist','index.html'),path.join(__dirname,'..','AZPOS.html'));
console.log('built dist/index.html + AZPOS.html',(html.length/1024).toFixed(0)+'KB');
