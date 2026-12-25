import type { Material } from '../read/materials';
import type { Model, Part } from '../read/model';
import { glbOf, type MeshPart } from './mesh';
import { isGear, isLoad, sortParts } from './sort';
import { normalsOf, SHEET, soupOf } from './soup';

/**
 * Only the shape of an aircraft, to look at it: a `.glb` like the one of `measureAircraft`, in a tenth of the time.
 * What cannot be seen from outside is still there, and nothing is known of its holes.
 */
export const bareShape = (model: Model, materials: readonly Material[]): Uint8Array<ArrayBuffer> => {
  /* The second level has a quarter of the triangles, and from here nobody can tell. */
  const levels = model.levels.length > 1 ? model.levels.slice(1) : model.levels;
  const { skin, glass, dark } = sortParts({ ...model, levels }, materials);
  const isShown = (part: Part) => !isLoad(part) && !isGear(part.name.toLowerCase());
  const meshOf = (name: string, parts: readonly Part[]): MeshPart => {
    const { corners, sheet } = soupOf(parts);
    return { name, corners, normals: normalsOf(corners), sheet: sheet.map((texel) => texel / SHEET) };
  };
  const isInside = ({ material }: Part) => /interior|cockpit|seat|bay|inside/.test(materials[material]?.texture ?? '');
  const shown = skin.map((parts) => parts.filter(isShown)).filter((parts) => parts.length);
  const rest = [meshOf('glass', glass.filter(isShown)), meshOf('dark', dark.filter((part) => isShown(part) && !isInside(part)))];
  return glbOf([...shown.map((parts, n) => meshOf(n ? `paint-${n + 1}` : 'paint', parts)), ...rest.filter(({ corners }) => corners.length)]);
};
