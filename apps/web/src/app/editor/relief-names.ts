import type { Platform } from '@wingpainter/engine';
import { say } from '../language/language';

/** Names of the relief files that fit an aircraft, without `.tga`. All its variants share the layout of the sheet. */
export const reliefNamesOf = ({ variants }: Pick<Platform, 'variants'>): string[] => [...new Set(variants.map(({ normal, file }) => normal ?? `${file}_n`))];

/** Why a file is not the relief of this aircraft, going by its name, or an empty text. */
export const nameProblem = (platform: Platform, name: string, wanted: string): string => {
  const names = reliefNamesOf(platform);
  /* Browsers and Windows add a number to copies. */
  const plain = name.toLowerCase().replace(/\.tga$/, '').replace(/( \(\d+\)| - copy)+$/, '');
  if (/\.tga$/i.test(name) && names.includes(plain)) return '';
  const look = say('Look for {}.', wanted);
  if (/_c\.(tga|dds)$/i.test(name)) return `${say('{} is the colour file.', name)} ${look}`;
  if (/_n( \(\d+\)| - copy)*\.tga$/i.test(name)) return `${say('{} is for another aircraft, not for the {}.', name, platform.name)} ${look}`;
  return `${say('{} is not the relief file.', name)} ${look}`;
};
