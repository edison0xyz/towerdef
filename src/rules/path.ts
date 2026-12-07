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

export function buildRoadPath(waypoints: Vec2[]): RoadPath {
  const segments: PathSegment[] = [];
  let acc = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const len = Math.hypot(vx, vy);
    if (len <= 0) continue;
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

/**
 * Exact distance-parameterized sampling: advancing `distance += speed * dt`
 * automatically carries leftover distance around sharp corners with zero drift.
 */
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

/**
 * Finds the best point on the road closest to `(targetX, targetY)` that lies within
 * `maxRadius` of `(originX, originY)`. Samples densely along the polyline if direct
 * projection falls outside the radius.
 */
export function clampRoadPointWithinRadius(
  path: RoadPath,
  originX: number,
  originY: number,
  targetX: number,
  targetY: number,
  maxRadius: number,
): Vec2 {
  const direct = closestPointOnPath(path, targetX, targetY);
  if (Math.hypot(direct.x - originX, direct.y - originY) <= maxRadius) {
    return { x: direct.x, y: direct.y };
  }

  let bestPoint: Vec2 | null = null;
  let bestTargetDistSq = Number.POSITIVE_INFINITY;
  const step = 8;
  for (let d = 0; d <= path.totalLength; d += step) {
    const pt = samplePath(path, d);
    if (Math.hypot(pt.x - originX, pt.y - originY) <= maxRadius) {
      const dSq = (pt.x - targetX) * (pt.x - targetX) + (pt.y - targetY) * (pt.y - targetY);
      if (dSq < bestTargetDistSq) {
        bestTargetDistSq = dSq;
        bestPoint = { x: pt.x, y: pt.y };
      }
    }
  }

  if (bestPoint) return bestPoint;
  const fallback = closestPointOnPath(path, originX, originY);
  return { x: fallback.x, y: fallback.y };
}
