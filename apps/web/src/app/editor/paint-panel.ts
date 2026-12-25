import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { brushSwatch, TIPS, tipSwatch, type AreaName, type OwnBrush, type PaintLayer, type TipName, type Turn } from '@wingpainter/engine';
import { colorsOf, findLayer, flipHidden, setOpacity } from '../projects/edits';
import { clearPaint, MOST_BRUSHES, MOST_PAINTS, MOST_STROKES, paintsOf, renamePaint } from '../projects/paint-edits';
import { fingers } from '../look/fingers';
import { readMetres } from '../projects/measures';
import { ColorPicker, Slider, Swatch } from './controls';
import { OpenSkin } from './open-skin';
import { OwnTips } from './own-tips';
import { Painting, sizeOf, type ToolName } from './painting';
import { QuickColors } from './quick-colors';
import { ShapesPanel } from './shapes-panel';
import { T } from '../language/t';
import { inMetres, isMetric, layerName } from '../language/names';

const WIDTH = 116;
const TOOLS: readonly { readonly name: ToolName; readonly key: string; readonly icon: string }[] = [
  { name: 'Brush', key: 'B', icon: 'M17 3l-8 9M9 12c-3-1-5 1-5 3 0 1-1 2-2 2 3 1 8 0 8-3z' },
  { name: 'Airbrush', key: 'A', icon: 'M6 8h7v10H6zM8 8V5h3v3M15 5h.1M17.5 3h.1M17.5 7h.1' },
  { name: 'Line', key: 'L', icon: 'M3 17L17 3' },
  { name: 'Eraser', key: 'E', icon: 'M8 17l-5-5 9-9 5 5-9 9zM7 8l5 5M8 17h9' },
  { name: 'Shapes', key: 'S', icon: 'M3 3h8v8H3zM17 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0' },
  { name: 'Fill', key: 'F', icon: 'M8 3l8 8-6 6-7-7 7-7M4 10h11M17.5 13c1 2 1 3 0 4-1-1-1-2 0-4' },
  { name: 'Pick color', key: 'I', icon: 'M12 5l3 3M10 7l-7 7v3h3l7-7M11 6l3-3c2-1 4 1 3 3l-3 3' },
];
/** After those of the skin. */
const ALWAYS = ['#d3222a', '#f5c400', '#f4f4f0', '#26292b'];
const MOST_COLORS = 10;
const AREAS: readonly AreaName[] = ['Whole aircraft', 'Wings', 'Fuselage', 'Tail'];
const tips: readonly { readonly name: string; readonly tip: TipName | null; readonly rgba: Uint8ClampedArray<ArrayBuffer> }[] = [null, ...(Object.keys(TIPS) as TipName[])].map((tip) => ({
  name: tip ?? 'Round',
  tip,
  rgba: tipSwatch(tip, WIDTH, 64),
}));

const TURNS: readonly { readonly turn: Turn; readonly name: string }[] = [
  { turn: 'Along', name: 'With the stroke' },
  { turn: 'Upright', name: 'Always upright' },
  { turn: 'Random', name: 'At random' },
];

const inFeet = (metres: number) => {
  if (isMetric()) return inMetres(metres);
  const feet = metres * 3.28084;
  return feet < 1 ? `${Math.max(1, Math.round(feet * 12))} in` : `${feet.toFixed(1)} ft`;
};

@Component({
  selector: 'wp-paint-panel',
  imports: [T, ColorPicker, QuickColors, ShapesPanel, Slider, Swatch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './paint-panel.html',
  styleUrls: ['./panel.css', './paint-panel.css'],
})
export class PaintPanel {
  protected readonly skin = inject(OpenSkin);
  protected readonly painting = inject(Painting);
  protected readonly own = inject(OwnTips);
  readonly layer = input.required<PaintLayer>();

  protected readonly ownTips = computed(() => this.own.all().map((brush) => ({ brush, rgba: brushSwatch(brush, WIDTH, 64) })));
  protected readonly noRoom = computed(() => {
    const brush = this.painting.hasTips() && this.painting.own();
    return !!brush && this.painting.noRoomFor(brush);
  });

  protected readonly quick = computed(() => {
    const project = this.skin.project();
    const camouflage = project && findLayer(project, 'camouflage');
    const base = project && findLayer(project, 'base');
    const mine = [...(camouflage ? colorsOf(camouflage, camouflage.pattern) : []), ...(base ? [base.color, base.underside.color] : [])];
    return [...new Set([...mine, ...ALWAYS].map((color) => color.toLowerCase()))].slice(0, MOST_COLORS);
  });
  protected readonly layerName = layerName;
  protected readonly sizeName = computed(() => inFeet(this.painting.radius() * 2));

  protected readonly readSize = (text: string, shown: string) => {
    const metres = readMetres(text, shown);
    return metres === null ? null : sizeOf(metres / 2);
  };

  /** Only a mouse can ask a button why it is off. */
  protected readonly apart = computed(() => fingers() && !this.painting.target() && paintsOf(this.skin.project()!).length > 1);

  protected readonly tools = TOOLS;
  protected readonly tips = tips;
  protected readonly areas = AREAS;
  protected readonly width = WIDTH;
  protected readonly turns = TURNS;
  protected readonly mostBrushes = MOST_BRUSHES;
  protected readonly mostPaints = MOST_PAINTS;
  protected readonly mostStrokes = MOST_STROKES;
  protected readonly clearPaint = clearPaint;
  protected readonly renamePaint = renamePaint;
  protected readonly flipHidden = flipHidden;
  protected readonly setOpacity = setOpacity;

  protected async addTip(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    /* So that the same file can be chosen again. */
    input.value = '';
    const brush = file && (await this.own.add(file));
    if (brush) this.painting.chooseOwn(brush);
  }

  protected async removeTip({ id }: OwnBrush): Promise<void> {
    await this.own.remove(id);
    if (!this.own.all().some((brush) => brush.id === id)) this.painting.chooseTip(null);
  }

  protected setTurn(name: string): void {
    this.painting.turn.set(name as Turn);
  }

  protected setArea(name: string): void {
    this.painting.area.set(name as AreaName);
  }
}
