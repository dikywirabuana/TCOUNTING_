import { COCO_TO_CLASS, type ClassId, type Detection } from "./types";

type RawPrediction = {
  bbox: [number, number, number, number];
  class: string;
  score: number;
};
type WorkerReply =
  | { type: "ready" }
  | { type: "state"; state: string }
  | { type: "result"; id: number; predictions: RawPrediction[] }
  | { type: "error"; id?: number; message: string };

let detectorWorker: Worker | null = null;
let readyPromise: Promise<boolean> | null = null;
let nextRequest = 1;
let detectorFailure = "";
const pending = new Map<
  number,
  { resolve: (value: RawPrediction[]) => void; reject: (error: Error) => void }
>();

export function preloadDetector() {
  void getDetector();
}
export function getDetectorFailure() {
  return detectorFailure;
}
export function retryDetector() {
  detectorWorker?.terminate();
  detectorWorker = null;
  readyPromise = null;
  detectorFailure = "";
  for (const request of pending.values())
    request.reject(new Error("Worker AI dimulai ulang"));
  pending.clear();
  return getDetector();
}

async function spawnWorker() {
  const mod = await import("./detector.worker?worker");
  return new mod.default();
}

/** Load the model off the UI thread so video and controls never wait for AI. */
export function getDetector(): Promise<boolean> {
  if (typeof window === "undefined" || typeof Worker === "undefined")
    return Promise.resolve(false);
  if (readyPromise) return readyPromise;
  readyPromise = new Promise<boolean>((resolve) => {
    void (async () => {
      try {
        detectorWorker = await spawnWorker();
        let settled = false;
        const finishReady = (value: boolean) => {
          if (settled) return;
          settled = true;
          resolve(value);
        };
        const timeout = window.setTimeout(() => {
          detectorFailure = "Model AI belum selesai dimuat";
          finishReady(false);
        }, 90000);
        detectorWorker.onmessage = (event: MessageEvent<WorkerReply>) => {
          const message = event.data;
          if (message.type === "ready") {
            window.clearTimeout(timeout);
            finishReady(true);
          } else if (message.type === "state") {
            // State messages keep the worker protocol observable without touching UI.
          } else if (message.type === "result") {
            const request = pending.get(message.id);
            pending.delete(message.id);
            request?.resolve(message.predictions);
          } else if (message.id != null) {
            const request = pending.get(message.id);
            pending.delete(message.id);
            request?.reject(new Error(message.message));
          } else {
            detectorFailure = message.message;
            window.clearTimeout(timeout);
            finishReady(false);
          }
        };
        detectorWorker.onerror = () => {
          detectorFailure = "Worker AI gagal dijalankan";
          window.clearTimeout(timeout);
          finishReady(false);
          for (const request of pending.values())
            request.reject(new Error("Worker AI berhenti"));
          pending.clear();
        };
      } catch {
        resolve(false);
      }
    })();
  });
  return readyPromise;
}

async function infer(source: HTMLVideoElement | HTMLCanvasElement) {
  const ready = await getDetector();
  if (!ready || !detectorWorker) return [];
  const canvas =
    source instanceof HTMLCanvasElement
      ? source
      : document.createElement("canvas");
  if (!(source instanceof HTMLCanvasElement)) {
    canvas.width = source.videoWidth;
    canvas.height = source.videoHeight;
    canvas.getContext("2d", { alpha: false })?.drawImage(source, 0, 0);
  }
  const context = canvas.getContext("2d", { alpha: false });
  if (!context || !canvas.width || !canvas.height) return [];
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const id = nextRequest++;
  const result = new Promise<RawPrediction[]>((resolve, reject) =>
    pending.set(id, { resolve, reject }),
  );
  detectorWorker.postMessage(
    {
      type: "detect",
      id,
      width: canvas.width,
      height: canvas.height,
      buffer: pixels.data.buffer,
    },
    [pixels.data.buffer],
  );
  return result;
}

export async function detectFrame(
  source: HTMLVideoElement | HTMLCanvasElement,
  opts: {
    confidence: number;
    enabled: Set<ClassId>;
    viewProfile?: "front" | "rear" | "side" | "top" | "mixed";
  },
): Promise<Omit<Detection, "id">[]> {
  const raw = await infer(source);
  const candidates: Omit<Detection, "id">[] = [];
  for (const prediction of raw) {
    const label = COCO_TO_CLASS[prediction.class];
    if (!label) continue;
    const profile = opts.viewProfile ?? "mixed";
    const profileFactor =
      profile === "top" && label === "motor"
        ? 0.72
        : profile === "front" || profile === "rear"
          ? 0.86
          : 1;
    const floor =
      label === "motor"
        ? Math.max(0.08, opts.confidence * 0.28 * profileFactor)
        : label === "orang"
          ? Math.max(0.12, opts.confidence * 0.4 * (profile === "top" ? 0.9 : 1))
          : Math.max(0.16, opts.confidence * 0.5);
    if (prediction.score < floor) continue;
    const [x, y, w, h] = prediction.bbox;
    if (w < 4 || h < 4) continue;
    candidates.push({
      label,
      x,
      y,
      w,
      h,
      score: prediction.score,
      cx: x + w / 2,
      cy: y + h * 0.9,
    });
  }

  const nms: Omit<Detection, "id">[] = [];
  for (const candidate of [...candidates].sort((a, b) => b.score - a.score)) {
    const duplicate = nms.some(
      (kept) => kept.label === candidate.label && boxIoU(kept, candidate) > 0.68,
    );
    if (!duplicate) nms.push(candidate);
  }

  const motors = nms.filter((item) => item.label === "motor");
  const people = nms.filter((item) => item.label === "orang");
  const riders = new Set<Omit<Detection, "id">>();
  for (const motor of motors) {
    let rider: Omit<Detection, "id"> | undefined;
    let best = Infinity;
    for (const person of people) {
      const gap = Math.abs(person.cx - motor.cx);
      const foot = person.y + person.h;
      const verticalGap = Math.max(
        motor.y - (person.y + person.h),
        person.y - (motor.y + motor.h),
        0,
      );
      const closeHorizontally =
        gap <= Math.max(motor.w * 1.15, person.w * 1.2, 18);
      const closeVertically =
        verticalGap <= Math.max(motor.h * 0.7, person.h * 0.45, 16);
      const footNearVehicle =
        foot >= motor.y - motor.h * 0.35 && foot <= motor.y + motor.h * 1.4;
      const overlap = boxIoU(person, motor);
      if (
        closeHorizontally &&
        closeVertically &&
        footNearVehicle &&
        (overlap > 0.01 || gap < Math.max(24, motor.w * 0.8)) &&
        gap < best
      ) {
        rider = person;
        best = gap;
      }
    }
    if (!rider) continue;
    riders.add(rider);
    motor.score = Math.max(motor.score, rider.score);
    const x1 = Math.min(motor.x, rider.x),
      y1 = Math.min(motor.y, rider.y);
    const x2 = Math.max(motor.x + motor.w, rider.x + rider.w),
      y2 = Math.max(motor.y + motor.h, rider.y + rider.h);
    motor.x = x1;
    motor.y = y1;
    motor.w = x2 - x1;
    motor.h = y2 - y1;
    motor.cx = x1 + motor.w / 2;
    motor.cy = y1 + motor.h * 0.9;
  }

  return nms.filter((item) => {
    if (item.label !== "orang") return opts.enabled.has(item.label);
    if (riders.has(item) || !opts.enabled.has("orang")) return false;
    return !motors.some((vehicle) => {
      const bottomX = item.cx,
        bottomY = item.y + item.h;
      const marginX = vehicle.w * 0.8,
        marginY = vehicle.h * 0.8;
      return (
        bottomX >= vehicle.x - marginX &&
        bottomX <= vehicle.x + vehicle.w + marginX &&
        bottomY >= vehicle.y - marginY &&
        bottomY <= vehicle.y + vehicle.h + marginY
      );
    });
  });
}

function boxIoU(
  a: Pick<Detection, "x" | "y" | "w" | "h">,
  b: Pick<Detection, "x" | "y" | "w" | "h">,
) {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}
