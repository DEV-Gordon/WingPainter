import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { countriesOf, findAircraft, NO_FILTERS, RANKS, roman, type Category, type Filters, type ListedAircraft, type Order } from '../catalogue/catalogue';
import { PlatformCatalog } from '../catalogue/platform-catalog';
import { platformIdOf } from '../game/game-platform';
import type { SavedSkin } from '../projects/project-store';
import { T } from '../language/t';
import { sayEach } from '../language/language';

const CATEGORIES: readonly { readonly id: Category | ''; readonly name: string }[] = [
  { id: '', name: 'All' },
  { id: 'fighter', name: 'Fighters' },
  { id: 'attacker', name: 'Attackers' },
  { id: 'bomber', name: 'Bombers' },
];
const MOST_RECENT = 5;

/** Every aircraft, one row each, to choose which one to paint. */
@Component({
  selector: 'wp-aircraft-list',
  imports: [T, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './aircraft-list.html',
  styleUrls: ['./list.css', './aircraft-list.css'],
})
export class AircraftList {
  readonly #catalog = inject(PlatformCatalog);
  readonly #element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly aircraft = input<ListedAircraft | null>(null);
  readonly skins = input<readonly SavedSkin[]>([]);
  /** Platform of the skin that looks for another aircraft, or empty. */
  readonly taken = input('');
  /** One is being opened. */
  readonly busy = input(false);

  readonly chosen = output<ListedAircraft>();
  /** The skins of an aircraft are wanted. */
  readonly skinsWanted = output<ListedAircraft>();

  protected readonly all = this.#catalog.aircraft;
  protected readonly problem = this.#catalog.problem;
  protected readonly filters = signal<Filters>(NO_FILTERS);
  protected readonly found = computed(() => findAircraft(this.all(), this.filters()));
  protected readonly countries = computed(() => countriesOf(this.all()));
  /** The aircraft that were painted last, as they are in the list. */
  protected readonly recent = computed(() => {
    const { search, category, country, rank } = this.filters();
    if (this.taken() || search || category || country || rank) return [];
    const recent = new Set<ListedAircraft>();
    for (const { platform, variant } of this.skins()) {
      const those = this.all().filter(({ paintedOn }) => paintedOn === platform);
      const one = those.find(({ file }) => platformIdOf(file) === variant) ?? those[0];
      if (one) recent.add(one);
    }
    return [...recent].slice(0, MOST_RECENT);
  });
  /** How many skins and how many aircraft each platform has. */
  protected readonly skinsOn = computed(() => this.#count(this.skins().map(({ platform }) => platform)));
  protected readonly sharing = computed(() => this.#count(this.all().map(({ paintedOn }) => paintedOn ?? '')));

  protected readonly categories = CATEGORIES;
  protected readonly ranks = RANKS;
  protected readonly roman = roman;
  protected readonly sayEach = sayEach;
  protected readonly variantOf = ({ file }: ListedAircraft) => platformIdOf(file);
  /** The row to show, once it is there. */
  readonly #wanted = signal('');

  constructor() {
    effect(() => {
      const wanted = this.#wanted();
      this.found();
      if (!wanted) return;
      requestAnimationFrame(() => this.#element.querySelector(`[data-file="${CSS.escape(wanted)}"]`)?.scrollIntoView({ block: 'nearest' }));
      this.#wanted.set('');
    });
  }

  #count(ids: readonly string[]): ReadonlyMap<string, number> {
    const count = new Map<string, number>();
    for (const id of ids) count.set(id, (count.get(id) ?? 0) + 1);
    return count;
  }

  protected set(change: Partial<Filters>): void {
    this.filters.update((filters) => ({ ...filters, ...change }));
  }

  protected setOrder(value: string): void {
    this.set({ order: value as Order });
  }

  protected clear(): void {
    this.filters.update(({ order }) => ({ ...NO_FILTERS, order }));
  }

  protected chooseRecent(aircraft: ListedAircraft): void {
    this.chosen.emit(aircraft);
    this.#wanted.set(aircraft.file);
  }
}
