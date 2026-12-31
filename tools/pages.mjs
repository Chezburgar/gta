// Puts the public folder on GitHub Pages, as one new commit on the gh-pages branch.
//   npm run pages
// Browsers keep every file for ten minutes. So that nobody runs half an old version and
// half a new one, the code goes into a folder with a new name each time, together with the
// two pictures of the islands: an old map under new streets is all wrong. The last few
// versions stay next to it, for players who still have the old page.
import { execFileSync } from 'node:child_process';

const run = (a, input) => execFileSync('git', a, { encoding: 'utf8', input, maxBuffer: 1 << 26 }), git = (...a) => run(a).trim();
const list = (tree) => new Map(git('ls-tree', tree).split('\n').map((l) => [l.split('\t')[1], l])), short = (what) => git('rev-parse', what).slice(0, 7);
/** The code folder a page asks for. */
const code = (page) => /src="(js[^/"]*)\/main\.js"/.exec(page)?.[1];
if (git('status', '--porcelain', '--', ':/public')) { console.error('Commit your changes in the public folder first, then run this again.'); process.exit(1); }

const head = git('rev-parse', '--short', 'HEAD'), T = list('HEAD:public'), PICS = ['map.webp', 'ground.webp'], pics = list('HEAD:public/img'), pack = run(['mktree'], [...list('HEAD:public/js').values(), ...PICS.map((n) => pics.get(n))].join('\n') + '\n').trim(), js = 'js-' + pack.slice(0, 7); let page = run(['show', 'HEAD:public/index.html']);
for (const [a, b] of [['src="js/main.js"', `src="${js}/main.js"`], ['href="css/style.css"', `href="css/style.css?v=${short('HEAD:public/css')}"`], ['<html lang="en"', `<html lang="en" data-files="1" data-pics="${js}/"`]]) { if (page.split(a).length !== 2) throw new Error(`public/index.html should contain ${a} once.`); page = page.replace(a, b); }
T.set('index.html', `100644 blob ${run(['hash-object', '-w', '--stdin'], page).trim()}\tindex.html`); T.set(js, `040000 tree ${pack}\t${js}`); T.delete('js');

const parent = [], same = (A, B) => { const f = (M) => [...M].filter(([k]) => !/^js(-|$)/.test(k)).map(([, l]) => l).sort().join('\n'); return f(A) === f(B); };
if (git('ls-remote', '--heads', 'origin', 'gh-pages')) {
  git('fetch', '--quiet', 'origin', 'gh-pages'); const last = git('rev-parse', 'FETCH_HEAD'); if (same(T, list(last))) { console.log('GitHub Pages already has this version.'); process.exit(0); } parent.push('-p', last);
  for (const c of git('log', '-4', '--format=%H', last).split('\n')) { const n = code(run(['show', c + ':index.html'])), l = n && list(c).get(n); if (l && !T.has(n)) T.set(n, l); }
}
const tree = run(['mktree'], [...T.values()].join('\n') + '\n').trim(); if (process.argv.includes('--dry')) { console.log(tree); process.exit(0); }
const commit = git('commit-tree', tree, ...parent, '-m', process.argv[2] || `Publish ${head}`);
git('push', '--quiet', 'origin', `${commit}:refs/heads/gh-pages`);
console.log(`Pushed ${head} to gh-pages. GitHub needs a minute or two to show it.`);
