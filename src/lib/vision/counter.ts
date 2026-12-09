import type { ClassId, Detection } from "./types";

export type CountDirection = "normal" | "opposite";
export type CountHit = {
  label: ClassId;
  direction: CountDirection;
  id: number;
  speedKmh: number;
  score: number;
};

export type NormalizedCountingLine = {
  x1: number;
  y1: number;
  xm: number;
  ym: number;
  x2: number;
  y2: number;
};

type PositionState = {
  x: number;
  y: number;
  originX: number;
  originY: number;
  lastSeen: number;
  observations: number;
};

type CounterInput = {
  width: number;
  height: number;
  enabled: Set<ClassId>;
  useLine: boolean;
  line: NormalizedCountingLine;
  now?: number;
};

/** Counting owns count state; the tracker only supplies stable IDs/positions. */
export class TrackCounter {
  private counted = new Set<number>();
  private positions = new Map<number, PositionState>();

  reset() {
    this.counted.clear();
    this.positions.clear();
  }

  wasCounted(id: number) {
    return this.counted.has(id);
  }

  consume(detections: Detection[], input: CounterInput): CountHit[] {
    const now = input.now ?? performance.now();
    const hits: CountHit[] = [];
    const lineSegments = this.lineSegments(input.line, input.width, input.height);

    for (const item of detections) {
      const previous = this.positions.get(item.id);
      const state: PositionState = previous
        ? {
            ...previous,
            x: item.cx,
            y: item.cy,
            lastSeen: now,
            observations: previous.observations + 1,
          }
        : {
            x: item.cx,
            y: item.cy,
            originX: item.cx,
            originY: item.cy,
            lastSeen: now,
            observations: 1,
          };
      this.positions.set(item.id, state);

      if (!previous || this.counted.has(item.id) || !input.enabled.has(item.label))
        continue;

      let direction: CountDirection | null = null;
      if (input.useLine) {
        for (const segment of lineSegments) {
          direction = this.strictCrossing(
            previous.x,
            previous.y,
            item.cx,
            item.cy,
            ...segment,
          );
          if (direction) break;
        }
        if (!direction && this.touchesSegment(item.cx, item.cy, lineSegments)) {
          // Keep the last point from a real side of the line. A later sample on
          // the opposite side can then prove a crossing; merely touching never counts.
          this.positions.set(item.id, {
            ...state,
            x: previous.x,
            y: previous.y,
          });
        }
      } else {
        const moved = Math.hypot(item.cx - state.originX, item.cy - state.originY);
        const threshold = Math.max(12, Math.min(42, Math.min(item.w, item.h) * 0.38));
        if (state.observations >= 3 && moved >= threshold) {
          const dx = item.cx - state.originX;
          const dy = item.cy - state.originY;
          direction = Math.abs(dx) >= Math.abs(dy)
            ? dx >= 0 ? "normal" : "opposite"
            : dy >= 0 ? "normal" : "opposite";
        }
      }

      if (!direction) continue;
      this.counted.add(item.id);
      hits.push({
        label: item.label,
        direction,
        id: item.id,
        speedKmh: item.speedKmh ?? 0,
        score: item.score,
      });
    }

    for (const [id, value] of this.positions) {
      if (now - value.lastSeen > 4500) this.positions.delete(id);
    }
    return hits;
  }

  private lineSegments(line: NormalizedCountingLine, width: number, height: number) {
    const p = (x: number, y: number): [number, number] => [
      (x * width) / 100,
      (y * height) / 100,
    ];
    const a = p(line.x1, line.y1);
    const m = p(line.xm, line.ym);
    const b = p(line.x2, line.y2);
    return [
      [a[0], a[1], m[0], m[1]],
      [m[0], m[1], b[0], b[1]],
    ] as const;
  }

  /** Requires a strict side change and an intersection inside the segment. */
  private strictCrossing(
    px: number,
    py: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): CountDirection | null {
    const lx = x2 - x1;
    const ly = y2 - y1;
    const lengthSq = lx * lx + ly * ly;
    if (lengthSq < 25 || Math.hypot(cx - px, cy - py) < 1.5) return null;
    const before = lx * (py - y1) - ly * (px - x1);
    const after = lx * (cy - y1) - ly * (cx - x1);
    // Touching the line (zero) is deliberately not a crossing.
    if (before === 0 || after === 0 || before * after >= 0) return null;
    const t = before / (before - after);
    if (t <= 0 || t >= 1) return null;
    const ix = px + (cx - px) * t;
    const iy = py + (cy - py) * t;
    const projection = ((ix - x1) * lx + (iy - y1) * ly) / lengthSq;
    if (projection < 0 || projection > 1) return null;
    return after > before ? "normal" : "opposite";
  }

  private touchesSegment(
    x: number,
    y: number,
    segments: readonly (readonly [number, number, number, number])[],
  ) {
    return segments.some(([x1, y1, x2, y2]) => {
      const lx = x2 - x1;
      const ly = y2 - y1;
      const lengthSq = lx * lx + ly * ly;
      if (lengthSq < 25) return false;
      const side = lx * (y - y1) - ly * (x - x1);
      const projection = ((x - x1) * lx + (y - y1) * ly) / lengthSq;
      return Math.abs(side) < 0.001 && projection >= 0 && projection <= 1;
    });
  }
}
