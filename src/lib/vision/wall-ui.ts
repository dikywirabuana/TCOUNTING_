export type AppView = "dashboard" | "camera" | "wall";

export type WallUi = {
  view: AppView;
  placed: (number | null)[];
  wallCount: number;
  page: number;
};

const KEY = "dvision-wall-ui-v1";
const LAYOUTS = new Set([1, 4, 9, 16, 25]);
const MAX_WALL = 32;

const EMPTY: WallUi = {
  view: "dashboard",
  placed: [],
  wallCount: 16,
  page: 0,
};

function asView(value: unknown): AppView {
  return value === "camera" || value === "wall" || value === "dashboard"
    ? value
    : "dashboard";
}

function asCount(value: unknown): number {
  const n = Number(value);
  return LAYOUTS.has(n) ? n : 16;
}

function asPlaced(value: unknown): (number | null)[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_WALL).map((item) => {
    const n = Number(item);
    return Number.isFinite(n) && n > 0 ? n : null;
  });
}

function asPage(value: unknown): number {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function readWallUi(): WallUi {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const parsed = JSON.parse(raw) as Partial<WallUi>;
    return {
      view: asView(parsed.view),
      placed: asPlaced(parsed.placed),
      wallCount: asCount(parsed.wallCount),
      page: asPage(parsed.page),
    };
  } catch {
    return { ...EMPTY };
  }
}

export function writeWallUi(patch: Partial<WallUi>) {
  if (typeof window === "undefined") return;
  const next = { ...readWallUi(), ...patch };
  if (patch.placed !== undefined) next.placed = asPlaced(patch.placed);
  localStorage.setItem(KEY, JSON.stringify(next));
}
