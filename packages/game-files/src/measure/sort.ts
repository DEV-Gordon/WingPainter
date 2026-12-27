import type { Material } from '../read/materials';
import type { Model, Part } from '../read/model';
import { areaOf } from './soup';

/** What hangs from the aircraft, or sits in it. */
const LOAD = /pylon|pod|tank|lau|apu|aku|launcher|holder|chute|seat|pilot|gunner|bomb|rocket|aero_|adapter|mbd|bdz/;
/** Parts of the aircraft all the same: the cockpit of the F-111, the spine of a Kfir, the doors of a Vautour. */
const OWN = /^(escape_pod|fuse|cover)/;
/** Parts of any aircraft. What wears another texture and is not one of these is a load with a name of its own, such as `sniper`. */
const PART = /^(fuse|tail|wing|elev|aileron|flap|slat|spoiler|rudder|stab|blister|cockpit|cabin|gear|wheel|nozzle|engine|hatch|airbrake|cover|prop|turbine|cannon|gun|escape_pod)/;
/** Loads by what they wear: the parts of a gun pod are only called `gun1`. */
const LOAD_TEXTURE = /pod|pylon|missile|tank|bomb|rocket|sppu|launcher|(^|_)(lau|apu|aku|mbd|bdz)_/;
/** Sights and sensors. They belong to the aircraft only when their housing wears its skin; the others are in a pod that is not shown. */
const SIGHT = /^(optic|an_aaq|atlis|delta_ng|boz|su_hod|su_mercury|ch_jdc|terma|us_aim)/;
/** What takes the place of a part once it is hit: the game shows one or the other. */
const BROKEN = /_dmg$/i;
const EFFECT = /fire|null|propeller|alpha/;
/** A texture with one of these in its name is never a second sheet of the skin. */
const NOT_SKIN = /inside|interior|cockpit|bay|pylon|pod|nozzle|sppu|missile|tank|bomb|gun|glass/;
/** A second sheet has at least this share of the first one. */
const SECOND = 0.15;

export interface Sorted {
  /** The colour textures of the skin, the main one first. As the game calls them, ending in `*`. */
  readonly textures: readonly string[];
  readonly relief: string;
  /** For each texture, everything that wears it. */
  readonly skin: readonly (readonly Part[])[];
  readonly glass: readonly Part[];
  /** What is neither skin nor glass, and can be seen. */
  readonly dark: readonly Part[];
  /** What hides the skin, with less detail. */
  readonly solid: readonly Part[];
  /** The start of a flame, and the flash of a gun. */
  readonly flames: readonly Part[];
  readonly flashes: readonly Part[];
}

export const isLoad = ({ name }: Pick<Part, 'name'>) => LOAD.test(name.toLowerCase()) && !OWN.test(name.toLowerCase());
export const isGear = (name: string) => /^(gear|wheel)/.test(name);

export const sortParts = (model: Model, materials: readonly Material[]): Sorted => {
  const of = ({ material }: Part) => materials[material] ?? { surface: '', texture: '', relief: '' };
  const isEffect = (part: Part) => EFFECT.test(of(part).surface);
  const isGlass = (part: Part) => of(part).surface.includes('glass');
  const [fine, coarse = fine] = model.levels.map((level) => level.filter(({ name }) => !BROKEN.test(name)));
  /* Marks of the places that can be hit, without a shape. */
  const isHelper = ({ name, corners }: Part) => /^(tail|stab)$/i.test(name) && corners.length < 60 * 9;
  const parts = fine.filter((part) => !isEffect(part) && !isHelper(part));

  const areas = new Map<string, number>();
  for (const part of parts) if (of(part).texture && !isGlass(part) && !isLoad(part)) areas.set(of(part).texture, (areas.get(of(part).texture) ?? 0) + areaOf(part.corners));
  const ranked = [...areas].sort((a, b) => b[1] - a[1]);
  if (!ranked.length) throw new Error('The model has no skin to paint.');
  const main = ranked.find(([name]) => !NOT_SKIN.test(name)) ?? ranked[0];
  const textures = [main[0], ...ranked.filter(([name, area]) => name !== main[0] && area > SECOND * main[1] && !NOT_SKIN.test(name)).map(([name]) => name)];

  const stemOf = ({ name }: Part) => /^[a-z]+\d*/.exec(name.toLowerCase())?.[0] ?? '';
  const housed = new Set(fine.filter((part) => textures.includes(of(part).texture) && !isGlass(part)).map(stemOf));
  const isPodGlass = (part: Part) => isGlass(part) && SIGHT.test(part.name.toLowerCase()) && !housed.has(stemOf(part));
  const isSolid = (part: Part) => !isPodGlass(part) && !isEffect(part) && !isHelper(part) && !isLoad(part) && (textures.includes(of(part).texture) || isGlass(part) || (PART.test(part.name.toLowerCase()) && !LOAD_TEXTURE.test(of(part).texture)));
  return {
    textures,
    relief: materials.find(({ texture }) => texture === main[0])?.relief ?? '',
    skin: textures.map((texture) => parts.filter((part) => of(part).texture === texture && !isGlass(part))),
    glass: parts.filter((part) => isGlass(part) && !isLoad(part) && !isPodGlass(part)),
    dark: parts.filter((part) => isSolid(part) && !isGlass(part) && !textures.includes(of(part).texture)),
    solid: coarse.filter(isSolid),
    flames: fine.filter(({ name }) => /^jet_flame/i.test(name)),
    flashes: fine.filter((part) => /^flare/i.test(part.name) && /weapon_fire/.test(of(part).surface)),
  };
};
