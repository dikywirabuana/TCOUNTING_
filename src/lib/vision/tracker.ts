import type { ClassId, Detection } from "./types";

type Track = {
  id: number;
  label: ClassId;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  prevCx: number;
  prevCy: number;
  score: number;
  lastSeen: number;
  firstSeen: number;
  labelVotes: Partial<Record<ClassId, number>>;
  vx: number;
  vy: number;
  vw: number;
  vh: number;
  hits: number;
  everVehicle: boolean;
  originCx: number;
  originCy: number;
  maxDisplacement: number;
  fastPersonFrames: number;
  inferredMotor: boolean;
  /** Once the model has seen a motorcycle, don't let rider/person flicker steal its ID. */
  lockedMotor: boolean;
};

export type TrackerOptions = {
  /** Only traffic mode may infer a motorcycle from rider motion. */
  sceneMode?: "traffic" | "public" | "indoor";
};

const TTL_MS = 3600;
const VEHICLES = new Set<ClassId>([
  "motor",
  "mobil_pribadi",
  "bus",
  "truk",
  "sepeda",
]);

function effectiveLabel(t: Track): ClassId {
  return t.lockedMotor || t.inferredMotor ? "motor" : t.label;
}

function compatible(a: ClassId, b: ClassId) {
  // A rider often alternates between `person` and `motorcycle` on steep CCTV
  // views. Allow that pair to keep one ID; the motor lock below prevents it
  // from falling back to pedestrian after the two-wheeler was seen.
  return (
    a === b ||
    (VEHICLES.has(a) && VEHICLES.has(b)) ||
    (a === "motor" && b === "orang") ||
    (a === "orang" && b === "motor")
  );
}

function iou(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
) {
  const ax2 = a.x + a.w;
  const ay2 = a.y + a.h;
  const bx2 = b.x + b.w;
  const by2 = b.y + b.h;
  const ix = Math.max(0, Math.min(ax2, bx2) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(ay2, by2) - Math.max(a.y, b.y));
  const inter = ix * iy;
  const union = a.w * a.h + b.w * b.h - inter;
  return union <= 0 ? 0 : inter / union;
}

export class ByteLikeTracker {
  private tracks = new Map<number, Track>();
  private nextId = 1;

  reset() {
    this.tracks.clear();
    this.nextId = 1;
  }

  update(
    dets: Omit<Detection, "id">[],
    now = performance.now(),
    options: TrackerOptions = {},
  ): Detection[] {
    const trafficMode = (options.sceneMode ?? "traffic") === "traffic";
    const used = new Set<number>();
    const unmatched: Omit<Detection, "id">[] = [];

    for (const d of dets) {
      let bestId: number | null = null;
      let best = -Infinity;
      for (const [id, t] of this.tracks) {
        if (used.has(id)) continue;
        const ahead = Math.min(0.35, Math.max(0, (now - t.lastSeen) / 1000));
        const predicted = {
          x: t.x + t.vx * ahead,
          y: t.y + t.vy * ahead,
          w: Math.max(4, t.w + t.vw * ahead),
          h: Math.max(4, t.h + t.vh * ahead),
        };
        const overlap = iou(predicted, d);
        const predictedCx = predicted.x + predicted.w / 2;
        const predictedCy = predicted.y + predicted.h * 0.9;
        const distance = Math.hypot(predictedCx - d.cx, predictedCy - d.cy);
        const reach = Math.max(
          110,
          Math.hypot(t.w, t.h) * (t.lockedMotor ? 2.8 : 2.4),
        );
        // A person can continue a motorcycle track when the model briefly
        // loses the small vehicle under the rider. A pedestrian-only track is
        // promoted only by the temporal traffic heuristic below.
        if (!compatible(t.label, d.label)) continue;
        if (overlap < 0.08 && distance > reach) continue;
        const riderTransition =
          (effectiveLabel(t) === "motor" && d.label === "orang") ||
          (t.label === "orang" && d.label === "motor");
        const s = overlap * 2 - distance / reach - (riderTransition ? 0.08 : 0);
        if (s > best) {
          best = s;
          bestId = id;
        }
      }
      if (bestId == null) {
        unmatched.push(d);
        continue;
      }
      used.add(bestId);
      const t = this.tracks.get(bestId)!;
      const elapsed = Math.max(0.04, Math.min(0.8, (now - t.lastSeen) / 1000));
      const blend = 0.65;
      const limit = (value: number, max: number) => Math.max(-max, Math.min(max, value));
      t.vx = limit(t.vx * (1 - blend) + ((d.x - t.x) / elapsed) * blend, 900);
      t.vy = limit(t.vy * (1 - blend) + ((d.y - t.y) / elapsed) * blend, 900);
      t.vw = limit(t.vw * (1 - blend) + ((d.w - t.w) / elapsed) * blend, 420);
      t.vh = limit(t.vh * (1 - blend) + ((d.h - t.h) / elapsed) * blend, 420);
      t.hits += 1;
      t.maxDisplacement = Math.max(
        t.maxDisplacement,
        Math.hypot(d.cx - t.originCx, d.cy - t.originCy),
      );
      t.everVehicle ||= VEHICLES.has(d.label);
      t.lockedMotor ||= d.label === "motor";
      t.prevCx = t.cx;
      t.prevCy = t.cy;
      // EMA position smoothing prevents low-resolution detector jitter from
      // making the overlay jump while retaining enough response for traffic.
      const alpha = t.hits < 3 ? 0.72 : 0.52;
      t.x += (d.x - t.x) * alpha;
      t.y += (d.y - t.y) * alpha;
      t.w += (d.w - t.w) * alpha;
      t.h += (d.h - t.h) * alpha;
      t.cx = t.x + t.w / 2;
      t.cy = t.y + t.h * 0.9;
      t.score = d.score;
      t.lastSeen = now;
      if (!(t.label === "motor" && d.label === "orang")) {
        t.labelVotes[d.label] =
          (t.labelVotes[d.label] ?? 0) + Math.max(0.25, d.score);
      }
      if (d.label === "motor" && t.label === "orang")
        t.labelVotes.motor = (t.labelVotes.motor ?? 0) + 1.5;
      t.label =
        (Object.entries(t.labelVotes) as [ClassId, number][]).sort(
          (a, b) => b[1] - a[1],
        )[0]?.[0] ?? d.label;
      // A rider is frequently returned as a person when the motorcycle is
      // small. Promote only after several consecutive fast, directional
      // updates with visible displacement; a single noisy frame or normal
      // walking speed is not enough. Public/indoor scenes never use this
      // vehicle inference, so pedestrians remain pedestrians there.
      const speed = Math.hypot(t.vx, t.vy);
      const fastPerson =
        trafficMode &&
        d.label === "orang" &&
        speed > Math.max(40, t.h * 0.6) &&
        d.w / Math.max(1, d.h) > 0.23 &&
        d.w >= 7 &&
        d.h >= 10;
      t.fastPersonFrames = fastPerson
        ? Math.min(8, t.fastPersonFrames + 1)
        : Math.max(0, t.fastPersonFrames - 1);
      if (
        t.label === "orang" &&
        t.fastPersonFrames >= 3 &&
        t.maxDisplacement > Math.max(12, t.h * 0.22)
      ) {
        t.inferredMotor = true;
        t.everVehicle = true;
      }
      if (t.lockedMotor) t.label = "motor";
    }

    for (const d of unmatched) {
      // Low-score detections may preserve an existing ID, but do not start a
      // new box. This is the key to using them without filling the road with
      // false objects.
      if (d.score < (d.label === "motor" ? 0.18 : 0.28)) continue;
      const id = this.nextId++;
      this.tracks.set(id, {
        id,
        label: d.label,
        x: d.x,
        y: d.y,
        w: d.w,
        h: d.h,
        cx: d.cx,
        cy: d.cy,
        prevCx: d.cx,
        prevCy: d.cy,
        score: d.score,
        lastSeen: now,
        firstSeen: now,
        labelVotes: { [d.label]: Math.max(0.25, d.score) },
        vx: 0,
        vy: 0,
        vw: 0,
        vh: 0,
        hits: 1,
        everVehicle: VEHICLES.has(d.label),
        originCx: d.cx,
        originCy: d.cy,
        maxDisplacement: 0,
        fastPersonFrames: 0,
        inferredMotor: false,
        lockedMotor: d.label === "motor",
      });
    }

    for (const [id, t] of this.tracks) {
      if (now - t.lastSeen > TTL_MS) this.tracks.delete(id);
    }

    return [...this.tracks.values()]
      // Expose the first observation to the counter so a crossing between the
      // first and second AI samples is not lost. The counter still requires a
      // prior position and strict side change before it records anything.
      .filter((t) => t.hits >= 1)
      .map((t) => ({
        id: t.id,
        label: effectiveLabel(t),
        x: t.x,
        y: t.y,
        w: t.w,
        h: t.h,
        cx: t.cx,
        cy: t.cy,
        score: t.score,
        vx: t.vx,
        vy: t.vy,
        motion: Math.hypot(t.vx, t.vy) / Math.max(24, t.h),
        dwellSeconds: Math.max(0, (now - t.firstSeen) / 1000),
      }));
  }

  /** Keep boxes moving between AI results instead of visibly freezing. */
  projected(now = performance.now()): Detection[] {
    return [...this.tracks.values()]
      .filter((t) => {
        const holdMs = t.lockedMotor ? 2100 : 900;
        return t.hits >= 1 && now - t.lastSeen < holdMs;
      })
      .map((t) => {
        const predictionWindow = t.lockedMotor ? 0.55 : 0.28;
        const ahead = Math.min(
          predictionWindow,
          Math.max(0, (now - t.lastSeen) / 1000),
        );
        const x = t.x + t.vx * ahead;
        const y = t.y + t.vy * ahead;
        const w = Math.max(4, t.w + t.vw * ahead);
        const h = Math.max(4, t.h + t.vh * ahead);
        return {
          id: t.id,
          label: effectiveLabel(t),
          x,
          y,
          w,
          h,
          cx: x + w / 2,
          cy: y + h * 0.9,
          score: t.score,
          vx: t.vx,
          vy: t.vy,
          motion: Math.hypot(t.vx, t.vy) / Math.max(24, t.h),
          dwellSeconds: Math.max(0, (now - t.firstSeen) / 1000),
        };
      });
  }

}
