import type { Project } from '@wingpainter/engine';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, linkedSignal, signal, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AircraftError, PlatformCatalog } from '../catalogue/platform-catalog';
import { saveFile } from '../download/save';
import { folderName } from '../download/skin-files';
import { DownloadDialog } from '../download/download-dialog';
import { SkinArt } from '../engine/art';
import { SkinImages } from '../engine/skin-images';
import { SkinPainter } from '../engine/skin-painter';
import { keepSite } from '../keep-site';
import { fingers } from '../look/fingers';
import { KeepFocus } from '../look/keep-focus';
import { LookButton } from '../look/look-button';
import { copyName } from '../home/words';
import { isAutomatic } from '../projects/names';
import { newProject } from '../projects/new-project';
import { findLayer, editWeathering, randomSeed, setSeed } from '../projects/edits';
import { needsOutline, takeToAnother } from '../projects/another-aircraft';
import { ProjectFileError, UNREADABLE } from '../projects/project-file-error';
import { packProject } from '../projects/project-zip';
import { ProjectFiles, type OpenedFile } from '../projects/project-files';
import { imagesOf, ProjectStore, renameImages } from '../projects/project-store';
import { ReportButton } from '../report/report-button';
import { Reports } from '../report/reports';
import { TakenSkin, type Taken } from '../projects/taken-skin';
import { PictureDialog } from '../picture/picture-dialog';
import { AircraftView, type ViewMode } from '../viewer/aircraft-view';
import type { Pick } from '../viewer/shape';
import { OverSkin } from '../viewer/over-skin';
import { fileOf } from '../viewer/picture-file';
import { NEW } from './address';
import { AddMenu } from './add-menu';
import { BasePanel } from './base-panel';
import { CamouflagePanel } from './camouflage-panel';
import { FileMenu } from './file-menu';
import { KeysDialog } from './keys-dialog';
import { LayerList, noteOf, titleOf } from './layer-list';
import { Marks } from './marks';
import { MarksPanel } from './marks-panel';
import { NumbersPanel } from './numbers-panel';
import { OpenSkin, type Origin } from './open-skin';
import { OwnTips } from './own-tips';
import { PaintPanel } from './paint-panel';
import { Painting } from './painting';
import { PanelFile } from './panel-file';
import { Shapes } from './shapes';
import { QuickGuide } from './quick-guide';
import { SkinPanel } from './skin-panel';
import { SkinPicker } from './skin-picker';
import { WaysToLook } from './ways';
import { UndersideMark } from './underside-mark';
import { WaysPanel } from './ways-panel';
import { WeatheringPanel } from './weathering-panel';
import { WornSkin } from './worn-skin';
import { doubtOf } from '../language/names';
import { T } from '../language/t';
import { say, sayEach } from '../language/language';
import { LanguageButton } from '../language/language-button';

/** Where letters write instead of shuffling. */
const WRITING = 'input:not([type=range], [type=checkbox], [type=color]), select, textarea';

/** Where the arrows and Delete already do something. */
const TYPING = 'input, select, textarea';

/** How long nothing must change before the skin has its picture taken. */
const STILL = 2500;
/** Leaving does not wait longer than this for it. */
const PATIENCE = 1500;
/** How long the help over the aircraft stays, and how near the mouse has to be for it to come back. */
const HELPED = 8000;
const HELP_HEIGHT = 48;
const PICTURE = { width: 320, height: 180, byDay: true };
const MODES: readonly ViewMode[] = ['3D', 'Views', 'Texture'];

const HINTS: Readonly<Record<ViewMode, readonly { readonly key: string; readonly does: string }[]>> = {
  '3D': [
    { key: 'Drag', does: 'turn' },
    { key: 'Right drag', does: 'move' },
    { key: 'Alt and drag', does: 'roll' },
    { key: 'Wheel', does: 'zoom' },
    { key: 'Double click', does: 'look at a point' },
  ],
  Views: [
    { key: 'Drag', does: 'move' },
    { key: 'Wheel', does: 'zoom' },
  ],
  Texture: [
    { key: '2048 × 2048', does: 'the sheet the game loads' },
    { key: 'Drag', does: 'move' },
    { key: 'Wheel', does: 'zoom' },
  ],
};

/** What a tablet says instead: it has no other button and no wheel. */
const WITH_FINGERS: Readonly<Record<ViewMode, readonly { readonly key: string; readonly does: string }[]>> = {
  '3D': [
    { key: 'One finger', does: 'turns' },
    { key: 'Two fingers', does: 'move, zoom and roll' },
    { key: 'Double tap', does: 'look at a point' },
  ],
  Views: [
    { key: 'One finger', does: 'moves' },
    { key: 'Two fingers', does: 'zoom' },
  ],
  Texture: [
    { key: '2048 × 2048', does: 'the sheet the game loads' },
    { key: 'One finger', does: 'moves' },
    { key: 'Two fingers', does: 'zoom' },
  ],
};

const PLACING = [
  { key: 'Click the aircraft', does: 'to place it there' },
  { key: 'Drag', does: 'turn or move the view' },
  { key: 'Esc', does: 'cancel' },
];
const CUTTING = [{ key: 'Click the aircraft', does: 'where the underside begins' }, ...PLACING.slice(1)];
const MARKS = [
  { key: 'Click a mark', does: 'select it' },
  { key: 'Drag', does: 'move it' },
  { key: 'Arrows', does: 'nudge it' },
  { key: 'Wheel', does: 'zoom' },
];

@Component({
  selector: 'wp-editor-page',
  imports: [T, RouterLink, KeepFocus, LanguageButton, LookButton, AddMenu, AircraftView, BasePanel, CamouflagePanel, DownloadDialog, FileMenu, KeysDialog, LayerList, MarksPanel, NumbersPanel, PaintPanel, PictureDialog, QuickGuide, ReportButton, SkinPanel, SkinPicker, WaysPanel, WeatheringPanel],
  providers: [OpenSkin, SkinImages, SkinArt, Marks, Shapes, OwnTips, Painting, PanelFile, UndersideMark, WaysToLook, WornSkin],
  host: { '(document:keydown)': 'onKey($event)', '(document:dragover)': 'refuse($event)', '(document:drop)': 'refuse($event)', '(document:keyup)': 'letGo($event)', '(window:blur)': 'compare(false)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './editor-page.html',
  styleUrl: './editor-page.css',
})
export class EditorPage {
  readonly #catalog = inject(PlatformCatalog);
  readonly #art = inject(SkinArt);
  readonly #images = inject(SkinImages);
  readonly #files = inject(ProjectFiles);
  readonly #store = inject(ProjectStore);
  readonly #taken = inject(TakenSkin);
  readonly #router = inject(Router);
  readonly #reports = inject(Reports);
  readonly #panelFile = inject(PanelFile);
  readonly #worn = inject(WornSkin);
  protected readonly skin = inject(OpenSkin);
  protected readonly marks = inject(Marks);
  protected readonly painting = inject(Painting);
  protected readonly cut = inject(UndersideMark);
  readonly #shapes = inject(Shapes);
  readonly #ways = inject(WaysToLook);
  protected readonly frame = computed(() => (this.skin.without() ? null : !this.painting.layer() ? this.marks.frame() : this.painting.tool() === 'Shapes' ? this.#shapes.frame() : null));

  /** Id of the platform, from the address. */
  readonly id = input.required<string>();
  /** Id of the skin, or `new`. Old addresses have none. */
  // eslint-disable-next-line @angular-eslint/no-input-rename -- `skin` is what is open; this is what the address asks for.
  readonly address = input<string | undefined>(undefined, { alias: 'skin' });
  /** The aircraft that was chosen, when several share the platform. */
  readonly variant = input<string>();

  protected readonly view = viewChild(AircraftView);
  protected readonly download = viewChild(DownloadDialog);
  protected readonly picker = viewChild(SkinPicker);
  protected readonly picture = viewChild(PictureDialog);
  protected readonly keys = viewChild(KeysDialog);
  protected readonly guide = viewChild(QuickGuide);
  protected readonly platform = this.skin.platform;
  protected readonly shape = signal<ArrayBuffer | null>(null);
  protected readonly project = this.skin.project;
  protected readonly layer = computed(() => this.project()?.layers.find((l) => l.id === this.skin.selected()) ?? null);
  /** What the skin looks like, for those who cannot see it. */
  protected readonly about = computed(() => {
    const shown = this.project()?.layers.filter((layer) => !layer.hidden) ?? [];
    return shown.length ? say('Painted, from top to bottom: {}.', shown.map((layer) => `${titleOf(layer)}, ${noteOf(layer, !!this.#panelFile.name())}`).join('; ')) : '';
  });
  /** There is something to take away. */
  protected readonly comparable = computed(() => {
    const layer = this.layer();
    return !!layer && layer.kind !== 'base' && !layer.hidden;
  });
  protected readonly base = computed(() => {
    const project = this.project();
    return project && findLayer(project, 'base');
  });
  /** The aircraft is on screen, so it can receive its paint. */
  protected readonly opened = signal(false);
  protected readonly painted = signal(false);
  protected readonly unsupported = signal(false);
  protected readonly problem = signal('');
  /** What happened with the last project file. It goes away with the next change. */
  protected readonly fileProblem = linkedSignal({ source: this.project, computation: () => '' });
  protected readonly saving = computed(() => (this.skin.note() && this.#images.lost() ? 'not saved' : this.skin.note()));

  /** What had to be assumed about the aircraft, until the user has read it. */
  protected readonly doubts = signal<readonly string[]>([]);
  protected readonly said = computed(() => this.doubts().map(doubtOf).join(' '));
  /** What changed in a skin that came from another aircraft, until the user has read it. */
  protected readonly looks = signal<readonly string[]>([]);
  protected readonly opening = computed(() => {
    const reading = this.#catalog.reading();
    if (reading) return { text: say('Reading the {} from your game', reading.name), done: `${Math.round(reading.done * 100)} %` };
    return { text: say(this.opened() ? 'Painting' : 'Opening the aircraft'), done: '' };
  });

  protected readonly mode = signal<ViewMode>('3D');
  protected readonly sheet = signal(0);
  protected readonly showOutlines = signal(true);
  protected readonly outlines = signal<ImageBitmap | null>(null);
  protected readonly modes = MODES;
  protected readonly panels = signal(true);
  protected readonly backdrop = computed(() => (this.mode() === '3D' ? this.#ways.backdrop() : null));
  protected readonly titleOf = titleOf;
  protected readonly sayEach = sayEach;
  /** A click on the aircraft, not a drag. */
  protected click(pick: Pick | null): void {
    if (this.cut.waiting()) this.cut.click(pick);
    else if (this.marks.placing()) this.marks.click(pick);
    else if (pick && !this.painting.layer() && !this.skin.partial()) this.marks.find(pick);
  }

  protected readonly hints = computed(() => {
    if (fingers()) return this.#withFingers();
    if (this.cut.waiting()) return CUTTING;
    if (!this.painting.layer()) return this.#findable() ? [MARKS[0], ...this.#hints()] : this.#hints();
    const tool = this.painting.tool();
    if (tool === 'Pick color') return [{ key: 'Click the aircraft', does: 'take that color' }, ...this.#moving()];
    if (tool === 'Fill') return [{ key: 'Click the aircraft', does: 'fill it' }, ...this.#moving()];
    if (tool === 'Shapes') return [...this.#withShapes(), ...this.#moving()];
    if (tool === 'Line') return [{ key: 'Drag on the aircraft', does: 'paint' }, { key: 'Shift', does: 'straight angles' }, ...this.#moving()];
    return [{ key: 'Drag on the aircraft', does: tool === 'Eraser' ? 'erase' : 'paint' }, { key: '[ and ]', does: 'brush size' }, ...this.#moving()];
  });
  /** The help over the aircraft shows. It goes away by itself, and comes back when it says something else. */
  protected readonly helped = signal(true);
  readonly #helps = signal(0);
  /** Until the click comes, it says what the click is for. */
  readonly #waiting = computed(() => this.cut.waiting() || this.marks.placing() || (this.painting.tool() === 'Shapes' && !!this.painting.layer() && !!this.#shapes.armed()));

  /** The mouse goes to where the help is. */
  protected near(event: PointerEvent): void {
    const { bottom } = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (!this.helped() && bottom - event.clientY < HELP_HEIGHT) this.#helps.update((times) => times + 1);
  }

  readonly #withFingers = computed(() => {
    const two = this.mode() === '3D' ? [{ key: 'Two fingers', does: 'move, zoom and roll' }, { key: 'Three fingers', does: 'turn' }] : [{ key: 'Two fingers', does: 'move and zoom' }];
    if (this.painting.layer()) {
      const tool = this.painting.tool();
      if (tool === 'Pick color') return [{ key: 'Tap the aircraft', does: 'take that color' }, ...two];
      if (tool === 'Fill') return [{ key: 'Tap the aircraft', does: 'fill it' }, ...two];
      if (tool === 'Shapes') return [this.#shapes.armed() ? { key: 'One finger', does: 'draws or places it' } : { key: 'One finger', does: 'selects and moves a shape' }, ...two];
      return [{ key: 'One finger', does: tool === 'Eraser' ? 'erases' : 'paints' }, ...two];
    }
    const moves = WITH_FINGERS[this.mode()];
    if (this.cut.waiting()) return [{ key: 'Tap the aircraft', does: 'where the underside begins' }, ...moves.slice(0, 2)];
    if (this.mode() === 'Texture' || !this.marks.owner()) return moves;
    if (this.marks.placing()) return [{ key: 'Tap the aircraft', does: 'to place it there' }, ...moves.slice(0, 2)];
    return this.marks.owner()?.places.length ? [{ key: 'Tap a mark', does: 'select it' }, { key: 'Drag', does: 'move it' }, moves[1]] : moves;
  });
  readonly #withShapes = computed(() => {
    const armed = this.#shapes.armed();
    if (armed) return 'drawn' in armed ? [{ key: 'Drag', does: 'draw it' }, { key: 'Shift', does: 'square' }, { key: 'Alt', does: 'from the center' }] : [{ key: 'Click the aircraft', does: 'to place it there' }];
    return this.#shapes.list().length ? [{ key: 'Click a shape', does: 'select it' }, { key: 'Drag', does: 'move it' }, { key: 'Arrows', does: 'nudge it' }] : [{ key: 'Choose a shape', does: 'to begin' }];
  });
  /** With a brush, the left button is not for the view. */
  readonly #moving = computed(() => [...(this.mode() === '3D' ? [{ key: 'Right drag', does: 'turn' }, { key: 'Space and drag', does: 'move' }] : [{ key: 'Right drag', does: 'move the view' }]), { key: 'Wheel', does: 'zoom' }]);
  /** Another layer is in use, and a click on a mark goes to its own. */
  readonly #findable = computed(() => this.mode() !== 'Texture' && !this.marks.owner() && this.marks.some());
  readonly #hints = computed(() => (this.mode() === 'Texture' || !this.marks.owner() ? HINTS[this.mode()] : this.marks.placing() ? PLACING : this.marks.owner()?.places.length ? MARKS : HINTS[this.mode()]));
  protected readonly sheets = computed(() => this.platform()?.variants[0].textures.map((_, n) => n) ?? []);

  protected readonly painter = signal<SkinPainter | null>(null);
  /** The page is gone: whatever arrives late is ignored. */
  #left = false;
  /** The last time an aircraft was opened: whatever was for another one is ignored. */
  #visit = {};
  /** The skin that the address was last changed for. */
  #addressed = '';
  /** Whatever changes now is part of opening it. */
  #settling = false;
  /** The one that the kept picture shows. */
  #pictured: Project | null = null;

  constructor() {
    effect(() => {
      const id = this.id();
      const address = this.address();
      untracked(() => void this.#go(id, address));
    });
    effect(() => this.#reports.aircraft.set(this.platform()?.name ? `${this.platform()!.name} (${this.id()})` : this.id()));
    const skin = computed(() => this.project()?.id);
    effect(() => {
      const [id, kept] = [skin(), this.skin.kept()];
      if (id) untracked(() => this.#setAddress(id, kept ? id : NEW));
    });
    effect((onCleanup) => {
      if (!this.project() || !this.painted() || this.skin.partial()) return;
      const waiting = setTimeout(() => this.download()?.isOpen || void this.#takePicture(), STILL);
      onCleanup(() => clearTimeout(waiting));
    });
    effect(() => {
      const project = this.project();
      /* The same project looks different with other lines. */
      this.#panelFile.version();
      if (project && this.opened()) this.painter()?.paint(this.skin.seen(project));
    });
    const help = computed(() => this.hints().map(({ key, does }) => `${key} ${does}`).join());
    effect((onCleanup) => {
      help();
      this.#helps();
      this.helped.set(true);
      if (!this.painted() || this.#waiting()) return;
      const fading = setTimeout(() => this.helped.set(false), HELPED);
      onCleanup(() => clearTimeout(fading));
    });
    /* The flat sheet is not a place to click on the aircraft. */
    effect(() => {
      if ((this.marks.placing() || this.cut.waiting()) && untracked(this.mode) === 'Texture') this.mode.set('3D');
    });
    effect((onCleanup) => {
      const platform = this.platform();
      if (!platform || this.mode() !== 'Texture' || !this.showOutlines()) {
        this.outlines.set(null);
        return;
      }
      const sheet = this.sheet();
      const stop = new AbortController();
      onCleanup(() => stop.abort());
      void this.#readOutlines(platform.id, sheet, stop.signal);
    });
    effect(() => this.view()?.viewer()?.setLighting(this.#ways.lighting()));
    const over = computed(() => {
      const viewer = this.opened() ? this.view()?.viewer() : null;
      return viewer ? new OverSkin(viewer) : null;
    });
    effect((onCleanup) => {
      const made = over();
      onCleanup(() => made?.dispose());
    });
    effect(() => over()?.show(this.#ways.show()));
    effect((onCleanup) => {
      const [made, platform] = [over(), this.platform()];
      if (!made || !platform || !this.#ways.edges() || this.mode() !== '3D') return;
      const stop = new AbortController();
      onCleanup(() => {
        stop.abort();
        made.setEdges([]);
      });
      void Promise.all(this.sheets().map((sheet) => this.#readEdges(platform.id, sheet, stop.signal))).then((edges) => stop.signal.aborted || made.setEdges(edges));
    });
    inject(DestroyRef).onDestroy(() => {
      this.#left = true;
      this.#reports.aircraft.set('');
      this.#close();
      void this.skin.close();
    });
  }

  /** Before going to another page. It never says no. */
  async leave(): Promise<true> {
    this.#showAll();
    await Promise.race([this.#takePicture(), new Promise((resolve) => setTimeout(resolve, PATIENCE))]);
    return true;
  }

  /** Every layer is on the aircraft again, or on its way: who waits for the painter gets the whole skin. */
  #showAll(): void {
    const project = this.project();
    if (!project || !this.skin.partial()) return;
    this.skin.showAll();
    this.painter()?.paint(project);
  }

  protected startDownload(): void {
    this.guide()?.done();
    this.download()?.start();
  }

  /** Its steps are about the panels and the aircraft in 3D. */
  protected startGuide(): void {
    this.panels.set(true);
    this.mode.set('3D');
    this.guide()?.start();
  }

  protected takePicture(): void {
    this.#showAll();
    this.picture()?.start();
  }

  /** Keeps how the skin looks, for the list of skins. */
  async #takePicture(): Promise<void> {
    const [project, painter, visit] = [this.project(), this.painter(), this.#visit];
    if (!project || !painter || !this.painted() || !this.skin.kept() || project === this.#pictured || this.skin.partial()) return;
    try {
      await Promise.all([painter.settled(), this.skin.save()]);
      const pixels = visit === this.#visit && project === this.project() && !this.skin.partial() ? this.view()?.shoot(PICTURE) : null;
      if (!pixels) return;
      await this.#store.savePicture(project.id, await fileOf(pixels, 'image/webp'));
      this.#pictured = project;
    } catch (error) {
      console.warn('The skin has no picture.', error);
    }
  }

  #setAddress(id: string, skin: string): void {
    const before = this.#addressed;
    this.#addressed = id;
    if (this.address() === skin || this.#left) return;
    /* Going back goes to the skin that was open before this one. */
    void this.#router.navigate(['/editor', this.id()], { queryParams: { skin }, replaceUrl: !before || before === id || this.#settling });
  }

  protected async startNew(): Promise<void> {
    const platform = this.platform();
    if (platform) await this.#swap(newProject(platform, this.project()?.variants?.[0]), 'new');
  }

  /** Goes on with a copy, and leaves this one as it is. */
  protected async copySkin(): Promise<void> {
    const project = this.project();
    if (!project) return;
    const names = (await this.#store.list().catch(() => [])).map(({ name }) => name);
    await this.#swap({ ...project, id: crypto.randomUUID(), name: copyName(project.name, names) }, 'from outside');
  }

  async #swap(project: Project, comes: Origin): Promise<void> {
    await this.#takePicture();
    this.fileProblem.set('');
    this.looks.set([]);
    await this.skin.swap(project, comes);
  }

  protected rename(name: string): void {
    this.skin.edit((project) => ({ ...project, name }));
  }

  protected closeDoubts(): void {
    this.doubts.set([]);
    this.#catalog.dropDoubts(this.id());
  }

  protected fail(error: unknown): void {
    if (error instanceof AircraftError) return this.problem.set(error.message);
    console.error(error);
    this.problem.set(say('The aircraft could not be opened. Check your connection and reload the page.'));
  }

  /** One of the dialogs has the keyboard. */
  get #asking(): boolean {
    return !!(this.#reports.asked() || this.download()?.isOpen || this.picker()?.isOpen || this.picture()?.isOpen || this.keys()?.isOpen);
  }

  protected onKey(event: KeyboardEvent): void {
    const key = event.key.toLowerCase();
    /* In the middle of a stroke, the only key is the one that takes it back. */
    if (this.painting.busy) {
      this.painting.key(event);
      return event.preventDefault();
    }
    if ((event.ctrlKey || event.metaKey) && key === 'e') {
      event.preventDefault();
      if (!this.#asking) this.startDownload();
    }
    if ((event.ctrlKey || event.metaKey) && key === 's') {
      event.preventDefault();
      if (!this.#asking) void this.saveProject();
    }
    if (event.defaultPrevented || this.#asking || document.querySelector(':popover-open')) return;
    /* A field that is being written has a history of its own. */
    if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y') && !(event.target instanceof Element && event.target.matches(WRITING))) {
      event.preventDefault();
      if (key === 'y' || event.shiftKey) this.skin.redo();
      else this.skin.undo();
      return;
    }
    if (!(event.target instanceof Element && event.target.matches(WRITING)) && this.#shortcut(event, key)) return event.preventDefault();
    if (key === 'escape' && this.cut.waiting()) {
      this.cut.stop();
      return event.preventDefault();
    }
    if (!(event.target instanceof Element && event.target.matches(TYPING)) && this.marks.key(event)) return event.preventDefault();
    if (!(event.target instanceof Element && event.target.matches(WRITING)) && this.painting.key(event)) return event.preventDefault();
    if (key !== 'r' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.matches(WRITING)) return;
    if (this.painting.layer()) return;
    const seed = randomSeed();
    this.skin.edit(this.layer()?.kind === 'weathering' ? editWeathering({ seed }) : setSeed(seed));
  }

  /** The keys that do the same whatever layer is in use. */
  #shortcut(event: KeyboardEvent, key: string): boolean {
    if (event.altKey) return false;
    if (event.ctrlKey || event.metaKey) {
      if (key !== 'd' || event.shiftKey) return false;
      this.#duplicate();
      return true;
    }
    const mode = MODES[Number(key) - 1];
    if (mode) this.mode.set(mode);
    else if (key === 'h') this.panels.update((shown) => !shown);
    else if (key === 'd' && this.mode() === '3D') this.#ways.flipLight();
    else if (key === 'c') this.compare(true);
    else if (key === '?') this.keys()?.open();
    else return false;
    return true;
  }

  /** Shows the aircraft without the layer in use, or whole again. */
  protected compare(on: boolean): void {
    if (!on || (this.comparable() && !this.painting.busy)) this.skin.without.set(on);
  }

  /** It takes the pointer, so letting go counts anywhere. */
  protected holdCompare(event: PointerEvent): void {
    if (event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.compare(true);
  }

  protected letGo({ key }: KeyboardEvent): void {
    if (key.toLowerCase() === 'c') this.compare(false);
  }

  #duplicate(): void {
    const mark = this.marks.item();
    if (this.painting.layer()) {
      if (this.painting.tool() !== 'Shapes' || !this.#shapes.duplicate()) this.painting.duplicate();
    } else if (this.layer()?.kind === 'marks' && mark && !this.marks.full()) this.marks.duplicate(mark);
  }

  protected async saveProject(): Promise<void> {
    const project = this.project();
    if (!project) return;
    this.fileProblem.set('');
    try {
      const file = packProject(project, await this.#images.files(imagesOf(project)));
      saveFile(new Blob([file], { type: 'application/octet-stream' }), `${folderName(project.name) || 'My_skin'}.wingpainter`);
    } catch (error) {
      console.warn('No project file.', error);
      this.fileProblem.set(say('The project file could not be saved. Try again.'));
    }
  }

  /** To the list of aircraft, with this skin in hand. */
  protected async takeAway(): Promise<void> {
    const [project, from, painter] = [this.project(), this.platform(), this.painter()];
    if (!project || !from) return;
    this.fileProblem.set('');
    try {
      const was = needsOutline(project) && painter ? await painter.outline() : null;
      const images = await this.#images.files(imagesOf(project));
      if (this.#left || this.platform() !== from) return;
      this.#taken.take({ project, images, from, was });
      await this.#router.navigate(['/']);
    } catch (error) {
      console.error(error);
      this.fileProblem.set(say('This skin could not be taken to another aircraft. Try again.'));
    }
  }

  protected async openFile(chosen: File): Promise<void> {
    const id = this.id();
    this.fileProblem.set('');
    try {
      const file = await this.#files.read(chosen);
      if (this.id() !== id || this.#left) return;
      if (file.project.platform === id) return await this.#start(file);
      this.#files.leave(file);
      await this.#router.navigate(['/editor', file.project.platform], { queryParams: { skin: NEW } });
    } catch (error) {
      this.#sayWhy(error);
    }
  }

  async #start(file: OpenedFile | Taken): Promise<void> {
    const id = this.id();
    const { images } = file;
    const { project, looks } = 'from' in file ? await this.#adapt(file) : { project: file.project, looks: [] };
    const used = new Set(imagesOf(project));
    const ids = await this.#images.adopt(new Map([...images].filter(([image]) => used.has(image))));
    if (this.id() !== id || this.#left) return;
    /* A skin of its own, whatever it was in the browser it comes from. */
    await this.#swap({ ...renameImages(project, ids), id: crypto.randomUUID() }, 'from outside');
    if (this.id() !== id || this.#left) return;
    this.looks.set(looks);
  }

  async #adapt({ project, from, was }: Taken) {
    const [to, painter] = [this.platform()!, this.painter()!];
    const is = needsOutline(project) ? await painter.outline() : null;
    const taken = await takeToAnother(project, { from, to, was, is }, (wishes) => painter.land(wishes));
    /* A name that the skin got by itself says the other aircraft. */
    return isAutomatic(project, from) ? { ...taken, project: { ...taken.project, name: '' } } : taken;
  }

  #sayWhy(error: unknown): void {
    if (!(error instanceof ProjectFileError)) console.error(error);
    this.fileProblem.set(error instanceof ProjectFileError ? error.message : UNREADABLE);
  }

  /** A file dropped outside its panel would take the page away. */
  protected refuse(event: DragEvent): void {
    if (event.defaultPrevented || !event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'none';
  }

  /** Where the address says. */
  async #go(id: string, skin: string | undefined): Promise<void> {
    const [project, platform, visit] = [this.project(), this.platform(), this.#visit];
    if (!project || platform?.id !== id) return this.#open(id, skin);
    if ((this.skin.kept() ? project.id : NEW) === skin) return;
    const found = await this.skin.find(platform, skin);
    if (visit !== this.#visit || this.address() !== skin || found.project.id === this.project()?.id) return;
    await this.#swap(found.project, found.isNew ? 'new' : 'kept');
  }

  async #open(id: string, skin: string | undefined): Promise<void> {
    const visit = (this.#visit = {});
    const isOver = () => visit !== this.#visit || this.#left;
    this.#addressed = '';
    this.#settling = true;
    this.#close();
    await this.skin.close();
    if (isOver()) return;
    this.opened.set(false);
    this.#ways.show.set('Paint');
    this.painted.set(false);
    this.problem.set('');
    this.doubts.set([]);
    this.looks.set([]);
    this.#taken.drop();
    this.sheet.set(0);
    this.shape.set(null);
    try {
      const platform = await this.#catalog.platform(id);
      if (isOver()) return;
      if (!platform) {
        this.problem.set(say('This aircraft is not in the list. Choose another one.'));
        return;
      }
      this.platform.set(platform);
      const painter = new SkinPainter(
        platform,
        (map) => this.#catalog.picture(id, map),
        this.#art.draw,
        this.#worn.sheetsOf,
        (picture, changed) => {
          this.view()?.show(picture, changed);
          if (!this.painted()) {
            keepSite();
            this.#catalog.keep(platform).catch((error: unknown) => console.warn('The aircraft still needs the network.', error));
          }
          this.painted.set(true);
        },
        (error) => this.fail(error),
      );
      this.painter.set(painter);
      this.painting.painter.set(painter);
      this.#shapes.painter.set(painter);
      const [shape, { project, isNew }] = await Promise.all([this.#catalog.shape(id), this.skin.find(platform, skin, this.variant()), this.#panelFile.open(platform, painter)]);
      if (isOver()) return;
      this.skin.open(project, !isNew);
      const file = this.#files.take(id);
      if (file)
        await this.#start(file).catch((error: unknown) => {
          if (!('from' in file)) return this.#sayWhy(error);
          console.error(error);
          this.fileProblem.set(say('The skin of the {} could not be brought here. It is still on its aircraft.', file.from.name));
        });
      if (isOver()) return;
      this.shape.set(shape);
      this.doubts.set(this.#catalog.doubts(id));
      this.#settling = false;
    } catch (error) {
      if (!isOver()) this.fail(error);
    }
  }

  async #readOutlines(id: string, sheet: number, signal: AbortSignal): Promise<void> {
    const picture = await this.#readEdges(id, sheet, signal);
    if (!signal.aborted) this.outlines.set(picture);
  }

  /** Null if there is none: the aircraft is still there without them. */
  async #readEdges(id: string, sheet: number, signal: AbortSignal): Promise<ImageBitmap | null> {
    try {
      const response = await fetch(this.#catalog.picture(id, sheet ? `outlines-${sheet + 1}` : 'outlines'), { signal });
      return response.ok ? await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none' }) : null;
    } catch (error) {
      if (!signal.aborted) console.warn('No outlines.', error);
      return null;
    }
  }

  #close(): void {
    this.#panelFile.close();
    this.painting.cancel();
    this.painting.painter.set(null);
    this.#shapes.painter.set(null);
    untracked(this.painter)?.dispose();
    this.painter.set(null);
  }
}
