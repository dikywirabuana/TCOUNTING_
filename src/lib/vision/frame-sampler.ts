export type InferenceTelemetry = {
  targetFps: number;
  aiFps: number;
  latencyMs: number;
  busy: boolean;
  skipped: number;
};

/**
 * Schedules AI independently from video playback. It never permits two
 * inferences at once, so slow devices drop AI samples instead of video frames.
 */
export class FrameSampler {
  private readonly targetFps: number;
  private readonly intervalMs: number;
  private lastStart = -Infinity;
  private running = false;
  private samples: number[] = [];
  private latency = 0;
  private skipped = 0;

  constructor(targetFps = 8) {
    this.targetFps = targetFps;
    this.intervalMs = 1000 / Math.max(1, Math.min(10, targetFps));
  }

  canStart(now: number) {
    if (this.running) {
      this.skipped += 1;
      return false;
    }
    return now - this.lastStart >= this.intervalMs;
  }

  start(now: number) {
    if (this.running) return false;
    this.running = true;
    this.lastStart = now;
    return true;
  }

  finish(startedAt: number, finishedAt = performance.now()) {
    this.running = false;
    const cost = Math.max(0, finishedAt - startedAt);
    this.latency = this.latency ? this.latency * 0.7 + cost * 0.3 : cost;
    this.samples.push(finishedAt);
    this.trim(finishedAt);
  }

  reset() {
    this.lastStart = -Infinity;
    this.running = false;
    this.samples = [];
    this.latency = 0;
    this.skipped = 0;
  }

  snapshot(now = performance.now()): InferenceTelemetry {
    this.trim(now);
    return {
      targetFps: this.targetFps,
      aiFps: this.samples.length / 2,
      latencyMs: this.latency,
      busy: this.running,
      skipped: this.skipped,
    };
  }

  private trim(now: number) {
    this.samples = this.samples.filter((at) => now - at <= 2000);
  }
}

export class FpsMeter {
  private frames: number[] = [];

  tick(now = performance.now()) {
    this.frames.push(now);
    this.frames = this.frames.filter((at) => now - at <= 2000);
  }

  value(now = performance.now()) {
    this.frames = this.frames.filter((at) => now - at <= 2000);
    return this.frames.length / 2;
  }

  reset() {
    this.frames = [];
  }
}
