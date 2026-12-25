/** One picture of a video, as the browser packed it. */
export interface Packed {
  readonly bytes: Uint8Array;
  readonly milliseconds: number;
  /** It does not need the ones before. */
  readonly whole: boolean;
}

const joined = (parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const all = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
};

const bytesOf = (value: number, count: number) => Uint8Array.from({ length: count }, (_, i) => Math.floor(value / 256 ** (count - 1 - i)) % 256);
/** A piece of a WebM file: what it is, how long it is, and what it holds. */
const piece = (id: number, ...parts: readonly Uint8Array[]): Uint8Array => {
  const body = joined(parts);
  const size = bytesOf(body.length, 8);
  size[0] = 1;
  return joined([bytesOf(id, id > 0xffffff ? 4 : id > 0xffff ? 3 : id > 0xff ? 2 : 1), size, body]);
};
const number = (id: number, value: number) => piece(id, bytesOf(value, 6));
const text = (id: number, value: string) => piece(id, new TextEncoder().encode(value));
const real = (id: number, value: number) => {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setFloat64(0, value);
  return piece(id, bytes);
};

/** A WebM file with one track of video, and its length, which players need to go back and forth. */
export const packWebm = (codec: 'VP8' | 'VP9', width: number, height: number, milliseconds: number, frames: readonly Packed[]): Uint8Array<ArrayBuffer> => {
  const clusters: Packed[][] = [];
  for (const frame of frames) {
    if (frame.whole || !clusters.length) clusters.push([]);
    clusters.at(-1)!.push(frame);
  }
  return joined([
    piece(0x1a45dfa3, number(0x4286, 1), number(0x42f7, 1), number(0x42f2, 4), number(0x42f3, 8), text(0x4282, 'webm'), number(0x4287, 4), number(0x4285, 2)),
    piece(
      0x18538067,
      /* Times are in thousandths of a second. */
      piece(0x1549a966, number(0x2ad7b1, 1_000_000), real(0x4489, milliseconds), text(0x4d80, 'WingPainter'), text(0x5741, 'WingPainter')),
      piece(0x1654ae6b, piece(0xae, number(0xd7, 1), number(0x73c5, 1), number(0x83, 1), number(0x9c, 0), text(0x86, `V_${codec}`), piece(0xe0, number(0xb0, width), number(0xba, height)))),
      ...clusters.map((group) =>
        piece(0x1f43b675, number(0xe7, group[0].milliseconds), ...group.map(({ bytes, milliseconds: at, whole }) => piece(0xa3, Uint8Array.of(0x81), bytesOf(at - group[0].milliseconds, 2), Uint8Array.of(whole ? 0x80 : 0), bytes))),
      ),
    ),
  ]);
};
