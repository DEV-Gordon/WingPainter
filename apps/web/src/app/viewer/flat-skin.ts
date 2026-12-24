import { BufferAttribute, BufferGeometry, Mesh, Triangle, Vector3, type Material, type Raycaster } from 'three';
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh';
import type { Pick } from './shape';

/** Side of the sheet that a pick talks about, in texels. */
const SHEET = 2048;

/**
 * The skin laid out as its sheet: a square of side 1 around the origin, with the first row on top. Each point keeps
 * where it is on the aircraft, so the flat sheet can be painted as well.
 */
export const flatten = (skin: Mesh, material: Material): Mesh => {
  const { index, attributes } = skin.geometry;
  const count = index?.count ?? attributes['position'].count;
  const position = new Float32Array(count * 3);
  const points = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const v = new Vector3();
  for (let i = 0; i < count; i += 3) {
    const corners = [0, 1, 2].map((c) => index?.getX(i + c) ?? i + c);
    const [us, vs] = [corners.map((c) => attributes['uv'].getX(c)), corners.map((c) => attributes['uv'].getY(c))];
    /* The whole triangle goes to the same copy of the sheet. */
    const [left, top] = [Math.floor((us[0] + us[1] + us[2]) / 3), Math.floor((vs[0] + vs[1] + vs[2]) / 3)];
    corners.forEach((c, n) => {
      const at = (i + n) * 3;
      position.set([us[n] - left - 0.5, 0.5 - (vs[n] - top), 0], at);
      v.fromBufferAttribute(attributes['position'], c).applyMatrix4(skin.matrixWorld).toArray(points, at);
      v.fromBufferAttribute(attributes['normal'], c).transformDirection(skin.matrixWorld).toArray(normals, at);
    });
  }
  const geometry = new BufferGeometry()
    .setAttribute('position', new BufferAttribute(position, 3))
    .setAttribute('skin', new BufferAttribute(points, 3))
    .setAttribute('skinNormal', new BufferAttribute(normals, 3));
  geometry.boundsTree = new MeshBVH(geometry);
  const mesh = new Mesh(geometry, material);
  mesh.raycast = acceleratedRaycast;
  return mesh;
};

/** What is under a ray, and how many metres of skin go in one unit of the sheet there. */
export const pickFlat = (flat: Mesh, texture: number, ray: Raycaster): (Pick & { readonly metresPerUnit: number }) | null => {
  ray.firstHitOnly = true;
  const [hit] = ray.intersectObject(flat, false);
  if (!hit?.face) return null;
  const { position, skin, skinNormal } = flat.geometry.attributes;
  const corners = [hit.face.a, hit.face.b, hit.face.c];
  const of = (attribute: typeof position) => corners.map((c) => new Vector3().fromBufferAttribute(attribute, c));
  const place = flat.worldToLocal(hit.point.clone());
  const [a, b, c] = of(position);
  const at = (attribute: typeof position) => {
    const [x, y, z] = of(attribute);
    return Triangle.getInterpolation(place, a, b, c, x, y, z, new Vector3());
  };
  const point = at(skin);
  const normal = at(skinNormal);
  const area = new Triangle(a, b, c).getArea();
  if (!point || !normal || !area) return null;
  const [x, y, z] = of(skin);
  const texel = (value: number) => Math.min(SHEET - 1, Math.max(0, Math.floor(value * SHEET)));
  return {
    point: point.toArray(),
    normal: normal.normalize().toArray(),
    texture,
    texel: [texel(place.x + 0.5), texel(0.5 - place.y)],
    metresPerUnit: Math.sqrt(new Triangle(x, y, z).getArea() / area),
  };
};
