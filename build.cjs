const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const esbuild = require('esbuild');
const text = (path) => fs.readFileSync(path, 'utf8');
const portraitAsPng = (name) => {
  try {
    const b64 = execFileSync(
      'python',
      [
        '-c',
        'import base64,io,sys;from PIL import Image;im=Image.open(sys.argv[1]);b=io.BytesIO();im.save(b,"PNG",optimize=True);sys.stdout.write(base64.b64encode(b.getvalue()).decode("ascii"))',
        'art/' + name,
      ],
      { encoding: 'ascii', windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
    ).trim();
    if (b64) return 'data:image/png;base64,' + b64;
  } catch {}
  return 'data:image/webp;base64,' + fs.readFileSync('art/' + name).toString('base64');
};
const data = (name) => {
  if (/^nova\d\d\.webp$/.test(name)) return portraitAsPng(name);
  return `data:${name.endsWith('woff2') ? 'font/woff2' : name.endsWith('.svg') ? 'image/svg+xml' : 'image/webp'};base64,${fs.readFileSync('art/' + name).toString('base64')}`;
};
const js = esbuild.buildSync({
  entryPoints: ['game.js'],
  bundle: true,
  write: false,
  charset: 'utf8',
  minify: true,
  target: 'es2020',
  legalComments: 'inline',
}).outputFiles[0].text;
const names = fs
  .readdirSync('art')
  .filter((n) => /^(?:angle|reverse|hero|flight|boss|drone)\d\d\.webp$/.test(n))
  .sort();
if (names.length !== 55) throw Error('Model render atlas is incomplete');
const atlas = Object.fromEntries(names.map((n) => [n.split('.')[0], data(n)]));
// Store the vendored parser as inert data. Escape '<' even inside comments and strings.
const spreadsheet = JSON.stringify(text('art/xlsx.full.min.js')).replaceAll('<', '\\u003c');
const html = text('layout.html')
  .replace('/*CSS*/', () => text('style.css') + '\n' + text('super.css') + '\n' + text('aurora.css') + '\n' + text('academy.css') + '\n' + text('star.css') + '\n' + text('deck.css') + '\n' + text('reading.css'))
  .replace(/\{art:([\w.]+)\}/g, (_, a) => data(a))
  .replace('/*BATTLE_MP3*/', () => fs.readFileSync('art/skybreak.mp3').toString('base64'))
  .replace('/*SHEETJS*/', () => spreadsheet)
  .replace('/*JS*/', () =>
    ('const vehicleAssets=' + JSON.stringify(atlas) + ';\n' + js).replace(
      /<\/script/gi,
      '<\\/script',
    ),
  )
  .replace(
    '<!--LICENSES-->',
    () =>
      `<!--\n${['node_modules/three/LICENSE', 'art/MaShanZheng.txt', 'art/SheetJS.txt'].map(text).join('\n').replaceAll('--', '—')}\n-->`,
  );
if (/\{art:|\/\*(JS|SHEETJS|BATTLE_MP3)\*\//.test(html)) throw Error('unresolved resource');
const release = require('./package.json').version;
const version = release.split('.').slice(0, 2).join('.');
const title = '星穹战机 ' + version;
if (!html.includes('<title>' + title + '</title>') || !html.includes('<small>' + release + '</small>') ||
    !html.includes(`<meta name="nova-version" content="${release}">`)) {
  throw Error('游戏版本与 package.json 不一致');
}
const target = title + '.html';
// The public checkout also ships two standalone entry points.
for (const file of [target, 'index.html', 'pages/index.html']) {
  if (file !== target && !fs.existsSync(file)) continue;
  fs.writeFileSync(file + '.tmp', html);
  fs.renameSync(file + '.tmp', file);
}
console.log('Offline HTML', Math.round(Buffer.byteLength(html) / 1024), 'KiB');
