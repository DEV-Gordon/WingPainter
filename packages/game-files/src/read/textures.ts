import { Bytes, textAt } from './bytes';

/** Bytes at the start of a pack of textures that say how long its list is. */
export const TEXTURES_HEAD = 16;
const MARK = 0x32507844; // DxP2
const PICTURE = 0x78534444; // DDSx
const MOST = 16 * 1024 * 1024;
/** Of the description of each picture. */
const EACH = 32;

/** How many bytes after the first 16 hold the list of a pack of textures. The pictures are behind it. */
export const texturesSize = (head: Uint8Array): number => {
  const bytes = new Bytes(head);
  if (bytes.u32() !== MARK) throw new RangeError('This is not a pack of textures of the game.');
  bytes.skip(8);
  const size = bytes.u32();
  if (size > MOST) throw new RangeError('This is not a pack of textures of the game.');
  return size;
};

/** The largest side of each texture of a pack, by its name. `list` is what follows its first 16 bytes. Places in it count from there. */
export const listTextures = (head: Uint8Array, list: Uint8Array): Map<string, number> => {
  const count = new Bytes(head.subarray(8)).u32();
  const bytes = new Bytes(list);
  const namesAt = bytes.u32();
  bytes.goTo(16);
  const picturesAt = bytes.u32();
  if (count * EACH > list.length) throw new RangeError('The file says it holds more than it does.');
  const sides = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    bytes.goTo(namesAt + i * 8);
    const nameAt = bytes.u64();
    bytes.goTo(picturesAt + i * EACH);
    if (nameAt >= list.length || bytes.u32() !== PICTURE) throw new RangeError('The file points outside itself.');
    bytes.skip(8);
    /* What comes after `?` is how the game shows it. */
    sides.set(textAt(list, nameAt).split('?')[0].toLowerCase(), Math.max(bytes.u16(), bytes.u16()));
  }
  return sides;
};

/** What the materials call a texture that is kept at its full size, such as `f_35a_c*` for `f_35a_c$hq*`. Null for the smaller copies. */
export const nameAtFullSize = (texture: string): string | null => (texture.endsWith('$hq*') ? `${texture.slice(0, -4)}*` : null);
