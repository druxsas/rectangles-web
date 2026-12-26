import { Ray, Triangle, Vector3, type BufferGeometry, type Matrix4 } from "three";

/**
 * Where a ray along an axis first meets a model, either side of its faces:
 * what `Raycaster` answers for a double-sided mesh, without trying every
 * triangle in full. The prints and holes of the parts ask hundreds of times
 * while the shop loads. `matrix` takes the geometry to the ray's axes.
 */
export function straightRay(geometry: BufferGeometry, matrix?: Matrix4) {
  const at = geometry.getAttribute("position");
  const index = geometry.getIndex();
  const count = index?.count ?? at.count;
  const corners = new Float64Array(count * 3);
  const p = new Vector3();
  for (let i = 0; i < count; i++) {
    p.fromBufferAttribute(at, index ? index.getX(i) : i);
    if (matrix) p.applyMatrix4(matrix);
    p.toArray(corners, i * 3);
  }
  const ray = new Ray();
  const [a, b, c, met] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

  return (from: Vector3, to: Vector3): { point: Vector3; normal: Vector3 } | null => {
    // The two axes the ray stays still on.
    const [u, v] = [0, 1, 2].filter((k) => Math.abs(to.getComponent(k)) < 0.5);
    const [fu, fv] = [from.getComponent(u), from.getComponent(v)];
    ray.set(from, to);
    let nearest = Infinity;
    let hit: { point: Vector3; normal: Vector3 } | null = null;
    for (let i = 0; i < corners.length; i += 9) {
      const u1 = corners[i + u], u2 = corners[i + 3 + u], u3 = corners[i + 6 + u];
      if ((u1 < fu && u2 < fu && u3 < fu) || (u1 > fu && u2 > fu && u3 > fu)) continue;
      const v1 = corners[i + v], v2 = corners[i + 3 + v], v3 = corners[i + 6 + v];
      if ((v1 < fv && v2 < fv && v3 < fv) || (v1 > fv && v2 > fv && v3 > fv)) continue;
      a.fromArray(corners, i);
      b.fromArray(corners, i + 3);
      c.fromArray(corners, i + 6);
      if (!ray.intersectTriangle(a, b, c, false, met)) continue;
      const far = met.distanceTo(from);
      if (far >= nearest) continue;
      nearest = far;
      hit = { point: met.clone(), normal: Triangle.getNormal(a, b, c, new Vector3()) };
    }
    return hit;
  };
}
