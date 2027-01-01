// Bundles everything into one file, dist/index.html. It works from a web host or by double-click.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';

const font = async (pkg, file, family, weight) => `@font-face{font-family:"${family}";font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${(await readFile(`node_modules/@fontsource/${pkg}/files/${file}.woff2`)).toString('base64')}) format("woff2")}`;
export async function bundle() {
  const js = (await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, loader: { '.bin': 'binary' }, define: { VERSION: JSON.stringify(JSON.parse(await readFile('package.json', 'utf8')).version) }, legalComments: 'none' })).outputFiles[0].text;
  const fonts = await Promise.all([font('grenze-gotisch', 'grenze-gotisch-latin-600-normal', 'Grenze Gotisch', 600), ...[500, 700, 800].map((w) => font('alegreya-sans', `alegreya-sans-latin-${w}-normal`, 'Alegreya Sans', w))]);
  let html = await readFile('src/index.html', 'utf8');
  const { ICON } = await import('../src/ui/icons.js');
  html = html.replace(/<span class="ic" data-i="(\w+)"><\/span>/g, (_, k) => `<span class="ic">${ICON[k]}</span>`);
  html = html.replace('/*CSS*/', () => fonts.join('') + css).replace('/*JS*/', () => js.replace(/<\/script/gi, '<\\/script'));
  await mkdir('dist', { recursive: true });
  await writeFile('dist/index.html', html);
  return html.length;
}
const css = await readFile('src/style.css', 'utf8');
console.log(`dist/index.html ${(await bundle() / 1024).toFixed(0)} KB`);
if (process.argv.includes('--serve')) createServer(async (q, r) => { r.setHeader('content-type', 'text/html'); r.end(await readFile('dist/index.html')); }).listen(5173, '127.0.0.1', () => console.log('http://127.0.0.1:5173'));
