const fs=require('fs'),path=require('path');
const src=process.argv[2],out=process.argv[3];
let h=fs.readFileSync(src,'utf8');
const icons=(h.match(/\/\*ICONS:([^*]+)\*\//)||[])[1].split(',').map(s=>s.trim()).filter(Boolean);
const l=require('lucide');const sub={};for(const n of icons){if(!l.icons[n])throw new Error('missing icon '+n);sub[n]=l.icons[n]}
const nm=p=>fs.readFileSync(path.join(__dirname,'..','node_modules',p),'utf8');
const parts=[nm('react/umd/react.production.min.js'),nm('react-dom/umd/react-dom.production.min.js'),nm('htm/dist/htm.umd.js')];
if(/Recharts/.test(h))parts.push(nm('prop-types/prop-types.min.js'),nm('recharts/umd/Recharts.js'));
parts.push('window.lucide={icons:'+JSON.stringify(sub)+'};');
fs.writeFileSync(path.join(out,'vendor.js'),parts.join('\n;\n'));
h=h.replace(/<script src="https:\/\/cdn\.tailwindcss\.com[^>]*><\/script>\n<script>tailwind\.config=[^\n]*<\/script>\n/,'<link rel="stylesheet" href="app.css">\n');
h=h.replace(/(<script src="https:\/\/(cdnjs|cdn\.jsdelivr)[^\n]*\n)+/,'<script src="vendor.js"></script>\n');
if(/cdn\.|tailwind\.config/.test(h))throw new Error('cdn left');
fs.writeFileSync(path.join(out,'index.html'),h);
console.log('icons',icons.length);
