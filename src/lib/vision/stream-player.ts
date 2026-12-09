import type { Camera } from "./types";

export type StreamHealthCode =
  | "connecting"
  | "online"
  | "reconnecting"
  | "http-error"
  | "manifest-error"
  | "segment-timeout"
  | "cors"
  | "token-expired"
  | "permission"
  | "unsupported"
  | "offline";

export type StreamHealth = {
  phase: "boot" | "live" | "reconnecting" | "error";
  code: StreamHealthCode;
  detail: string;
  viaProxy: boolean;
  reconnects: number;
  segmentLatencyMs: number | null;
};

type Options = { onHealth: (health: StreamHealth) => void; compact?: boolean };

const initialHealth = (): StreamHealth => ({
  phase: "boot",
  code: "connecting",
  detail: "Menghubungkan stream",
  viaProxy: false,
  reconnects: 0,
  segmentLatencyMs: null,
});

function classifyHlsError(data: {
  details?: string;
  response?: { code?: number };
  error?: Error;
}): Pick<StreamHealth, "code" | "detail"> {
  const code = data.response?.code;
  const details = String(data.details ?? "").toLowerCase();
  const message = String(data.error?.message ?? "").toLowerCase();
  if (code === 401 || code === 403)
    return { code: "token-expired", detail: `Token/akses stream ditolak (HTTP ${code})` };
  if (code && code >= 400)
    return { code: "http-error", detail: `Sumber stream merespons HTTP ${code}` };
  if (details.includes("timeout"))
    return { code: "segment-timeout", detail: "Segmen video melewati batas waktu" };
  if (details.includes("manifest"))
    return { code: "manifest-error", detail: "Playlist m3u8 gagal dimuat" };
  if (message.includes("cors") || details.includes("network"))
    return { code: "cors", detail: "Akses langsung/CORS gagal" };
  return { code: "offline", detail: "Stream terputus atau tidak tersedia" };
}

/** Owns only stream acquisition/playback; no AI work is performed here. */
export function connectVideoPlayer(
  video: HTMLVideoElement,
  camera: Camera,
  { onHealth }: Options,
) {
  let hls: { destroy: () => void; stopLoad: () => void; loadSource: (source: string) => void; startLoad: (startPosition: number) => void } | null = null;
  let mediaStream: MediaStream | null = null;
  let stopped = false;
  let timer = 0;
  let reconnects = 0;
  let viaProxy = false;
  let segmentStarted = 0;
  let segmentLatencyMs: number | null = null;
  let lastHealth = initialHealth();
  let lastProgressAt = performance.now();
  let lastVideoTime = -1;
  let watchdog = 0;
  let recoveryTimer = 0;
  let recoveryInFlight = false;
  let recover: ((reason: string) => void) | null = null;

  const emit = (change: Partial<StreamHealth>) => {
    lastHealth = { ...lastHealth, ...change, viaProxy, reconnects, segmentLatencyMs };
    onHealth(lastHealth);
  };
  const cleanupMedia = () => {
    window.clearTimeout(timer);
    window.clearTimeout(recoveryTimer);
    window.clearInterval(watchdog);
    hls?.destroy();
    hls = null;
    mediaStream?.getTracks().forEach((track) => track.stop());
    mediaStream = null;
    video.pause();
    video.removeAttribute("src");
    video.srcObject = null;
  };

  const start = async () => {
    emit(initialHealth());
    if (camera.kind === "sim") {
      emit({ phase: "live", code: "online", detail: "Mesin simulasi aktif" });
      return;
    }
    if (camera.kind === "webcam") {
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1280 } },
          audio: false,
        });
        if (stopped) return cleanupMedia();
        video.srcObject = mediaStream;
        await video.play();
        emit({ phase: "live", code: "online", detail: "Kamera perangkat aktif" });
      } catch {
        emit({ phase: "error", code: "permission", detail: "Izin kamera ditolak atau perangkat tidak tersedia" });
      }
      return;
    }

    const direct = camera.streamUrl;
    const proxy = `/api/hls?u=${encodeURIComponent(camera.streamUrl)}`;
    const cacheBust = (source: string) => {
      const joiner = source.includes("?") ? "&" : "?";
      return `${source}${joiner}_dv=${Date.now()}`;
    };
    const deadline = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!viaProxy) switchToProxy("Playlist tidak mulai dalam 15 detik");
        else {
          emit({ phase: "error", code: "segment-timeout", detail: "Stream berhenti: segmen tidak diterima" });
          reconnectProxy("Segmen stream tidak diterima");
        }
      }, viaProxy ? 20000 : 15000);
    };
    const loadManifest = (source: string) => {
      const freshSource = cacheBust(source);
      if (hls) {
        hls.stopLoad();
        hls.loadSource(freshSource);
        hls.startLoad(-1);
      } else {
        video.src = freshSource;
        void video.play().catch(() => undefined);
      }
      lastProgressAt = performance.now();
      lastVideoTime = video.currentTime || -1;
    };
    const switchToProxy = (reason: string) => {
      if (stopped || viaProxy) return;
      viaProxy = true;
      reconnects += 1;
      emit({ phase: "reconnecting", code: "reconnecting", detail: `${reason} · mencoba relay aman` });
      loadManifest(proxy);
      deadline();
    };
    const reconnectProxy = (reason: string) => {
      if (stopped) return;
      if (recoveryInFlight) return;
      if (reconnects >= 8) {
        emit({ phase: "error", code: "offline", detail: `${reason} · menunggu koneksi kamera` });
        recoveryInFlight = true;
        recoveryTimer = window.setTimeout(() => {
          recoveryInFlight = false;
          reconnects = 0;
          reconnectProxy("Mencoba kembali setelah jeda");
        }, 30000);
        return;
      }
      recoveryInFlight = true;
      reconnects += 1;
      emit({ phase: "reconnecting", code: "reconnecting", detail: `${reason} · menyambungkan ulang (${reconnects})` });
      window.clearTimeout(timer);
      const delay = Math.min(12000, 1200 + Math.max(0, reconnects - 1) * 900);
      recoveryTimer = window.setTimeout(() => {
        if (stopped) return;
        recoveryInFlight = false;
        loadManifest(proxy);
        deadline();
      }, delay);
    };
    recover = reconnectProxy;
    const playing = () => {
      window.clearTimeout(timer);
      lastProgressAt = performance.now();
      lastVideoTime = video.currentTime || -1;
      recoveryInFlight = false;
      emit({
        phase: "live",
        code: "online",
        detail: viaProxy ? "Online melalui relay" : "Online langsung",
      });
    };
    const timeupdate = () => {
      if (video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        lastProgressAt = performance.now();
      }
    };
    const waiting = () => {
      if (performance.now() - lastProgressAt > 12000) reconnectProxy("Video menunggu segmen baru");
    };
    const nativeError = () => {
      if (!viaProxy) switchToProxy("Pemutaran langsung gagal");
      else reconnectProxy("Media stream tidak dapat diputar");
    };
    video.addEventListener("playing", playing);
    video.addEventListener("error", nativeError);
    video.addEventListener("timeupdate", timeupdate);
    video.addEventListener("waiting", waiting);
    video.addEventListener("stalled", waiting);

    const { default: Hls, Events } = await import("hls.js");
    if (Hls.isSupported()) {
      const player = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        maxBufferLength: 8,
        maxMaxBufferLength: 14,
        backBufferLength: 10,
        manifestLoadingTimeOut: 15000,
        levelLoadingTimeOut: 15000,
        fragLoadingTimeOut: 20000,
      });
      hls = player;
      player.attachMedia(video);
      player.loadSource(direct);
      player.on(Events.FRAG_LOADING, () => {
        segmentStarted = performance.now();
      });
      player.on(Events.FRAG_LOADED, () => {
        segmentLatencyMs = segmentStarted ? performance.now() - segmentStarted : null;
        lastProgressAt = performance.now();
        emit({});
      });
      player.on(Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        const failure = classifyHlsError(data);
        if (!viaProxy) switchToProxy(failure.detail);
        else reconnectProxy(failure.detail);
      });
      deadline();
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = direct;
      void video.play().catch(() => switchToProxy("Pemutaran HLS langsung gagal"));
      deadline();
    } else {
      emit({ phase: "error", code: "unsupported", detail: "Peramban tidak mendukung HLS" });
    }

    return () => {
      video.removeEventListener("playing", playing);
      video.removeEventListener("error", nativeError);
      video.removeEventListener("timeupdate", timeupdate);
      video.removeEventListener("waiting", waiting);
      video.removeEventListener("stalled", waiting);
    };
  };

  let removeListeners: void | (() => void);
  void start().then((cleanup) => {
    removeListeners = cleanup;
    if (stopped || camera.kind !== "hls") return;
    watchdog = window.setInterval(() => {
      if (stopped || recoveryInFlight || document.hidden) return;
      const stalledFor = performance.now() - lastProgressAt;
      if (stalledFor < 20000) return;
      if (lastHealth.phase === "live" || lastHealth.phase === "reconnecting")
        recover?.("Stream kamera tidak bergerak");
    }, 8000);
  });
  return () => {
    stopped = true;
    removeListeners?.();
    cleanupMedia();
  };
}
