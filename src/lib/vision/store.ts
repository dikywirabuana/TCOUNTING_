import { create } from "zustand";
import {
  CLASS_IDS,
  DEFAULT_CAMERAS,
  SESSION_KEY,
  STORAGE_KEY,
  defaultSettings,
  emptyCounts,
  type Camera,
  type CamSettings,
  type ClassId,
  type Counts,
  type CrossingEvent,
} from "./types";

type Session = { user: string } | null;
export type UserRecord = { username:string; password:string; status:"pending"|"active"|"rejected"; demoUntil:number|null; licenseUntil:number|null; createdAt:number };

type PersistShape = {
  cameras: Camera[];
  activeCameraId: number;
  counts: Record<string, Counts>;
  settings: Record<string, CamSettings>;
  events: CrossingEvent[];
};

type VisionState = PersistShape & {
  hydrated: boolean;
  session: Session;
  users: UserRecord[];
  statsEpoch: number;
  hydrate: () => void;
  login: (username: string, password: string) => string | null;
  loginGoogle: (email: string) => string | null;
  loginDemo: () => void;
  registerUser:(username:string,password:string)=>string|null;
  approveUser:(username:string,days:number)=>void;
  rejectUser:(username:string)=>void;
  logout: () => void;
  setActive: (id: number) => void;
  addCamera: (input: {
    name: string;
    location: string;
    streamUrl: string;
  }) => { ok: true; camera: Camera } | { ok: false; message: string };
  deleteCamera: (id: number) => string | null;
  updateSettings: (id: number, patch: Partial<CamSettings>) => void;
  settingsFor: (id: number) => CamSettings;
  countsFor: (id: number) => Counts;
  bumpCount: (
    id: number,
    label: ClassId,
    cameraName: string,
    direction?: "normal" | "opposite",
    meta?: { vehicleId?: number; speedKmh?: number; confidence?: number },
  ) => void;
  resetCounts: (id: number) => void;
  resetAllCounts: () => void;
  totalCounts: () => Counts;
};

function validStreamUrl(url: string) {
  try {
    const u = new URL(url);
    return ["http:", "https:", "rtsp:", "rtmp:"].includes(u.protocol);
  } catch {
    return false;
  }
}

function loadPersist(): PersistShape {
  const fallback: PersistShape = {
    cameras: DEFAULT_CAMERAS,
    activeCameraId: 101,
    counts: {},
    settings: {},
    events: [],
  };
  if (typeof window === "undefined") return fallback;
  try {
    const catalogKey = "dvision-serang-cctv-23-v1";
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(catalogKey, "done");
      return fallback;
    }
    const p = JSON.parse(raw) as Partial<PersistShape>;
    if (localStorage.getItem(catalogKey) !== "done") {
      localStorage.setItem(catalogKey, "done");
      return fallback;
    }
    const cameras =
      Array.isArray(p.cameras) && p.cameras.length > 0
        ? mergeBuiltin(p.cameras)
        : DEFAULT_CAMERAS;
    const migrationKey = "dvision-auto-id-v1";
    const needsAutoIdMigration = localStorage.getItem(migrationKey) !== "done";
    const settings = p.settings ?? {};
    if (needsAutoIdMigration) {
      for (const value of Object.values(settings))
        value.useCountingLine = false;
      localStorage.setItem(migrationKey, "done");
    }
    return {
      cameras,
      activeCameraId: Number(p.activeCameraId) || 101,
      counts: p.counts ?? {},
      settings,
      events: Array.isArray(p.events) ? p.events.slice(0, 5000) : [],
    };
  } catch {
    return fallback;
  }
}

function mergeBuiltin(saved: Camera[]): Camera[] {
  const byId = new Map(saved.map((c) => [c.id, c]));
  for (const b of DEFAULT_CAMERAS) {
    if (!byId.has(b.id)) byId.set(b.id, b);
    else {
      const cur = byId.get(b.id)!;
      if (b.builtin) byId.set(b.id, { ...cur, ...b, name: b.name });
    }
  }
  return [...byId.values()].sort((a, b) => {
    const rank = (c: Camera) =>
      c.kind === "sim" ? 0 : c.kind === "webcam" ? 1 : 2;
    const r = rank(a) - rank(b);
    return r !== 0 ? r : a.id - b.id;
  });
}

function persist(s: PersistShape) {
  if (typeof window === "undefined") return;
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      cameras: s.cameras,
      activeCameraId: s.activeCameraId,
      counts: s.counts,
      settings: s.settings,
      events: s.events.slice(0, 5000),
    }),
  );
}

export const useVision = create<VisionState>((set, get) => ({
  cameras: DEFAULT_CAMERAS,
  activeCameraId: 101,
  counts: {},
  settings: {},
  events: [],
  hydrated: false,
  session: null,
  users: [],
  statsEpoch: 0,

  hydrate: () => {
  const data = loadPersist();
    let session: Session = null;
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) session = JSON.parse(raw) as Session;
    } catch {
      session = null;
    }
    const users = JSON.parse(localStorage.getItem("dvision-users")||"[]") as UserRecord[];
    if(!users.some(u=>u.username==="diqwae")) users.unshift({username:"diqwae",password:"231197",status:"active",demoUntil:null,licenseUntil:null,createdAt:Date.now()});
    if(!users.some(u=>u.username==="demo")) users.push({username:"demo",password:"demo",status:"active",demoUntil:null,licenseUntil:null,createdAt:Date.now()});
    if(session && session.user!=="diqwae") { const su=users.find(u=>u.username===session!.user); if(su && !su.licenseUntil && su.demoUntil && su.demoUntil<=Date.now()) { session=null; localStorage.removeItem(SESSION_KEY); } }
    set({ ...data, users, session, hydrated: true });
  },

  login: (username, password) => {
    const u=get().users.find(x=>x.username===username.trim()&&x.password===password); if(!u)return "Username atau kata sandi salah.";
    const demoActive = u.username !== "diqwae" && u.status === "pending" && !!u.demoUntil && u.demoUntil > Date.now();
    if(u.status!=="active" && !demoActive)return "Akun belum divalidasi developer."; if(u.username!=="diqwae"&&u.licenseUntil&&u.licenseUntil<Date.now())return "Lisensi akun sudah habis. Hubungi WhatsApp 087809128841."; if(u.username!=="diqwae"&&!u.licenseUntil&&u.demoUntil&&u.demoUntil<=Date.now())return "Trial selesai. Hubungi WhatsApp 087809128841 untuk validasi lisensi.";
    const session = { user: username.trim() };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    set({ session });
    return null;
  },
  loginGoogle: (email) => {
    const e=email.trim().toLowerCase();
    if(!/^\S+@\S+\.\S+$/.test(e)) return "Email Google tidak valid.";
    const users=get().users;
    let u=users.find(x=>x.username===e);
    if(!u){u={username:e,password:"google-oauth",status:"active",demoUntil:Date.now()+1800000,licenseUntil:null,createdAt:Date.now()};const next=[...users,u];localStorage.setItem("dvision-users",JSON.stringify(next));set({users:next});}
    if(u.licenseUntil&&u.licenseUntil<Date.now()) return "Lisensi akun sudah habis. Hubungi WhatsApp 087809128841.";
    if(!u.licenseUntil&&u.demoUntil&&u.demoUntil<=Date.now()) return "Trial selesai. Hubungi WhatsApp 087809128841 untuk validasi lisensi.";
    const session={user:e}; localStorage.setItem(SESSION_KEY,JSON.stringify(session)); set({session}); return null;
  },
  loginDemo: () => {
    const users = get().users;
    if (!users.some((u) => u.username === "demo")) {
      const demo: UserRecord = {
        username: "demo",
        password: "demo",
        status: "active",
        demoUntil: null,
        licenseUntil: null,
        createdAt: Date.now(),
      };
      const next = [...users, demo];
      localStorage.setItem("dvision-users", JSON.stringify(next));
      set({ users: next });
    }
    const session = { user: "demo" };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    set({ session });
  },
  registerUser:(username,password)=>{const n=username.trim();if(n.length<3||password.length<4)return "Username/password terlalu pendek.";if(get().users.some(u=>u.username===n))return "Username sudah digunakan.";const u={username:n,password,status:"pending",demoUntil:Date.now()+1800000,licenseUntil:null,createdAt:Date.now()} as UserRecord;const users=[...get().users,u];localStorage.setItem("dvision-users",JSON.stringify(users));set({users});return null;},
  approveUser:(username,days)=>{const users=get().users.map(u=>(u.username===username?{...u,status:"active" as const,licenseUntil:Date.now()+days*86400000}:u));localStorage.setItem("dvision-users",JSON.stringify(users));set({users});},
  rejectUser:(username)=>{const users=get().users.map(u=>(u.username===username?{...u,status:"rejected" as const}:u));localStorage.setItem("dvision-users",JSON.stringify(users));set({users});},

  logout: () => {
    localStorage.removeItem(SESSION_KEY);
    set({ session: null });
  },

  setActive: (id) => {
    const cam = get().cameras.find((c) => c.id === id);
    if (!cam) return;
    set((s) => {
      const next = { ...s, activeCameraId: id };
      persist(next);
      return { activeCameraId: id };
    });
  },

  addCamera: ({ name, location, streamUrl }) => {
    const n = name.trim();
    const url = streamUrl.trim();
    const loc = location.trim() || "—";
    if (!n) return { ok: false, message: "Nama kamera wajib diisi." };
    if (!validStreamUrl(url)) {
      return {
        ok: false,
        message: "URL stream tidak valid. Gunakan http, https, atau rtsp.",
      };
    }
    const cams = get().cameras;
    const id = Math.max(0, ...cams.map((c) => c.id)) + 1;
    const camera: Camera = {
      id,
      name: n,
      location: loc,
      streamUrl: url,
      kind: url.includes(".m3u8") || url.startsWith("http") ? "hls" : "hls",
      region: "lokal",
      city: "Kamera sendiri",
    };
    set((s) => {
      const next = { ...s, cameras: [...s.cameras, camera] };
      persist(next);
      return { cameras: next.cameras };
    });
    return { ok: true, camera };
  },

  deleteCamera: (id) => {
    const cam = get().cameras.find((c) => c.id === id);
    if (!cam) return "Kamera tidak ditemukan.";
    if (cam.builtin) return "Kamera bawaan tidak bisa dihapus.";
    if (get().activeCameraId === id) {
      return "Tidak bisa menghapus kamera yang sedang aktif.";
    }
    set((s) => {
      const next = { ...s, cameras: s.cameras.filter((c) => c.id !== id) };
      persist(next);
      return { cameras: next.cameras };
    });
    return null;
  },

  updateSettings: (id, patch) => {
    set((s) => {
      const cur = { ...defaultSettings(), ...(s.settings[String(id)] ?? {}) };
      if (patch.linePercent !== undefined) {
        cur.linePercent = Math.max(5, Math.min(95, patch.linePercent));
      }
      for (const key of [
        "lineX1",
        "lineY1",
        "lineX2",
        "lineY2",
        "lineXM",
        "lineYM",
      ] as const) {
        if (patch[key] !== undefined)
          cur[key] = Math.max(2, Math.min(98, patch[key]!));
      }
      if (patch.countClasses) {
        cur.countClasses = patch.countClasses.filter((x) =>
          CLASS_IDS.includes(x),
        );
      }
      if (patch.aiEnabled !== undefined) cur.aiEnabled = patch.aiEnabled;
      if (patch.useCountingLine !== undefined)
        cur.useCountingLine = patch.useCountingLine;
      if (patch.sceneMode !== undefined) cur.sceneMode = patch.sceneMode;
      if (patch.viewProfile !== undefined) cur.viewProfile = patch.viewProfile;
      if (patch.confidence !== undefined) {
        cur.confidence = Math.max(0.3, Math.min(0.9, patch.confidence));
      }
      if (patch.calibrationMeters !== undefined)
        cur.calibrationMeters = Math.max(1, Math.min(100, patch.calibrationMeters));
      if (patch.calibrationPixels !== undefined)
        cur.calibrationPixels = Math.max(20, Math.min(3000, patch.calibrationPixels));
      const settings = { ...s.settings, [String(id)]: cur };
      persist({ ...s, settings });
      return { settings };
    });
  },

  settingsFor: (id) => {
    const s = get().settings[String(id)];
    return { ...defaultSettings(), ...(s ?? {}) };
  },

  countsFor: (id) => {
    return { ...emptyCounts(), ...(get().counts[String(id)] ?? {}) };
  },

  bumpCount: (id, label, cameraName, direction = "normal", meta = {}) => {
    set((s) => {
      const key = String(id);
      const cur = { ...emptyCounts(), ...(s.counts[key] ?? {}) };
      cur[label] = (cur[label] ?? 0) + 1;
      const ev: CrossingEvent = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        cameraId: id,
        cameraName,
        label,
        at: Date.now(),
        direction,
        vehicleId: meta.vehicleId,
        speedKmh: meta.speedKmh,
        confidence: meta.confidence,
      };
      const counts = { ...s.counts, [key]: cur };
      const events = [ev, ...s.events].slice(0, 5000);
      persist({ ...s, counts, events });
      return { counts, events };
    });
  },

  resetCounts: (id) => {
    set((s) => {
      const counts = { ...s.counts, [String(id)]: emptyCounts() };
      const events = s.events.filter((e) => e.cameraId !== id);
      persist({ ...s, counts, events });
      return { counts, events, statsEpoch: s.statsEpoch + 1 };
    });
  },

  resetAllCounts: () => {
    set((s) => {
      persist({ ...s, counts: {}, events: [] });
      return { counts: {}, events: [], statsEpoch: s.statsEpoch + 1 };
    });
  },

  totalCounts: () => {
    const t = emptyCounts();
    for (const c of Object.values(get().counts)) {
      for (const k of CLASS_IDS) t[k] += c[k] ?? 0;
    }
    return t;
  },
}));
