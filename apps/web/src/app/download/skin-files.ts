import { blkFile, textureFile, type Platform, type Texture, type Variant } from '@wingpainter/engine';
import { say } from '../language/language';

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

/** The side of a sheet that is downloaded. The one of the editor, and the only one of most aircraft, is the usual one. */
export const USUAL = 2048;
/** A sheet of 8192 takes 268 MB, and its map does not fit in memory. */
export const LARGE = 4096;
export const sideOf = ({ size = USUAL }: Texture): number => (size >= LARGE ? LARGE : USUAL);

/** A picture to paint: a map, at a size. */
export interface Sheet {
  readonly name: string;
  readonly map: string;
  readonly side: number;
}
const nameOf = (texture: Texture) => (sideOf(texture) === USUAL ? texture.map : `${texture.map} at ${sideOf(texture)}`);

/** Variants that share a sheet get the same picture, so each one is painted once. */
export const sheetsOf = (variants: readonly Variant[]): Sheet[] => [
  ...new Map(variants.flatMap((v) => v.textures.map((texture) => [nameOf(texture), { name: nameOf(texture), map: texture.map, side: sideOf(texture) }] as const))).values(),
];

/** The same variants, with every sheet at the usual size. */
export const atUsualSize = (variants: readonly Variant[]): Variant[] => variants.map((v) => ({ ...v, textures: v.textures.map(({ map, from }) => ({ map, from })) }));

const square = (side: number) => `${side} × ${side}`;

/** What the user is told about the size of the files. */
export const sizeNote = (variants: readonly Variant[]): string => {
  const textures = variants.flatMap((v) => v.textures);
  const sides = [...new Set(textures.map(sideOf))].sort((a, b) => b - a);
  const said = sides.map(square).join(say(' and '));
  const largest = Math.max(...textures.map(({ size = 0 }) => size));
  if (largest > LARGE) return say('{}. The game has this aircraft at {}, which is too large to paint in a browser.', said, square(largest));
  if (textures.every((texture) => texture.size === sideOf(texture))) return say(sides.length > 1 ? '{}, the sizes of this aircraft in the game.' : '{}, the size of this aircraft in the game.', said);
  return `${said}.`;
};

export type SkinFile = { readonly path: string } & ({ readonly text: string } | { readonly sheet: string });

/** Everything that goes in the ZIP: per variant, its `.blk` and one `.tga` per texture. */
export const skinFiles = (name: string, variants: readonly Variant[]): SkinFile[] => {
  const folders = foldersOf(name, variants);
  return variants.flatMap((variant, n) => [
    { path: `${folders[n]}/${variant.file}.blk`, text: blkFile(variant) },
    ...variant.textures.map((texture, i) => ({ path: `${folders[n]}/${textureFile(variant, i)}`, sheet: nameOf(texture) })),
  ]);
};
