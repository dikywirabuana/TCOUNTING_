"use client";
/* eslint-disable react-hooks/refs, react-hooks/set-state-in-effect, react-hooks/immutability, react-hooks/exhaustive-deps */

import {
  Activity,
  ArrowLeft,
  Bus,
  Bike,
  Car,
  ChevronDown,
  CircleUserRound,
  Folder,
  Gauge,
  Grid2X2,
  Maximize,
  Minimize,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Truck,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { detectFrame, getDetector, retryDetector } from "@/lib/vision/detector";
import { summarizeTraffic } from "@/lib/vision/analytics";
import { containRect, detectionsToDisplay } from "@/lib/vision/coordinates";
import { FpsMeter, type InferenceTelemetry } from "@/lib/vision/frame-sampler";
import { VisionPipeline } from "@/lib/vision/pipeline";
import { TrafficSim } from "@/lib/vision/simulate";
import { useVision } from "@/lib/vision/store";
import { readWallUi, writeWallUi, type AppView } from "@/lib/vision/wall-ui";
import { cameraMatchesQuery, groupCamerasForExplorer } from "@/lib/vision/regions";
import { VideoWall } from "@/components/video-wall";
import { AccessGate, AccountPanel, TrialChip, useAppAccess } from "@/components/access-gate";
import { Link } from "@/lib/router";
import {
  connectVideoPlayer,
  type StreamHealth,
} from "@/lib/vision/stream-player";
import {
  CLASS_IDS,
  CLASS_META,
  defaultSettings,
  emptyCounts,
  type Camera,
  type CamSettings,
  type ClassId,
  type Counts,
  type CrossingEvent,
  type Detection,
} from "@/lib/vision/types";

const ICONS = {
  motor: Gauge,
  mobil_pribadi: Car,
  bus: Bus,
  truk: Truck,
  sepeda: Bike,
  orang: CircleUserRound,
};
const COLORS: Record<ClassId, string> = {
  motor: "#f59e0b",
  mobil_pribadi: "#22c55e",
  bus: "#38bdf8",
  truk: "#fb7185",
  sepeda: "#facc15",
  orang: "#a78bfa",
};
type StageStatus = "boot" | "live" | "error" | "idle";
type ConnectionInfo = EventTarget & {
  downlink?: number;
  rtt?: number;
  effectiveType?: string;
};

function CountCards({ counts }: { counts: ReturnType<typeof emptyCounts> }) {
  return (
    <div className="count-grid">
      {CLASS_IDS.map((id) => {
        const Icon = ICONS[id];
        return (
          <div className="count-card" key={id}>
            <span className="count-icon" style={{ color: COLORS[id] }}>
              <Icon size={18} />
            </span>
            <span>
              <small>{CLASS_META[id].label}</small>
              <strong>{counts[id]}</strong>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function DashboardHome({
  cameras,
  activeId,
  countsMap,
  totals,
  events,
  onOpen,
  onWall,
  onAdd,
  onDelete,
  onResetAll,
}: {
  cameras: Camera[];
  activeId: number;
  countsMap: Record<string, Counts>;
  totals: Counts;
  events: CrossingEvent[];
  onOpen: (id: number) => void;
  onWall: () => void;
  onAdd: () => void;
  onDelete: (id: number) => void;
  onResetAll: () => void;
}) {
  const [query, setQuery] = useState("");
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    banten: true,
    nasional: false,
  });
  const filtered = cameras.filter((camera) => cameraMatchesQuery(camera, query));
  const explorer = groupCamerasForExplorer(filtered);
  const searching = query.trim().length > 0;
  const cameraTotal = (camera: Camera) =>
    Object.values(countsMap[String(camera.id)] ?? {}).reduce(
      (sum, n) => sum + (n ?? 0),
      0,
    );
  const totalObjects = Object.values(totals).reduce((sum, n) => sum + n, 0);
  const mix = CLASS_IDS.map((id) => ({
    id,
    value: totals[id],
    pct: totalObjects ? Math.round((totals[id] / totalObjects) * 100) : 0,
  }));
  const donut = mix.reduce(
    (acc, item) => {
      if (!item.value) return acc;
      const start = acc.pos;
      const end = acc.pos + (item.value / Math.max(totalObjects, 1)) * 100;
      acc.stops.push(`${COLORS[item.id]} ${start}% ${end}%`);
      acc.pos = end;
      return acc;
    },
    { pos: 0, stops: [] as string[] },
  );
  const startOfDay = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }, []);
  const daily = events.filter((event) => event.at >= startOfDay);
  const flow = summarizeTraffic(daily);
  const hourly = Array.from({ length: 24 }, (_, hour) =>
    daily.filter((event) => new Date(event.at).getHours() === hour).length,
  );
  const maxHour = Math.max(1, ...hourly);
  const nowHour = new Date().getHours();
  const topCameras = [...cameras]
    .map((camera) => ({ camera, count: cameraTotal(camera) }))
    .sort((a, b) => b.count - a.count || a.camera.name.localeCompare(b.camera.name))
    .slice(0, 6);
  const recent = events.slice(0, 12);

  return (
    <div className="page dash-page">
      <header className="dash-head">
        <div>
          <span className="eyebrow">MONITOR NASIONAL</span>
          <h1>Dashboard</h1>
        </div>
        <div className="dash-actions">
          <button
            className="dash-action is-danger"
            type="button"
            disabled={totalObjects === 0 && events.length === 0}
            onClick={onResetAll}
            data-testid="reset-all-stats"
          >
            <RotateCcw size={14} />
            Reset statistik
          </button>
          <button className="dash-action" type="button" onClick={onWall}>
            <Grid2X2 size={14} />
            Video Wall
          </button>
          <button className="dash-action is-accent" type="button" onClick={onAdd}>
            <Plus size={14} />
            Tambah CCTV
          </button>
        </div>
      </header>

      <div className="dash-split">
        <aside className="dash-explorer" data-testid="dash-explorer">
          <label className="dash-search">
            <Search size={13} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari kamera, kota, atau provinsi"
              aria-label="Cari kamera"
            />
          </label>
          <div className="dash-tree-label">
            Banten &amp; CCTV Nasional
            <small>
              {filtered.length}/{cameras.length}
            </small>
          </div>
          <div className="dash-tree" data-testid="dash-tree">
            {explorer.banten && (() => {
              const group = explorer.banten;
              const open = searching || Boolean(openGroups[group.id]);
              return (
                <div key={group.id} className="dash-group">
                  <button
                    type="button"
                    className="dash-group-head"
                    aria-expanded={open}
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
                    <Folder size={13} />
                    <span>Provinsi {group.label}</span>
                    <em>{group.items.length}</em>
                  </button>
                  {open &&
                    group.cities.map((city) => {
                      const cityOpen =
                        searching ||
                        group.cities.length === 1 ||
                        Boolean(openGroups[city.id]);
                      return (
                        <div key={city.id} className="dash-city">
                          <button
                            type="button"
                            className="dash-city-head"
                            aria-expanded={cityOpen}
                            onClick={() =>
                              setOpenGroups((prev) => ({
                                ...prev,
                                [city.id]: !cityOpen,
                              }))
                            }
                          >
                            <ChevronDown
                              size={11}
                              className={cityOpen ? "" : "is-closed"}
                            />
                            <span>{city.label}</span>
                            <em>{city.items.length}</em>
                          </button>
                          {cityOpen &&
                            city.items.map((camera) => {
                              const count = cameraTotal(camera);
                              const live = camera.id === activeId;
                              return (
                                <div
                                  key={camera.id}
                                  className={`dash-cam ${live ? "is-live" : ""}`}
                                >
                                  <button
                                    type="button"
                                    className="dash-cam-name"
                                    onClick={() => onOpen(camera.id)}
                                  >
                                    <i
                                      className={
                                        live ? "live" : count ? "queued" : ""
                                      }
                                    />
                                    <span>{camera.name}</span>
                                    <small>{count}</small>
                                  </button>
                                  {!camera.builtin && (
                                    <button
                                      type="button"
                                      className="dash-cam-del"
                                      aria-label={`Hapus ${camera.name}`}
                                      onClick={() => onDelete(camera.id)}
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  )}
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
              return (
                <div key={nat.id} className="dash-group">
                  <button
                    type="button"
                    className="dash-group-head"
                    aria-expanded={natOpen}
                    onClick={() =>
                      setOpenGroups((prev) => ({
                        ...prev,
                        [nat.id]: !natOpen,
                      }))
                    }
                  >
                    <ChevronDown
                      size={12}
                      className={natOpen ? "" : "is-closed"}
                    />
                    <Folder size={13} />
                    <span>{nat.label}</span>
                    <em>{nat.items.length}</em>
                  </button>
                  {natOpen &&
                    nat.provinces.map((group) => {
                      const provOpen =
                        searching || Boolean(openGroups[group.id]);
                      return (
                        <div key={group.id} className="dash-sub-group">
                          <button
                            type="button"
                            className="dash-sub-head"
                            aria-expanded={provOpen}
                            onClick={() =>
                              setOpenGroups((prev) => ({
                                ...prev,
                                [group.id]: !provOpen,
                              }))
                            }
                          >
                            <ChevronDown
                              size={11}
                              className={provOpen ? "" : "is-closed"}
                            />
                            <Folder size={12} />
                            <span>{group.label}</span>
                            <em>{group.items.length}</em>
                          </button>
                          {provOpen &&
                            group.cities.map((city) => {
                              const cityOpen =
                                searching ||
                                group.cities.length === 1 ||
                                Boolean(openGroups[city.id]);
                              return (
                                <div
                                  key={city.id}
                                  className="dash-city dash-sub-city"
                                >
                                  <button
                                    type="button"
                                    className="dash-city-head"
                                    aria-expanded={cityOpen}
                                    onClick={() =>
                                      setOpenGroups((prev) => ({
                                        ...prev,
                                        [city.id]: !cityOpen,
                                      }))
                                    }
                                  >
                                    <ChevronDown
                                      size={11}
                                      className={cityOpen ? "" : "is-closed"}
                                    />
                                    <span>{city.label}</span>
                                    <em>{city.items.length}</em>
                                  </button>
                                  {cityOpen &&
                                    city.items.map((camera) => {
                                      const count = cameraTotal(camera);
                                      const live = camera.id === activeId;
                                      return (
                                        <div
                                          key={camera.id}
                                          className={`dash-cam ${live ? "is-live" : ""}`}
                                        >
                                          <button
                                            type="button"
                                            className="dash-cam-name"
                                            onClick={() => onOpen(camera.id)}
                                          >
                                            <i
                                              className={
                                                live
                                                  ? "live"
                                                  : count
                                                    ? "queued"
                                                    : ""
                                              }
                                            />
                                            <span>{camera.name}</span>
                                            <small>{count}</small>
                                          </button>
                                          {!camera.builtin && (
                                            <button
                                              type="button"
                                              className="dash-cam-del"
                                              aria-label={`Hapus ${camera.name}`}
                                              onClick={() => onDelete(camera.id)}
                                            >
                                              <Trash2 size={12} />
                                            </button>
                                          )}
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
              <p className="dash-empty">Kamera tidak ditemukan.</p>
            )}
          </div>
        </aside>

        <section className="dash-stats" data-testid="dash-stats">
          <div className="dash-kpis">
            <article>
              <small>Kamera</small>
              <strong>{cameras.length}</strong>
              <span>{(explorer.banten ? 1 : 0) + (explorer.nasional?.provinces.length ?? 0)} provinsi</span>
            </article>
            <article>
              <small>Objek</small>
              <strong>{totalObjects.toLocaleString("id-ID")}</strong>
              <span>Kumulatif</span>
            </article>
            <article>
              <small>Masuk</small>
              <strong>{flow.incomingTotal.toLocaleString("id-ID")}</strong>
              <span>Hari ini</span>
            </article>
            <article>
              <small>Keluar</small>
              <strong>{flow.outgoingTotal.toLocaleString("id-ID")}</strong>
              <span>Hari ini</span>
            </article>
            <article>
              <small>Kecepatan</small>
              <strong>
                {flow.averageSpeedKmh ? Math.round(flow.averageSpeedKmh) : "—"}
              </strong>
              <span>{flow.averageSpeedKmh ? "km/j rata-rata" : "Belum ada data"}</span>
            </article>
          </div>

          <div className="dash-board">
            <div className="dash-panel dash-mix">
              <div className="dash-panel-head">
                <div>
                  <h2>Komposisi lalu lintas</h2>
                  <p>Proporsi kelas di seluruh kamera</p>
                </div>
                <div
                  className="dash-donut"
                  style={{
                    background: donut.stops.length
                      ? `conic-gradient(${donut.stops.join(", ")})`
                      : "conic-gradient(#1a333c 0 100%)",
                  }}
                  aria-hidden
                >
                  <span>
                    {totalObjects.toLocaleString("id-ID")}
                    <small>total</small>
                  </span>
                </div>
              </div>
              <div className="dash-mix-bar" aria-hidden>
                {mix.map((item) =>
                  item.value ? (
                    <i
                      key={item.id}
                      style={{
                        width: `${Math.max(item.pct, 1.5)}%`,
                        background: COLORS[item.id],
                      }}
                    />
                  ) : null,
                )}
              </div>
              {mix.map((item) => {
                const Icon = ICONS[item.id];
                return (
                  <div className="dash-mix-row" key={item.id}>
                    <span style={{ color: COLORS[item.id] }}>
                      <Icon size={13} />
                    </span>
                    <strong>{CLASS_META[item.id].short}</strong>
                    <div className="dash-mix-track">
                      <i
                        style={{
                          width: `${item.pct}%`,
                          background: COLORS[item.id],
                        }}
                      />
                    </div>
                    <b>{item.value.toLocaleString("id-ID")}</b>
                    <em>{item.pct}%</em>
                  </div>
                );
              })}
            </div>

            <div className="dash-panel dash-pulse">
              <div className="dash-panel-head">
                <div>
                  <h2>Aktivitas 24 jam</h2>
                  <p>Deteksi per jam, hari ini</p>
                </div>
                <span className="dash-chip">{daily.length} event</span>
              </div>
              <div className="dash-hours" aria-hidden>
                {hourly.map((value, hour) => (
                  <span
                    key={hour}
                    className={hour === nowHour ? "is-now" : ""}
                    title={`${String(hour).padStart(2, "0")}:00 · ${value}`}
                    style={{
                      height: `${Math.max(6, Math.round((value / maxHour) * 64))}px`,
                    }}
                  />
                ))}
              </div>
              <div className="dash-hours-axis">
                <span>00</span>
                <span>06</span>
                <span>12</span>
                <span>18</span>
                <span>23</span>
              </div>
              <div className="dash-top-label">Kamera teratas</div>
              <ul className="dash-top">
                {topCameras.map(({ camera, count }, index) => (
                  <li key={camera.id}>
                    <button type="button" onClick={() => onOpen(camera.id)}>
                      <em>{index + 1}</em>
                      <span>{camera.name}</span>
                      <b>{count.toLocaleString("id-ID")}</b>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="dash-panel dash-feed">
            <div className="dash-feed-head">
              <h2>Deteksi terbaru</h2>
              <Activity size={15} />
            </div>
            {recent.length ? (
              <ul>
                {recent.map((event) => (
                  <li key={event.id}>
                    <span
                      className="event-dot"
                      style={{ background: COLORS[event.label] }}
                    />
                    <strong>{CLASS_META[event.label].short}</strong>
                    <span>
                      {event.vehicleId
                        ? `ID-${String(event.vehicleId).padStart(3, "0")}`
                        : event.cameraName}
                      {event.speedKmh !== undefined && event.label !== "orang"
                        ? ` · ${Math.round(event.speedKmh)} km/j`
                        : ""}
                    </span>
                    <time>
                      {new Date(event.at).toLocaleTimeString("id-ID")}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="dash-empty">
                Belum ada deteksi. Buka kamera dari explorer untuk mulai
                menghitung.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function LiveDensityGraph({
  history,
  trackCount,
  enabled,
  level,
}: {
  history: number[];
  trackCount: number;
  enabled: ClassId[];
  level: "lancar" | "ramai" | "padat";
}) {
  const samples = history.length ? history : [0];
  const max = Math.max(1, ...samples);
  const points = samples
    .map((value, index) => {
      const x = samples.length === 1 ? 110 : (index / (samples.length - 1)) * 220;
      const y = 52 - (value / max) * 44;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const displayLevel = level === "lancar" ? "RAMAI LANCAR" : level.toUpperCase();
  return (
    <div className="live-density" data-testid="live-density-graph">
      <div className="live-density-head">
        <div>
          <small>KEPADATAN LALU LINTAS · LIVE</small>
          <strong>{displayLevel}</strong>
        </div>
        <span>{trackCount} objek aktif</span>
      </div>
        <svg viewBox="0 0 220 56" role="img" aria-label={`Grafik kepadatan lalu lintas ${displayLevel}`}>
        <path d="M0 52H220M0 30H220M0 8H220" className="density-grid" />
        <polyline points={points} className={`density-line ${level}`} />
        {samples.length > 0 && (
          <circle
            cx={samples.length === 1 ? 110 : 220}
            cy={52 - (samples.at(-1)! / max) * 44}
            r="2.8"
            className={`density-dot ${level}`}
          />
        )}
      </svg>
      <div className="live-density-foot">
        {enabled.slice(0, 4).map((id) => (
          <span key={id}><i style={{ background: COLORS[id] }} />{CLASS_META[id].short}</span>
        ))}
        <em>2 detik terakhir</em>
      </div>
    </div>
  );
}

function TrafficAnalytics({
  events,
  totals,
}: {
  events: CrossingEvent[];
  totals: ReturnType<typeof emptyCounts>;
}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daily = events.filter((event) => event.at >= today.getTime());
  const summary = summarizeTraffic(daily);
  const confidenceSamples = daily.filter((e) => typeof e.confidence === "number");
  const avgConfidence = confidenceSamples.length ? confidenceSamples.reduce((s,e)=>s+(e.confidence??0),0)/confidenceSamples.length : 0;
  const classified = CLASS_IDS.map((id) => ({
    name: CLASS_META[id].label,
    normal: daily.filter(
      (e) => e.label === id && (e.direction ?? "normal") === "normal",
    ).length,
    opposite: daily.filter((e) => e.label === id && e.direction === "opposite")
      .length,
  }));
  const hourly = Array.from({ length: 24 }, (_, hour) => {
    const row: Record<string, string | number> = {
      hour: `${String(hour).padStart(2, "0")}-${String((hour + 1) % 24).padStart(2, "0")}`,
    };
    CLASS_IDS.forEach((id) => {
      row[id] = daily.filter(
        (e) => e.label === id && new Date(e.at).getHours() === hour,
      ).length;
    });
    return row;
  });
  const total = Object.values(totals).reduce((sum, value) => sum + value, 0);
  const latest = events[0]?.at
    ? new Date(events[0].at).toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "Belum ada data";
  const donut = CLASS_IDS.map((id) => ({
    name: CLASS_META[id].label,
    value: totals[id],
    color: COLORS[id],
  })).filter((x) => x.value > 0);
  const tooltipStyle = {
    background: "#0a1b21",
    border: "1px solid #1c3b45",
    borderRadius: 10,
    fontSize: 12,
  };
  return (
    <section className="traffic-analytics">
      <div className="analytics-head">
        <div>
          <span className="eyebrow">DATA OTOMATIS</span>
          <h2>Statistik lalu lintas</h2>
          <p>
            Setiap objek bergerak dihitung satu kali berdasarkan ID tracking.
          </p>
        </div>
        <div className="updated">
          <small>PEMBARUAN TERAKHIR</small>
          <strong>{latest}</strong>
        </div>
      </div>
      <div className="analytics-summary" aria-label="Ringkasan analitik lalu lintas">
        <div><small>ARAH MASUK</small><strong>{summary.incomingTotal}</strong></div>
        <div><small>ARAH KELUAR</small><strong>{summary.outgoingTotal}</strong></div>
        <div><small>PEJALAN KAKI</small><strong>{summary.pedestrians}</strong></div>
        <div><small>KECEPATAN RATA-RATA</small><strong>{summary.averageSpeedKmh ? `${Math.round(summary.averageSpeedKmh)} km/j` : "—"}</strong></div>
        <div><small>ESTIMASI ERROR</small><strong>{avgConfidence ? `${Math.round((1-avgConfidence)*100)}%` : "—"}</strong></div>
      </div>
      <button className="print-report" onClick={() => window.print()}>CETAK GRAFIK & RINCIAN</button>
      <div className="analytics-top">
        <div className="chart-panel">
          <div className="chart-title">
            <div>
              <strong>Klasifikasi arus hari ini</strong>
              <small>Normal dan berlawanan arah</small>
            </div>
            <div className="legend">
              <span className="normal" />
              Masuk <span className="opposite" />
              Keluar
            </div>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart
              data={classified}
              margin={{ top: 14, right: 8, left: -22, bottom: 12 }}
            >
              <CartesianGrid stroke="#17313a" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: "#78949d", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: "#607d87", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar
                dataKey="normal"
                name="Masuk"
                fill="#17cdb3"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="opposite"
                name="Keluar"
                fill="#38a7ff"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="total-panel">
          <div>
            <strong>Jumlah total</strong>
            <small>Semua kamera</small>
          </div>
          <div className="donut-wrap">
            <ResponsiveContainer width="100%" height={210}>
              <PieChart>
                <Pie
                  data={
                    donut.length
                      ? donut
                      : [{ name: "Kosong", value: 1, color: "#172b31" }]
                  }
                  dataKey="value"
                  nameKey="name"
                  innerRadius={66}
                  outerRadius={88}
                  paddingAngle={2}
                  stroke="none"
                >
                  {(donut.length ? donut : [{ color: "#172b31" }]).map(
                    (entry, index) => (
                      <Cell key={index} fill={entry.color} />
                    ),
                  )}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
            <strong>{total}</strong>
          </div>
          <div className="total-caption">kendaraan/orang terhitung</div>
        </div>
      </div>
      <div className="flow-kpis">
        <div className="flow-group">
          <h3>Masuk</h3>
          {classified.map((item, i) => (
            <div
              className="round-kpi"
              key={`n-${item.name}`}
              style={{ "--ring": COLORS[CLASS_IDS[i]] } as React.CSSProperties}
            >
              <strong>{item.normal}</strong>
              <small>{item.name}</small>
            </div>
          ))}
        </div>
        <div className="flow-group opposite">
          <h3>Keluar</h3>
          {classified.map((item, i) => (
            <div
              className="round-kpi"
              key={`o-${item.name}`}
              style={{ "--ring": COLORS[CLASS_IDS[i]] } as React.CSSProperties}
            >
              <strong>{item.opposite}</strong>
              <small>{item.name}</small>
            </div>
          ))}
        </div>
      </div>
      <div className="chart-panel hourly">
        <div className="chart-title">
          <div>
            <strong>Volume lalu lintas per jam</strong>
            <small>{daily.length} objek tercatat hari ini</small>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={330}>
          <BarChart
            data={hourly}
            margin={{ top: 16, right: 8, left: -16, bottom: 8 }}
          >
            <CartesianGrid stroke="#17313a" vertical={false} />
            <XAxis
              dataKey="hour"
              interval={1}
              tick={{ fill: "#68848e", fontSize: 9 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: "#607d87", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip contentStyle={tooltipStyle} />
            {CLASS_IDS.map((id) => (
              <Bar
                key={id}
                dataKey={id}
                name={CLASS_META[id].label}
                stackId="volume"
                fill={COLORS[id]}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function paintBoxes(
  ctx: CanvasRenderingContext2D,
  dets: Detection[],
  sceneMode: "traffic" | "public" | "indoor",
) {
  ctx.save();
  for (const d of dets) {
    const overspeed = d.label !== "orang" && (d.speedKmh ?? 0) > 60;
    const warning =
      overspeed ||
      d.behavior === "DIAM LAMA" ||
      d.behavior === "INDIKASI TERJATUH";
    const color = warning ? "#ff526d" : COLORS[d.label];
    const pulse = 0.88 + Math.sin(performance.now() / 190 + d.id) * 0.12;
    // A light full frame keeps tiny distant objects visible; bright corner
    // brackets and glow remain readable over both asphalt and headlights.
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = color;
    ctx.fillRect(d.x, d.y, d.w, d.h);
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.strokeRect(
      d.x + 0.5,
      d.y + 0.5,
      Math.max(1, d.w - 1),
      Math.max(1, d.h - 1),
    );
    ctx.globalAlpha = pulse * 0.82;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.35;
    ctx.lineCap = "round";
    ctx.shadowColor = color;
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.roundRect(d.x + 1, d.y + 1, Math.max(1, d.w - 2), Math.max(1, d.h - 2), Math.min(8, Math.max(2, Math.min(d.w, d.h) * .12)));
    ctx.setLineDash([9, 6]);
    ctx.lineDashOffset = -(performance.now() / 45 + d.id * 3);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
    const scanY =
      d.y + ((performance.now() / 6 + d.id * 19) % Math.max(1, d.h));
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = color;
    ctx.fillRect(d.x, scanY, d.w, 2);
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(d.cx, d.cy, 5.5, 0, Math.PI * 2);
    ctx.moveTo(d.cx - 12, d.cy);
    ctx.lineTo(d.cx + 12, d.cy);
    ctx.moveTo(d.cx, d.cy - 12);
    ctx.lineTo(d.cx, d.cy + 12);
    ctx.stroke();
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(d.cx, d.cy, 2.5, 0, Math.PI * 2);
    ctx.fill();
    if (d.vx !== undefined && d.vy !== undefined) {
      const mag = Math.hypot(d.vx, d.vy) || 1;
      const trail = Math.min(46, Math.max(16, mag * 0.16));
      const tx = d.cx + (d.vx / mag) * trail,
        ty = d.cy + (d.vy / mag) * trail;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(d.cx, d.cy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(tx, ty, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (d.label !== "orang" && d.speedKmh !== undefined) {
      const speed = `${overspeed ? "⚠ " : ""}${Math.round(d.speedKmh)} KM/J`;
      ctx.font = "800 10px ui-monospace,monospace";
      const tw = ctx.measureText(speed).width + 12;
      const tx = Math.max(2, Math.min(ctx.canvas.width - tw - 2, d.x));
      const ty = Math.max(18, d.y - 5);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = "#031013";
      ctx.fillRect(tx, ty - 16, tw, 16);
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.fillText(speed, tx + 6, ty - 5);
    }
    const dwell = Math.max(0, Math.floor(d.dwellSeconds ?? 0));
    const dwellText = `${String(Math.floor(dwell / 60)).padStart(2, "0")}:${String(dwell % 60).padStart(2, "0")}`;
    const idText =
      sceneMode !== "traffic" && d.label === "orang"
        ? `PSN-${String(d.id).padStart(3, "0")}  ${d.behavior ?? "MEMANTAU"}  ${dwellText}`
        : `ID-${String(d.id).padStart(3, "0")}${d.counted ? "  ✓ TEREKAM" : "  MEMANTAU"}`;
    ctx.font = "900 11px ui-monospace,monospace";
    const idW = ctx.measureText(idText).width + 14;
    const idX = Math.max(2, Math.min(ctx.canvas.width - idW - 2, d.x));
    const idY = Math.max(20, d.y - 24);
    ctx.globalAlpha = 0.94;
    ctx.fillStyle = "#031013";
    ctx.fillRect(idX, idY - 18, idW, 18);
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.fillText(idText, idX + 7, idY - 5);
  }
  ctx.restore();
}

function paintStationaryFace(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  items: Detection[],
  w: number,
  h: number,
) {
  const person = items.find(
    (d) => d.label === "orang" && d.behavior === "DIAM LAMA",
  );
  if (!person || !video.videoWidth || !video.videoHeight) return;
  const size = Math.max(70, Math.min(104, w * 0.115)),
    panelW = size + 104,
    x = w - panelW - 14,
    y = 58;
  const display = containRect(w, h, video.videoWidth, video.videoHeight);
  const sx = Math.max(0, ((person.x - display.x) / display.width) * video.videoWidth),
    sy = Math.max(0, ((person.y - display.y) / display.height) * video.videoHeight);
  const sw = Math.min(video.videoWidth - sx, (person.w / display.width) * video.videoWidth),
    sh = Math.min(
      video.videoHeight - sy,
      ((person.h * 0.42) / display.height) * video.videoHeight,
    );
  ctx.save();
  ctx.globalAlpha = 0.94;
  ctx.fillStyle = "#041015";
  ctx.strokeStyle = "#ff526d";
  ctx.lineWidth = 2;
  ctx.fillRect(x, y, panelW, size);
  ctx.strokeRect(x, y, panelW, size);
  ctx.beginPath();
  ctx.rect(x, y, size, size);
  ctx.clip();
  ctx.drawImage(video, sx, sy, sw, sh, x, y, size, size);
  ctx.restore();
  ctx.save();
  ctx.fillStyle = "#ff526d";
  ctx.font = "800 10px ui-monospace,monospace";
  ctx.fillText("AKTIVITAS DIAM", x + size + 10, y + 24);
  ctx.fillStyle = "#b7cbd0";
  ctx.font = "700 9px ui-monospace,monospace";
  ctx.fillText("WAJAH TERPANTAU", x + size + 10, y + 43);
  ctx.fillStyle = "#ff526d";
  ctx.fillRect(x + size + 10, y + 55, 42, 2);
  ctx.restore();
}

function CameraStage({
  camera,
  onStatus,
  compact = false,
}: {
  camera: Camera;
  onStatus: (s: StageStatus, detail?: string) => void;
  compact?: boolean;
}) {
  const raw = useVision((s) => s.settings[String(camera.id)]);
  const settings = {
    ...defaultSettings(),
    ...(raw ?? {}),
    confidence: Math.max(0.3, raw?.confidence ?? defaultSettings().confidence),
  };
  const updateSettings = useVision((s) => s.updateSettings);
  const bumpCount = useVision((s) => s.bumpCount);
  const statsEpoch = useVision((s) => s.statsEpoch);
  const cameraCounts = useVision((s) => s.counts[String(camera.id)]);
  const counts = { ...emptyCounts(), ...(cameraCounts ?? {}) };
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const simRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const pipeline = useRef(new VisionPipeline(compact ? 5 : 10));
  const videoFps = useRef(new FpsMeter());
  const simEngine = useRef(new TrafficSim());
  const detections = useRef<Detection[]>([]);
  const config = useRef(settings);
  const lastTick = useRef(0);
  const inferenceCanvas = useRef<HTMLCanvasElement | null>(null);
  const analysisWidth = useRef(compact ? 320 : 384);
  const statusCallback = useRef(onStatus);
  const [line, setLine] = useState({
    x1: settings.lineX1,
    y1: settings.lineY1,
    xm: settings.lineXM,
    ym: settings.lineYM,
    x2: settings.lineX2,
    y2: settings.lineY2,
  });
  const lineLive = useRef(line);
  lineLive.current = line;
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const drag = useRef<{
    mode: "start" | "middle" | "end" | "whole";
    x: number;
    y: number;
    origin: typeof line;
  } | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [modelFailed, setModelFailed] = useState(false);
  config.current = settings;
  statusCallback.current = onStatus;
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [digitalZoom, setDigitalZoom] = useState(1);
  const [digitalPan, setDigitalPan] = useState({ x: 0, y: 0 });
  const zoomValue = useRef(1);
  const panValue = useRef({ x: 0, y: 0 });
  const panDrag = useRef<{ x: number; y: number; originX: number; originY: number } | null>(null);
  const pinchDrag = useRef<{ distance: number; zoom: number } | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const lastAlarm = useRef(0);
  const trafficLevel = useRef<"lancar" | "ramai" | "padat">("lancar");
  const [network, setNetwork] = useState<{
    online: boolean;
    downlink: number | null;
    rtt: number | null;
  }>({ online: true, downlink: null, rtt: null });
  const [streamHealth, setStreamHealth] = useState<StreamHealth>({
    phase: "boot",
    code: "connecting",
    detail: "Menghubungkan stream",
    viaProxy: false,
    reconnects: 0,
    segmentLatencyMs: null,
  });
  const [telemetry, setTelemetry] = useState<InferenceTelemetry & { videoFps: number; trackCount: number }>({
    targetFps: compact ? 5 : 10,
    aiFps: 0,
    latencyMs: 0,
    busy: false,
    skipped: 0,
    videoFps: 0,
    trackCount: 0,
  });
  const [densityHistory, setDensityHistory] = useState<number[]>([0, 0, 0, 0]);
  const [densityLevel, setDensityLevel] = useState<"lancar" | "ramai" | "padat">("lancar");
  useEffect(() => {
    lastTick.current = performance.now();
    let cancelled = false;
    let timer = 0;
    const boot = (attempt = 0) => void getDetector().then((ready) => {
      if (cancelled) return;
      setModelReady(ready);
      setModelFailed(!ready);
      if (!ready && attempt < 6) timer = window.setTimeout(() => void retryDetector().then((next) => {
        if (!cancelled) { setModelReady(next); setModelFailed(!next); if (!next) boot(attempt + 1); }
      }), 2500);
    });
    boot();
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, []);
  useEffect(() => {
    pipeline.current.reset();
    detections.current = [];
    setDensityHistory([0, 0, 0, 0]);
  }, [camera.id, settings.aiEnabled, settings.useCountingLine, settings.sceneMode, statsEpoch]);
  useEffect(() => {
    zoomValue.current = 1;
    panValue.current = { x: 0, y: 0 };
    setDigitalZoom(1);
    setDigitalPan({ x: 0, y: 0 });
  }, [camera.id]);
  useEffect(() => {
    const sync = () =>
      setIsFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    const unlock = () => {
      const AudioCtor =
        window.AudioContext ||
        (window as typeof window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtor && !audioContext.current)
        audioContext.current = new AudioCtor();
      void audioContext.current?.resume();
    };
    document.addEventListener("pointerdown", unlock, { once: true });
    return () => document.removeEventListener("pointerdown", unlock);
  }, []);
  useEffect(() => {
    const timer = window.setInterval(
      () => monitorAlerts(detections.current, performance.now()),
      250,
    );
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(([entry]) =>
      setStageSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  function monitorAlerts(items: Detection[], now: number) {
    const vehicles = items.filter((d) => d.label !== "orang");
    const slow = vehicles.filter((d) => (d.motion ?? 1) < 0.22).length;
    trafficLevel.current = vehicles.length >= 9 && slow / Math.max(1, vehicles.length) >= 0.55
      ? "padat" : vehicles.length >= 6 ? "ramai" : "lancar";
    const danger = items.some(
      (d) => d.behavior === "DIAM LAMA" || d.behavior === "INDIKASI TERJATUH",
    );
    const interval = danger
      ? 650
      : trafficLevel.current === "padat"
        ? 480
        : trafficLevel.current === "ramai"
          ? 1200
          : Infinity;
    if (now - lastAlarm.current < interval) return;
    const ac = audioContext.current;
    if (!ac || ac.state !== "running") return;
    lastAlarm.current = now;
    const osc = ac.createOscillator(),
      gain = ac.createGain();
    osc.type = "square";
    osc.frequency.value = danger
      ? 920
      : trafficLevel.current === "padat"
        ? 760
        : 610;
    gain.gain.setValueAtTime(0.0001, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      danger ? 0.075 : trafficLevel.current === "padat" ? 0.055 : 0.03,
      ac.currentTime + 0.012,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.11);
    osc.connect(gain).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + 0.12);
  }
  useEffect(() => {
    const connection = (
      navigator as Navigator & { connection?: ConnectionInfo }
    ).connection;
    const read = () =>
      setNetwork({
        online: navigator.onLine,
        downlink:
          typeof connection?.downlink === "number" ? connection.downlink : null,
        rtt: typeof connection?.rtt === "number" ? connection.rtt : null,
      });
    read();
    window.addEventListener("online", read);
    window.addEventListener("offline", read);
    connection?.addEventListener("change", read);
    return () => {
      window.removeEventListener("online", read);
      window.removeEventListener("offline", read);
      connection?.removeEventListener("change", read);
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    pipeline.current.reset();
    videoFps.current.reset();
    detections.current = [];
    return connectVideoPlayer(video, camera, {
      onHealth: (health) => {
        setStreamHealth(health);
        const status: StageStatus =
          health.phase === "live"
            ? "live"
            : health.phase === "error"
              ? "error"
              : "boot";
        statusCallback.current(status, health.detail);
      },
    });
  }, [camera.id, camera.kind, camera.streamUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || camera.kind === "sim" || !video.requestVideoFrameCallback)
      return;
    let request = 0;
    const frame = (now: number) => {
      videoFps.current.tick(now);
      request = video.requestVideoFrameCallback(frame);
    };
    request = video.requestVideoFrameCallback(frame);
    return () => video.cancelVideoFrameCallback?.(request);
  }, [camera.id, camera.kind]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const activeTracks = config.current.aiEnabled ? detections.current.length : 0;
      setTelemetry({
        ...pipeline.current.sampler.snapshot(),
        videoFps: videoFps.current.value(),
        trackCount: activeTracks,
      });
      setDensityHistory((current) => [...current.slice(-23), activeTracks]);
      setDensityLevel(trafficLevel.current);
    }, 500);
    return () => window.clearInterval(timer);
  }, [camera.id]);

  useEffect(() => {
    let raf = 0;
    let running = true;
    const loop = (now: number) => {
      if (!running) return;
      const dt = Math.min(0.25, (now - lastTick.current) / 1000);
      lastTick.current = now;
      const cfg = config.current;
      const enabled = new Set(cfg.countClasses);
      const sim = simRef.current;
      const overlay = overlayRef.current;
      const video = videoRef.current;
      const stage = stageRef.current;
      const accept = (raw: Omit<Detection, "id">[], width: number, height: number, acceptedAt: number) => {
          const result = pipeline.current.acceptDetections(
            raw,
            {
              width,
              height,
              enabled,
              useLine: cfg.useCountingLine,
              sceneMode: cfg.sceneMode,
              calibration: {
                meters: cfg.calibrationMeters,
                pixels: cfg.calibrationPixels,
              },
              line: {
              x1: cfg.lineX1,
              y1: cfg.lineY1,
              xm: cfg.lineXM,
              ym: cfg.lineYM,
              x2: cfg.lineX2,
              y2: cfg.lineY2,
            },
          },
          acceptedAt,
        );
        detections.current = result.tracks;
        for (const hit of result.hits)
          bumpCount(camera.id, hit.label, camera.name, hit.direction, {
            vehicleId: hit.id,
            speedKmh: hit.speedKmh,
            confidence: hit.score,
          });
      };
      if (camera.kind === "sim" && sim) {
        const w = Math.max(1, Math.round(sim.clientWidth)),
          h = Math.max(1, Math.round(sim.clientHeight));
        if (sim.width !== w) sim.width = w;
        if (sim.height !== h) sim.height = h;
        videoFps.current.tick(now);
        simEngine.current.tick(dt);
        const ctx = sim.getContext("2d");
        if (ctx) {
          simEngine.current.draw(ctx, w, h);
          if (
            cfg.aiEnabled &&
            pipeline.current.sampler.canStart(now) &&
            pipeline.current.sampler.start(now)
          ) {
            const rawDets = simEngine.current
              .detections(w, h)
              .filter((d) => enabled.has(d.label));
            accept(rawDets, w, h, now);
            pipeline.current.sampler.finish(now);
          }
          if (cfg.aiEnabled) paintBoxes(ctx, pipeline.current.projected(now), cfg.sceneMode);
        }
      } else if (overlay && video && stage) {
        const w = Math.max(
            1,
            Math.round(video.clientWidth || stage.clientWidth),
          ),
          h = Math.max(1, Math.round(video.clientHeight || stage.clientHeight));
        if (overlay.width !== w) overlay.width = w;
        if (overlay.height !== h) overlay.height = h;
        if (
          cfg.aiEnabled &&
          modelReady &&
          !document.hidden &&
          pipeline.current.sampler.canStart(now) &&
          video.readyState >= 2 &&
          video.videoWidth &&
          pipeline.current.sampler.start(now)
        ) {
          const inferenceStarted = performance.now();
          const sample =
            inferenceCanvas.current ?? document.createElement("canvas");
          inferenceCanvas.current = sample;
          // Counting speed is the priority: AI analyzes a lightweight frame,
          // while the user still sees the original video resolution.
          const lowPower = Boolean(
            navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4,
          );
          const sampleWidth = compact || lowPower
            ? Math.min(320, analysisWidth.current)
            : analysisWidth.current;
          const sampleHeight = Math.max(
            128,
            Math.round((sampleWidth * video.videoHeight) / video.videoWidth),
          );
          if (sample.width !== sampleWidth) sample.width = sampleWidth;
          if (sample.height !== sampleHeight) sample.height = sampleHeight;
          const sampleContext = sample.getContext("2d", { alpha: false });
          sampleContext?.drawImage(video, 0, 0, sampleWidth, sampleHeight);
          void detectFrame(sample, { confidence: cfg.confidence, enabled, viewProfile: cfg.viewProfile })
            .then((dets) => {
              if (!running || !config.current.aiEnabled) return;
              const display = containRect(
                w,
                h,
                video.videoWidth,
                video.videoHeight,
              );
              const scaled = detectionsToDisplay(
                dets,
                sampleWidth,
                sampleHeight,
                display,
              );
              accept(scaled, w, h, performance.now());
            })
            .catch(() => {
              // Stream playback stays independent if a single AI sample fails.
            })
            .finally(() => {
              const cost = performance.now() - inferenceStarted;
              if (cost > 700) analysisWidth.current = 320;
              else if (cost > 260) analysisWidth.current = 352;
              else if (cost < 90 && !lowPower) analysisWidth.current = 416;
              pipeline.current.sampler.finish(inferenceStarted);
            });
        }
        const ctx = overlay.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, w, h);
          if (cfg.aiEnabled) {
            detections.current = pipeline.current.projected(now);
            paintBoxes(ctx, detections.current, cfg.sceneMode);
            if (cfg.sceneMode !== "traffic")
              paintStationaryFace(ctx, video, detections.current, w, h);
          }
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
    };
  }, [bumpCount, camera.id, camera.kind, camera.name, modelReady]);

  function beginDrag(
    mode: "start" | "middle" | "end" | "whole",
    clientX: number,
    clientY: number,
  ) {
    drag.current = { mode, x: clientX, y: clientY, origin: line };
  }
  function moveLine(clientX: number, clientY: number) {
    const active = drag.current,
      rect = stageRef.current?.getBoundingClientRect();
    if (!active || !rect) return;
    const clamp = (v: number) => Math.max(2, Math.min(98, v));
    const sourceX =
        (clientX - rect.left - rect.width / 2 - panValue.current.x) /
          zoomValue.current +
        rect.width / 2,
      sourceY =
        (clientY - rect.top - rect.height / 2 - panValue.current.y) /
          zoomValue.current +
        rect.height / 2,
      px = clamp((sourceX / rect.width) * 100),
      py = clamp((sourceY / rect.height) * 100);
    let next = active.origin;
    if (active.mode === "start") next = { ...active.origin, x1: px, y1: py };
    else if (active.mode === "middle")
      next = { ...active.origin, xm: px, ym: py };
    else if (active.mode === "end") next = { ...active.origin, x2: px, y2: py };
    else {
      const dx = ((clientX - active.x) / (rect.width * zoomValue.current)) * 100,
        dy = ((clientY - active.y) / (rect.height * zoomValue.current)) * 100;
      const minX = Math.min(
          active.origin.x1,
          active.origin.xm,
          active.origin.x2,
        ),
        maxX = Math.max(active.origin.x1, active.origin.xm, active.origin.x2),
        minY = Math.min(active.origin.y1, active.origin.ym, active.origin.y2),
        maxY = Math.max(active.origin.y1, active.origin.ym, active.origin.y2);
      const safeDx = Math.max(2 - minX, Math.min(98 - maxX, dx)),
        safeDy = Math.max(2 - minY, Math.min(98 - maxY, dy));
      next = {
        x1: active.origin.x1 + safeDx,
        y1: active.origin.y1 + safeDy,
        xm: active.origin.xm + safeDx,
        ym: active.origin.ym + safeDy,
        x2: active.origin.x2 + safeDx,
        y2: active.origin.y2 + safeDy,
      };
    }
    lineLive.current = next;
    setLine(next);
  }
  function finishDrag() {
    const next = lineLive.current;
    drag.current = null;
    updateSettings(camera.id, {
      lineX1: next.x1,
      lineY1: next.y1,
      lineXM: next.xm,
      lineYM: next.ym,
      lineX2: next.x2,
      lineY2: next.y2,
      linePercent: (next.y1 + next.ym + next.y2) / 3,
    });
  }
  const x1 = (line.x1 * stageSize.width) / 100,
    y1 = (line.y1 * stageSize.height) / 100,
    xm = (line.xm * stageSize.width) / 100,
    ym = (line.ym * stageSize.height) / 100,
    x2 = (line.x2 * stageSize.width) / 100,
    y2 = (line.y2 * stageSize.height) / 100;
  const segmentStyle = (ax: number, ay: number, bx: number, by: number) => ({
    left: ax,
    top: ay,
    width: Math.hypot(bx - ax, by - ay),
    transform: `rotate(${(Math.atan2(by - ay, bx - ax) * 180) / Math.PI}deg)`,
  });
  const dragProps = (mode: "start" | "middle" | "end" | "whole") => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      beginDrag(mode, e.clientX, e.clientY);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) =>
      e.currentTarget.hasPointerCapture(e.pointerId) &&
      moveLine(e.clientX, e.clientY),
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      e.currentTarget.releasePointerCapture(e.pointerId);
      finishDrag();
    },
  });
  const netLevel = !network.online
    ? "offline"
    : network.downlink == null
      ? "unknown"
      : network.downlink >= 5 && (network.rtt ?? 0) <= 250
        ? "good"
        : network.downlink >= 1.5 && (network.rtt ?? 0) <= 600
          ? "fair"
          : "poor";
  const netLabel = {
    good: "Bagus",
    fair: "Cukup",
    poor: "Lemah",
    offline: "Offline",
    unknown: "Mengukur",
  }[netLevel];
  const toggleFullscreen = async () => {
    const stage = stageRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> })
      | null;
    if (!stage) return;
    if (isFullscreen) {
      if (document.fullscreenElement) await document.exitFullscreen();
      else setIsFullscreen(false);
      return;
    }
    try {
      if (stage.requestFullscreen) await stage.requestFullscreen();
      else if (stage.webkitRequestFullscreen) await stage.webkitRequestFullscreen();
      else setIsFullscreen(true);
    } catch {
      // Managed browsers may deny the native API; the fixed-layout fallback
      // preserves the same full-screen viewing controls.
      setIsFullscreen(true);
    }
  };
  const clampPan = (x: number, y: number, zoom = zoomValue.current) => {
    const stage = stageRef.current;
    if (!stage || zoom <= 1) return { x: 0, y: 0 };
    const maxX = (stage.clientWidth * (zoom - 1)) / 2;
    const maxY = (stage.clientHeight * (zoom - 1)) / 2;
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  };
  const changeZoom = (next: number) => {
    const zoom = Math.max(1, Math.min(4, Math.round(next * 4) / 4));
    zoomValue.current = zoom;
    setDigitalZoom(zoom);
    const pan = clampPan(panValue.current.x, panValue.current.y, zoom);
    panValue.current = pan;
    setDigitalPan(pan);
  };
  const resetZoom = () => {
    zoomValue.current = 1;
    panValue.current = { x: 0, y: 0 };
    setDigitalZoom(1);
    setDigitalPan({ x: 0, y: 0 });
  };
  const mediaTransform = {
    transform: `translate(${digitalPan.x}px, ${digitalPan.y}px) scale(${digitalZoom})`,
    transformOrigin: "center center",
  };
  const countedTotal = CLASS_IDS.reduce((sum, id) => sum + (counts[id] ?? 0), 0);
  return (
    <>
      <div
        className={`camera-stage ${compact ? "compact-stage" : ""} ${digitalZoom > 1 ? "is-zoomed" : ""} ${isFullscreen ? "fullscreen-active" : ""}`}
        ref={stageRef}
        data-zoom={digitalZoom}
        onWheel={(event) => {
          event.preventDefault();
          changeZoom(zoomValue.current + (event.deltaY < 0 ? 0.25 : -0.25));
        }}
        onPointerDown={(event) => {
          if (event.pointerType === "touch" || digitalZoom <= 1 || (event.target as HTMLElement).closest("button, .line-editor")) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          panDrag.current = { x: event.clientX, y: event.clientY, originX: panValue.current.x, originY: panValue.current.y };
        }}
        onPointerMove={(event) => {
          if (event.pointerType === "touch" || !panDrag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const pan = clampPan(
            panDrag.current.originX + event.clientX - panDrag.current.x,
            panDrag.current.originY + event.clientY - panDrag.current.y,
          );
          panValue.current = pan;
          setDigitalPan(pan);
        }}
        onPointerUp={(event) => {
          if (event.pointerType === "touch") return;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
          panDrag.current = null;
        }}
        onTouchStart={(event) => {
          if ((event.target as HTMLElement).closest("button, .line-editor")) return;
          if (event.touches.length === 2) {
            const [a, b] = [event.touches[0], event.touches[1]];
            pinchDrag.current = { distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), zoom: zoomValue.current };
            panDrag.current = null;
          } else if (event.touches.length === 1 && zoomValue.current > 1) {
            const touch = event.touches[0];
            panDrag.current = { x: touch.clientX, y: touch.clientY, originX: panValue.current.x, originY: panValue.current.y };
          }
        }}
        onTouchMove={(event) => {
          if (event.touches.length === 2 && pinchDrag.current) {
            event.preventDefault();
            const [a, b] = [event.touches[0], event.touches[1]];
            const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
            changeZoom(pinchDrag.current.zoom * (distance / Math.max(1, pinchDrag.current.distance)));
          } else if (event.touches.length === 1 && panDrag.current && zoomValue.current > 1) {
            event.preventDefault();
            const touch = event.touches[0];
            const pan = clampPan(
              panDrag.current.originX + touch.clientX - panDrag.current.x,
              panDrag.current.originY + touch.clientY - panDrag.current.y,
            );
            panValue.current = pan;
            setDigitalPan(pan);
          }
        }}
        onTouchEnd={() => {
          pinchDrag.current = null;
          panDrag.current = null;
        }}
      >
        <div className="vision-transform-layer" style={mediaTransform} data-testid="vision-transform-layer">
          <video
            ref={videoRef}
            className={camera.kind === "sim" ? "hidden" : "camera-media"}
            muted
            playsInline
            autoPlay
          />
          <canvas
            ref={simRef}
            className={camera.kind === "sim" ? "camera-media" : "hidden"}
          />
          <canvas
            ref={overlayRef}
            className={camera.kind === "sim" ? "hidden" : "overlay"}
          />
          {stageSize.width > 0 && settings.useCountingLine && (
            <div className="line-editor" data-testid="counting-line">
              <div
                className="count-segment"
                style={segmentStyle(x1, y1, xm, ym)}
                {...dragProps("whole")}
              />
              <div
                className="count-segment"
                style={segmentStyle(xm, ym, x2, y2)}
                {...dragProps("whole")}
              />
              <span className="line-label" style={{ left: xm, top: ym }}>
                TEKUK GARIS
              </span>
              <button
                className="line-handle point"
                style={{ left: x1, top: y1 }}
                aria-label="Geser ujung awal garis"
                {...dragProps("start")}
              />
              <button
                className="line-handle point middle"
                style={{ left: xm, top: ym }}
                aria-label="Tekuk garis dari titik tengah"
                {...dragProps("middle")}
              />
              <button
                className="line-handle point"
                style={{ left: x2, top: y2 }}
                aria-label="Geser ujung akhir garis"
                {...dragProps("end")}
              />
            </div>
          )}
        </div>
        {!compact && (
          <div className="stage-count-hud" data-testid="screen-counts" aria-label="Hasil hitungan langsung">
            <div className="stage-count-total">
              <small>HASIL HITUNGAN · LIVE</small>
              <strong>{countedTotal}</strong>
              <span>{settings.useCountingLine ? "TRACK ID · GARIS" : "TRACK ID · OTOMATIS"}</span>
            </div>
            <div className="stage-count-items">
              {CLASS_IDS.filter((id) => settings.countClasses.includes(id)).map((id) => (
                <div key={id} style={{ "--count-color": COLORS[id] } as React.CSSProperties}>
                  <i />
                  <small>{CLASS_META[id].short}</small>
                  <strong>{counts[id] ?? 0}</strong>
                </div>
              ))}
            </div>
          </div>
        )}
        {!compact && (
          <LiveDensityGraph
            history={densityHistory}
            trackCount={telemetry.trackCount}
            enabled={settings.countClasses}
            level={densityLevel}
          />
        )}
        <button
          className="fullscreen-btn"
          onClick={toggleFullscreen}
          aria-label={
            isFullscreen
              ? "Keluar dari layar penuh"
              : "Tampilkan video layar penuh"
          }
        >
          {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
          <span>{isFullscreen ? "KELUAR" : "FULLSCREEN"}</span>
        </button>
        <div className="zoom-controls" aria-label="Kontrol zoom digital">
          <button onClick={() => changeZoom(digitalZoom - 0.25)} disabled={digitalZoom <= 1} aria-label="Perkecil zoom digital">
            <ZoomOut size={17} />
          </button>
          <button className="zoom-value" onClick={resetZoom} aria-label="Reset zoom digital ke satu kali">
            {digitalZoom.toFixed(digitalZoom % 1 ? 2 : 0)}×
          </button>
          <button onClick={() => changeZoom(digitalZoom + 0.25)} disabled={digitalZoom >= 4} aria-label="Perbesar zoom digital">
            <ZoomIn size={17} />
          </button>
        </div>
        <div className="stage-telemetry" data-testid="runtime-telemetry">
          <span className={`health ${streamHealth.phase}`}><i />{streamHealth.code.replaceAll("-", " ")}</span>
          <span>VIDEO <strong>{telemetry.videoFps.toFixed(0)} FPS</strong></span>
          <span>AI <strong>{settings.aiEnabled ? telemetry.aiFps.toFixed(1) : "OFF"}{settings.aiEnabled ? " FPS" : ""}</strong></span>
          <span>LAT <strong>{settings.aiEnabled && telemetry.latencyMs ? `${Math.round(telemetry.latencyMs)} ms` : "—"}</strong></span>
          <span>TRACKS <strong>{settings.aiEnabled ? telemetry.trackCount : 0}</strong></span>
        </div>
        {isFullscreen && (
          <div className="fullscreen-counts">
            {CLASS_IDS.filter((id) => settings.countClasses.includes(id)).map(
              (id) => (
                <div
                  key={id}
                  style={{ "--count-color": COLORS[id] } as React.CSSProperties}
                >
                  <small>{CLASS_META[id].short}</small>
                  <strong>{counts[id] ?? 0}</strong>
                </div>
              ),
            )}
          </div>
        )}
        <div className="stage-badge">
          <Activity size={14} />
          {settings.aiEnabled
            ? modelReady || camera.kind === "sim"
              ? settings.sceneMode === "traffic"
                ? settings.useCountingLine
                  ? "AI · LALU LINTAS · GARIS"
                  : "AI · LALU LINTAS · AUTO ID"
                : settings.sceneMode === "public"
                  ? "AI · RUANG PUBLIK"
                  : "AI · INDOOR"
              : modelFailed
                ? "AI TIDAK TERSEDIA"
                : "MEMUAT AI"
            : "AI MATI"}
        </div>
      </div>
      {!compact && <div className={`connection-meter ${streamHealth.phase === "error" ? "offline" : netLevel}`}>
        <div className="signal-bars" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
        <div>
          <small>STREAM HEALTH · {streamHealth.code.replaceAll("-", " ")}</small>
          <strong>{streamHealth.phase === "live" ? netLabel : streamHealth.detail}</strong>
        </div>
        <span>
          {network.downlink == null
            ? "Kecepatan belum tersedia"
            : `${network.downlink.toFixed(1)} Mbps`}
          {network.rtt == null ? "" : ` · ${network.rtt} ms`}
          {streamHealth.segmentLatencyMs == null ? "" : ` · segmen ${Math.round(streamHealth.segmentLatencyMs)} ms`}
        </span>
      </div>}
    </>
  );
}

function AddCamera({ close }: { close: () => void }) {
  const addCamera = useVision((s) => s.addCamera);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && close()}
    >
      <form
        className="modal"
        onSubmit={(e) => {
          e.preventDefault();
          const result = addCamera({ name, location, streamUrl: url });
          if (!result.ok) setError(result.message);
          else close();
        }}
      >
        <button
          className="modal-close"
          type="button"
          onClick={close}
          aria-label="Tutup"
        >
          <X size={20} />
        </button>
        <span className="eyebrow">SUMBER CCTV BARU</span>
        <h2>Tambah kamera</h2>
        <label>
          Nama kamera
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Simpang Palima"
            autoFocus
          />
        </label>
        <label>
          Lokasi
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Kota Serang"
          />
        </label>
        <label>
          Link stream HLS
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://.../stream.m3u8"
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="primary wide" type="submit">
          <Plus size={17} />
          Simpan kamera
        </button>
      </form>
    </div>
  );
}

type AccuracyRow = { cls: string; manual: number; ai: number; time: string; weather: string; density: string; location: string };
const ACCURACY_SAMPLE = `Kelas,Hitungan_Manual,Hitungan_AI,Waktu,Cuaca,Kepadatan,Lokasi
MC,120,115,Siang,Cerah,Lancar,Ciceri 1
LV,45,44,Siang,Cerah,Lancar,Ciceri 1
HV,8,6,Siang,Cerah,Lancar,Ciceri 1
BUS,3,3,Siang,Cerah,Lancar,Ciceri 1
ORANG,20,18,Siang,Cerah,Ramai,Ciceri 1`;
function AccuracyEvaluation(){
  const [text,setText]=useState(ACCURACY_SAMPLE);
  const rows=useMemo<AccuracyRow[]>(()=>text.split(/\r?\n/).slice(1).map(line=>line.trim()).filter(Boolean).map(line=>{const p=line.split(/[;,]/).map(x=>x.trim());return {cls:(p[0]||"").toUpperCase(),manual:Number(p[1])||0,ai:Number(p[2])||0,time:p[3]||"—",weather:p[4]||"—",density:p[5]||"—",location:p[6]||"—"};}).filter(r=>r.cls),[text]);
  const metrics=useMemo(()=>["MC","LV","HV","BUS","BCY","ORANG"].map(cls=>{const rs=rows.filter(r=>r.cls===cls||({MC:"MOTOR",LV:"MOBIL_PRIBADI",HV:"TRUK",BCY:"SEPEDA"} as Record<string,string>)[cls]===r.cls);const manual=rs.reduce((s,r)=>s+r.manual,0),ai=rs.reduce((s,r)=>s+r.ai,0),tp=Math.min(manual,ai),fp=Math.max(0,ai-manual),fn=Math.max(0,manual-ai),precision=tp/(tp+fp||1),recall=tp/(tp+fn||1);return {cls,manual,ai,tp,fp,fn,precision,recall,f1:2*precision*recall/(precision+recall||1),error:manual?Math.abs(ai-manual)/manual*100:0};}),[rows]);
  return <div className="accuracy-tool"><div className="accuracy-input"><p>Tempel CSV: Kelas, Hitungan_Manual, Hitungan_AI, Waktu, Cuaca, Kepadatan, Lokasi</p><textarea value={text} onChange={e=>setText(e.target.value)} spellCheck={false}/><small>TP/FP/FN berbasis hitungan adalah estimasi. IoU/mAP memerlukan pasangan bounding box dan confidence.</small></div><div className="accuracy-table-wrap"><table className="accuracy-table"><thead><tr><th>Kelas</th><th>Manual</th><th>AI</th><th>TP</th><th>FP</th><th>FN</th><th>Precision</th><th>Recall</th><th>F1</th><th>Error</th></tr></thead><tbody>{metrics.map(m=><tr key={m.cls}><td>{m.cls}</td><td>{m.manual}</td><td>{m.ai}</td><td>{m.tp}</td><td>{m.fp}</td><td>{m.fn}</td><td>{(m.precision*100).toFixed(1)}%</td><td>{(m.recall*100).toFixed(1)}%</td><td>{(m.f1*100).toFixed(1)}%</td><td>{m.error.toFixed(1)}%</td></tr>)}</tbody></table></div><div className="accuracy-facts"><span>Baris <strong>{rows.length}</strong></span><span>Total manual <strong>{rows.reduce((s,r)=>s+r.manual,0)}</strong></span><span>Total AI <strong>{rows.reduce((s,r)=>s+r.ai,0)}</strong></span></div></div>;
}

export function VisionApp() {
  return (
    <AccessGate>
      <VisionShell />
    </AccessGate>
  );
}

function VisionShell() {
  const hydrate = useVision((s) => s.hydrate),
    cameras = useVision((s) => s.cameras),
    activeId = useVision((s) => s.activeCameraId),
    countsMap = useVision((s) => s.counts),
    events = useVision((s) => s.events),
    settingsMap = useVision((s) => s.settings);
  const setActive = useVision((s) => s.setActive),
    deleteCamera = useVision((s) => s.deleteCamera),
    updateSettings = useVision((s) => s.updateSettings),
    resetCounts = useVision((s) => s.resetCounts);
  const resetAllCounts = useVision((s) => s.resetAllCounts);
  const [view, setViewRaw] = useState<AppView>("dashboard"),
    [addOpen, setAddOpen] = useState(false),
    [status, setStatus] = useState<StageStatus>("idle"),
    [statusDetail, setStatusDetail] = useState(""),
    [reload, setReload] = useState(0),
    [accountOpen, setAccountOpen] = useState(false),
    [calibrationOpen, setCalibrationOpen] = useState(false),
    [accuracyOpen, setAccuracyOpen] = useState(false);
  const { user } = useAppAccess();
  const setView = (next: AppView) => {
    setViewRaw(next);
    writeWallUi({ view: next });
  };
  useLayoutEffect(() => {
    hydrate();
    setViewRaw(readWallUi().view);
  }, [hydrate]);
  const active = cameras.find((c) => c.id === activeId) ?? cameras[0];
  const wallPool = useMemo(
    () => cameras.filter((camera) => camera.kind === "hls"),
    [cameras],
  );
  const totals = useMemo(() => {
    const t = emptyCounts();
    for (const camera of cameras) {
      const c = countsMap[String(camera.id)];
      if (c) CLASS_IDS.forEach((id) => (t[id] += c[id] ?? 0));
    }
    return t;
  }, [countsMap, cameras]);
  const activeCounts = {
    ...emptyCounts(),
    ...(countsMap[String(active?.id)] ?? {}),
  };
  const savedSettings = active ? settingsMap[String(active.id)] : undefined;
  const settings = {
    ...defaultSettings(),
    ...(savedSettings ?? {}),
    confidence: Math.max(
      0.3,
      savedSettings?.confidence ?? defaultSettings().confidence,
    ),
  };
  const openCamera = (id: number) => {
    setActive(id);
    setStatus("boot");
    setView("camera");
  };
  return (
    <main className={`app-shell ${view === "wall" ? "wall-mode" : ""}`}>
      {view !== "wall" && <header className="topbar">
        <button className="brand" onClick={() => setView("dashboard")}>
          <span className="logo">
            <Video size={20} />
          </span>
          <span>
            <strong>D&apos;VISION</strong>
            <small>AI TRAFFIC COUNTER</small>
          </span>
        </button>
        <div className="top-state">
          <span className="pulse" />
          Sistem siap
        </div>
        <div className="topbar-actions">
          <TrialChip />
          {user ? (
            <button className="secondary account-trigger" onClick={() => setAccountOpen(true)}>Pengaturan akun</button>
          ) : (
            <Link to="/login" className="secondary account-trigger account-login-link">Masuk</Link>
          )}
          <button className="secondary account-trigger" onClick={() => setAccuracyOpen(true)}>Evaluasi akurasi</button>
        </div>
      </header>}
      {view === "dashboard" ? (
        <DashboardHome
          cameras={cameras}
          activeId={activeId}
          countsMap={countsMap}
          totals={totals}
          events={events}
          onOpen={openCamera}
          onWall={() => setView("wall")}
          onAdd={() => setAddOpen(true)}
          onDelete={(id) => {
            const msg = deleteCamera(id);
            if (msg) alert(msg);
          }}
          onResetAll={() => {
            if (
              confirm(
                "Reset semua hitungan, grafik, dan deteksi di seluruh kamera?",
              )
            ) {
              resetAllCounts();
            }
          }}
        />
      ) : view === "wall" ? (
        <VideoWall
          cameras={wallPool}
          activeId={activeId}
          onFocusCamera={setActive}
          onOpenCamera={openCamera}
          onBack={() => setView("dashboard")}
          aiStage={(camera) => (
            <CameraStage camera={camera} compact onStatus={() => {}} />
          )}
        />
      ) : (
        active && (
          <div className="page camera-page">
            <button className="back" onClick={() => setView("dashboard")}>
              <ArrowLeft size={17} />
              Dashboard
            </button>
            <section className="camera-title">
              <div>
                <span className="eyebrow">SATU KAMERA AKTIF</span>
                <h1>{active.name}</h1>
                <p>{active.location}</p>
              </div>
              <span className={`live-pill ${status}`}>
                <span />
                {status === "live"
                  ? "ONLINE"
                  : status === "error"
                    ? "GAGAL"
                    : "MEMUAT"}
              </span>
            </section>
            {status === "error" && (
              <div className="alert">
                {statusDetail} Coba Simulasi Persimpangan untuk menguji AI.
              </div>
            )}
            <div className="workspace">
              <div className="camera-main">
                <CameraStage
                  key={`${active.id}-${reload}`}
                  camera={active}
                  onStatus={(s, d) => {
                    setStatus(s);
                    setStatusDetail(d ?? "");
                  }}
                />
                <div className="toolbar">
                  <button onClick={() => setReload((x) => x + 1)}>
                    <RefreshCw size={16} />
                    Muat ulang
                  </button>
                  <button
                    className={settings.aiEnabled ? "selected" : ""}
                    onClick={() =>
                      updateSettings(active.id, {
                        aiEnabled: !settings.aiEnabled,
                      })
                    }
                  >
                    <Activity size={16} />
                    AI {settings.aiEnabled ? "menyala" : "mati"}
                  </button>
                  <button onClick={() => setCalibrationOpen(true)}>
                    Kalibrasi kamera
                  </button>
                  <button
                    className="danger"
                    data-testid="reset-camera-stats"
                    onClick={() =>
                      confirm("Reset hitungan dan deteksi kamera ini?") &&
                      resetCounts(active.id)
                    }
                  >
                    <RotateCcw size={16} />
                    Reset kamera ini
                  </button>
                </div>
                <section className="active-counts">
                  <div className="section-head">
                    <div>
                      <h2>Hitungan kumulatif</h2>
                      <p>Kamera {active.name}</p>
                    </div>
                  </div>
                  <CountCards counts={activeCounts} />
                </section>
                <TrafficAnalytics
                  events={events.filter((event) => event.cameraId === active.id)}
                  totals={activeCounts}
                />
              </div>
              <aside>
                <div className="panel scene-panel">
                  <h2>Konteks kamera</h2>
                  <p>Sesuaikan pembacaan AI dengan lokasi kamera.</p>
                  <div className="scene-options">
                    <button
                      className={settings.sceneMode === "traffic" ? "active" : ""}
                      onClick={() =>
                        updateSettings(active.id, {
                          sceneMode: "traffic",
                          countClasses: [...CLASS_IDS],
                        })
                      }
                    >
                      Lalu lintas<small>Kendaraan + kecepatan</small>
                    </button>
                    <button
                      className={settings.sceneMode === "public" ? "active" : ""}
                      onClick={() =>
                        updateSettings(active.id, {
                          sceneMode: "public",
                          useCountingLine: false,
                          countClasses: ["orang"],
                        })
                      }
                    >
                      Ruang publik<small>Taman, halte, trotoar</small>
                    </button>
                    <button
                      className={settings.sceneMode === "indoor" ? "active" : ""}
                      onClick={() =>
                        updateSettings(active.id, {
                          sceneMode: "indoor",
                          useCountingLine: false,
                          countClasses: ["orang"],
                        })
                      }
                    >
                      Indoor<small>Lobi, ruang tunggu, mal</small>
                    </button>
                  </div>
                </div>
                <div className="panel mode-panel">
                  <h2>Mode penghitungan</h2>
                  <p>Mode ID otomatis aktif sebagai pilihan utama.</p>
                  <div className="mode-options">
                    <button
                      className={!settings.useCountingLine ? "active" : ""}
                      onClick={() =>
                        updateSettings(active.id, { useCountingLine: false })
                      }
                    >
                      ID otomatis<small>1 ID dihitung 1 kali</small>
                    </button>
                    <button
                      className={settings.useCountingLine ? "active" : ""}
                      onClick={() =>
                        updateSettings(active.id, { useCountingLine: true })
                      }
                    >
                      Pakai garis<small>Mode manual opsional</small>
                    </button>
                  </div>
                </div>
                <div className="panel">
                  <h2>Objek yang dihitung</h2>
                  <p>Matikan kategori yang tidak diperlukan.</p>
                  <div className="class-list">
                    {CLASS_IDS.map((id) => {
                      const on = settings.countClasses.includes(id);
                      return (
                        <button
                          className={on ? "on" : ""}
                          key={id}
                          onClick={() =>
                            updateSettings(active.id, {
                              countClasses: on
                                ? settings.countClasses.filter((x) => x !== id)
                                : [...settings.countClasses, id],
                            })
                          }
                        >
                          <span
                            style={{ background: on ? COLORS[id] : "#304452" }}
                          />
                          {CLASS_META[id].label}
                          <i>{on ? "✓" : ""}</i>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="panel">
                  <div className="range-head">
                    <h2>Ambang keyakinan</h2>
                    <strong>{Math.round(settings.confidence * 100)}%</strong>
                  </div>
                  <input
                    type="range"
                    min="30"
                    max="90"
                    value={settings.confidence * 100}
                    onChange={(e) =>
                      updateSettings(active.id, {
                        confidence: Number(e.target.value) / 100,
                      })
                    }
                  />
                  <p>Minimal 30% agar kotak palsu tidak memenuhi layar.</p>
                </div>
                <div className="panel calibration-panel">
                  <div className="range-head"><h2>Kalibrasi kamera</h2><strong>PER KAMERA</strong></div>
                  <p>AI membaca bentuk objek. Pilih sudut kamera agar ambang motor/orang disesuaikan.</p>
                  <label className="calibration-field">Profil sudut pandang
                    <select value={settings.viewProfile} onChange={(e)=>updateSettings(active.id,{viewProfile:e.target.value as CamSettings["viewProfile"]})}>
                      <option value="mixed">Campuran</option><option value="front">Dari depan</option><option value="rear">Dari belakang</option><option value="side">Dari samping</option><option value="top">Dari atas</option>
                    </select>
                  </label>
                  <label className="calibration-field">Jarak nyata (meter)
                    <input type="number" min="1" max="100" step="0.5" value={settings.calibrationMeters} onChange={(e)=>updateSettings(active.id,{calibrationMeters:Number(e.target.value)||1})}/>
                  </label>
                  <label className="calibration-field">Panjang referensi di video (pixel)
                    <input type="number" min="20" max="3000" step="5" value={settings.calibrationPixels} onChange={(e)=>updateSettings(active.id,{calibrationPixels:Number(e.target.value)||20})}/>
                  </label>
                  <small className="calibration-note">Meter/pixel hanya memengaruhi estimasi kecepatan, bukan jenis objek.</small>
                  <button className="secondary wide" onClick={()=>updateSettings(active.id,{calibrationMeters:10,calibrationPixels:250})}>Reset kalibrasi kamera</button>
                </div>
              </aside>
            </div>
          </div>
        )
      )}
      {view !== "wall" && (
        <footer data-testid="app-copyright">© D&apos;wirabuana 2026</footer>
      )}
      {addOpen && <AddCamera close={() => setAddOpen(false)} />}
      {calibrationOpen && <div className="modal-backdrop" onMouseDown={(e)=>e.target===e.currentTarget&&setCalibrationOpen(false)}><div className="modal calibration-modal"><button className="modal-close" onClick={()=>setCalibrationOpen(false)} aria-label="Tutup kalibrasi">×</button><span className="eyebrow">KAMERA {active.id} · KALIBRASI</span><h2>Profil sudut kamera</h2><p>AI mengenali bentuk objek. Profil ini menyesuaikan pembacaan untuk sudut berbeda.</p><label>Profil sudut pandang<select value={settings.viewProfile} onChange={(e)=>updateSettings(active.id,{viewProfile:e.target.value as CamSettings["viewProfile"]})}><option value="mixed">Campuran</option><option value="front">Dari depan</option><option value="rear">Dari belakang</option><option value="side">Dari samping</option><option value="top">Dari atas</option></select></label><label>Jarak nyata untuk kecepatan (meter)<input type="number" min="1" max="100" step="0.5" value={settings.calibrationMeters} onChange={(e)=>updateSettings(active.id,{calibrationMeters:Number(e.target.value)||1})}/></label><label>Panjang referensi di video (pixel)<input type="number" min="20" max="3000" step="5" value={settings.calibrationPixels} onChange={(e)=>updateSettings(active.id,{calibrationPixels:Number(e.target.value)||20})}/></label><small>Meter/pixel hanya memengaruhi estimasi kecepatan.</small><div className="modal-actions"><button className="secondary" onClick={()=>updateSettings(active.id,{viewProfile:"mixed",calibrationMeters:10,calibrationPixels:250})}>Reset</button><button className="primary" onClick={()=>setCalibrationOpen(false)}>Selesai</button></div></div></div>}
      {accuracyOpen && <div className="modal-backdrop" onMouseDown={(e)=>e.target===e.currentTarget&&setAccuracyOpen(false)}><div className="modal accuracy-modal"><button className="modal-close" onClick={()=>setAccuracyOpen(false)} aria-label="Tutup evaluasi">×</button><span className="eyebrow">D’VISION · EVALUASI</span><h2>Evaluasi akurasi AI</h2><p>Bandingkan sampling manual dengan hasil AI per kelas dan kondisi kamera.</p><AccuracyEvaluation /></div></div>}
      {accountOpen && <div className="modal-backdrop" onMouseDown={(e)=>e.target===e.currentTarget&&setAccountOpen(false)}><div className="account-modal"><button className="modal-close" onClick={()=>setAccountOpen(false)} aria-label="Tutup akun">×</button><AccountPanel /></div></div>}
    </main>
  );
}
