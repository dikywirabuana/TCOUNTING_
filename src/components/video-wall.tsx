"use client";

import {
  Activity,
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Folder,
  Maximize2,
  Menu,
  Minimize2,
  Search,
  Square,
  StopCircle,
  Video,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { connectVideoPlayer } from "@/lib/vision/stream-player";
import { useVision } from "@/lib/vision/store";
import { readWallUi, writeWallUi } from "@/lib/vision/wall-ui";
import type { Camera } from "@/lib/vision/types";
import { cameraMatchesQuery, groupCamerasForExplorer } from "@/lib/vision/regions";

const LAYOUTS = [1, 4, 9, 16, 25] as const;
const MAX_WALL = 32;
const CAM_MIME = "application/x-dvision-camera";
const SLOT_MIME = "application/x-dvision-slot";

function gridCols(count: number) {
  if (count <= 1) return 1;
  if (count <= 4) return 2;
  if (count <= 9) return 3;
  if (count <= 16) return 4;
  return 5;
}

function padTo(list: (number | null)[], len: number) {
  if (list.length >= len) return [...list];
  return [...list, ...Array.from({ length: len - list.length }, () => null)];
}

function LayoutGlyph({ n }: { n: number }) {
  const cols = gridCols(n);
  return (
    <span
      className="ivms-glyph"
      style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}
      aria-hidden
    >
      {Array.from({ length: n }, (_, i) => (
        <i key={i} />
      ))}
    </span>
  );
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <time className="ivms-clock" dateTime={now.toISOString()}>
      {now.toLocaleTimeString("id-ID", { hour12: false })}
    </time>
  );
}

function WallCell({
  camera,
  index,
  focused,
  ai,
  dragging,
  aiStage,
  onSelect,
  onOpen,
  onAssign,
  onMove,
  onDragBegin,
  onDragEnd,
  onClose,
  onToggleAi,
}: {
  camera: Camera | null;
  index: number;
  focused: boolean;
  ai: boolean;
  dragging: boolean;
  aiStage: (camera: Camera) => ReactNode;
  onSelect: () => void;
  onOpen: () => void;
  onAssign: (cameraId: number) => void;
  onMove: (fromIndex: number) => void;
  onDragBegin: () => void;
  onDragEnd: () => void;
  onClose: () => void;
  onToggleAi: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<"loading" | "live" | "error">("loading");
  const [dropOver, setDropOver] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !camera || camera.kind !== "hls" || ai) return;
    setStatus("loading");
    return connectVideoPlayer(video, camera, {
      onHealth: (health) =>
        setStatus(
          health.phase === "live"
            ? "live"
            : health.phase === "error"
              ? "error"
              : "loading",
        ),
    });
  }, [camera, camera?.id, camera?.kind, camera?.streamUrl, ai]);

  return (
    <article
      className={`ivms-cell ${focused ? "is-selected" : ""} ${ai ? "is-ai" : ""} ${camera ? "" : "is-empty"} ${dragging ? "is-dragging" : ""} ${dropOver ? "is-drop" : ""}`}
      data-testid={`wall-cell-${index}`}
      draggable={Boolean(camera)}
      title={camera ? "Geser untuk tukar posisi" : undefined}
      onClick={onSelect}
      onDoubleClick={() => camera && onOpen()}
      onDragStart={(event) => {
        if (!camera) {
          event.preventDefault();
          return;
        }
        event.dataTransfer.setData(SLOT_MIME, String(index));
        event.dataTransfer.setData(CAM_MIME, String(camera.id));
        event.dataTransfer.setData("text/plain", `slot:${index}`);
        event.dataTransfer.effectAllowed = "copyMove";
        onDragBegin();
      }}
      onDragEnd={() => {
        setDropOver(false);
        onDragEnd();
      }}
      onDragEnter={(event) => {
        event.preventDefault();
        setDropOver(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = event.dataTransfer.types.includes(
          SLOT_MIME,
        )
          ? "move"
          : "copy";
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          setDropOver(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setDropOver(false);
        const slotRaw = event.dataTransfer.getData(SLOT_MIME);
        if (slotRaw !== "") {
          const fromSlot = Number(slotRaw);
          if (Number.isFinite(fromSlot) && fromSlot >= 0) {
            onMove(fromSlot);
            return;
          }
        }
        const id = Number(event.dataTransfer.getData(CAM_MIME));
        if (Number.isFinite(id) && id > 0) onAssign(id);
      }}
    >
      {camera && ai ? (
        aiStage(camera)
      ) : camera ? (
        <video ref={videoRef} muted playsInline autoPlay draggable={false} />
      ) : null}
      <span className="ivms-win">{index + 1}</span>
      {camera && (
        <span className={`ivms-osd ${status}`}>
          <i />
          <strong>{camera.name}</strong>
          <small>{camera.location}</small>
        </span>
      )}
      {camera && (
        <div
          className="ivms-cell-actions"
          onMouseDown={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            className={ai ? "is-on" : ""}
            data-testid="wall-ai-toggle"
            title={ai ? "Matikan AI" : "Nyalakan AI"}
            aria-pressed={ai}
            onClick={(event) => {
              event.stopPropagation();
              onToggleAi();
            }}
          >
            <Activity size={11} />
            AI
          </button>
          <button
            type="button"
            className="ivms-close"
            data-testid="wall-close"
            title="Tutup kamera"
            aria-label={`Tutup ${camera.name}`}
            onClick={(event) => {
              event.stopPropagation();
              onClose();
            }}
          >
            <X size={12} />
          </button>
        </div>
      )}
    </article>
  );
}

export function VideoWall({
  cameras,
  activeId,
  onFocusCamera,
  onOpenCamera,
  onBack,
  aiStage,
}: {
  cameras: Camera[];
  activeId: number | null | undefined;
  onFocusCamera: (id: number) => void;
  onOpenCamera: (id: number) => void;
  onBack: () => void;
  aiStage: (camera: Camera) => ReactNode;
}) {
  const updateSettings = useVision((s) => s.updateSettings);
  const rootRef = useRef<HTMLDivElement>(null);
  const nativeFs = useRef(false);
  const aiIdsRef = useRef<number[]>([]);
  const [wallCount, setWallCount] = useState(() => readWallUi().wallCount);
  const [page, setPage] = useState(() => readWallUi().page);
  const [placed, setPlaced] = useState<(number | null)[]>(
    () => readWallUi().placed,
  );
  const [query, setQuery] = useState("");
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    banten: true,
    nasional: false,
  });
  const [fullscreen, setFullscreen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [aiIds, setAiIds] = useState<number[]>([]);
  const [dragSlot, setDragSlot] = useState<number | null>(null);
  aiIdsRef.current = aiIds;

  const ids = placed;
  const byId = useMemo(
    () => new Map(cameras.map((camera) => [camera.id, camera])),
    [cameras],
  );
  const shownIds = useMemo(
    () => new Set(ids.filter((id): id is number => id != null)),
    [ids],
  );
  const lastIndex = ids.reduce<number>(
    (max, id, i) => (id != null ? i : max),
    -1,
  );
  const pageCount = Math.max(1, Math.ceil(Math.max(lastIndex + 1, 1) / wallCount));
  const safePage = Math.min(page, pageCount - 1);
  const pageIds = Array.from(
    { length: wallCount },
    (_, i) => ids[safePage * wallCount + i] ?? null,
  );
  const liveIds = new Set(pageIds.filter((id): id is number => id != null));

  const filtered = cameras.filter((camera) => cameraMatchesQuery(camera, query));
  const explorer = groupCamerasForExplorer(filtered);
  const allGroups = [
    ...(explorer.banten ? [explorer.banten] : []),
    ...(explorer.nasional ? explorer.nasional.provinces : []),
  ];
  const searching = query.trim().length > 0;

  function turnOffAi(cameraId: number) {
    if (!aiIdsRef.current.includes(cameraId)) return;
    updateSettings(cameraId, { aiEnabled: false });
    const next = aiIdsRef.current.filter((id) => id !== cameraId);
    aiIdsRef.current = next;
    setAiIds(next);
  }

  function toggleAi(cameraId: number) {
    if (aiIdsRef.current.includes(cameraId)) {
      turnOffAi(cameraId);
      return;
    }
    updateSettings(cameraId, { aiEnabled: true });
    const next = [...aiIdsRef.current, cameraId];
    aiIdsRef.current = next;
    setAiIds(next);
  }

  function setLayout(count: number) {
    setWallCount(count);
    setPage(0);
    setSelectedSlot(0);
  }

  function assign(slotIndex: number, cameraId: number) {
    const at = safePage * wallCount + slotIndex;
    let next = padTo(ids, at + 1);
    const prev = next[at];
    next = next.map((id, i) => (id === cameraId && i !== at ? null : id));
    next[at] = cameraId;
    if (typeof prev === "number" && prev !== cameraId && !next.includes(prev))
      turnOffAi(prev);
    setPlaced(next.slice(0, MAX_WALL));
    setSelectedSlot(slotIndex);
    onFocusCamera(cameraId);
  }

  function swapSlots(fromSlot: number, toSlot: number) {
    if (fromSlot === toSlot) return;
    const from = safePage * wallCount + fromSlot;
    const to = safePage * wallCount + toSlot;
    const next = padTo(ids, Math.max(from, to) + 1);
    const tmp = next[from];
    next[from] = next[to];
    next[to] = tmp;
    setPlaced(next.slice(0, MAX_WALL));
    setSelectedSlot(toSlot);
    const focused = next[to];
    if (typeof focused === "number") onFocusCamera(focused);
  }

  function closeSlot(slotIndex: number) {
    const at = safePage * wallCount + slotIndex;
    const next = padTo(ids, at + 1);
    const closed = next[at];
    next[at] = null;
    setPlaced(next);
    if (typeof closed === "number") turnOffAi(closed);
  }

  function setCameraVisible(cameraId: number, visible: boolean) {
    if (visible) {
      if (ids.includes(cameraId)) return;
      const next = padTo(ids, wallCount);
      const hole = next.findIndex((id) => id == null);
      if (hole >= 0) {
        next[hole] = cameraId;
        setPage(Math.floor(hole / wallCount));
        setSelectedSlot(hole % wallCount);
      } else if (next.length < MAX_WALL) {
        next.push(cameraId);
        const idx = next.length - 1;
        setPage(Math.floor(idx / wallCount));
        setSelectedSlot(idx % wallCount);
      } else {
        assign(selectedSlot, cameraId);
        return;
      }
      setPlaced(next.slice(0, MAX_WALL));
      onFocusCamera(cameraId);
    } else {
      setPlaced(ids.map((id) => (id === cameraId ? null : id)));
      turnOffAi(cameraId);
    }
  }

  function resolveGroupItems(groupId: string): Camera[] {
    if (groupId === "nasional") return explorer.nasional?.items ?? [];
    for (const province of allGroups) {
      if (province.id === groupId) return province.items;
      const city = province.cities.find((c) => c.id === groupId);
      if (city) return city.items;
    }
    return [];
  }

  function toggleGroup(groupId: string) {
    const items = resolveGroupItems(groupId);
    if (!items.length) return;
    const allOn = items.every((camera) => shownIds.has(camera.id));
    if (allOn) {
      const remove = new Set(items.map((camera) => camera.id));
      setPlaced(ids.map((id) => (id != null && remove.has(id) ? null : id)));
      for (const camera of items) turnOffAi(camera.id);
      return;
    }
    const next = padTo(ids, wallCount);
    for (const camera of items) {
      if (next.includes(camera.id)) continue;
      const hole = next.findIndex((id) => id == null);
      if (hole >= 0) next[hole] = camera.id;
      else if (next.length < MAX_WALL) next.push(camera.id);
      else break;
    }
    setPlaced(next.slice(0, MAX_WALL));
  }

  function fillGroup(groupId: string) {
    const group = resolveGroupItems(groupId);
    if (!group.length) return;
    const next = group.slice(0, MAX_WALL).map((camera) => camera.id);
    const keep = new Set(next);
    for (const id of aiIdsRef.current) {
      if (!keep.has(id)) turnOffAi(id);
    }
    setPlaced(next);
    setPage(0);
    setSelectedSlot(0);
  }

  function focusCamera(cameraId: number) {
    const idx = ids.indexOf(cameraId);
    if (idx >= 0) {
      setPage(Math.floor(idx / wallCount));
      setSelectedSlot(idx % wallCount);
      onFocusCamera(cameraId);
      return;
    }
    setCameraVisible(cameraId, true);
  }

  function stopAll() {
    for (const id of aiIdsRef.current) updateSettings(id, { aiEnabled: false });
    aiIdsRef.current = [];
    setAiIds([]);
    setPlaced([]);
  }

  async function toggleFullscreen() {
    if (fullscreen) {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
      } catch {
        /* already left native fullscreen */
      }
      nativeFs.current = false;
      setFullscreen(false);
      setMenuOpen(false);
      return;
    }
    setFullscreen(true);
    setMenuOpen(false);
    const node = rootRef.current;
    try {
      if (node?.requestFullscreen && !document.fullscreenElement) {
        await node.requestFullscreen();
        nativeFs.current = document.fullscreenElement === node;
      }
    } catch {
      nativeFs.current = false;
    }
  }

  useEffect(() => {
    const onChange = () => {
      const on = document.fullscreenElement === rootRef.current;
      if (on) {
        nativeFs.current = true;
        setFullscreen(true);
        return;
      }
      if (nativeFs.current) {
        nativeFs.current = false;
        setFullscreen(false);
        setMenuOpen(false);
      }
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (menuOpen) {
        setMenuOpen(false);
        event.preventDefault();
        return;
      }
      if (fullscreen && !nativeFs.current) {
        setFullscreen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen, menuOpen]);

  useEffect(() => {
    writeWallUi({ placed, wallCount, page });
  }, [placed, wallCount, page]);

  const cols = gridCols(wallCount);
  const rows = Math.max(1, Math.ceil(wallCount / cols));
  const selectedId = pageIds[selectedSlot];

  return (
    <div
      className={`ivms-root ${fullscreen ? "is-fs" : ""} ${fullscreen && menuOpen ? "is-menu" : ""}`}
      ref={rootRef}
      data-testid="video-wall"
    >
      {fullscreen && (
        <button
          type="button"
          className="ivms-fs-menu"
          data-testid="wall-fs-menu"
          aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <ChevronLeft size={16} /> : <Menu size={16} />}
        </button>
      )}
      {fullscreen && menuOpen && (
        <button
          type="button"
          className="ivms-fs-scrim"
          aria-label="Tutup menu"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <header className="ivms-titlebar">
        <button className="ivms-brand" onClick={onBack} type="button">
          <span className="ivms-mark" />
          D'VISION
        </button>
        <nav className="ivms-tabs" aria-label="Mode tampilan">
          <span className="is-active">Main View</span>
          <button type="button" onClick={onBack}>
            Dashboard
          </button>
        </nav>
        <Clock />
        <small className="ivms-copy" data-testid="wall-copyright">
          © D'wirabuana 2026
        </small>
        <button
          className="ivms-icon-btn"
          type="button"
          onClick={onBack}
          aria-label="Kembali ke dashboard"
        >
          <ArrowLeft size={15} />
        </button>
      </header>

      <div className="ivms-body">
        <aside className="ivms-side" aria-hidden={fullscreen && !menuOpen}>
          <label className="ivms-search">
            <Search size={13} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari kamera, kota, atau provinsi"
              aria-label="Cari kamera"
            />
          </label>

          <section className="ivms-tree-block">
            <h2>View</h2>
            <div className="ivms-view-list">
              {LAYOUTS.map((count) => (
                <button
                  key={count}
                  type="button"
                  className={wallCount === count ? "is-active" : ""}
                  onClick={() => setLayout(count)}
                >
                  <LayoutGlyph n={count} />
                  {count}-Screen
                </button>
              ))}
            </div>
          </section>

          <section className="ivms-tree-block ivms-cam-block">
            <h2>
              Camera
              <small>
                {shownIds.size}/{cameras.length}
              </small>
            </h2>
            <div className="ivms-tree" data-testid="ivms-tree">
              {explorer.banten && (() => {
                const group = explorer.banten;
                const open = searching || Boolean(openGroups[group.id]);
                const checkedCount = group.items.filter((camera) =>
                  shownIds.has(camera.id),
                ).length;
                const allOn =
                  checkedCount === group.items.length && group.items.length > 0;
                const someOn = checkedCount > 0 && !allOn;
                return (
                  <div key={group.id} className="ivms-group">
                    <div className="ivms-group-head">
                      <button
                        type="button"
                        className="ivms-twist"
                        aria-expanded={open}
                        aria-label={open ? "Tutup grup" : "Buka grup"}
                        onClick={() =>
                          setOpenGroups((prev) => ({
                            ...prev,
                            [group.id]: !open,
                          }))
                        }
                      >
                        <ChevronDown
                          size={13}
                          className={open ? "" : "is-closed"}
                        />
                      </button>
                      <input
                        type="checkbox"
                        className="ivms-check"
                        checked={allOn}
                        ref={(el) => {
                          if (el) el.indeterminate = someOn;
                        }}
                        onChange={() => toggleGroup(group.id)}
                        aria-label={`Tampilkan semua Provinsi ${group.label}`}
                      />
                      <button
                        type="button"
                        className="ivms-group-label"
                        onClick={() =>
                          setOpenGroups((prev) => ({
                            ...prev,
                            [group.id]: !open,
                          }))
                        }
                        onDoubleClick={() => fillGroup(group.id)}
                      >
                        <Folder size={13} />
                        <span>Provinsi {group.label}</span>
                        <em>
                          {checkedCount}/{group.items.length}
                        </em>
                      </button>
                    </div>
                    {open &&
                      group.cities.map((city) => {
                        const cityOpen =
                          searching ||
                          group.cities.length === 1 ||
                          Boolean(openGroups[city.id]);
                        const cityChecked = city.items.filter((camera) =>
                          shownIds.has(camera.id),
                        ).length;
                        const cityAll =
                          cityChecked === city.items.length &&
                          city.items.length > 0;
                        const citySome = cityChecked > 0 && !cityAll;
                        return (
                          <div key={city.id} className="ivms-city">
                            <div className="ivms-group-head ivms-city-head">
                              <button
                                type="button"
                                className="ivms-twist"
                                aria-expanded={cityOpen}
                                onClick={() =>
                                  setOpenGroups((prev) => ({
                                    ...prev,
                                    [city.id]: !cityOpen,
                                  }))
                                }
                              >
                                <ChevronDown
                                  size={12}
                                  className={cityOpen ? "" : "is-closed"}
                                />
                              </button>
                              <input
                                type="checkbox"
                                className="ivms-check"
                                checked={cityAll}
                                ref={(el) => {
                                  if (el) el.indeterminate = citySome;
                                }}
                                onChange={() => toggleGroup(city.id)}
                                aria-label={`Tampilkan semua ${city.label}`}
                              />
                              <button
                                type="button"
                                className="ivms-group-label"
                                onClick={() =>
                                  setOpenGroups((prev) => ({
                                    ...prev,
                                    [city.id]: !cityOpen,
                                  }))
                                }
                                onDoubleClick={() => fillGroup(city.id)}
                              >
                                <span>{city.label}</span>
                                <em>
                                  {cityChecked}/{city.items.length}
                                </em>
                              </button>
                            </div>
                            {cityOpen &&
                              city.items.map((camera) => {
                                const onWall = shownIds.has(camera.id);
                                const live = liveIds.has(camera.id);
                                const aiOn = aiIds.includes(camera.id);
                                return (
                                  <div
                                    key={camera.id}
                                    className={`ivms-cam ${onWall ? "is-on" : ""} ${live ? "is-live" : ""} ${aiOn ? "is-ai" : ""} ${camera.id === activeId ? "is-playing" : ""}`}
                                    draggable
                                    onDragStart={(event) => {
                                      event.dataTransfer.setData(
                                        CAM_MIME,
                                        String(camera.id),
                                      );
                                      event.dataTransfer.effectAllowed = "copy";
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      className="ivms-check"
                                      data-testid={`cam-check-${camera.id}`}
                                      checked={onWall}
                                      onChange={(event) =>
                                        setCameraVisible(
                                          camera.id,
                                          event.target.checked,
                                        )
                                      }
                                      aria-label={`Tampilkan ${camera.name}`}
                                    />
                                    <button
                                      type="button"
                                      className="ivms-cam-name"
                                      onClick={() => focusCamera(camera.id)}
                                    >
                                      <Video size={12} />
                                      <span>{camera.name}</span>
                                    </button>
                                    <i
                                      className={
                                        aiOn
                                          ? "ai"
                                          : live
                                            ? "live"
                                            : onWall
                                              ? "queued"
                                              : ""
                                      }
                                    />
                                  </div>
                                );
                              })}
                          </div>
                        );
                      })}
                  </div>
                );
              })()}

              {explorer.nasional && (() => {
                const nat = explorer.nasional;
                const natOpen = searching || Boolean(openGroups[nat.id]);
                const natChecked = nat.items.filter((camera) =>
                  shownIds.has(camera.id),
                ).length;
                const natAll =
                  natChecked === nat.items.length && nat.items.length > 0;
                const natSome = natChecked > 0 && !natAll;
                return (
                  <div key={nat.id} className="ivms-group">
                    <div className="ivms-group-head">
                      <button
                        type="button"
                        className="ivms-twist"
                        aria-expanded={natOpen}
                        aria-label={natOpen ? "Tutup grup" : "Buka grup"}
                        onClick={() =>
                          setOpenGroups((prev) => ({
                            ...prev,
                            [nat.id]: !natOpen,
                          }))
                        }
                      >
                        <ChevronDown
                          size={13}
                          className={natOpen ? "" : "is-closed"}
                        />
                      </button>
                      <input
                        type="checkbox"
                        className="ivms-check"
                        checked={natAll}
                        ref={(el) => {
                          if (el) el.indeterminate = natSome;
                        }}
                        onChange={() => toggleGroup(nat.id)}
                        aria-label={`Tampilkan semua ${nat.label}`}
                      />
                      <button
                        type="button"
                        className="ivms-group-label"
                        onClick={() =>
                          setOpenGroups((prev) => ({
                            ...prev,
                            [nat.id]: !natOpen,
                          }))
                        }
                        onDoubleClick={() => fillGroup(nat.id)}
                      >
                        <Folder size={13} />
                        <span>{nat.label}</span>
                        <em>
                          {natChecked}/{nat.items.length}
                        </em>
                      </button>
                    </div>
                    {natOpen &&
                      nat.provinces.map((group) => {
                        const open =
                          searching || Boolean(openGroups[group.id]);
                        const checkedCount = group.items.filter((camera) =>
                          shownIds.has(camera.id),
                        ).length;
                        const allOn =
                          checkedCount === group.items.length &&
                          group.items.length > 0;
                        const someOn = checkedCount > 0 && !allOn;
                        return (
                          <div key={group.id} className="ivms-sub-group">
                            <div className="ivms-group-head ivms-sub-head">
                              <button
                                type="button"
                                className="ivms-twist"
                                aria-expanded={open}
                                aria-label={open ? "Tutup grup" : "Buka grup"}
                                onClick={() =>
                                  setOpenGroups((prev) => ({
                                    ...prev,
                                    [group.id]: !open,
                                  }))
                                }
                              >
                                <ChevronDown
                                  size={12}
                                  className={open ? "" : "is-closed"}
                                />
                              </button>
                              <input
                                type="checkbox"
                                className="ivms-check"
                                checked={allOn}
                                ref={(el) => {
                                  if (el) el.indeterminate = someOn;
                                }}
                                onChange={() => toggleGroup(group.id)}
                                aria-label={`Tampilkan semua ${group.label}`}
                              />
                              <button
                                type="button"
                                className="ivms-group-label"
                                onClick={() =>
                                  setOpenGroups((prev) => ({
                                    ...prev,
                                    [group.id]: !open,
                                  }))
                                }
                                onDoubleClick={() => fillGroup(group.id)}
                              >
                                <Folder size={12} />
                                <span>{group.label}</span>
                                <em>
                                  {checkedCount}/{group.items.length}
                                </em>
                              </button>
                            </div>
                            {open &&
                              group.cities.map((city) => {
                                const cityOpen =
                                  searching ||
                                  group.cities.length === 1 ||
                                  Boolean(openGroups[city.id]);
                                const cityChecked = city.items.filter(
                                  (camera) => shownIds.has(camera.id),
                                ).length;
                                const cityAll =
                                  cityChecked === city.items.length &&
                                  city.items.length > 0;
                                const citySome =
                                  cityChecked > 0 && !cityAll;
                                return (
                                  <div
                                    key={city.id}
                                    className="ivms-city ivms-sub-city"
                                  >
                                    <div className="ivms-group-head ivms-city-head">
                                      <button
                                        type="button"
                                        className="ivms-twist"
                                        aria-expanded={cityOpen}
                                        onClick={() =>
                                          setOpenGroups((prev) => ({
                                            ...prev,
                                            [city.id]: !cityOpen,
                                          }))
                                        }
                                      >
                                        <ChevronDown
                                          size={12}
                                          className={cityOpen ? "" : "is-closed"}
                                        />
                                      </button>
                                      <input
                                        type="checkbox"
                                        className="ivms-check"
                                        checked={cityAll}
                                        ref={(el) => {
                                          if (el) el.indeterminate = citySome;
                                        }}
                                        onChange={() => toggleGroup(city.id)}
                                        aria-label={`Tampilkan semua ${city.label}`}
                                      />
                                      <button
                                        type="button"
                                        className="ivms-group-label"
                                        onClick={() =>
                                          setOpenGroups((prev) => ({
                                            ...prev,
                                            [city.id]: !cityOpen,
                                          }))
                                        }
                                        onDoubleClick={() => fillGroup(city.id)}
                                      >
                                        <span>{city.label}</span>
                                        <em>
                                          {cityChecked}/{city.items.length}
                                        </em>
                                      </button>
                                    </div>
                                    {cityOpen &&
                                      city.items.map((camera) => {
                                        const onWall = shownIds.has(camera.id);
                                        const live = liveIds.has(camera.id);
                                        const aiOn = aiIds.includes(camera.id);
                                        return (
                                          <div
                                            key={camera.id}
                                            className={`ivms-cam ${onWall ? "is-on" : ""} ${live ? "is-live" : ""} ${aiOn ? "is-ai" : ""} ${camera.id === activeId ? "is-playing" : ""}`}
                                            draggable
                                            onDragStart={(event) => {
                                              event.dataTransfer.setData(
                                                CAM_MIME,
                                                String(camera.id),
                                              );
                                              event.dataTransfer.effectAllowed =
                                                "copy";
                                            }}
                                          >
                                            <input
                                              type="checkbox"
                                              className="ivms-check"
                                              data-testid={`cam-check-${camera.id}`}
                                              checked={onWall}
                                              onChange={(event) =>
                                                setCameraVisible(
                                                  camera.id,
                                                  event.target.checked,
                                                )
                                              }
                                              aria-label={`Tampilkan ${camera.name}`}
                                            />
                                            <button
                                              type="button"
                                              className="ivms-cam-name"
                                              onClick={() =>
                                                focusCamera(camera.id)
                                              }
                                            >
                                              <Video size={12} />
                                              <span>{camera.name}</span>
                                            </button>
                                            <i
                                              className={
                                                aiOn
                                                  ? "ai"
                                                  : live
                                                    ? "live"
                                                    : onWall
                                                      ? "queued"
                                                      : ""
                                              }
                                            />
                                          </div>
                                        );
                                      })}
                                  </div>
                                );
                              })}
                          </div>
                        );
                      })}
                  </div>
                );
              })()}
              {!explorer.banten && !explorer.nasional && (
                <p className="ivms-empty-tree">Kamera tidak ditemukan.</p>
              )}
            </div>
          </section>
          {fullscreen && (
            <button
              type="button"
              className="ivms-side-exit"
              data-testid="wall-fs-exit"
              onClick={() => void toggleFullscreen()}
            >
              <Minimize2 size={15} />
              Keluar fullscreen
            </button>
          )}
        </aside>

        <div className="ivms-stage">
          <section
            className="ivms-grid"
            style={{
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
            }}
          >
            {pageIds.map((id, index) => {
              const camera = id != null ? (byId.get(id) ?? null) : null;
              return (
                <WallCell
                  key={id != null ? `cam-${id}` : `empty-${safePage}-${index}`}
                  camera={camera}
                  index={index}
                  focused={index === selectedSlot}
                  ai={Boolean(camera && aiIds.includes(camera.id))}
                  dragging={dragSlot === index}
                  aiStage={aiStage}
                  onSelect={() => {
                    setSelectedSlot(index);
                    if (camera) onFocusCamera(camera.id);
                  }}
                  onOpen={() => camera && onOpenCamera(camera.id)}
                  onAssign={(cameraId) => assign(index, cameraId)}
                  onMove={(from) => swapSlots(from, index)}
                  onDragBegin={() => setDragSlot(index)}
                  onDragEnd={() => setDragSlot(null)}
                  onClose={() => closeSlot(index)}
                  onToggleAi={() => camera && toggleAi(camera.id)}
                />
              );
            })}
          </section>

          <footer className="ivms-toolbar">
            <button type="button" onClick={stopAll} title="Hentikan semua">
              <StopCircle size={15} />
              Stop
            </button>
            <span className="ivms-sep" />
            {LAYOUTS.map((count) => (
              <button
                key={count}
                type="button"
                className={`ivms-layout-btn ${wallCount === count ? "is-active" : ""}`}
                title={`${count} layar`}
                onClick={() => setLayout(count)}
              >
                <LayoutGlyph n={count} />
              </button>
            ))}
            <span className="ivms-sep" />
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              <ChevronLeft size={15} />
            </button>
            <span className="ivms-page">
              {safePage + 1}/{pageCount}
            </span>
            <button
              type="button"
              disabled={safePage >= pageCount - 1}
              onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            >
              <ChevronRight size={15} />
            </button>
            <span className="ivms-sep" />
            <span
              className={`ivms-ai-count ${aiIds.length ? "is-on" : ""}`}
              data-testid="wall-ai-count"
            >
              AI {aiIds.length}
            </span>
            <span className="ivms-hint">
              Centang kamera · Geser kotak untuk tukar posisi · Tutup / AI di
              setiap layar
            </span>
            <span className="ivms-spacer" />
            <button
              type="button"
              disabled={selectedId == null}
              onClick={() => selectedId != null && onOpenCamera(selectedId)}
            >
              <Square size={14} />
              Buka
            </button>
            <button
              type="button"
              data-testid="wall-fullscreen"
              onClick={() => void toggleFullscreen()}
            >
              {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              {fullscreen ? "Keluar" : "Fullscreen"}
            </button>
          </footer>
        </div>
      </div>
    </div>
  );
}
