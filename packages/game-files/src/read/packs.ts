/* Follows the reader of WT Skin Studio (https://github.com/Leo-romeo/WTSkinStudio), Copyright (C) 2026 its authors,
   ported by them from Dagor Asset Explorer. GPL-3.0-or-later, see LICENSE. */
import { Bytes } from './bytes';

/** Something inside a `.grp`, and where. */
export interface Resource {
  readonly name: string;
  readonly kind: 'model' | 'skeleton';
  readonly offset: number;
  readonly size: number;
}

const KINDS: Readonly<Record<number, Resource['kind']>> = { 0xb4b7d9c4: 'model', 0x56f81b6d: 'skeleton' };
/** Bytes at the start of a pack that say how long its list is. */
export const PACK_HEAD = 16;
const START = 0xc;
const MOST = 64 * 1024 * 1024;

/** How many bytes from the start of a pack hold its list. The rest is not read to know what is inside. */
export const listSize = (head: Uint8Array): number => {
  const bytes = new Bytes(head);
  bytes.skip(8);
  const size = bytes.u32() + 4 + START;
  if (size > MOST) throw new RangeError('This is not a pack of the game.');
  return size;
};

/** The models and skeletons of a pack, from its first bytes. */
export const listPack = (start: Uint8Array): Resource[] => {
  const bytes = new Bytes(start.subarray(START, listSize(start)));
  const end = bytes.u32() + 0x10;
  const namesAt = bytes.u32() - START;
  const nameCount = bytes.u32();
  bytes.skip(8 + 4);
  const count = bytes.u32();
  bytes.skip(8 + 8 + 8);
  const text = bytes.take(namesAt - bytes.at);
  if (nameCount * 4 > bytes.left) throw new RangeError('The file says it holds more than it does.');
  const starts = Array.from({ length: nameCount }, () => bytes.u32() - 0x40);
  if (count * 12 > bytes.left) throw new RangeError('The file says it holds more than it does.');
  const decoder = new TextDecoder();
  const entries = Array.from({ length: count }, (_, i) => {
    const name = i < nameCount ? decoder.decode(text.subarray(starts[i], starts[i + 1])).replace(/\0+$/, '') : '';
    const kind = KINDS[bytes.u32()];
    const offset = bytes.u32();
    const id = bytes.u16();
    bytes.skip(2);
    return { name, kind, offset, id };
  });
  return entries.flatMap(({ name, kind, offset, id }) => (kind ? [{ name, kind, offset, size: (entries[id + 1]?.offset ?? end) - offset }] : []));
};
