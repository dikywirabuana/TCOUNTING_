import type { ClassId, Detection } from "./types";

type SimObj = {
  sid: number;
  label: ClassId;
  lane: number;
  t: number;
  speed: number;
  w: number;
  h: number;
  hue: number;
  dir: 1 | -1;
};

const LANE_COUNT = 4;

const PALETTE: Record<ClassId, number> = {
  motor: 22,
  mobil_pribadi: 150,
  bus: 210,
  truk: 32,
  sepeda: 55,
  orang: 200,
};

function rand(a: number, b: number) {
  return a + Math.random() * (b - a);
}

function pickLabel(): ClassId {
  const r = Math.random();
  if (r < 0.38) return "motor";
  if (r < 0.72) return "mobil_pribadi";
  if (r < 0.82) return "bus";
  if (r < 0.92) return "truk";
  return "orang";
}

export class TrafficSim {
  private objects: SimObj[] = [];
  private next = 1;
  private spawnAcc = 0;
  private time = 0;

  tick(dt: number) {
    this.time += dt;
    this.spawnAcc += dt;
    const rate = 0.9;
    while (this.spawnAcc > rate) {
      this.spawnAcc -= rate;
      this.spawn();
    }
    const keep: SimObj[] = [];
    for (const o of this.objects) {
      o.t += o.speed * dt * o.dir;
      if (o.t > -0.12 && o.t < 1.12) keep.push(o);
    }
    this.objects = keep;
  }

  private spawn() {
    const label = pickLabel();
    const sidewalk = label === "orang";
    const dir: 1 | -1 = Math.random() < 0.55 ? 1 : -1;
    const lane = sidewalk
      ? Math.random() < 0.5
        ? -1
        : LANE_COUNT
      : Math.floor(Math.random() * LANE_COUNT);
    const size =
      label === "motor"
        ? { w: 18, h: 32 }
        : label === "orang"
          ? { w: 12, h: 28 }
          : label === "bus"
            ? { w: 36, h: 70 }
            : label === "truk"
              ? { w: 34, h: 64 }
              : { w: 28, h: 48 };
    this.objects.push({
      sid: this.next++,
      label,
      lane,
      t: dir === 1 ? -0.08 : 1.08,
      speed: rand(0.07, 0.16) * (label === "orang" ? 0.45 : 1),
      w: size.w,
      h: size.h,
      hue: PALETTE[label] + rand(-8, 8),
      dir,
    });
  }

  layout(w: number, h: number) {
    const horizon = h * 0.28;
    const roadTop = horizon + 8;
    const roadBot = h;
    return { horizon, roadTop, roadBot, w, h };
  }

  project(o: SimObj, w: number, h: number) {
    const { horizon, roadBot } = this.layout(w, h);
    const t = o.t;
    const y = horizon + (roadBot - horizon) * t * t;
    const scale = 0.22 + t * 0.9;
    const roadW = w * (0.34 + t * 0.62);
    const cx = w / 2;
    const laneWidth = roadW / (LANE_COUNT + 0.4);
    const laneOffset = (o.lane - (LANE_COUNT - 1) / 2) * laneWidth;
    const x = cx + laneOffset * (0.55 + t * 0.45);
    const bw = o.w * scale * (w / 640);
    const bh = o.h * scale * (w / 640);
    return { x: x - bw / 2, y: y - bh, w: bw, h: bh, scale };
  }

  detections(w: number, h: number): Omit<Detection, "id">[] {
    const out: Omit<Detection, "id">[] = [];
    for (const o of this.objects) {
      const p = this.project(o, w, h);
      if (p.y + p.h < 0 || p.y > h || p.x + p.w < 0 || p.x > w) continue;
      out.push({
        label: o.label,
        x: p.x,
        y: p.y,
        w: p.w,
        h: p.h,
        score: 0.82 + Math.random() * 0.12,
        cx: p.x + p.w / 2,
        cy: p.y + p.h * 0.9,
      });
    }
    return out;
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const { horizon, roadTop } = this.layout(w, h);
    ctx.clearRect(0, 0, w, h);

    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, "#d5d8d1");
    sky.addColorStop(1, "#c3c8bf");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizon);

    ctx.fillStyle = "#9aa394";
    ctx.fillRect(0, horizon - 2, w, h - horizon + 2);

    this.drawSkyline(ctx, w, horizon);

    const cx = w / 2;
    ctx.fillStyle = "#3c3d3a";
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.16, roadTop);
    ctx.lineTo(cx + w * 0.16, roadTop);
    ctx.lineTo(w * 0.98, h);
    ctx.lineTo(w * 0.02, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#2f302d";
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.168, roadTop);
    ctx.lineTo(cx - w * 0.15, roadTop);
    ctx.lineTo(w * 0.08, h);
    ctx.lineTo(w * 0.02, h);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + w * 0.15, roadTop);
    ctx.lineTo(cx + w * 0.168, roadTop);
    ctx.lineTo(w * 0.98, h);
    ctx.lineTo(w * 0.92, h);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = "rgba(250,246,236,0.55)";
    ctx.setLineDash([h * 0.04, h * 0.035]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, roadTop + 6);
    ctx.lineTo(cx, h);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#6f7568";
    ctx.fillRect(0, horizon, w, 10);

    const sorted = [...this.objects].sort((a, b) => a.t - b.t);
    for (const o of sorted) this.drawObj(ctx, o, w, h);

    ctx.fillStyle = "rgba(28,25,19,0.45)";
    ctx.font = "11px IBM Plex Mono, monospace";
    ctx.fillText("SIMULASI · PERSIMPANGAN SERANG", 14, 22);
  }

  private drawSkyline(ctx: CanvasRenderingContext2D, w: number, horizon: number) {
    const blocks = [
      { x: 0.04, bw: 0.08, bh: 0.12 },
      { x: 0.14, bw: 0.11, bh: 0.18 },
      { x: 0.27, bw: 0.07, bh: 0.1 },
      { x: 0.62, bw: 0.1, bh: 0.16 },
      { x: 0.74, bw: 0.12, bh: 0.22 },
      { x: 0.88, bw: 0.09, bh: 0.14 },
    ];
    for (const b of blocks) {
      ctx.fillStyle = "#5b645c";
      const x = w * b.x;
      const bw = w * b.bw;
      const bh = horizon * b.bh * 3.2;
      ctx.fillRect(x, horizon - bh, bw, bh);
      ctx.fillStyle = "rgba(250,246,236,0.18)";
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 3; c++) {
          ctx.fillRect(x + 6 + c * 10, horizon - bh + 8 + r * 12, 5, 6);
        }
      }
    }
    ctx.fillStyle = "#3e4a40";
    ctx.beginPath();
    ctx.ellipse(w * 0.48, horizon - 6, 18, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(w * 0.52, horizon - 4, 14, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawObj(
    ctx: CanvasRenderingContext2D,
    o: SimObj,
    w: number,
    h: number,
  ) {
    const p = this.project(o, w, h);
    if (p.w < 2) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (o.label === "orang") {
      ctx.fillStyle = `hsl(${o.hue} 18% 28%)`;
      ctx.fillRect(p.w * 0.28, p.h * 0.32, p.w * 0.44, p.h * 0.68);
      ctx.beginPath();
      ctx.arc(p.w / 2, p.h * 0.2, p.w * 0.28, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "rgba(12,12,10,0.28)";
      ctx.fillRect(2, p.h - 4, p.w, 5);
      ctx.fillStyle = `hsl(${o.hue} 32% 28%)`;
      roundRect(ctx, 0, p.h * 0.18, p.w, p.h * 0.7, 3);
      ctx.fill();
      ctx.fillStyle = "rgba(210,220,214,0.55)";
      roundRect(ctx, p.w * 0.12, p.h * 0.28, p.w * 0.76, p.h * 0.22, 2);
      ctx.fill();
      ctx.fillStyle = "rgba(250,246,236,0.7)";
      ctx.fillRect(p.w * 0.12, p.h * 0.78, p.w * 0.18, p.h * 0.06);
      ctx.fillRect(p.w * 0.7, p.h * 0.78, p.w * 0.18, p.h * 0.06);
    }
    ctx.restore();
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
