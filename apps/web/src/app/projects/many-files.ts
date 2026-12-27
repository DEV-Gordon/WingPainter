import { inflateSync } from 'fflate';

/* A ZIP that can be larger than what fits in memory: it is written and read one file at a time, and none is compressed again. */

const HEADER = 0x04034b50;
const ENTRY = 0x02014b50;
const END = 0x06054b50;
const END_SIZE = 22;
/** Names are UTF-8. */
const FLAGS = 0x0800;
const LARGEST = 0xffff_fffe;
const MOST_FILES = 0xfffe;

type Bytes = Uint8Array<ArrayBuffer>;

const table = Uint32Array.from({ length: 256 }, (_, n) => {
  let value = n;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});
const checksum = (bytes: Uint8Array): number => {
  let value = 0xffffffff;
  for (const byte of bytes) value = table[(value ^ byte) & 255] ^ (value >>> 8);
  return ~value >>> 0;
};

/** What the header of a file and its line in the list have in common, from the flags to the size of the name. */
const describe = (view: DataView, at: number, sum: number, size: number, name: number, now: Date): void => {
  view.setUint16(at, FLAGS, true);
  view.setUint16(at + 4, (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), true);
  view.setUint16(at + 6, ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate(), true);
  view.setUint32(at + 8, sum, true);
  view.setUint32(at + 12, size, true);
  view.setUint32(at + 16, size, true);
  view.setUint16(at + 20, name, true);
};

export class ManyFiles {
  /** Each one is with the browser, which can keep it out of memory. */
  readonly #parts: Blob[] = [];
  readonly #entries: Bytes[] = [];
  readonly #now = new Date();
  #size = 0;

  add(name: string, bytes: Bytes): void {
    const called = new TextEncoder().encode(name);
    const sum = checksum(bytes);
    const header = new Uint8Array(30 + called.length);
    const top = new DataView(header.buffer);
    top.setUint32(0, HEADER, true);
    top.setUint16(4, 20, true);
    describe(top, 6, sum, bytes.length, called.length, this.#now);
    header.set(called, 30);

    const entry = new Uint8Array(46 + called.length);
    const line = new DataView(entry.buffer);
    line.setUint32(0, ENTRY, true);
    line.setUint16(4, 20, true);
    line.setUint16(6, 20, true);
    describe(line, 8, sum, bytes.length, called.length, this.#now);
    line.setUint32(42, this.#size, true);
    entry.set(called, 46);

    this.#parts.push(new Blob([header, bytes]));
    this.#entries.push(entry);
    this.#size += header.length + bytes.length;
    if (this.#size > LARGEST || this.#entries.length > MOST_FILES) throw new RangeError('It does not fit in one ZIP.');
  }

  close(): Blob {
    const end = new DataView(new ArrayBuffer(END_SIZE));
    const count = this.#entries.length;
    end.setUint32(0, END, true);
    end.setUint16(8, count, true);
    end.setUint16(10, count, true);
    end.setUint32(12, this.#entries.reduce((sum, { length }) => sum + length, 0), true);
    end.setUint32(16, this.#size, true);
    return new Blob([...this.#parts, ...this.#entries, end], { type: 'application/zip' });
  }
}

export interface FileInside {
  readonly name: string;
  readonly size: number;
  /** Null if it is not as it was written, or larger than `most`. */
  readonly read: (most: number) => Promise<Bytes | null>;
}

const slice = async (file: Blob, from: number, to: number) => new DataView(await file.slice(from, to).arrayBuffer());

/** The files of a ZIP, without reading them. Null if it is not one, or it is not whole. */
export const filesInside = async (file: Blob): Promise<readonly FileInside[] | null> => {
  /* A ZIP can end with a remark. */
  const start = Math.max(0, file.size - END_SIZE - 0xffff);
  const tail = await slice(file, start, file.size);
  let at = tail.byteLength - END_SIZE;
  while (at >= 0 && tail.getUint32(at, true) !== END) at--;
  if (at < 0) return null;
  const [size, from] = [tail.getUint32(at + 12, true), tail.getUint32(at + 16, true)];
  if (from + size > start + at) return null;
  const list = await slice(file, from, from + size);
  const files: FileInside[] = [];
  for (let here = 0; here < size; ) {
    if (here + 46 > size || list.getUint32(here, true) !== ENTRY) return null;
    const entry = here;
    const [name, extra, remark] = [28, 30, 32].map((field) => list.getUint16(entry + field, true));
    here += 46 + name + extra + remark;
    if (here > size) return null;
    const [method, sum, packed, whole, header] = [list.getUint16(entry + 10, true), ...[16, 20, 24, 42].map((field) => list.getUint32(entry + field, true))];
    files.push({
      name: new TextDecoder().decode(new Uint8Array(list.buffer, entry + 46, name)),
      size: whole,
      read: async (most) => {
        if (whole > most || packed > most || header + 30 > file.size) return null;
        const top = await slice(file, header, header + 30);
        if (top.getUint32(0, true) !== HEADER) return null;
        const data = header + 30 + top.getUint16(26, true) + top.getUint16(28, true);
        const bytes = new Uint8Array(await file.slice(data, data + packed).arrayBuffer());
        try {
          /* Other programs compress what they pack again. */
          const found = method === 0 ? bytes : method === 8 ? inflateSync(bytes, { out: new Uint8Array(whole) }) : null;
          return found?.length === whole && checksum(found) === sum ? (found as Bytes) : null;
        } catch {
          return null;
        }
      },
    });
  }
  return files;
};
