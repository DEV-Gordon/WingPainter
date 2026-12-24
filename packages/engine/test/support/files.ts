import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import type { Platform } from '../../src';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
export const pathOf = (file: string) => root + file;
export const readText = (file: string) => readFileSync(pathOf(file), 'utf8');
export const readJson = <T>(file: string) => JSON.parse(readText(file)) as T;

/** Files measured on the game are not in the public repository. Says out loud which test is skipped, and why. */
export const missing = (...files: string[]): boolean => {
  const absent = files.filter((file) => !existsSync(pathOf(file)));
  /* Straight to the terminal: some reporters hide what a passing file prints. */
  if (absent.length) process.stderr.write(`Test skipped. Missing, because they are not in the public repository (docs/legal.md): ${absent.join(', ')}\n`);
  return absent.length > 0;
};

export const platformFile = (id: string) => `public/platforms/${id}/platform.json`;
export const mapFile = (id: string, map = `sheet-${id}`) => `public/platforms/${id}/maps/${map}.webp`;
export const readPlatform = (id: string) => readJson<Platform>(platformFile(id));

export const readPicture = async (file: string) => {
  const { data, info } = await sharp(pathOf(file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { rgba: new Uint8Array(data), width: info.width, height: info.height };
};
