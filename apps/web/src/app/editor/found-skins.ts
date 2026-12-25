import { textureFile, type Platform } from '@wingpainter/engine';
import { readBlk } from '@wingpainter/game-files';

/* Which files of a folder are the paint of the open aircraft. The `.blk` says so; the names of the folders do not count. */

/** A `.blk` is a few lines. */
const LONGEST = 1_000_000;

export interface FoundSkin {
  readonly name: string;
  /** One for each texture of the aircraft. Null where the skin does not change it. */
  readonly sheets: readonly (File | null)[];
}

export type Search =
  | { readonly skin: FoundSkin }
  /** Name of a file that the `.blk` asks for and is not there. */
  | { readonly lost: string }
  | { readonly not: 'a skin' | 'this aircraft' };

const plain = (texture: string) => texture.toLowerCase().replace(/\*$/, '').replace(/\$hq$/, '');
const lastOf = (path: string) => path.split(/[\\/]/).at(-1)!.toLowerCase();

/** The skin of a folder, for an aircraft. */
export const skinIn = async (name: string, files: readonly File[], { variants }: Pick<Platform, 'variants'>): Promise<Search> => {
  const texts = await Promise.all(files.filter((file) => /\.blk$/i.test(file.name) && file.size < LONGEST).map((file) => file.text()));
  const replaced = texts.flatMap(readBlk);
  if (!replaced.length) return { not: 'a skin' };
  let lost = '';
  const sheets = variants[0].textures.map((_, n) => {
    for (const variant of variants) {
      const wanted = replaced.find(({ from }) => plain(from) === plain(variant.textures[n].from));
      if (!wanted) continue;
      const file = files.find((each) => each.name.toLowerCase() === lastOf(wanted.to));
      if (file) return file;
      lost ||= lastOf(wanted.to);
    }
    return null;
  });
  if (sheets.some(Boolean)) return { skin: { name, sheets } };
  return lost ? { lost } : { not: 'this aircraft' };
};

/** The aircraft that a file without its `.blk` is for, going by its name: this one, another one, or nobody knows. */
export const looseSkin = (file: File, { variants }: Pick<Platform, 'variants'>, others: ReadonlySet<string>): FoundSkin | 'relief' | 'another aircraft' => {
  const name = file.name.replace(/\.[a-z]+$/i, '').replace(/( \(\d+\)| - copy)+$/i, '');
  const key = name.toLowerCase();
  const count = variants[0].textures.length;
  const at = (n: number): FoundSkin => ({ name, sheets: Array.from({ length: count }, (_, i) => (i === n ? file : null)) });
  for (const variant of variants)
    for (let n = 0; n < count; n++) if (key === plain(variant.textures[n].from) || `${key}.tga` === textureFile(variant, n).toLowerCase()) return at(n);
  if (/_n$/.test(key)) return 'relief';
  return others.has(key) || others.has(key.replace(/_c$/, '')) ? 'another aircraft' : at(0);
};
