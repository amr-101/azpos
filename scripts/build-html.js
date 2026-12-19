// Bundles app/ into ONE self-contained file: dist/index.html (used by the desktop app and usable alone in a browser)
const fs=require('fs'),path=require('path');const A=path.join(__dirname,'..','app');
const order=['core','orders','print','pos','session','back','settings','app'];
const js=order.map(n=>`/* ===== ${n}.js ===== */\n`+fs.readFileSync(path.join(A,'js',n+'.js'),'utf8')).join('\n');
const version=require('../package.json').version;
const font=(f,range)=>`@font-face{font-family:"Cairo";font-style:normal;font-weight:200 1000;font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(A,'fonts',f)).toString('base64')}) format("woff2");unicode-range:${range}}`;
const fonts=font('cairo-arabic.woff2','U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0898-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC')+font('cairo-latin.woff2','U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD');
const css=fs.readFileSync(path.join(A,'styles.css'),'utf8').replace('/*FONTS*/',()=>fonts);
const logo='data:image/webp;base64,'+fs.readFileSync(path.join(A,'img','logo.webp')).toString('base64');
const html=fs.readFileSync(path.join(A,'index.template.html'),'utf8').split('__LOGO__').join(logo).replace('/*CSS*/',()=>css).replace('/*JS*/',()=>js.replace('__VERSION__',version).replace("'__LOGO_SRC__'",()=>JSON.stringify(logo)).replace(/<\/script/gi,'<\\/script'));
fs.mkdirSync(path.join(__dirname,'..','dist'),{recursive:true});fs.writeFileSync(path.join(__dirname,'..','dist','index.html'),html);
fs.copyFileSync(path.join(__dirname,'..','dist','index.html'),path.join(__dirname,'..','AZPOS.html'));
console.log('built dist/index.html + AZPOS.html',(html.length/1024).toFixed(0)+'KB');
