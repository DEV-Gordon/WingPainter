import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { SavedSkin } from '../src/app/projects/project-store';
import { isWorthCopying } from '../src/app/projects/last-copy';
import { filesInside, ManyFiles } from '../src/app/projects/many-files';

const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());
const packed = () => {
  const file = new ManyFiles();
  /* One of them is a ZIP too, with the same signatures inside. */
  file.add('Tiburón.wingpainter', zipSync({ 'project.json': strToU8('{}') }) as Uint8Array<ArrayBuffer>);
  file.add('empty', new Uint8Array(0));
  file.add('b.txt', strToU8('hello'.repeat(90)) as Uint8Array<ArrayBuffer>);
  return file.close();
};

describe('AC-028-1 the file of many skins', () => {
  it('is a ZIP that any program opens', async () => {
    const files = unzipSync(await bytesOf(packed()));
    expect(Object.keys(files)).toEqual(['Tiburón.wingpainter', 'empty', 'b.txt']);
    expect(strFromU8(files['b.txt'])).toBe('hello'.repeat(90));
    expect(Object.keys(unzipSync(files['Tiburón.wingpainter']))).toEqual(['project.json']);
  });

  it('is read back, also when another program packed it again', async () => {
    const again = new Blob([zipSync({ a: strToU8('hello'.repeat(90)), b: [strToU8('x'), { level: 0 }] }, { comment: 'mine' }) as Uint8Array<ArrayBuffer>]);
    for (const [blob, texts] of [[packed(), [null, '', 'hello'.repeat(90)]], [again, ['hello'.repeat(90), 'x']]] as const) {
      const files = (await filesInside(blob))!;
      expect(files).toHaveLength(texts.length);
      for (const [i, text] of texts.entries()) if (text !== null) expect(strFromU8((await files[i].read(1000))!)).toBe(text);
    }
  });
});

describe('AC-028-3 a damaged file', () => {
  it('only loses what is damaged', async () => {
    const bytes = await bytesOf(packed());
    bytes[60] ^= 1;
    const files = (await filesInside(new Blob([bytes])))!;
    expect(await files[0].read(1000)).toBeNull();
    expect(await files[1].read(1000)).toHaveLength(0);
    expect(await files[2].read(1000)).toHaveLength(450);
    expect(await files[2].read(449)).toBeNull();
  });

  it('cut short, or not a ZIP, is not one', async () => {
    const bytes = await bytesOf(packed());
    for (const wrong of [bytes.slice(0, -30), bytes.slice(40), new Uint8Array(0), strToU8('text'.repeat(40)) as Uint8Array<ArrayBuffer>]) expect(await filesInside(new Blob([wrong]))).toBeNull();
  });

  it('that says impossible sizes ends, and asks for no memory', async () => {
    const bytes = await bytesOf(packed());
    for (let at = 0; at < bytes.length; at++) {
      const wrong = bytes.slice();
      wrong[at] = 0xff;
      for (const file of (await filesInside(new Blob([wrong]))) ?? []) await file.read(1000);
    }
  });
});

it('AC-028-1 a copy is offered after some work, and not again after one', () => {
  const day = 86_400_000;
  const now = 100 * day;
  const skins = (...days: number[]) => days.map((ago) => ({ updated: now - ago * day }) as SavedSkin);
  expect(isWorthCopying([], 0, now)).toBe(false);
  expect(isWorthCopying(skins(0, 1), 0, now)).toBe(false);
  expect(isWorthCopying(skins(0, 1, 2), 0, now)).toBe(true);
  expect(isWorthCopying(skins(8), 0, now)).toBe(true);
  expect(isWorthCopying(skins(0, 1, 2, 9), now - 0.5 * day, now)).toBe(false);
  expect(isWorthCopying(skins(8), now - 9 * day, now)).toBe(true);
});
