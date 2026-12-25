import type { Platform, Project } from '@wingpainter/engine';
import { chosenOf, folderName } from '../download/skin-files';
import { SCHEMES } from './schemes';

/** Letters in the name of a skin. */
export const LONGEST = 40;

/** What the skin shows most, in a few words. Nothing if it is only its base. */
const wearsWhat = ({ layers }: Project): string => {
  for (const layer of layers) {
    if (layer.hidden) continue;
    if (layer.kind === 'camouflage') return SCHEMES.some(({ name, pattern }) => name === layer.scheme && pattern === layer.pattern) ? layer.scheme! : layer.pattern;
    if (layer.kind === 'skin') return layer.name;
  }
  return '';
};

/** The name that a skin has by itself: "Su-25 Tactical". */
const stemOf = (project: Project, platform: Platform): string => {
  const chosen = chosenOf(platform, project.variants);
  return `${chosen.length === 1 ? chosen[0].name : platform.name} ${wearsWhat(project)}`.trim();
};

const numbered = (stem: string, n: number): string => {
  const end = n > 1 ? ` ${n}` : '';
  return stem.slice(0, LONGEST - end.length).trimEnd() + end;
};

/** Whether nobody wrote the name of a skin: it is empty, or the one that it has by itself. */
export const isAutomatic = (project: Project, platform: Platform): boolean => {
  const { name } = project;
  const stem = stemOf(project, platform);
  /* The last one is what a bare skin was called before. */
  const stems = wearsWhat(project) ? [stem] : [stem, `${stem} plain`];
  return !name.trim() || stems.some((each) => name === numbered(each, 1) || name === numbered(each, Number(/ (\d+)$/.exec(name)?.[1] ?? 1)));
};

/** Two skins with the same folder would take the place of each other in the game. */
const sameAs = (name: string) => (folderName(name) || name).toLowerCase();

export const isTaken = (name: string, others: readonly string[]): boolean => others.some((other) => sameAs(other) === sameAs(name));

/** The first name for this skin that no other one has. */
export const freeName = (project: Project, platform: Platform, others: readonly string[]): string => {
  const stem = stemOf(project, platform);
  for (let n = 1; ; n++) {
    const name = numbered(stem, n);
    if (!isTaken(name, others)) return name;
  }
};

/** The skin after a change, with the name that goes with it, unless the user wrote one. */
export const nameAfter = (before: Project, after: Project, platform: Platform, others: readonly string[]): Project => {
  if (after.name !== before.name || !isAutomatic(before, platform) || (after.name.trim() && isAutomatic(after, platform))) return after;
  return { ...after, name: freeName(after, platform, others) };
};
