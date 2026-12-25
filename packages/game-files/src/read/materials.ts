/* Follows the reader of WT Skin Studio (https://github.com/Leo-romeo/WTSkinStudio), Copyright (C) 2026 its authors,
   ported by them from Dagor Asset Explorer. GPL-3.0-or-later, see LICENSE. */
import { Bytes, textAt } from './bytes';
import { readZstd } from './unpack';

/** What a part of a model is made of. */
export interface Material {
  /** The kind of surface, such as `dynamic_masked_…` or `aces_weapon_fire`. */
  readonly surface: string;
  /** Its colour texture as the game calls it, ending in `*`, or none. */
  readonly texture: string;
  /** Its relief. */
  readonly relief: string;
}

interface Block {
  readonly name: string;
  readonly first: number;
  readonly count: number;
  readonly children: readonly [from: number, count: number];
}

/** A number of up to 32 bits, seven in each byte. */
const packedNumber = (bytes: Bytes, most = 5): number => {
  let value = 0;
  for (let i = 0; i < most; i++) {
    const byte = bytes.u8();
    value += (byte & 0x7f) * 2 ** (7 * i);
    if (!(byte & 0x80)) break;
  }
  return value;
};

/** `dynModelDesc.bin`: the materials of every model of the game. */
export class Materials {
  readonly #names: readonly string[];
  readonly #texts: Uint8Array;
  readonly #values: DataView;
  readonly #blocks: Block[] = [];
  readonly #models = new Map<string, Block>();

  constructor(file: Uint8Array) {
    const outer = new Bytes(file);
    if (outer.u8() !== 2) throw new Error('The list of materials of the game has another format.');
    const bytes = new Bytes(readZstd(outer.take(outer.u24())));
    bytes.u8();
    packedNumber(bytes);
    this.#names = new TextDecoder().decode(bytes.take(packedNumber(bytes)).subarray(2)).split('\0');
    const blocks = packedNumber(bytes);
    const values = packedNumber(bytes);
    this.#texts = bytes.take(packedNumber(bytes));
    const list = bytes.take(values * 8);
    this.#values = new DataView(list.buffer, list.byteOffset, list.byteLength);
    if (blocks * 3 > bytes.left) throw new RangeError('The file says it holds more than it does.');
    let first = 0;
    let child = 0;
    for (let i = 0; i < blocks; i++) {
      const name = this.#names[packedNumber(bytes) - 2] ?? '';
      const count = packedNumber(bytes, 3);
      const inside = packedNumber(bytes, 3);
      if (inside) child = packedNumber(bytes);
      this.#blocks.push({ name, first, count, children: [child, inside] });
      first += count;
    }
    for (const model of this.#inside(this.#blocks[0])) this.#models.set(model.name, model);
  }

  /** In the order that the model counts them. Null if the game does not list it. */
  of(model: string): Material[] | null {
    const block = this.#models.get(model);
    if (!block) return null;
    const inside = this.#inside(block);
    const textures = inside.find(({ name }) => name === 'tex');
    const names = textures ? this.#valuesOf(textures).map(({ value }) => String(value)) : [];
    return ['matR', 'mat', 'matS'].flatMap((kind) =>
      this.#inside(inside.find(({ name }) => name === kind)).map((material) => {
        const values = new Map(this.#valuesOf(material).map(({ name, value }) => [name, value]));
        const slot = (name: string) => names[Number(values.get(name) ?? -1)] ?? '';
        return { surface: String(values.get('cls') ?? ''), texture: slot('t0'), relief: slot('t2') };
      }),
    );
  }

  #inside(block: Block | undefined): Block[] {
    return block ? this.#blocks.slice(block.children[0], block.children[0] + block.children[1]) : [];
  }

  /** Only texts and whole numbers matter here. */
  #valuesOf({ first, count }: Block): { readonly name: string; readonly value: string | number }[] {
    return Array.from({ length: count }, (_, i) => {
      const at = (first + i) * 8;
      const kind = this.#values.getUint32(at, true);
      const raw = this.#values.getUint32(at + 4, true);
      const name = this.#names[(kind & 0xffffff) - 1] ?? '';
      if (((kind >>> 24) & 15) !== 1) return { name, value: raw };
      return { name, value: raw & 0x8000_0000 ? (this.#names[(raw & 0x7fff_ffff) - 1] ?? '') : textAt(this.#texts, raw) };
    });
  }
}
