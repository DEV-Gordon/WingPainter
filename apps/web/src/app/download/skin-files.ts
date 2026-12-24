import { blkFile, textureFile, type Platform, type Variant } from '@wingpainter/engine';

/** Names Windows keeps for itself. */
const RESERVED = /^(con|nul|prn|aux|com\d|lpt\d)$/i;

/** Turns text into plain letters, digits, `_` and `-`. */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[^A-Za-z0-9 _-]/g, '')
    .trim()
    .replace(/ +/g, '_');

/** What the game will call the skin. Empty if the name has no letter or number it can use. */
export const folderName = (name: string): string => {
  const folder = plain(name).slice(0, 40);
  if (!/[A-Za-z0-9]/.test(folder)) return '';
  return RESERVED.test(folder) ? `${folder}_skin` : folder;
};

/** One folder per variant. With several, each one says which it is. */
export const foldersOf = (name: string, variants: readonly Variant[]): string[] => {
  const folder = folderName(name);
  return variants.map((v) => (variants.length > 1 ? `${folder}_${plain(v.name)}` : folder));
};

/** The variants chosen the last time, or the first one. */
export const chosenOf = (platform: Platform, ids: readonly string[] = []): readonly Variant[] => {
  const chosen = platform.variants.filter((v) => ids.includes(v.id));
  return chosen.length ? chosen : platform.variants.slice(0, 1);
};

/** Nobody has looked at these in the game. */
export const isToTest = ({ status }: Variant) => status === 'to test' || status === 'mapped';

/** Variants that share a sheet get the same picture, so each one is painted once. */
export const sheetsOf = (variants: readonly Variant[]): string[] => [...new Set(variants.flatMap((v) => v.textures.map((t) => t.map)))];

export type SkinFile = { readonly path: string } & ({ readonly text: string } | { readonly sheet: string });

/** Everything that goes in the ZIP: per variant, its `.blk` and one `.tga` per texture. */
export const skinFiles = (name: string, variants: readonly Variant[]): SkinFile[] => {
  const folders = foldersOf(name, variants);
  return variants.flatMap((variant, n) => [
    { path: `${folders[n]}/${variant.file}.blk`, text: blkFile(variant) },
    ...variant.textures.map(({ map }, i) => ({ path: `${folders[n]}/${textureFile(variant, i)}`, sheet: map })),
  ]);
};
