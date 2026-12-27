"use client";

import { want } from "@/canvas/downloads";
import "@/canvas/retryDownloads";
import { useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Box2, BoxGeometry, type BufferGeometry, CylinderGeometry, ExtrudeGeometry, Path, Shape, ShapeUtils, Vector2 } from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BackHalo } from "@/scenes/store/BackHalo";
import { logoSrc } from "@/scenes/store/LogoPlane";

/** Radius of the posts and side of their wall plates, m. */
const POST = 0.019;
const PLATE = 0.13;

/** The frame's rectangle in the SVG (the stroked rect's centre line). */
const FRAME = { width: 1197.1591, height: 290 };

/** The framed lock-up's SVG viewBox. */
const VIEW = { width: 1247.1591, height: 340 };

/**
 * The framed lock-up as a solid object: the logo's outlines (public/logo,
 * the official SVG) extruded into matt black letters and frame standing
 * `depth` off the wall, so their edges catch the light and they cast a
 * shadow. With `standoff`, every letter and the frame stand that far off
 * the wall on steel posts, each fixed to the wall by a plate with four bolts. Centred on its parent, facing +Z, wall at z = 0.
 */
export function RaisedSign({
  width,
  depth = 0.05,
  standoff = 0,
  backlit = false,
}: {
  width: number;
  depth?: number;
  standoff?: number;
  /** LED strip on the back of the frame, lighting the wall behind the sign. */
  backlit?: boolean;
}) {
  const svg = useLoader(SVGLoader, logoSrc("framed", "white", "svg"));
  const { geometry, posts } = useMemo(() => {
    const shapes = svg.paths.flatMap((p) => {
      const style = p.userData?.style as { fill?: string; strokeWidth?: number } | undefined;
      if (style?.fill !== "none") {
        // One outline per subpath; an outline inside another is its counter
        // (the bowls of R and A). The glyphs' winding does not tell them
        // apart, so SVGLoader.createShapes would fill them in.
        const outlines = p.subPaths.map((sub) => {
          const points = sub.getPoints(6);
          return { points, box: new Box2().setFromPoints(points) };
        });
        const outer = outlines.filter((o) => !outlines.some((other) => other !== o && other.box.containsBox(o.box)));
        return outer.map((o) => {
          const shape = new Shape(o.points);
          for (const hole of outlines) if (hole !== o && o.box.containsBox(hole.box)) shape.holes.push(new Path(hole.points));
          return shape;
        });
      }
      // The frame is a stroked rectangle: a band half the stroke either side of its outline.
      const box = new Box2().setFromPoints(p.subPaths.flatMap((sub) => sub.getPoints()));
      const half = (style.strokeWidth ?? 1) / 2;
      const rect = (grow: number) => [
        new Vector2(box.min.x - grow, box.min.y - grow),
        new Vector2(box.max.x + grow, box.min.y - grow),
        new Vector2(box.max.x + grow, box.max.y + grow),
        new Vector2(box.min.x - grow, box.max.y + grow),
      ];
      const band = new Shape(rect(half));
      band.holes.push(new Path(rect(-half).reverse()));
      return [band];
    });
    const scale = width / VIEW.width;
    // A post behind each piece: at the middle of its largest triangle, so it
    // lands on solid material (the frame gets one per side instead).
    const posts: [number, number][] = [];
    const toLocal = (x: number, y: number): [number, number] => [(x - VIEW.width / 2) * scale, -(y - VIEW.height / 2) * scale];
    for (const shape of shapes) {
      const { shape: outline, holes } = shape.extractPoints(6);
      if (holes.length && new Box2().setFromPoints(outline).getSize(new Vector2()).x > VIEW.width * 0.8) {
        const b = new Box2().setFromPoints(outline);
        const inner = new Box2().setFromPoints(holes[0]);
        const cx = (b.min.x + b.max.x) / 2;
        const cy = (b.min.y + b.max.y) / 2;
        posts.push(toLocal(cx - (b.max.x - b.min.x) / 4, (b.min.y + inner.min.y) / 2), toLocal(cx + (b.max.x - b.min.x) / 4, (b.min.y + inner.min.y) / 2));
        posts.push(toLocal(cx - (b.max.x - b.min.x) / 4, (b.max.y + inner.max.y) / 2), toLocal(cx + (b.max.x - b.min.x) / 4, (b.max.y + inner.max.y) / 2));
        posts.push(toLocal((b.min.x + inner.min.x) / 2, cy), toLocal((b.max.x + inner.max.x) / 2, cy));
        continue;
      }
      let best = 0;
      let at: [number, number] | null = null;
      const all = [...outline, ...holes.flat()];
      for (const [a, b, c] of ShapeUtils.triangulateShape(outline, holes)) {
        const [p, q, r] = [all[a], all[b], all[c]];
        const area = Math.abs((q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y));
        if (area > best) {
          best = area;
          at = [(p.x + q.x + r.x) / 3, (p.y + q.y + r.y) / 3];
        }
      }
      if (at) posts.push(toLocal(...at));
    }
    const parts = shapes.map((shape) => new ExtrudeGeometry(shape, { depth: depth / scale, bevelEnabled: false, curveSegments: 6 }));
    const merged = mergeGeometries(parts.map((g) => g.toNonIndexed()))!;
    parts.forEach((g) => g.dispose());
    // SVG runs y-down from its top-left corner.
    merged.translate(-VIEW.width / 2, -VIEW.height / 2, 0);
    merged.scale(scale, -scale, scale);
    // Mirroring y turned the faces inside out: swap two corners of each triangle.
    const pos = merged.getAttribute("position");
    for (let i = 0; i < pos.count; i += 3) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      pos.setXYZ(i, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
      pos.setXYZ(i + 2, x, y, z);
    }
    merged.computeVertexNormals();
    return { geometry: merged, posts };
  }, [svg, width, depth]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  // Posts in one mesh, wall plates with their collars and bolts in another
  // (two draw calls): galvanised tube on dark plates.
  const hardware = useMemo(() => {
    if (standoff <= 0) return null;
    const tubes: BufferGeometry[] = [];
    const fixings = posts.flatMap(([x, y]) => {
      const post = new CylinderGeometry(POST, POST, standoff, 12).rotateX(Math.PI / 2).translate(x, y, standoff / 2);
      const plate = new BoxGeometry(PLATE, PLATE, 0.008).translate(x, y, 0.004);
      const collar = new CylinderGeometry(POST * 1.5, POST * 1.5, 0.018, 12).rotateX(Math.PI / 2).translate(x, y, 0.017);
      const inset = PLATE / 2 - 0.02;
      const bolts = [-1, 1].flatMap((sx) =>
        [-1, 1].map((sy) => new CylinderGeometry(0.0095, 0.0095, 0.009, 6).rotateX(Math.PI / 2).translate(x + sx * inset, y + sy * inset, 0.0125)),
      );
      tubes.push(post.toNonIndexed());
      return [plate, collar, ...bolts].map((g) => g.toNonIndexed());
    });
    const merged = { tubes: mergeGeometries(tubes)!, fixings: mergeGeometries(fixings)! };
    [...tubes, ...fixings].forEach((g) => g.dispose());
    return merged;
  }, [posts, standoff]);
  useEffect(() => () => (hardware?.tubes.dispose(), hardware?.fixings.dispose()), [hardware]);
  const scale = width / VIEW.width;
  const paint = <meshStandardMaterial color="#101011" roughness={0.9} metalness={0} />;
  return (
    <group>
      <mesh geometry={geometry} position={[0, 0, standoff]} castShadow receiveShadow>
        {paint}
      </mesh>
      {backlit && (
        <>
          {/* The strip itself, on the back of the frame's four sides */}
          {[
            [0, FRAME.height / 2, FRAME.width, 0.012],
            [0, -FRAME.height / 2, FRAME.width, 0.012],
            [-FRAME.width / 2, 0, 0.012, FRAME.height],
            [FRAME.width / 2, 0, 0.012, FRAME.height],
          ].map(([x, y, w, h], i) => (
            <mesh key={i} position={[x * scale, y * scale, standoff - 0.004]}>
              <boxGeometry args={[Math.max(w * scale, 0.012), Math.max(h * scale, 0.012), 0.008]} />
              <meshBasicMaterial color="#ffe3c2" />
            </mesh>
          ))}
          {/* Its light on the wall: soft, since the strip is well off it */}
          <group position={[0, 0, 0.006]}>
            <BackHalo width={FRAME.width * scale * 0.8} height={FRAME.height * scale * 0.7} spread={0.75} opacity={0.6} />
          </group>
        </>
      )}
      {/* Steel posts holding every piece off the wall, each on a bolted plate */}
      {hardware && (
        <>
          <mesh geometry={hardware.tubes} castShadow receiveShadow>
            <meshStandardMaterial color="#a3a7ab" roughness={0.5} metalness={0.75} envMapIntensity={1.4} />
          </mesh>
          <mesh geometry={hardware.fixings} castShadow receiveShadow>
            <meshStandardMaterial color="#1a1b1d" roughness={0.55} metalness={0.7} envMapIntensity={1.2} />
          </mesh>
        </>
      )}
    </group>
  );
}

useLoader.preload(SVGLoader, logoSrc("framed", "white", "svg"));
want("sign", () => useLoader(SVGLoader, logoSrc("framed", "white", "svg")));
