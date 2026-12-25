/* What a build needs after Angular: a look at what it holds, its content policy, and the worker that keeps it for when
   there is no network. A build that holds anything of the game fails here, so it cannot be published. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** What the build itself writes. Everything else has to be a file of `public/` that git does not ignore. */
const WRITTEN = new Set(['.js', '.css', '.html']);
const NOTICES = '3rdpartylicenses.txt';
/** The only model on the site: ours, with nothing of the game. `own-models/source/cover.js` makes it. */
const COVER = 'cover/su-25.glb';
const FORBIDDEN = new Set(['.blk', '.dds', '.glb', '.grp', '.tga']);
/** A picture or a model written inside the code, as text. */
const HIDDEN = /data:(?:image|model|application)\/[\w.+-]+;base64,[\w+/=]{4000,}/;

const hashOf = (bytes) => createHash('sha256').update(bytes).digest('base64');
const filesIn = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();

/** The files of `public/` that may be on the site: those that are in the repository, or will be. */
export const publicFiles = (root) =>
  execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', 'public'], { cwd: root, encoding: 'utf8' })
    .split('\0')
    .filter((file) => file && !file.startsWith('public/platforms/') && existsSync(join(root, file)))
    .map((file) => readFileSync(join(root, file)));

/** What must not be in a build, one line for each file. `allowed` holds the contents of the files that may be there. */
export const problemsIn = (folder, allowed) => {
  const known = new Set(allowed.map(hashOf));
  return filesIn(folder).flatMap((file) => {
    if (file.split('/').includes('platforms')) return [`${file} is data of an aircraft.`];
    if (FORBIDDEN.has(extname(file).toLowerCase()) && file !== COVER) return [`${file} is a file of the game, or a model.`];
    const bytes = readFileSync(join(folder, file));
    if (file === NOTICES) return [];
    if (WRITTEN.has(extname(file))) return HIDDEN.test(bytes.toString()) ? [`${file} has a picture or a model inside.`] : [];
    return known.has(hashOf(bytes)) ? [] : [`${file} does not come from the repository.`];
  });
};

/** Only the site itself, and no request to any other. The styles of the components are written by the app. */
export const withPolicy = (html) => {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, text]) => `'sha256-${hashOf(text)}'`);
  const policy = [
    "default-src 'none'",
    `script-src 'self' ${scripts.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self' blob:",
    "worker-src 'self'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');
  const mark = /<meta charset="utf-8"\s*\/?>/.exec(html)?.[0];
  if (!mark) throw new Error('index.html has no place for the content policy.');
  return html.replace(mark, `${mark}\n    <meta http-equiv="Content-Security-Policy" content="${policy}">\n    <meta name="referrer" content="no-referrer">`);
};

/** The site has no maps, so its page must not look for them. */
export const withoutAircraft = (html) => html.replace(/ data-aircraft="[^"]*"/, '');

/** The worker with the list of what it keeps. Its name changes when any of the files does. */
export const keeperOf = (folder, template) => {
  const files = filesIn(folder).filter((file) => file !== 'sw.js' && extname(file) !== '.txt');
  const version = createHash('sha256');
  for (const file of files) version.update(file).update(readFileSync(join(folder, file)));
  return template.replace('/* FILES */', files.map((file) => JSON.stringify(file)).join(', ')).replace('/* VERSION */', version.digest('hex').slice(0, 16));
};

const finish = (root) => {
  const folder = join(root, 'dist/web');
  const problems = problemsIn(folder, publicFiles(root));
  if (problems.length) {
    console.error(`This build cannot be published:\n${problems.map((problem) => `  ${problem}`).join('\n')}`);
    process.exitCode = 1;
    return;
  }
  const page = join(folder, 'index.html');
  writeFileSync(page, withPolicy(withoutAircraft(readFileSync(page, 'utf8'))));
  writeFileSync(join(folder, 'sw.js'), keeperOf(folder, readFileSync(join(root, 'tools/sw.js'), 'utf8')));
  console.log('The build holds nothing of the game.');
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) finish(join(import.meta.dirname, '..'));
