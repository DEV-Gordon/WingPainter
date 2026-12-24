/** Lettering for numbers and text. Highway, Eastern, Poster and Slab also write in Cyrillic. */
const FONTS: Readonly<Record<string, string>> = {
  Condensed: "800 @ 'WP Condensed'",
  Slim: "700 @ 'WP Condensed'",
  Stencil: "400 @ 'WP Stencil'",
  Field: "700 @ 'WP Stardos'",
  Angular: "700 @ 'WP Chakra'",
  Cockpit: '700 @ B612',
  Marker: "400 @ 'WP Marker'",
  Script: "400 @ 'WP Yellowtail'",
  Highway: "800 @ 'WP Overpass'",
  Eastern: "400 @ 'WP Russo'",
  Poster: "700 @ 'WP Oswald'",
  Slab: "800 @ 'WP Slab'",
};
export const FONT_NAMES: readonly string[] = Object.keys(FONTS);
export const fontOf = (name: string, pixels: number) => `${(FONTS[name] ?? FONTS['Condensed']).replace('@', `${pixels}px`)}, 'Arial Narrow', sans-serif`;
