import type { Detection } from "./types";

type SpeedState = { x: number; y: number; at: number; kmh: number };

/**
 * Independent screen-space speed estimator. Results are indicative until a
 * camera-specific real-world distance calibration is supplied.
 */
export class SpeedEngine {
  private states = new Map<number, SpeedState>();

  reset() {
    this.states.clear();
  }

  enrich(tracks: Detection[], now = performance.now(), calibration = { meters: 10, pixels: 250 }) {
    const active = new Set<number>();
    const output = tracks.map((track) => {
      active.add(track.id);
      const previous = this.states.get(track.id);
      let kmh = previous?.kmh ?? 0;
      if (previous) {
        const seconds = Math.max(0.04, Math.min(1, (now - previous.at) / 1000));
        const pixelsPerSecond = Math.hypot(track.cx - previous.x, track.cy - previous.y) / seconds;
        const metresPerPixel = calibration.meters / Math.max(20, calibration.pixels);
        const calibrated = pixelsPerSecond * metresPerPixel * 3.6;
        const perspectiveFallback = (pixelsPerSecond / Math.max(18, track.h)) * 28;
        const estimate = Math.min(140, calibrated > 0.2 ? calibrated : perspectiveFallback);
        kmh = kmh * 0.72 + estimate * 0.28;
        if (kmh < 1.5) kmh = 0;
      }
      this.states.set(track.id, { x: track.cx, y: track.cy, at: now, kmh });
      return { ...track, speedKmh: kmh };
    });
    for (const [id, state] of this.states)
      if (!active.has(id) && now - state.at > 4500) this.states.delete(id);
    return output;
  }

  decorate(tracks: Detection[]) {
    return tracks.map((track) => ({
      ...track,
      speedKmh: this.states.get(track.id)?.kmh ?? 0,
    }));
  }
}
