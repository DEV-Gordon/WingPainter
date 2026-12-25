import { unzlibSync } from 'fflate';
import { decompress as unzstd } from 'fzstd';
import type { Bytes } from './bytes';
import { WTLZ } from './wtlz.js';

/** No model comes near it. A file made to hurt could ask for any size. */
const MOST = 256 * 1024 * 1024;

const within = (size: number): number => {
  if (size > MOST) throw new RangeError('The file is too large to be a model.');
  return size;
};

/** The size that the header of a zstd stream gives, or 0 if it gives none. */
const zstdSize = (data: Uint8Array): number => {
  const flags = data[4] ?? 0;
  const code = flags >> 6;
  const single = (flags >> 5) & 1;
  const bytes = code ? 1 << code : single;
  const from = 5 + (single ? 0 : 1) + [0, 1, 2, 4][flags & 3];
  let size = 0;
  for (let i = bytes - 1; i >= 0; i--) size = size * 256 + (data[from + i] ?? 0);
  return code === 1 ? size + 256 : size;
};

export const readZstd = (data: Uint8Array): Uint8Array => {
  within(zstdSize(data));
  return unzstd(data);
};

/** A block with its size and how it is packed ahead of it. */
export const readPacked = (bytes: Bytes): Uint8Array => {
  const size = bytes.u24();
  const method = bytes.u8();
  const data = bytes.take(size);
  switch (method) {
    case 0x00:
      return data;
    case 0x40:
      return readZstd(data);
    case 0x60:
      return unzlibSync(data);
    case 0x80: {
      const raw = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(0, true);
      return WTLZ.decompress(data.subarray(4), within(raw));
    }
    default:
      throw new Error(`The model is packed in a way this app does not know (${method}).`);
  }
};
