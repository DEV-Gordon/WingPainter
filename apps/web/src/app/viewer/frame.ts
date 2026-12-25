import { reachOf, type ArtSize, type Place } from '@wingpainter/engine';
import { Color, Vector2, Vector3, type MeshLambertMaterial } from 'three';

/** A place, with the measures of what is in it. */
export interface Frame {
  readonly place: Pick<Place, 'axis' | 'x' | 'y' | 'z' | 'size' | 'rotation' | 'bothSides'>;
  readonly art: ArtSize;
  /** How far from its place it still lands, if it is not the reach of a mark. */
  readonly reach?: number;
  /** The one on the other side is a reflection, and not the same one again. */
  readonly mirrored?: boolean;
}

const AXES = { side: 0, top: 1, bottom: 2 } as const;

/* The same projection as the marks of the engine, in metres from the middle of the mark. */
const PIXELS = /* glsl */ `
varying vec3 vSkin;
varying vec3 vSkinNormal;
uniform bool frameOn;
uniform vec3 frameColor;
uniform vec3 frameAt;
uniform vec2 frameHalf;
uniform vec2 frameTurn;
uniform float frameReach;
uniform int frameAxis;
uniform bool frameBoth;
uniform bool frameMirror;
uniform float frameTall;

float frameLine(float s) {
  float z0 = s * abs(frameAt.z);
  float turned = frameMirror && s * frameAt.z < 0.0 ? -1.0 : 1.0;
  vec2 d;
  bool lands;
  if (frameAxis == 0) {
    lands = vSkinNormal.z * s > 0.12 && abs(vSkin.z - z0) < frameReach;
    d = vec2(s * (vSkin.x - frameAt.x), vSkin.y - frameAt.y);
  } else {
    float up = frameAxis == 1 ? 1.0 : -1.0;
    lands = vSkinNormal.y * up > 0.45 && abs(vSkin.y - frameAt.y) < frameTall;
    d = vec2(up * (vSkin.z - z0), vSkin.x - frameAt.x);
  }
  d.x *= turned;
  vec2 p = abs(vec2(d.x * frameTurn.x - d.y * frameTurn.y, d.x * frameTurn.y + d.y * frameTurn.x)) - frameHalf;
  vec2 q = p / max(fwidth(p), vec2(1e-6));
  /* Two pixels of the screen, just outside the mark. */
  float far = max(q.x, q.y);
  return lands ? smoothstep(-0.5, 0.5, far) * (1.0 - smoothstep(2.0, 3.0, far)) : 0.0;
}
`;

/** The frame of the selected mark. It is drawn with the skin itself, so it follows its shape and nothing is painted again. */
export class MarkFrame {
  readonly #uniforms = {
    frameOn: { value: false },
    frameColor: { value: new Color() },
    frameAt: { value: new Vector3() },
    frameHalf: { value: new Vector2() },
    frameTurn: { value: new Vector2(1, 0) },
    frameReach: { value: 0 },
    frameAxis: { value: 0 },
    frameBoth: { value: false },
    frameMirror: { value: false },
    frameTall: { value: 0.8 },
  };

  /** Teaches a material to draw it. */
  on(material: MeshLambertMaterial): MeshLambertMaterial {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.#uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'varying vec3 vSkin;\nvarying vec3 vSkinNormal;\nvoid main() {')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = (modelMatrix * vec4(position, 1.0)).xyz;\nvSkinNormal = mat3(modelMatrix) * normal;');
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `${PIXELS}\nvoid main() {`)
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
          if (frameOn) {
            float s = frameAt.z < 0.0 ? -1.0 : 1.0;
            float line = frameLine(s);
            if (frameBoth) line = max(line, frameLine(-s));
            gl_FragColor.rgb = mix(gl_FragColor.rgb, frameColor, line);
          }`,
        );
    };
    return material;
  }

  set(frame: Frame | null, color: string): void {
    const u = this.#uniforms;
    u.frameOn.value = !!frame;
    if (!frame) return;
    const { place, art, reach, mirrored = false } = frame;
    const metres = place.size / art.sizeInPixels / 2;
    const turn = (place.rotation * Math.PI) / 180;
    if (color) u.frameColor.value.set(color.trim());
    u.frameAt.value.set(place.x, place.y, place.z);
    u.frameHalf.value.set(art.width * metres, art.height * metres);
    u.frameTurn.value.set(Math.cos(turn), Math.sin(turn));
    u.frameReach.value = reach ?? reachOf(place.size);
    u.frameTall.value = reach ?? 0.8;
    u.frameMirror.value = mirrored;
    u.frameAxis.value = AXES[place.axis];
    u.frameBoth.value = place.bothSides && (place.axis === 'side' || Math.abs(place.z) >= 0.3);
  }
}
