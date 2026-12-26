import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { caught, inFeet, isShared, largest, SMALLEST, startSize, zonesOf } from '../projects/places';
import { readMetres } from '../projects/measures';
import { Slider } from './controls';
import { Marks } from './marks';
import { OpenSkin } from './open-skin';
import { T } from '../language/t';
import { placeName } from '../language/names';

/** The places of the selected mark, and the settings of one of them. */
@Component({
  selector: 'wp-where',
  imports: [T, Slider],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './where.html',
  styleUrls: ['./panel.css', './where.css'],
})
export class Where {
  readonly #skin = inject(OpenSkin);
  protected readonly marks = inject(Marks);

  protected readonly zones = computed(() => {
    const platform = this.#skin.platform();
    const places = this.marks.owner()?.places ?? [];
    const zones = platform ? zonesOf(platform) : [];
    return [...zones, ...places.map((place) => place.id).filter((id) => !zones.includes(id))].map((name) => ({ name, on: places.some((place) => place.id === name) }));
  });
  protected readonly shared = computed(() => {
    const [platform, place] = [this.#skin.platform(), this.marks.place()];
    return !!platform && !!place && isShared(platform, place);
  });
  protected readonly startSize = computed(() => {
    const [platform, place] = [this.#skin.platform(), this.marks.place()];
    return platform && place ? startSize(platform, place.id, this.marks.kind()) : undefined;
  });
  protected readonly smallest = SMALLEST;
  protected readonly largest = computed(() => largest(this.marks.kind()));
  protected readonly inFeet = inFeet;
  protected readonly readMetres = readMetres;
  protected readonly placeName = placeName;
  protected readonly caught = caught;
}
