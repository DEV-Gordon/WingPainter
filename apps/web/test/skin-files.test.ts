import type { Platform, Variant } from '@wingpainter/engine';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { toyPlatform } from '../../../packages/engine/test/support/toy';
import { atUsualSize, chosenOf, folderName, foldersOf, sheetsOf, sideOf, sizeNote, skinFiles } from '../src/app/download/skin-files';
import { zipSkin } from '../src/app/download/zip';

const variant = (id: string, name: string, file: string, ...textures: [map: string, from: string][]): Variant => ({
  ...toyPlatform.variants[0], id, name, file, textures: textures.map(([map, from]) => ({ map, from })),
});
const late = variant('late', 'F/A-18C Late', 'fa_18c_late', ['sheet-late', 'fa_18c_late_c*']);
const german = variant('german', 'F-84F Germany', 'f-84f_germany', ['sheet-f', 'f_84f_germany_c*']);
const two = variant('two', 'Two', 'a_4n', ['sheet-1', 'a_4n_c*'], ['sheet-2', 'a_4n_2_c*']);
const platform: Platform = { ...toyPlatform, variants: [late, german, two] };
const lines = (...all: string[]) => all.join('\r\n') + '\r\n';

describe('AC-004-2 the name of the folder', () => {
  it.each([
    ['Tiburón del Desierto #1', 'Tiburon_del_Desierto_1'],
    ['  Red   Devil  ', 'Red_Devil'],
    ['Ñandú & Çelik', 'Nandu_Celik'],
    ['../../etc/passwd', 'etcpasswd'],
    ['CON', 'CON_skin'],
    ['lpt1', 'lpt1_skin'],
    ['Console', 'Console'],
    ['x'.repeat(60), 'x'.repeat(40)],
    ['', ''],
    ['Тигр', ''],
    ['_-_', ''],
    ['★ 7 ★', '7'],
  ])('"%s" gives "%s"', (name, folder) => expect(folderName(name)).toBe(folder));
  it('with several variants, each one says which it is', () => {
    expect(foldersOf('Red Devil', [late])).toEqual(['Red_Devil']);
    expect(foldersOf('Red Devil', [late, german])).toEqual(['Red_Devil_FA-18C_Late', 'Red_Devil_F-84F_Germany']);
  });
});

it('one variant always stays chosen', () => {
  expect(chosenOf(platform)).toEqual([late]);
  expect(chosenOf(platform, ['gone'])).toEqual([late]);
  expect(chosenOf(platform, ['two', 'late'])).toEqual([late, two]);
});

describe('AC-004-7 the .blk', () => {
  const blkOf = (v: Variant) => skinFiles('Skin', [v]).flatMap((f) => ('text' in f ? [f.text] : []))[0];
  it('of one texture', () => {
    expect(blkOf(late)).toBe(lines('name:t="user"', '', 'replace_tex{', '  from:t="fa_18c_late_c*"', '  to:t="fa_18c_late.tga"', '}'));
  });
  it('takes the texture from the data of the game, not from the file name', () => {
    expect(blkOf(german)).toBe(lines('name:t="user"', '', 'replace_tex{', '  from:t="f_84f_germany_c*"', '  to:t="f-84f_germany.tga"', '}'));
  });
  it('of two textures', () => {
    expect(blkOf(two)).toBe(lines('name:t="user"', '', 'replace_tex{', '  from:t="a_4n_c*"', '  to:t="a_4n.tga"', '}', '', 'replace_tex{', '  from:t="a_4n_2_c*"', '  to:t="a_4n_2_c.tga"', '}'));
  });
});

describe('AC-004-1 the ZIP', () => {
  const sheet = (n: number) => new Uint8Array(5000).fill(n);
  it('holds a folder per variant, with its .blk and one .tga per texture, and nothing else', () => {
    const zip = unzipSync(zipSkin(skinFiles('Red Devil', [late, two]), new Map([['sheet-late', sheet(1)], ['sheet-1', sheet(2)], ['sheet-2', sheet(3)]])));
    expect(Object.keys(zip)).toEqual(['Red_Devil_FA-18C_Late/fa_18c_late.blk', 'Red_Devil_FA-18C_Late/fa_18c_late.tga', 'Red_Devil_Two/a_4n.blk', 'Red_Devil_Two/a_4n.tga', 'Red_Devil_Two/a_4n_2_c.tga']);
    expect([zip['Red_Devil_FA-18C_Late/fa_18c_late.tga'][0], zip['Red_Devil_Two/a_4n.tga'][0], zip['Red_Devil_Two/a_4n_2_c.tga'][0]]).toEqual([1, 2, 3]);
  });
  it('is never made with a sheet missing', () => {
    expect(() => zipSkin(skinFiles('Red Devil', [two]), new Map([['sheet-1', sheet(1)]]))).toThrow('a_4n_2_c.tga was not painted');
  });
});

it('AC-004-6 variants that share a sheet paint it once', () => {
  const sister = { ...late, id: 'sister', file: 'fa_18c_early' };
  expect(sheetsOf([late, sister, two])).toEqual([late, two].flatMap((v) => v.textures.map(({ map }) => ({ name: map, map, side: 2048 }))));
});

describe('the size of each texture', () => {
  const sized = (v: Variant, ...sizes: number[]): Variant => ({ ...v, textures: v.textures.map((texture, i) => ({ ...texture, size: sizes[i] })) });

  it('AC-016-3 AC-016-9 is the one of the game from 4096 on, and 2048 if it is smaller, or not known', () => {
    const at = (size: number) => sideOf({ map: 'sheet', from: 'a_c*', size });
    expect([1024, 2048, 4096, 8192].map(at)).toEqual([2048, 2048, 4096, 4096]);
    expect(sideOf({ map: 'sheet', from: 'a_c*' })).toBe(2048);
  });

  it('AC-016-8 eight variants with the same large sheet paint it once, and all of them get it', () => {
    const eight = Array.from({ length: 8 }, (_, i) => sized({ ...late, id: `v${i}`, name: `F-35A ${i}` }, 4096));
    const sheets = sheetsOf(eight);
    expect(sheets).toEqual([{ name: 'sheet-late at 4096', map: 'sheet-late', side: 4096 }]);
    expect(skinFiles('Red Devil', eight).flatMap((file) => ('sheet' in file ? [file.sheet] : []))).toEqual(Array(8).fill(sheets[0].name));
  });

  it('two variants with the same map and another size get a sheet each', () => {
    expect(sheetsOf([sized(late, 4096), sized({ ...late, id: 'small' }, 2048)]).map(({ side }) => side)).toEqual([4096, 2048]);
  });

  it('AC-016-9 without the large map, everything goes at 2048', () => {
    expect(sheetsOf(atUsualSize([sized(two, 4096, 2048)]))).toEqual(sheetsOf([two]));
  });

  it('is said, and only called the one of the game when it is', () => {
    expect(sizeNote([sized(late, 4096)])).toBe('4096 × 4096, the size of this aircraft in the game.');
    expect(sizeNote([sized(late, 2048)])).toBe('2048 × 2048, the size of this aircraft in the game.');
    expect(sizeNote([sized(two, 4096, 2048)])).toBe('4096 × 4096 and 2048 × 2048, the sizes of this aircraft in the game.');
    expect(sizeNote([sized(late, 8192)])).toBe('4096 × 4096. The game has this aircraft at 8192 × 8192, which is too large to paint in a browser.');
    expect(sizeNote([late])).toBe('2048 × 2048.');
    expect(sizeNote([sized(late, 1024)])).toBe('2048 × 2048.');
  });
});
