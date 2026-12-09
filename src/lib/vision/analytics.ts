import { CLASS_IDS, emptyCounts, type ClassId, type CrossingEvent } from "./types";

export function summarizeTraffic(events: CrossingEvent[]) {
  const incoming = emptyCounts();
  const outgoing = emptyCounts();
  let speedTotal = 0;
  let speedSamples = 0;
  for (const event of events) {
    const bucket = event.direction === "opposite" ? outgoing : incoming;
    bucket[event.label] += 1;
    if (event.label !== "orang" && (event.speedKmh ?? 0) > 0) {
      speedTotal += event.speedKmh ?? 0;
      speedSamples += 1;
    }
  }
  const sum = (counts: Record<ClassId, number>) =>
    CLASS_IDS.reduce((total, id) => total + counts[id], 0);
  return {
    incoming,
    outgoing,
    incomingTotal: sum(incoming),
    outgoingTotal: sum(outgoing),
    total: events.length,
    pedestrians: events.filter((event) => event.label === "orang").length,
    averageSpeedKmh: speedSamples ? speedTotal / speedSamples : 0,
  };
}
