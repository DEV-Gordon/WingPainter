import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { hasLetter, isSeated, type SignShape, type Sides } from '@wingpainter/engine';
import { caught } from '../projects/places';
import { bandOn, beganAs, DRAWN, INCH, inInches, longOf, LONGEST_SIGN, nameOfShape, paintAs, paintOf, SIGN_NAMES, topOfNose, written, type DrawnName, type FittedName, type Paint, type ShapeChange, type SignName } from '../projects/shape-edits';
import { readMetres } from '../projects/measures';
import { ColorPicker, Slider } from './controls';
import { Fold } from './fold';
import { Painting } from './painting';
import { QuickColors } from './quick-colors';
import { RecentColors } from './recent-colors';
import { Shapes } from './shapes';
import { sayIfKnown } from '../language/language';
import { T } from '../language/t';

const GROUPS = ['On the aircraft', 'Draw', 'Signs'] as const;
/** Signs with a second colour. */
const TWO_COLORS: readonly SignShape['sign'][] = ['Hazard stripes', 'Rescue', 'Ejection seat'];

/** The shapes: what can be added, those of the layer, and the settings of the selected one. */
@Component({
  selector: 'wp-shapes-panel',
  imports: [T, ColorPicker, Fold, QuickColors, Slider],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shapes-panel.html',
  styleUrls: ['./panel.css', './shapes-panel.css'],
})
export class ShapesPanel {
  protected readonly shapes = inject(Shapes);
  protected readonly painting = inject(Painting);
  protected readonly recent = inject(RecentColors);
  /** Colours to pick with one click. */
  readonly quick = input.required<readonly string[]>();

  protected readonly groups = GROUPS;
  protected readonly drawn = DRAWN;
  protected readonly signs = SIGN_NAMES;
  protected readonly longest = LONGEST_SIGN;
  protected readonly group = signal<(typeof GROUPS)[number]>('On the aircraft');
  protected readonly shape = this.shapes.selected;
  protected readonly seated = computed(() => {
    const shape = this.shape();
    return shape && isSeated(shape) ? shape : null;
  });
  protected readonly fitted = computed(() => {
    const shape = this.shape();
    return shape && !isSeated(shape) ? shape : null;
  });
  /** The measures that the selected one began with, in inches. */
  protected readonly starts = computed((): { readonly width?: number; readonly length?: number; readonly at?: number } => {
    const [shape, outline] = [this.fitted(), this.shapes.outline()];
    const began = shape && outline && beganAs(shape, outline);
    return began ? Object.fromEntries(Object.entries(began).map(([name, metres]) => [name, Math.round(metres / INCH)])) : {};
  });
  protected readonly armed = computed(() => {
    const armed = this.shapes.armed();
    return !armed ? '' : 'drawn' in armed ? armed.drawn : armed.sign;
  });
  /** Each colour of the selected shape, with its name. */
  protected readonly colors = computed((): readonly { readonly label: string; readonly color: string; readonly change: (color: string) => ShapeChange }[] => {
    const shape = this.shape();
    if (!shape) return [];
    if (!isSeated(shape)) return [{ label: 'Color', color: shape.color, change: (color) => ({ color }) }, ...(shape.shape === 'Band' && shape.count > 1 ? [{ label: 'Second color', color: shape.second, change: (second: string) => ({ second }) }] : [])];
    if (shape.shape === 'Sign') return [{ label: 'Color', color: shape.color, change: (color) => ({ color }) }, ...(TWO_COLORS.includes(shape.sign) ? [{ label: 'Second color', color: shape.second, change: (second: string) => ({ second }) }] : [])];
    const { border } = shape;
    return [...(shape.color ? [{ label: 'Fill color', color: shape.color, change: (color: string) => ({ color }) }] : []), ...(border ? [{ label: 'Border color', color: border.color, change: (color: string) => ({ border: { ...border, color } }) }] : [])];
  });
  protected readonly unknown = computed(() => {
    const shape = this.seated();
    return shape?.shape === 'Sign' && [...(shape.text ?? '').toUpperCase()].some((letter) => !hasLetter(letter));
  });
  /** How far a band may go, and how far back a nose. In metres. */
  protected readonly most = computed(() => {
    const outline = this.shapes.outline();
    const shape = this.fitted();
    const wing = outline?.wing ? longOf(outline.wing.extent, 2) : 5;
    const fin = outline?.fin ? longOf(outline.fin.extent, 1) : 2;
    const body = outline ? longOf(outline.body, 0) : 10;
    return { tips: shape?.shape === 'Fin tip' ? fin : wing, nose: body / 2, from: shape?.shape === 'Band' && shape.on === 'Wings' ? 0 : (outline?.body[0][0] ?? -8), to: shape?.shape === 'Band' && shape.on === 'Wings' ? (outline?.wing?.extent[1][2] ?? 8) : (outline?.body[1][0] ?? 8) };
  });

  protected readonly inInches = inInches;
  protected readonly nameOfShape = nameOfShape;
  protected readonly sayIfKnown = sayIfKnown;
  protected readonly paintOf = paintOf;
  protected readonly caught = caught;
  protected readonly inches = (metres: number) => Math.round(metres / INCH);
  protected readonly metres = (inches: number) => inches * INCH;
  /** What was written, in the inches of the slider. */
  protected readonly readInches = (text: string, shown: string) => {
    const metres = readMetres(text, shown);
    return metres === null ? null : metres / INCH;
  };
  /** The same for the place of a band, which is said from the end. */
  protected readonly readAt = (text: string, shown: string) => {
    const inches = this.readInches(text, shown);
    return inches === null ? null : inches + this.most().from / INCH;
  };
  protected readonly round = Math.round;
  protected readonly max = Math.max;

  protected colorOf(shape: ReturnType<typeof this.shape>): string {
    return !shape ? '' : isSeated(shape) && shape.shape !== 'Sign' ? (shape.color ?? shape.border?.color ?? '#000000') : (shape.color ?? '#000000');
  }

  protected addFitted(name: FittedName): void {
    this.shapes.addFitted(name, this.painting.color());
  }

  /** `detail` counts the clicks of a mouse: a key makes none. */
  protected arm(next: { readonly drawn: DrawnName } | { readonly sign: SignName }, { detail }: MouseEvent): void {
    this.shapes.arm(next, detail === 0, this.painting.color(), this.painting.bothSides());
  }

  /** The first colour of the selected shape, or that of the next one. */
  protected pick(color: string): void {
    const [first] = this.colors();
    if (first) {
      this.shapes.change(first.change(color));
      this.recent.use(color);
    }
    else this.painting.color.set(color);
  }

  protected bandOn(on: string): void {
    const outline = this.shapes.outline();
    if (outline) this.shapes.change(bandOn(on as 'Fuselage' | 'Wings', outline));
  }

  protected topOnly(topOnly: boolean): void {
    const outline = this.shapes.outline();
    this.shapes.change(topOnly && outline ? topOfNose(outline) : { topOnly });
  }

  protected edgesOf(where: string): void {
    const { wing, fin } = this.shapes.outline() ?? {};
    this.shapes.change({ wings: where === 'Fin' ? [] : (wing?.lead ?? []), fin: where === 'Wings' ? [] : (fin?.lead ?? []) });
  }

  protected setSides(sides: string): void {
    this.shapes.change({ sides: sides as Sides });
  }

  protected paintAs(paint: string): void {
    const shape = this.seated();
    if (shape && shape.shape !== 'Sign') this.shapes.change(paintAs(shape, paint as Paint));
  }

  protected write(change: { readonly text?: string; readonly height?: number }): void {
    const shape = this.seated();
    if (shape?.shape === 'Sign') this.shapes.change(written(shape, change));
  }
}
