import { TrackCounter, type NormalizedCountingLine } from "./counter";
import { ActivityDetector } from "./activity-detector";
import { FrameSampler } from "./frame-sampler";
import { SpeedEngine } from "./speed-engine";
import { ByteLikeTracker } from "./tracker";
import type { ClassId, Detection } from "./types";

export type PipelineConfig = {
  width: number;
  height: number;
  enabled: Set<ClassId>;
  useLine: boolean;
  line: NormalizedCountingLine;
  sceneMode: "traffic" | "public" | "indoor";
  calibration: { meters: number; pixels: number };
};

/** Thin coordinator; detector, tracker, counter and scheduler remain isolated. */
export class VisionPipeline {
  readonly sampler: FrameSampler;
  private readonly tracker = new ByteLikeTracker();
  private readonly counter = new TrackCounter();
  private readonly speed = new SpeedEngine();
  private readonly activity = new ActivityDetector();

  constructor(targetFps = 10) {
    this.sampler = new FrameSampler(targetFps);
  }

  reset() {
    this.sampler.reset();
    this.tracker.reset();
    this.counter.reset();
    this.speed.reset();
    this.activity.reset();
  }

  acceptDetections(raw: Omit<Detection, "id">[], config: PipelineConfig, now = performance.now()) {
    const tracks = this.activity.enrich(
        this.speed.enrich(this.tracker.update(raw, now, { sceneMode: config.sceneMode }), now, config.calibration),
      now,
    );
    const hits = this.counter.consume(tracks, { ...config, now });
    return {
      tracks: tracks.map((track) => ({
        ...track,
        counted: this.counter.wasCounted(track.id),
      })),
      hits,
    };
  }

  projected(now = performance.now()) {
    return this.activity.decorate(
      this.speed.decorate(this.tracker.projected(now)),
    ).map((track) => ({
      ...track,
      counted: this.counter.wasCounted(track.id),
    }));
  }
}
