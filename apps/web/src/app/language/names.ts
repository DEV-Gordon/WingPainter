import { language, say, sayIfKnown } from './language';

/* Names that the app gives and the project keeps in English: they are only read in the other language. */

/** "Paint 2". */
export const layerName = (name: string): string => {
  const number = /^Paint (\d+)$/.exec(name)?.[1];
  return number ? say('Paint {}', number) : name;
};

/** Feet and inches are for those who read in English. */
export const isMetric = (): boolean => language() === 'es';

export const inMetres = (metres: number): string => (Math.abs(metres) < 0.995 ? `${Math.round(metres * 100)} cm` : `${metres.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`);

/** A zone, or "Free 2". */
export const placeName = (name: string): string => {
  const number = /^Free (\d+)$/.exec(name)?.[1];
  return number ? say('Free {}', number) : sayIfKnown(name);
};

const LITTLE_ROOM = /^There is little room for a number on the (.+)\. Look at it before you download\.$/;

/** What had to be assumed of an aircraft, as it was written when it was measured. */
export const doubtOf = (doubt: string): string => {
  const zone = LITTLE_ROOM.exec(doubt)?.[1];
  return zone ? say('There is little room for a number on the {}. Look at it before you download.', sayIfKnown(zone[0].toUpperCase() + zone.slice(1)).toLowerCase()) : say(doubt);
};
