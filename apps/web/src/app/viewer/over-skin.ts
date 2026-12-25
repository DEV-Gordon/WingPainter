import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, SRGBColorSpace, Texture, Vector3, type Mesh, type MeshLambertMaterial } from 'three';
import { sharedTexels } from './shared-paint';
import type { AircraftViewer } from './viewer';

/** What the skin shows: its paint, one grey, or its paint with what both sides share marked on it. */
export type Show = 'Paint' | 'Shape' | 'Shared';

const SIZE = 2048;
const SHOWS: readonly Show[] = ['Paint', 'Shape', 'Shared'];

const PIXELS = /* glsl */ `
uniform bool dressed;
uniform int showing;
uniform sampler2D sharedMap;
uniform bool edged;
uniform sampler2D edges;
varying vec2 vSheet;
`;

/** What the 3D view can draw on the skin only to look at it. The skin, its pictures and its download know nothing of it. */
export class OverSkin {
  readonly #showing = { value: 0 };
  readonly #marked = new Map<Mesh, { readonly map: { value: Texture | null }; readonly edged: { value: boolean }; readonly edges: { value: Texture | null } }>();

  constructor(private readonly viewer: AircraftViewer) {
    viewer.skins.forEach((skin) => {
      const own = { map: { value: null }, edged: { value: false }, edges: { value: null } };
      this.#marked.set(skin, own);
      const material = skin.material as MeshLambertMaterial;
      const before = material.onBeforeCompile;
      material.onBeforeCompile = (shader, renderer) => {
        before.call(material, shader, renderer);
        Object.assign(shader.uniforms, { dressed: viewer.dressed, showing: this.#showing, sharedMap: own.map, edged: own.edged, edges: own.edges });
        shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec2 vSheet;\nvoid main() {').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSheet = uv;');
        shader.fragmentShader = shader.fragmentShader
          .replace('void main() {', `${PIXELS}\nvoid main() {`)
          .replace('#include <map_fragment>', '#include <map_fragment>\nif (dressed && showing == 1) diffuseColor.rgb = vec3(0.4);')
          .replace(
            '#include <opaque_fragment>',
            `#include <opaque_fragment>
            if (dressed && showing == 2 && texture2D(sharedMap, fract(vSheet)).r > 0.5)
              gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.85, 0.02, 0.45), mod(gl_FragCoord.x + gl_FragCoord.y, 14.0) < 7.0 ? 0.9 : 0.3);
            if (dressed && edged) {
              vec4 edge = textureGrad(edges, fract(vSheet), dFdx(vSheet), dFdy(vSheet));
              gl_FragColor.rgb = mix(gl_FragColor.rgb, edge.rgb, edge.a);
            }`,
          );
      };
      material.needsUpdate = true;
    });
  }

  show(show: Show): void {
    this.#showing.value = SHOWS.indexOf(show);
    if (show === 'Shared') for (const [skin, { map }] of this.#marked) map.value ??= sharedMap(skin);
    this.viewer.requestFrame();
  }

  /** The edges of the parts, a picture for each texture. */
  setEdges(pictures: readonly (ImageBitmap | null)[]): void {
    [...this.#marked.values()].forEach(({ edged, edges }, n) => {
      edges.value?.dispose();
      const picture = pictures[n];
      edges.value = null;
      edged.value = !!picture;
      if (!picture) return;
      const map = new Texture(picture);
      map.colorSpace = SRGBColorSpace;
      map.flipY = false;
      map.minFilter = LinearMipmapLinearFilter;
      map.magFilter = LinearFilter;
      map.anisotropy = 8;
      map.needsUpdate = true;
      edges.value = map;
    });
    this.viewer.requestFrame();
  }

  dispose(): void {
    for (const { map, edges } of this.#marked.values()) {
      map.value?.dispose();
      edges.value?.dispose();
    }
  }
}

const sharedMap = (skin: Mesh): Texture => {
  const { index, attributes } = skin.geometry;
  const { position, uv } = attributes;
  const sheet = new Float32Array(uv.count * 2);
  const z = new Float32Array(position.count);
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    sheet[i * 2] = uv.getX(i);
    sheet[i * 2 + 1] = uv.getY(i);
    z[i] = point.fromBufferAttribute(position, i).applyMatrix4(skin.matrixWorld).z;
  }
  const corners = Uint32Array.from({ length: index?.count ?? position.count }, (_, i) => index?.getX(i) ?? i);
  const texture = new DataTexture(sharedTexels({ uv: sheet, z, corners }, SIZE), SIZE, SIZE, RedFormat);
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
};
