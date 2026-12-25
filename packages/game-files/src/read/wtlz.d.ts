export const WTLZ: {
  /** Exactly `rawSize` bytes, or an error. */
  decompress(source: Uint8Array, rawSize: number): Uint8Array<ArrayBuffer>;
};
