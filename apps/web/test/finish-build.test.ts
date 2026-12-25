import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { keeperOf, problemsIn, publicFiles, withoutAircraft, withPolicy } from '../../../tools/finish-build.js';

let folder = '';
const put = (file: string, content: string) => {
  mkdirSync(dirname(join(folder, file)), { recursive: true });
  writeFileSync(join(folder, file), content);
};
const drawing = Buffer.from('a drawing of ours');

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'wingpainter-'));
  put('index.html', '<p></p>');
  put('main.js', 'start()');
  put('3rdpartylicenses.txt', 'MIT');
  put('img/a10.webp', drawing.toString());
});
afterEach(() => rmSync(folder, { recursive: true }));

describe('AC-010-1 a build with something of the game cannot be published', () => {
  it('one without it can', () => expect(problemsIn(folder, [drawing])).toEqual([]));

  it.each([
    ['the list of aircraft', 'platforms/index.json', '[]'],
    ['a map', 'platforms/su-25/maps/sheet.webp', 'map'],
    ['a map under another name', 'media/sheet-ABC.webp', 'map'],
    ['a model', 'media/viewer.glb', 'glTF'],
    ['another model in the place of the cover', 'cover/su-25.glb', 'glTF'],
    ['a texture', 'su25_c.TGA', 'tga'],
    ['an archive', 'aircraft.grp', 'grp'],
    ['a loose file of data', 'platform.json', '{}'],
    ['a picture inside the code', 'chunk.js', `const map = "data:image/webp;base64,${'A'.repeat(5000)}"`],
  ])('%s', (_, file, content) => {
    put(file, content);
    expect(problemsIn(folder, [drawing])).toEqual([expect.stringContaining(file)]);
  });

  it('what git ignores is not allowed either', () => {
    /* None of the files of the aircraft in this copy, nor the drawing whose source is unknown. */
    const allowed = publicFiles(join(import.meta.dirname, '../../..'));
    expect(allowed.length).toBeGreaterThan(20);
    put('img/a10.webp', 'not the one of the repository');
    expect(problemsIn(folder, allowed)).toHaveLength(1);
  });
});

it('the policy lets in the script of the page, and no other', () => {
  const page = withPolicy('<head><meta charset="utf-8"/><script>one()</script></head>');
  expect(page).toMatch(/^<head><meta charset="utf-8"\/>\s*<meta http-equiv="Content-Security-Policy"/);
  expect(page).toMatch(/script-src 'self' 'sha256-[\w+/]{43}=';/);
  expect(() => withPolicy('<head></head>')).toThrow();
});

it('the list of the worker changes with the files', () => {
  const template = 'const FILES = [/* FILES */]; const V = "/* VERSION */";';
  const before = keeperOf(folder, template);
  expect(before).toContain('["img/a10.webp", "index.html", "main.js"]');
  put('main.js', 'other()');
  expect(keeperOf(folder, template)).not.toBe(before);
});

it('AC-012-9 the published page does not look for maps on the site', () => {
  expect(withoutAircraft('<html lang="en" data-look="dark" data-aircraft="platforms/">')).toBe('<html lang="en" data-look="dark">');
});
