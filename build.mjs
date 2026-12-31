// joins the source files into one page
//   node build.mjs [outfile]   one self-contained page (dist/index.html)
//   node build.mjs site        the website: index.html here, plus the version in sw.js
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const D = path.dirname(fileURLToPath(import.meta.url)), rd = f => fs.readFileSync(path.join(D, 'src', f), 'utf8'), site = process.argv[2] === 'site';
const shared = ['00-util.js', '10-blocks.js', '12-biomes.js', '35-mesher.js'].map(rd).join('\n');
const worker = ['20-textures.js', '30-worldgen.js', '31-structures.js', '40-worker.js'].map(rd).join('\n');
let page = fs.readdirSync(path.join(D, 'src')).filter(f => /^[5-9]\d-.*\.js$/.test(f)).sort().map(rd).join('\n');
page = `const POSTER = 'data:image/jpeg;base64,${fs.readFileSync(path.join(D, 'src', 'poster.jpg')).toString('base64')}';\n` + page;
let shell = rd('index.html');
if (site) {
  const own = f => fs.readFileSync(path.join(D, f), 'utf8'), V = own('js/config.js').match(/GAME_VERSION = '(\d+\.\d+\.\d{3})'/)[1];
  page += '\n' + own('site/app.js').replace('/*VERSION*/', V);
  const cut = /<meta name="claude:search"[^>]*>\n|<link [^>]*fonts\.g[^>]*>\n/g; if ((shell.match(cut) || []).length !== 3) throw new Error('the page head changed: check the site build');
  shell = shell.replace(cut, '').replace('<style>/*CSS*/', () => own('site/head.html') + '<style>/*CSS*/');
  const sw = own('sw.js'); fs.writeFileSync(path.join(D, 'sw.js'), sw.replace(/const CACHE = '[^']*'/, `const CACHE = 'skyloam-${V}'`));
}
// the private page may not save files, so it says so instead of offering a button that does nothing
else page += "\nBackup.make = async function () { const from = UI.scr; UI.open('backup', { bad: 'This private copy can not save files. Your world is fine. To make backups, play the game at its own address or from the Arcade Hub.' }); UI.ret = from === 'pause' ? 'pause' : 'worlds'; };";
for (const s of [shared, worker, page]) if (/<\/script/i.test(s)) throw new Error('script end tag in source');
let html = shell.replace('/*CSS*/', () => rd('style.css')).replace('/*SHARED*/', () => shared).replace('/*WORKER*/', () => worker).replace('/*PAGE*/', () => page);
const out = site ? path.join(D, 'index.html') : process.argv[2] || path.join(D, 'dist', 'index.html'); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, html); console.log(out, (html.length / 1024).toFixed(0) + ' KB');
