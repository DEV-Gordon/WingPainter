import type { Lettering, Mark, MarkImage, NumbersLayer, Place } from '@wingpainter/engine';
import type { Edit } from './edits';
import { say, sayIfKnown } from '../language/language';

/* Changes to numbers, images and texts. `owner` is what the places belong to: the layer of numbers, or one item. */

/** The most items in a project, and places in an item. */
export const MOST = 60;
export const LONGEST_NUMBER = 6;
export const LONGEST_TEXT = 160;
export const MOST_LINES = 6;

export const newText: Lettering & { readonly value: string } = { value: 'TEXT', font: 'Condensed', ink: '#f4f4f0', edge: '#1e2224', outline: 0 };
const newId = () => crypto.randomUUID();

export const labelOf = ({ name, text }: Mark): string => (text ? text.value.trim().split('\n')[0] || say('Text') : name ? sayIfKnown(name) : say('Image'));

export const editNumbers = (change: Partial<NumbersLayer>): Edit => (project) => ({ ...project, layers: project.layers.map((l) => (l.kind === 'numbers' ? { ...l, ...change } : l)) });

const editItems =
  (change: (items: readonly Mark[]) => readonly Mark[]): Edit =>
  (project) => ({ ...project, layers: project.layers.map((l) => (l.kind === 'marks' ? { ...l, items: change(l.items) } : l)) });

/** On top of the others, in the order given. */
export const addItems = (items: readonly Mark[]): Edit => editItems((now) => [...items, ...now].slice(0, MOST));
export const editItem = (id: string, change: Partial<Mark>): Edit => editItems((items) => items.map((item) => (item.id === id ? { ...item, ...change } : item)));
export const dropItem = (id: string): Edit => editItems((items) => items.filter((item) => item.id !== id));

export const moveItem = (id: string, by: number): Edit =>
  editItems((items) => {
    const from = items.findIndex((item) => item.id === id);
    const to = from + by;
    return from < 0 || to < 0 || to >= items.length ? items : items.toSpliced(from, 1).toSpliced(to, 0, items[from]);
  });

export const newItem = (content: { readonly name?: string; readonly image: MarkImage } | { readonly text: NonNullable<Mark['text']> }, places: readonly Place[]): Mark => ({ id: newId(), ...content, places });

/** The copy goes right above, in a place of its own. */
export const copyItem = (item: Mark, place: Place): Mark => ({ ...item, id: newId(), ...(item.name && { name: `${item.name} copy`.slice(0, 40) }), places: [place] });
export const addCopy = (of: string, copy: Mark): Edit => editItems((items) => (items.length >= MOST ? items : items.toSpliced(items.findIndex((item) => item.id === of), 0, copy)));

export const editImage = (id: string, change: Partial<MarkImage>): Edit => editItems((items) => items.map((item) => (item.id === id && item.image ? { ...item, image: { ...item.image, ...change } } : item)));

export const editText = (id: string, change: Partial<NonNullable<Mark['text']>>): Edit =>
  editItems((items) =>
    items.map((item) => {
      if (item.id !== id || !item.text) return item;
      const text = { ...item.text, ...change };
      return { ...item, text: { ...text, value: text.value.split('\n').slice(0, MOST_LINES).join('\n').slice(0, LONGEST_TEXT) } };
    }),
  );

const editPlaces =
  (owner: string, change: (places: readonly Place[]) => readonly Place[]): Edit =>
  (project) => ({
    ...project,
    layers: project.layers.map((l) => {
      if (l.kind === 'numbers' && l.id === owner) return { ...l, places: change(l.places) };
      return l.kind === 'marks' ? { ...l, items: l.items.map((item) => (item.id === owner ? { ...item, places: change(item.places) } : item)) } : l;
    }),
  });

export const addPlace = (owner: string, place: Place): Edit => editPlaces(owner, (places) => (places.length >= MOST ? places : [...places, place]));
export const dropPlace = (owner: string, id: string): Edit => editPlaces(owner, (places) => places.filter((place) => place.id !== id));
export const editPlace = (owner: string, id: string, change: Partial<Place>): Edit => editPlaces(owner, (places) => places.map((place) => (place.id === id ? { ...place, ...change } : place)));
