// Builds the site from src/ into the repo root (or the folder given as the first argument).
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process'),crypto=require('crypto');
const here=__dirname,src=path.join(here,'..'),out=path.resolve(process.argv[2]||path.join(src,'..'));
let h=fs.readFileSync(path.join(src,'app.html'),'utf8');
const write=(f,s)=>fs.writeFileSync(path.join(out,f),s);
const icons=(h.match(/\/\*ICONS:([^*]+)\*\//)||[])[1].split(',').map(s=>s.trim()).filter(Boolean);
const l=require('lucide');const sub={};for(const n of icons){if(!l.icons[n])throw new Error('missing icon '+n);sub[n]=l.icons[n]}
const nm=p=>fs.readFileSync(path.join(here,'node_modules',p),'utf8');
write('vendor.js',[nm('react/umd/react.production.min.js'),nm('react-dom/umd/react-dom.production.min.js'),nm('htm/dist/htm.umd.js'),'window.lucide={icons:'+JSON.stringify(sub)+'};'].join('\n;\n'));
// charts are loaded by the app only when a chart is opened
write('charts.js',[nm('prop-types/prop-types.min.js'),nm('recharts/umd/Recharts.js')].join('\n;\n'));
h=h.replace(/<script src="https:\/\/cdn\.tailwindcss\.com[^>]*><\/script>\n<script>tailwind\.config=[^\n]*<\/script>\n/,'<link rel="stylesheet" href="app.css">\n');
h=h.replace(/(<script src="https:\/\/(cdnjs|cdn\.jsdelivr)[^\n]*\n)+/,'<script src="vendor.js"></script>\n');
if(/cdn\.|tailwind\.config/.test(h))throw new Error('cdn left');
write('index.html',h);
execFileSync(process.execPath,[path.join(here,'node_modules/tailwindcss/lib/cli.js'),'-c',path.join(here,'tailwind.config.js'),'-i',path.join(here,'in.css'),'-o',path.join(out,'app.css'),'--minify'],{stdio:'inherit',cwd:here});
// a new version whenever any shipped file changes, so phones replace the whole set at once
const vs=path.join(src,'valley'),vo=path.join(out,'valley'),vh=crypto.createHash('sha256');fs.mkdirSync(vo,{recursive:true});
require('esbuild').buildSync({entryPoints:[path.join(here,'lib3d-entry.js')],bundle:true,format:'iife',globalName:'LIB3D',minify:true,legalComments:'inline',outfile:path.join(vo,'lib3d.js')});
for(const f of fs.readdirSync(vs))fs.copyFileSync(path.join(vs,f),path.join(vo,f));
const kept=['models','tex'].map(d=>path.join(src,'..','valley',d));
for(const f of [...fs.readdirSync(vs).sort(),'lib3d.js'])vh.update(fs.readFileSync(path.join(vo,f)));for(const d of kept)for(const f of fs.readdirSync(d).sort())vh.update(fs.readFileSync(path.join(d,f)));
const sw=fs.readFileSync(path.join(src,'sw.js'),'utf8').replace('__VALLEY__',vh.digest('hex').slice(0,10)),hash=crypto.createHash('sha256').update(sw),root=path.join(src,'..');
for(const f of ['index.html','app.css','vendor.js','charts.js'])hash.update(fs.readFileSync(path.join(out,f)));
for(const f of ['manifest.webmanifest','icon-180.png','icon-192.png',...fs.readdirSync(path.join(root,'img')).sort().map(f=>'img/'+f)])hash.update(fs.readFileSync(path.join(root,f)));
const v=hash.digest('hex').slice(0,10);write('sw.js',sw.replace('__VERSION__',v));
console.log('built',v,'icons',icons.length);
