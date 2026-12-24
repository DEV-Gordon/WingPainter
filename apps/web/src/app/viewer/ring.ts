import { DoubleSide, ShaderMaterial, Vector2, Vector4, type MeshLambertMaterial } from 'three';
import type { Pick } from './shape';

/* The same reach as a stroke: every point this close, except the skin that faces away. */
const PIXELS = /* glsl */ `
uniform vec4 ring;
uniform vec2 ringNormal;

/* Light on dark, so it shows on any paint. The alpha says how much of it. */
vec4 ringOn(vec3 skin, vec3 normal) {
  float d = distance(skin, ring.xyz) - ring.w;
  float pixels = abs(d) / max(fwidth(d), 1e-6);
  if (ring.w <= 0.0 || dot(normalize(normal).yz, ringNormal) < -0.15) return vec4(0.0);
  return vec4(vec3(1.0 - smoothstep(0.5, 1.2, pixels)), 1.0 - smoothstep(1.4, 2.4, pixels));
}
`;

/** Shows the size of the brush on the skin itself, on the aircraft and on its flat sheet. */
export class BrushRing {
  readonly #uniforms = { ring: { value: new Vector4() }, ringNormal: { value: new Vector2() } };

  /** For the flat sheet: nothing but the ring. The mesh says where each point is on the aircraft. */
  readonly flat = new ShaderMaterial({
    uniforms: this.#uniforms,
    transparent: true,
    depthTest: false,
    side: DoubleSide,
    vertexShader: `
      attribute vec3 skin;
      attribute vec3 skinNormal;
      varying vec3 vSkin;
      varying vec3 vSkinNormal;
      void main() {
        vSkin = skin;
        vSkinNormal = skinNormal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vSkin;
      varying vec3 vSkinNormal;
      ${PIXELS}
      void main() { gl_FragColor = ringOn(vSkin, vSkinNormal); }`,
  });

  /** Teaches a material to draw it. The material already draws the frame of the marks, which says where the skin is. */
  on(material: MeshLambertMaterial): MeshLambertMaterial {
    const before = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      Object.assign(shader.uniforms, this.#uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `${PIXELS}\nvoid main() {`)
        .replace('#include <tonemapping_fragment>', 'vec4 brush = ringOn(vSkin, vSkinNormal);\ngl_FragColor.rgb = mix(gl_FragColor.rgb, brush.rgb, brush.a);\n#include <tonemapping_fragment>');
    };
    return material;
  }

  get shown(): boolean {
    return this.#uniforms.ring.value.w > 0;
  }

  /** Null takes it off. */
  set(at: Pick | null, radius: number): void {
    const { ring, ringNormal } = this.#uniforms;
    if (!at) ring.value.w = 0;
    else {
      ring.value.set(...at.point, radius);
      ringNormal.value.set(at.normal[1], at.normal[2]);
    }
  }
}
