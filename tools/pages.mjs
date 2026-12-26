// Puts the public folder on GitHub Pages, as one new commit on the gh-pages branch.
//   npm run pages
import { execFileSync } from 'node:child_process';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
if (git('status', '--porcelain', '--', ':/public')) { console.error('Commit your changes in the public folder first, then run this again.'); process.exit(1); }

const head = git('rev-parse', '--short', 'HEAD'), tree = git('rev-parse', 'HEAD:public'), parent = [];
if (git('ls-remote', '--heads', 'origin', 'gh-pages')) {
  git('fetch', '--quiet', 'origin', 'gh-pages'); const last = git('rev-parse', 'FETCH_HEAD');
  if (git('rev-parse', `${last}^{tree}`) === tree) { console.log('GitHub Pages already has this version.'); process.exit(0); }
  parent.push('-p', last);
}
const commit = git('commit-tree', tree, ...parent, '-m', process.argv[2] || `Publish ${head}`);
git('push', '--quiet', 'origin', `${commit}:refs/heads/gh-pages`);
console.log(`Pushed ${head} to gh-pages. GitHub needs a minute or two to show it.`);
