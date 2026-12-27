import type { Project } from '@wingpainter/engine';
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { withoutIdleBrushes } from './paint-edits';
import { DAMAGED, MANY, MOST_BYTES, NOT_ONE, ProjectFileError, TOO_BIG } from './project-file-error';

/* `<name>.wingpainter`: a ZIP with `project.json` and `images/<id>.png`. Whatever comes in one is not to be trusted. */

const MOST_ENTRIES = 200;
/** Long side of an image, in pixels. Nothing larger is ever saved. */
const LONGEST_SIDE = 768;
/** Only the file of many skins has it. */
export const SKINS = 'skins.json';
const IMAGE = /^images\/([a-z0-9-]{1,64})\.png$/;

export type Images = ReadonlyMap<string, Uint8Array<ArrayBuffer>>;

export const packProject = (project: Project, images: Images): Uint8Array<ArrayBuffer> => {
  const files: Zippable = { 'project.json': [strToU8(JSON.stringify(withoutIdleBrushes(project), null, 1)), { level: 6 }] };
  /* A PNG is already compressed. */
  for (const [id, png] of images) files[`images/${id}.png`] = [png, { level: 0 }];
  return zipSync(files);
};

const isPng = (bytes: Uint8Array): boolean => {
  if (bytes.length < 33 || [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].some((byte, i) => bytes[i] !== byte)) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  const sides = [view.getUint32(16), view.getUint32(20)];
  return sides.every((side) => side > 0 && side <= LONGEST_SIDE);
};

/** What a project file says, without checking it: only that it is one, and of a sane size. */
export const unpackProject = (file: Uint8Array): { readonly json: unknown; readonly images: Images } => {
  if (file.length > MOST_BYTES) throw new ProjectFileError(TOO_BIG);
  if (file[0] !== 0x50 || file[1] !== 0x4b) throw new ProjectFileError(NOT_ONE);
  let entries = 0;
  let bytes = 0;
  let files: Record<string, Uint8Array<ArrayBuffer>>;
  try {
    files = unzipSync(file, {
      filter: ({ name, originalSize }) => {
        if (name === SKINS) throw new ProjectFileError(MANY);
        /* A small ZIP can hold gigabytes: they are counted before they are opened. */
        bytes += originalSize;
        if (++entries > MOST_ENTRIES || bytes > MOST_BYTES) throw new ProjectFileError(TOO_BIG);
        return name === 'project.json' || IMAGE.test(name);
      },
    });
  } catch (error) {
    throw error instanceof ProjectFileError ? error : new ProjectFileError(DAMAGED, { cause: error });
  }
  if (!Object.hasOwn(files, 'project.json')) throw new ProjectFileError(NOT_ONE);
  const images = new Map(Object.entries(files).flatMap(([name, data]) => (name === 'project.json' ? [] : [[IMAGE.exec(name)![1], data] as const])));
  if (![...images.values()].every(isPng)) throw new ProjectFileError(DAMAGED);
  try {
    return { json: JSON.parse(strFromU8(files['project.json'])), images };
  } catch (cause) {
    throw new ProjectFileError(DAMAGED, { cause });
  }
};
