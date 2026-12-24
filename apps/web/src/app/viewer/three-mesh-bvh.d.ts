import type { MeshBVH } from 'three-mesh-bvh';

declare module 'three' {
  interface BufferGeometry {
    boundsTree?: MeshBVH;
  }
  interface Raycaster {
    firstHitOnly?: boolean;
  }
}
