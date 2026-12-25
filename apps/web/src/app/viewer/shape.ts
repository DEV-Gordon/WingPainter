import { Mesh, type BufferGeometry, type Intersection, type Object3D, type Raycaster } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh';

/** The meshes of `viewer.glb`. Metres: x forward, y up, z right. */
export interface Shape {
  /** One mesh per texture. */
  readonly paint: readonly Mesh[];
  readonly glass: readonly Mesh[];
  readonly dark: readonly Mesh[];
}

export interface Pick {
  readonly point: readonly [number, number, number];
  readonly normal: readonly [number, number, number];
  readonly texture: number;
  /** Column and row of the sheet of 2048, from its top left corner. */
  readonly texel: readonly [number, number];
}

const SHEET = 2048;

/** Reads the file. Meshes are called `paint`, `paint-2`…, `glass` and `dark`. */
export const readShape = async (glb: ArrayBuffer): Promise<Shape> => {
  const { scene } = await new GLTFLoader().parseAsync(glb, '');
  scene.updateMatrixWorld(true);
  const shape = { paint: [] as Mesh[], glass: [] as Mesh[], dark: [] as Mesh[] };
  scene.traverse((node: Object3D) => {
    if (!(node instanceof Mesh)) return;
    const [, kind, number] = /^(paint|glass|dark)(?:-(\d+))?/.exec(node.name) ?? [];
    const geometry = node.geometry as BufferGeometry;
    if (!kind) {
      geometry.dispose();
      return;
    }
    node.raycast = acceleratedRaycast;
    if (kind === 'paint') shape.paint[number ? Number(number) - 1 : 0] = node;
    else shape[kind as 'glass' | 'dark'].push(node);
  });
  if (!shape.paint.length || shape.paint.includes(undefined!)) throw new Error('The model of this aircraft has no skin to paint.');
  return shape;
};

/** Makes the shape quick to pick. It takes a moment, so whoever only looks at the aircraft does not wait for it. */
export const preparePicks = (shape: Shape): void => {
  for (const { geometry } of meshesOf(shape)) geometry.boundsTree ??= new MeshBVH(geometry);
};

export const meshesOf = (shape: Shape): readonly Mesh[] => [...shape.paint, ...shape.glass, ...shape.dark];

/** The skin under a ray. Null when it misses, or when glass or metal is in front. */
export const pickSkin = (shape: Shape, ray: Raycaster): Pick | null => {
  preparePicks(shape);
  ray.firstHitOnly = true;
  const hit: Intersection | undefined = ray.intersectObjects([...meshesOf(shape)], false)[0];
  const texture = hit ? shape.paint.indexOf(hit.object as Mesh) : -1;
  if (!hit?.uv || texture < 0) return null;
  const normal = (hit.normal ?? hit.face!.normal).clone().transformDirection(hit.object.matrixWorld);
  const texel = (v: number) => Math.min(SHEET - 1, Math.floor((v - Math.floor(v)) * SHEET));
  return { point: hit.point.toArray(), normal: normal.toArray(), texture, texel: [texel(hit.uv.x), texel(hit.uv.y)] };
};
