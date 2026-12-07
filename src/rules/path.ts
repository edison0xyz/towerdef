import type { Vec2 } from './types.ts';

export interface PathSegment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  length: number;
  startDist: number;
  endDist: number;
  dx: number;
  dy: number;
}

export interface RoadPath {
  waypoints: Vec2[];
  segments: PathSegment[];
  totalLength: number;
}

/**
 * Generates an organic sweeping Catmull-Rom spline from coarse control points,
 * eliminating sharp angular corners so roads curve naturally like hand-drawn trails.
 */
export function smoothCatmullRom(controlPoints: Vec2[], samplesPerSegment = 14): Vec2[] {
  if (controlPoints.length <= 2) return [...controlPoints];
  const out: Vec2[] = [];
  const n = controlPoints.length;

  for (let i = 0; i < n - 1; i++) {
    const p0 =
      i > 0
        ? controlPoints[i - 1]
        : {
            x: 2 * controlPoints[0].x - controlPoints[1].x,
            y: 2 * controlPoints[0].y - controlPoints[1].y,
          };
    const p1 = controlPoints[i];
    const p2 = controlPoints[i + 1];
    const p3 =
      i + 2 < n
        ? controlPoints[i + 2]
        : {
            x: 2 * controlPoints[n - 1].x - controlPoints[n - 2].x,
            y: 2 * controlPoints[n - 1].y - controlPoints[n - 2].y,
          };

    for (let s = 0; s < samplesPerSegment; s++) {
      const t = s / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      out.push({ x, y });
    }
  }
  out.push(controlPoints[n - 1]);
  return out;
}

export function buildRoadPath(waypoints: Vec2[]): RoadPath {
  const segments: PathSegment[] = [];
  let acc = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const len = Math.hypot(vx, vy);
    if (len <= 0.001) continue;
    segments.push({
      ax: a.x,
      ay: a.y,
      bx: b.x,
      by: b.y,
      length: len,
      startDist: acc,
      endDist: acc + len,
      dx: vx / len,
      dy: vy / len,
    });
    acc += len;
  }
  return { waypoints, segments, totalLength: acc };
}

export function buildSmoothRoadPath(controlPoints: Vec2[]): RoadPath {
  return buildRoadPath(smoothCatmullRom(controlPoints, 14));
}

export function samplePath(path: RoadPath, distance: number): { x: number; y: number; dx: number; dy: number } {
  if (path.segments.length === 0) {
    const first = path.waypoints[0] ?? { x: 0, y: 0 };
    return { x: first.x, y: first.y, dx: 1, dy: 0 };
  }
  if (distance <= 0) {
    const s = path.segments[0];
    return { x: s.ax, y: s.ay, dx: s.dx, dy: s.dy };
  }
  if (distance >= path.totalLength) {
    const last = path.segments[path.segments.length - 1];
    return { x: last.bx, y: last.by, dx: last.dx, dy: last.dy };
  }

  for (const seg of path.segments) {
    if (distance <= seg.endDist) {
      const local = distance - seg.startDist;
      return {
        x: seg.ax + seg.dx * local,
        y: seg.ay + seg.dy * local,
        dx: seg.dx,
        dy: seg.dy,
      };
    }
  }
  const last = path.segments[path.segments.length - 1];
  return { x: last.bx, y: last.by, dx: last.dx, dy: last.dy };
}

export function closestPointOnPath(
  path: RoadPath,
  px: number,
  py: number,
): { x: number; y: number; distance: number; distToPoint: number } {
  let bestDistSq = Number.POSITIVE_INFINITY;
  let bestX = path.waypoints[0]?.x ?? 0;
  let bestY = path.waypoints[0]?.y ?? 0;
  let bestPathDist = 0;

  for (const seg of path.segments) {
    const t = Math.max(
      0,
      Math.min(1, ((px - seg.ax) * (seg.bx - seg.ax) + (py - seg.ay) * (seg.by - seg.ay)) / (seg.length * seg.length)),
    );
    const cx = seg.ax + (seg.bx - seg.ax) * t;
    const cy = seg.ay + (seg.by - seg.ay) * t;
    const dSq = (px - cx) * (px - cx) + (py - cy) * (py - cy);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = cx;
      bestY = cy;
      bestPathDist = seg.startDist + seg.length * t;
    }
  }

  return {
    x: bestX,
    y: bestY,
    distance: bestPathDist,
    distToPoint: Math.sqrt(bestDistSq),
  };
}

export function closestPointOnAnyLane(
  lanes: RoadPath[],
  px: number,
  py: number,
): { x: number; y: number; distance: number; distToPoint: number; laneIndex: number } {
  let best = {
    x: 0,
    y: 0,
    distance: 0,
    distToPoint: Number.POSITIVE_INFINITY,
    laneIndex: 0,
  };
  lanes.forEach((lane, idx) => {
    const res = closestPointOnPath(lane, px, py);
    if (res.distToPoint < best.distToPoint) {
      best = { ...res, laneIndex: idx };
    }
  });
  return best;
}
