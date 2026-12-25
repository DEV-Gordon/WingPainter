/** Reads numbers one after another. Going past the end is an error: a game file is not trusted. */
export class Bytes {
  at = 0;
  readonly #view: DataView;

  constructor(readonly data: Uint8Array) {
    this.#view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  }

  get left(): number {
    return this.data.length - this.at;
  }

  #next(size: number): number {
    const from = this.at;
    this.at += size;
    return from;
  }

  u8 = () => this.#view.getUint8(this.#next(1));
  u16 = () => this.#view.getUint16(this.#next(2), true);
  u32 = () => this.#view.getUint32(this.#next(4), true);
  i32 = () => this.#view.getInt32(this.#next(4), true);
  f32 = () => this.#view.getFloat32(this.#next(4), true);
  u24 = () => this.u16() | (this.u8() << 16);

  /** Eight bytes that hold a small number. */
  u64(): number {
    const low = this.u32();
    return this.u32() * 0x1_0000_0000 + low;
  }

  goTo(at: number): void {
    if (!(at >= 0 && at <= this.data.length)) throw new RangeError('The file points outside itself.');
    this.at = at;
  }

  skip(size: number): void {
    this.goTo(this.at + size);
  }

  take(size: number): Uint8Array {
    const from = this.at;
    this.goTo(from + size);
    if (size < 0) throw new RangeError('The file points outside itself.');
    return this.data.subarray(from, this.at);
  }

  /** How many things of a size there are. No more than fit in what is left. */
  count(each: number): number {
    const count = this.u32();
    if (count * each > this.left) throw new RangeError('The file says it holds more than it does.');
    return count;
  }
}

/** Text up to its first zero. */
export const textAt = (data: Uint8Array, from: number): string => {
  const end = data.indexOf(0, from);
  return new TextDecoder().decode(data.subarray(from, end < 0 ? undefined : end));
};
