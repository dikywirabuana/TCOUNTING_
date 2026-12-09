import type { Detection } from "./types";

type ActivityState = {
  stationarySince: number;
  horizontalSince: number | null;
  horizontalFrames: number;
  uprightSeen: boolean;
  lastSeen: number;
  behavior: NonNullable<Detection["behavior"]>;
};

/** Adds pedestrian activity labels without changing detection or track IDs. */
export class ActivityDetector {
  private states = new Map<number, ActivityState>();

  reset() {
    this.states.clear();
  }

  enrich(tracks: Detection[], now = performance.now()) {
    const result = tracks.map((track) => {
      if (track.label !== "orang") return track;
      const current = this.states.get(track.id) ?? {
        stationarySince: now,
        horizontalSince: null,
        horizontalFrames: 0,
        uprightSeen: false,
        lastSeen: now,
        behavior: "MEMANTAU",
      };
      const motion = track.motion ?? 0;
      const aspect = track.w / Math.max(1, track.h);
      const upright = track.h >= track.w * 0.82;
      const horizontal = aspect >= 1.42;
      if (upright) current.uprightSeen = true;
      if (horizontal && current.uprightSeen && motion >= 0.22) {
        current.horizontalFrames = Math.min(12, current.horizontalFrames + 1);
        current.horizontalSince ??= now;
      } else {
        current.horizontalFrames = Math.max(0, current.horizontalFrames - 1);
        if (current.horizontalFrames === 0) current.horizontalSince = null;
      }
      let behavior: NonNullable<Detection["behavior"]> = "MEMANTAU";
      const confirmedFall = current.horizontalFrames >= 8 && !!current.horizontalSince && now - current.horizontalSince >= 1200;
      if (confirmedFall) behavior = "INDIKASI TERJATUH";
      else if (motion >= 1.35) {
        behavior = "BERLARI";
        current.stationarySince = now;
      } else if (motion >= 0.18) {
        behavior = "BERJALAN";
        current.stationarySince = now;
      } else if (track.w / Math.max(1, track.h) > 0.68 && track.w < track.h * 1.15) {
        behavior = "DUDUK";
      } else if (now - current.stationarySince >= 5000) behavior = "DIAM LAMA";
      current.lastSeen = now;
      current.behavior = behavior;
      this.states.set(track.id, current);
      return { ...track, behavior };
    });
    for (const [id, state] of this.states)
      if (now - state.lastSeen > 4500) this.states.delete(id);
    return result;
  }

  decorate(tracks: Detection[]) {
    return tracks.map((track) => ({
      ...track,
      behavior:
        track.label === "orang"
          ? this.states.get(track.id)?.behavior ?? "MEMANTAU"
          : undefined,
    }));
  }
}
