import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from "recharts";
import {
  Server,
  Play,
  Square,
  RotateCcw,
  Layers,
  Cpu,
  Zap,
  Gauge,
  Scale,
  Clock,
  Sliders,
  Activity,
  ArrowRightLeft,
  Dices,
  Info,
} from "lucide-react";
import DiagnosticsBanner from "../components/DiagnosticsBanner";

/**
 * VirtualClusterPage.jsx
 * Unlimited Virtual Many-Core Cluster Simulator (4 to 64 virtual cores)
 * with Stop/Replay controls, animated Virtual Task Dispatcher, Steal Arcs,
 * Core Rack Heatmap, Many-Core Gantt Timeline, and 5-Strategy Comparison.
 */

const STRATEGY_COLORS = {
  round_robin: "#e11d48",
  lpt: "#d97706",
  dynamic_queue: "#0284c7",
  guided_self: "#10b981",
  work_stealing: "#f97316",
};

const STRATEGY_NAMES = {
  round_robin: "Round-Robin",
  lpt: "Greedy LPT",
  dynamic_queue: "Dynamic Queue",
  guided_self: "Guided Self",
  work_stealing: "Work Stealing",
};

const TIER_COLORS = {
  light: "#2563eb",
  medium: "#f59e0b",
  heavy: "#e11d48",
};

const TOOLTIP_STYLE = {
  backgroundColor: "var(--bg-surface)",
  border: "1px solid var(--border-strong)",
  borderRadius: "8px",
  color: "var(--text-primary)",
  boxShadow: "var(--shadow-surface)",
};

export default function VirtualClusterPage({ theme }) {
  const [vConfig, setVConfig] = useState({
    num_cores: 16,
    task_count: 64,
    strategy: "work_stealing",
    pattern: "skewed",
    heterogeneous: false,
    steal_overhead_ms: 4.0,
    seed: 42,
  });

  const [playbackSpeed, setPlaybackSpeed] = useState("animated"); // animated | fast | instant
  const [simResult, setSimResult] = useState(null);
  const [compareResults, setCompareResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [playheadMs, setPlayheadMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [statusNote, setStatusNote] = useState(null);

  const rafRef = useRef(null);
  const abortRef = useRef(null);

  const isLight = theme === "light";
  const axisColor = isLight ? "#334155" : "#e2e8f0";
  const gridColor = isLight
    ? "rgba(15, 23, 42, 0.08)"
    : "rgba(148, 163, 184, 0.16)";

  const stopSimulation = (userStopped = false) => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setLoading(false);
    setIsPlaying(false);
    if (userStopped) {
      setStatusNote(`Simulation paused at ${Math.round(playheadMs)} ms.`);
    }
  };

  useEffect(() => () => stopSimulation(false), []);

  const startPlayback = (makespanMs, mode = playbackSpeed) => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setStatusNote(null);
    if (mode === "instant") {
      setPlayheadMs(makespanMs);
      setIsPlaying(false);
      return;
    }
    setIsPlaying(true);
    setPlayheadMs(0);
    const baseDuration = mode === "fast" ? 1100 : 3200;
    const durationTargetMs = Math.min(
      mode === "fast" ? 1500 : 4200,
      Math.max(baseDuration, makespanMs * (mode === "fast" ? 0.6 : 1.4))
    );
    const startWall = performance.now();

    const tick = () => {
      const elapsed = performance.now() - startWall;
      const frac = Math.min(1, elapsed / durationTargetMs);
      setPlayheadMs(frac * makespanMs);
      if (frac < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        setIsPlaying(false);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const runVirtualSim = async () => {
    stopSimulation(false);
    setLoading(true);
    setSelectedTaskId(null);
    setStatusNote(null);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/virtual-cluster/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(vConfig),
        signal: controller.signal,
      });
      const data = await res.json();
      setSimResult(data);
      startPlayback(data.metrics.makespan_ms, playbackSpeed);
    } catch (err) {
      if (err.name !== "AbortError") {
        setStatusNote("Failed to run virtual cluster simulation.");
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  };

  const runVirtualCompare = async () => {
    stopSimulation(false);
    setLoading(true);
    setStatusNote(null);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/virtual-cluster/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(vConfig),
        signal: controller.signal,
      });
      const data = await res.json();
      setCompareResults(data.results || []);
    } catch (err) {
      if (err.name !== "AbortError") {
        setStatusNote("Failed to compare virtual strategies.");
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  };

  useEffect(() => {
    runVirtualSim();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visibleTimeline = useMemo(() => {
    if (!simResult) return [];
    return simResult.timeline.filter((b) => b.start_ms <= playheadMs);
  }, [simResult, playheadMs]);

  const activeByCore = useMemo(() => {
    const map = {};
    if (!simResult) return map;
    for (const b of simResult.timeline) {
      if (b.start_ms <= playheadMs && b.end_ms >= playheadMs) {
        map[b.core_id] = b;
      }
    }
    return map;
  }, [simResult, playheadMs]);

  const virtualTaskStatuses = useMemo(() => {
    if (!simResult) return [];
    return [...simResult.timeline]
      .sort((a, b) => a.task_id.localeCompare(b.task_id))
      .map((b) => {
        let status = "queued";
        if (playheadMs >= b.end_ms) status = "completed";
        else if (playheadMs >= b.start_ms) status = "running";
        return { ...b, status };
      });
  }, [simResult, playheadMs]);

  const selectedTask = virtualTaskStatuses.find((t) => t.task_id === selectedTaskId);

  const recentSteals = useMemo(() => {
    if (!simResult) return [];
    return simResult.steals.filter(
      (s) => s.at_ms <= playheadMs && playheadMs - s.at_ms <= 260
    );
  }, [simResult, playheadMs]);

  const latestActiveBar = visibleTimeline[visibleTimeline.length - 1];
  const m = simResult?.metrics;
  const maxMs = m?.makespan_ms || 1000;

  const totalCores = simResult?.cores?.length || vConfig.num_cores;
  const channelCount = Math.min(16, totalCores);
  const svgWidth = 960;
  const svgHeight = 148;
  const hubX = svgWidth / 2;
  const hubY = 22;
  const coreY = 132;
  const getChannelX = (ch) => {
    if (channelCount === 1) return svgWidth / 2;
    const pad = 64;
    return pad + (ch / (channelCount - 1)) * (svgWidth - pad * 2);
  };
  const coreToChannel = (cid) => Math.floor((cid * channelCount) / totalCores);

  const channelBusy = useMemo(() => {
    const busy = Array(channelCount).fill(false);
    Object.keys(activeByCore).forEach((cidStr) => {
      const ch = coreToChannel(Number(cidStr));
      if (ch >= 0 && ch < channelCount) busy[ch] = true;
    });
    return busy;
  }, [activeByCore, channelCount, totalCores]);

  const completedCount = virtualTaskStatuses.filter((t) => t.status === "completed").length;
  const runningCount = virtualTaskStatuses.filter((t) => t.status === "running").length;
  const isBusy = loading || isPlaying;

  const diagMetrics = m
    ? {
        ...m,
        num_workers: m.num_cores,
        execution_mode: "virtual_cluster",
        per_worker: simResult.cores.map((c) => ({
          label: c.label,
          busy_ms: c.busy_ms,
        })),
      }
    : null;

  return (
    <div className="page-stack">
      {/* Configuration Surface */}
      <section className="surface-panel section-pad">
        <div className="section-header">
          <div className="section-title-group">
            <Server size={18} className="icon-accent" />
            <h2>Virtual Many-Core Cluster Configuration (Research Sandbox)</h2>
          </div>

          <div className="mode-switch-group">
            <span className="control-label-inline">Topology:</span>
            <div className="segmented-control">
              <button
                type="button"
                disabled={isBusy}
                className={!vConfig.heterogeneous ? "active" : ""}
                onClick={() => setVConfig((p) => ({ ...p, heterogeneous: false }))}
              >
                Homogeneous (1.0x)
              </button>
              <button
                type="button"
                disabled={isBusy}
                className={vConfig.heterogeneous ? "active" : ""}
                onClick={() => setVConfig((p) => ({ ...p, heterogeneous: true }))}
              >
                Heterogeneous (Big.LITTLE)
              </button>
            </div>
          </div>
        </div>

        <div className="virtual-controls-grid">
          <div className="control-item">
            <div className="control-label-row">
              <label>
                <Cpu size={14} /> Virtual Cores (4–64)
              </label>
              <span className="control-value-badge">{vConfig.num_cores} VCores</span>
            </div>
            <input
              type="range"
              min={4}
              max={64}
              step={2}
              disabled={isBusy}
              value={vConfig.num_cores}
              onChange={(e) =>
                setVConfig((p) => ({ ...p, num_cores: Number(e.target.value) }))
              }
            />
            <div className="preset-chips-row">
              {[8, 16, 32, 48, 64].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={isBusy}
                  className={`preset-chip ${vConfig.num_cores === n ? "active" : ""}`}
                  onClick={() => setVConfig((p) => ({ ...p, num_cores: n }))}
                >
                  {n} Cores
                </button>
              ))}
            </div>
          </div>

          <div className="control-item">
            <div className="control-label-row">
              <label>
                <Layers size={14} /> Virtual Tasks
              </label>
              <span className="control-value-badge">{vConfig.task_count} Tasks</span>
            </div>
            <input
              type="range"
              min={16}
              max={160}
              step={8}
              disabled={isBusy}
              value={vConfig.task_count}
              onChange={(e) =>
                setVConfig((p) => ({ ...p, task_count: Number(e.target.value) }))
              }
            />
            <div className="preset-chips-row">
              {[32, 64, 96, 128].map((t) => (
                <button
                  key={t}
                  type="button"
                  disabled={isBusy}
                  className={`preset-chip ${vConfig.task_count === t ? "active" : ""}`}
                  onClick={() => setVConfig((p) => ({ ...p, task_count: t }))}
                >
                  {t} Tasks
                </button>
              ))}
            </div>
          </div>

          <div className="control-item">
            <label className="control-label-plain">Scheduling Strategy</label>
            <select
              disabled={isBusy}
              value={vConfig.strategy}
              onChange={(e) =>
                setVConfig((p) => ({ ...p, strategy: e.target.value }))
              }
            >
              <option value="round_robin">Static Round-Robin</option>
              <option value="lpt">Greedy LPT (Speed-Aware)</option>
              <option value="dynamic_queue">Dynamic Work Queue</option>
              <option value="guided_self">Guided Self-Scheduling (GSS)</option>
              <option value="work_stealing">Dynamic Work Stealing</option>
            </select>

            <div className="control-label-row" style={{ marginTop: 6 }}>
              <label>
                <Sliders size={13} /> Steal Overhead
              </label>
              <span className="control-value-badge">{vConfig.steal_overhead_ms} ms</span>
            </div>
            <input
              type="range"
              min={0}
              max={20}
              step={1}
              disabled={isBusy}
              value={vConfig.steal_overhead_ms}
              onChange={(e) =>
                setVConfig((p) => ({
                  ...p,
                  steal_overhead_ms: Number(e.target.value),
                }))
              }
            />
          </div>

          <div className="control-item">
            <div className="control-label-row">
              <label>Workload Pattern</label>
              <button
                type="button"
                disabled={isBusy}
                className="mini-seed-btn"
                onClick={() =>
                  setVConfig((p) => ({
                    ...p,
                    seed: Math.floor(Math.random() * 900) + 10,
                  }))
                }
              >
                <Dices size={12} /> Seed #{vConfig.seed}
              </button>
            </div>
            <select
              disabled={isBusy}
              value={vConfig.pattern}
              onChange={(e) =>
                setVConfig((p) => ({ ...p, pattern: e.target.value }))
              }
            >
              <option value="skewed">Skewed (Heavy-Tail Stragglers)</option>
              <option value="uniform">Uniform (Equal Tasks)</option>
              <option value="burst">Burst (Heavy/Light Waves)</option>
            </select>

            <label className="control-label-plain" style={{ marginTop: 6 }}>
              Playback Mode
            </label>
            <select
              disabled={isBusy}
              value={playbackSpeed}
              onChange={(e) => setPlaybackSpeed(e.target.value)}
            >
              <option value="animated">Animated Playback (1x)</option>
              <option value="fast">Fast Playback (3x)</option>
              <option value="instant">Instant Compute</option>
            </select>
          </div>
        </div>

        <div className="virtual-actions-bar">
          {!isBusy ? (
            <>
              <button type="button" className="btn-primary" onClick={runVirtualSim}>
                <Play size={15} />
                <span>Simulate {vConfig.num_cores} Virtual Cores</span>
              </button>
              <button
                type="button"
                className="btn-secondary-accent"
                onClick={runVirtualCompare}
              >
                <Layers size={15} />
                <span>Compare All 5 on {vConfig.num_cores} Cores</span>
              </button>
              {simResult && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => startPlayback(maxMs, "animated")}
                  title="Replay the current cluster execution animation"
                >
                  <RotateCcw size={15} />
                  <span>Replay Animation</span>
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              className="btn-danger"
              onClick={() => stopSimulation(true)}
            >
              <Square size={15} />
              <span>Stop Simulation</span>
            </button>
          )}

          {isPlaying && (
            <span className="playback-badge num-tabular">
              Simulating: {Math.round(playheadMs)} / {Math.round(maxMs)} ms
            </span>
          )}
          {statusNote && !isPlaying && (
            <span className="status-note-pill">{statusNote}</span>
          )}
        </div>
      </section>

      {/* Virtual Cluster KPI Cards */}
      {m && (
        <section className="kpi-grid">
          <motion.div whileHover={{ y: -3 }} className="kpi-card surface-panel accent-sky">
            <div className="kpi-card-top">
              <span className="kpi-label">Cluster Makespan</span>
              <div className="kpi-icon-wrap">
                <Clock size={15} />
              </div>
            </div>
            <div className="kpi-value">{m.makespan_ms.toFixed(1)} ms</div>
            <div className="kpi-formula">
              Seq Baseline: {m.sequential_baseline_ms.toFixed(0)} ms
            </div>
          </motion.div>

          <motion.div whileHover={{ y: -3 }} className="kpi-card surface-panel accent-emerald">
            <div className="kpi-card-top">
              <span className="kpi-label">Virtual Speedup</span>
              <div className="kpi-icon-wrap">
                <Zap size={15} />
              </div>
            </div>
            <div className="kpi-value">{m.speedup.toFixed(2)}x</div>
            <div className="kpi-formula">Across {m.num_cores} virtual cores</div>
          </motion.div>

          <motion.div whileHover={{ y: -3 }} className="kpi-card surface-panel accent-violet">
            <div className="kpi-card-top">
              <span className="kpi-label">Cluster Efficiency</span>
              <div className="kpi-icon-wrap">
                <Gauge size={15} />
              </div>
            </div>
            <div className="kpi-value">{m.efficiency_pct.toFixed(1)}%</div>
            <div className="kpi-formula">
              {m.heterogeneous ? "Speed-weighted capacity" : `S / ${m.num_cores} cores`}
            </div>
          </motion.div>

          <motion.div whileHover={{ y: -3 }} className="kpi-card surface-panel accent-amber">
            <div className="kpi-card-top">
              <span className="kpi-label">Avg Core Util</span>
              <div className="kpi-icon-wrap">
                <Cpu size={15} />
              </div>
            </div>
            <div className="kpi-value">{m.avg_utilization_pct.toFixed(1)}%</div>
            <div className="kpi-formula">Mean busy / makespan</div>
          </motion.div>

          <motion.div
            whileHover={{ y: -3 }}
            className={`kpi-card surface-panel accent-${
              m.balance_score_pct >= 80
                ? "emerald"
                : m.balance_score_pct < 50
                ? "rose"
                : "amber"
            }`}
          >
            <div className="kpi-card-top">
              <span className="kpi-label">Balance Score</span>
              <div className="kpi-icon-wrap">
                <Scale size={15} />
              </div>
            </div>
            <div className="kpi-value">{m.balance_score_pct.toFixed(1)}%</div>
            <div className="kpi-formula">
              IF: {m.imbalance_factor} · Steals: {m.steals_count}
            </div>
          </motion.div>
        </section>
      )}

      {diagMetrics && <DiagnosticsBanner metrics={diagMetrics} />}

      {/* Virtual Task Dispatcher & Cluster Topology */}
      {simResult && (
        <section className="topology-panel surface-panel">
          <div className="section-header">
            <div className="section-title-group">
              <Activity size={16} className="icon-accent" />
              <h2>Virtual Task Dispatcher &amp; Cluster Bus</h2>
              <span className="strategy-pill-live">
                {vConfig.strategy.replace("_", " ")} · {totalCores} VCores
              </span>
            </div>
            <div className="legend-row">
              <span className="legend-item">
                <span className="dot dot-light" /> Light
              </span>
              <span className="legend-item">
                <span className="dot dot-medium" /> Medium
              </span>
              <span className="legend-item">
                <span className="dot dot-heavy" /> Heavy
              </span>
              <span className="legend-item">
                <span className="dot dot-steal" /> Stolen
              </span>
            </div>
          </div>

          <div className="task-queue-strip">
            <div className="queue-strip-meta">
              <span className="queue-label">Virtual Task Pool (Click any task to inspect)</span>
              <span className="queue-counts">
                {completedCount}/{virtualTaskStatuses.length} Done · {runningCount} Running
              </span>
            </div>
            <div className="task-pills-row">
              {virtualTaskStatuses.slice(0, 80).map((t) => (
                <button
                  key={t.task_id}
                  type="button"
                  onClick={() =>
                    setSelectedTaskId((cur) => (cur === t.task_id ? null : t.task_id))
                  }
                  className={`task-pill tier-${t.size_tier} status-${t.status} ${
                    selectedTaskId === t.task_id ? "is-selected-pill" : ""
                  }`}
                  title={`${t.task_id} → VC${String(t.core_id).padStart(2, "0")} (${t.duration_ms}ms)`}
                >
                  {t.task_id}
                </button>
              ))}
              {virtualTaskStatuses.length > 80 && (
                <span className="wmix-chip">+{virtualTaskStatuses.length - 80} more</span>
              )}
            </div>

            {selectedTask && (
              <div className="task-inspector-strip">
                <Info size={14} className="icon-accent" />
                <span>
                  <strong>{selectedTask.task_id}</strong> → Assigned to{" "}
                  <strong>VC{String(selectedTask.core_id).padStart(2, "0")}</strong> · Tier:{" "}
                  <strong>{selectedTask.size_tier}</strong> (W:{selectedTask.weight}) · Window:{" "}
                  <span className="num-tabular">
                    {selectedTask.start_ms}ms → {selectedTask.end_ms}ms ({selectedTask.duration_ms}ms)
                  </span>
                  {selectedTask.was_stolen &&
                    ` · Stolen from VC${String(selectedTask.stolen_from).padStart(2, "0")}`}
                </span>
              </div>
            )}
          </div>

          {latestActiveBar && (
            <div className="live-ticker-bar">
              <span className="ticker-badge">VIRTUAL DISPATCH</span>
              <span className="ticker-text">
                VC{String(latestActiveBar.core_id).padStart(2, "0")} executing{" "}
                <strong>{latestActiveBar.task_id}</strong> ({latestActiveBar.size_tier}, W:
                {latestActiveBar.weight})
                {latestActiveBar.was_stolen
                  ? ` — stolen from VC${String(latestActiveBar.stolen_from).padStart(2, "0")}`
                  : ""}
              </span>
              <span className="ticker-time num-tabular">
                {Math.round(playheadMs)} ms
              </span>
            </div>
          )}

          <div className="topology-svg-wrap">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              preserveAspectRatio="none"
              className="topology-svg"
            >
              <defs>
                <linearGradient id="vStealGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#e11d48" />
                  <stop offset="50%" stopColor="#f97316" />
                  <stop offset="100%" stopColor="#2563eb" />
                </linearGradient>
              </defs>

              <rect
                x={hubX - 122}
                y={4}
                width={244}
                height={28}
                rx={14}
                className={`hub-node ${isPlaying ? "is-active" : ""}`}
              />
              <text x={hubX} y={22} textAnchor="middle" className="hub-label">
                VIRTUAL TASK DISPATCHER
              </text>

              {Array.from({ length: channelCount }, (_, ch) => {
                const cx = getChannelX(ch);
                const pathD = `M ${hubX} ${hubY + 10} C ${hubX} 72, ${cx} 65, ${cx} ${coreY}`;
                const busy = channelBusy[ch];
                return (
                  <g key={`vch-${ch}`}>
                    <path
                      d={pathD}
                      className={`conduit-path ${busy ? "is-busy" : ""}`}
                    />
                    <circle
                      cx={cx}
                      cy={coreY}
                      r={4.2}
                      className={`conduit-node ${busy ? "is-busy" : ""}`}
                    />
                    {busy && isPlaying && (
                      <circle r={4.5} fill={TIER_COLORS.medium}>
                        <animateMotion dur="0.55s" repeatCount="indefinite" path={pathD} />
                      </circle>
                    )}
                  </g>
                );
              })}

              {recentSteals.map((s) => {
                const ch1 = coreToChannel(s.from_core);
                const ch2 = coreToChannel(s.to_core);
                const x1 = getChannelX(ch1);
                const x2 = getChannelX(ch2);
                const midX = (x1 + x2) / 2;
                const arcH = Math.max(38, Math.abs(x2 - x1) * 0.25);
                const ctrlY = coreY - arcH;
                const stealPath = `M ${x1} ${coreY - 4} Q ${midX} ${ctrlY} ${x2} ${coreY - 4}`;
                return (
                  <g key={`vs-${s.task_id}-${s.to_core}`}>
                    <path
                      d={stealPath}
                      fill="none"
                      stroke="url(#vStealGrad)"
                      strokeWidth={2.4}
                      strokeDasharray="6 5"
                      className="steal-arc-path"
                    />
                    <text x={midX} y={ctrlY + 12} textAnchor="middle" className="steal-arc-label">
                      STOLE {s.task_id}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {simResult.steals.length > 0 && (
            <div className="steal-feed" style={{ marginTop: 6 }}>
              <div className="steal-feed-title">
                <ArrowRightLeft size={14} />
                <span>Virtual Cluster Work-Stealing ({simResult.steals.length} steals)</span>
              </div>
              <div className="steal-chips">
                {simResult.steals.slice(0, 10).map((ev, i) => (
                  <span key={`${ev.task_id}-${i}`} className="steal-chip">
                    VC{String(ev.to_core).padStart(2, "0")} stole{" "}
                    <strong>{ev.task_id}</strong> from VC
                    {String(ev.from_core).padStart(2, "0")} ({Math.round(ev.at_ms)}ms)
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Virtual Core Rack Heatmap */}
      {simResult && (
        <section className="surface-panel section-pad">
          <div className="section-header">
            <div className="section-title-group">
              <Cpu size={16} className="icon-accent" />
              <h2>
                Virtual Core Rack ({simResult.cores.length} Cores ·{" "}
                {vConfig.heterogeneous ? "Big.LITTLE Mixed" : "Homogeneous"})
              </h2>
            </div>
            <span className="gantt-subtitle">
              Real-time node occupancy &amp; per-core utilization heatmap
            </span>
          </div>

          <div className="vcore-rack-grid">
            {simResult.cores.map((vc) => {
              const activeTask = activeByCore[vc.core_id];
              const isFast = vc.speed > 1.0;
              return (
                <motion.div
                  key={vc.core_id}
                  layout
                  whileHover={{ y: -2 }}
                  className={`vcore-tile ${activeTask ? "is-busy" : ""} ${
                    isFast ? "is-pcore" : ""
                  }`}
                  title={`${vc.label} (${vc.tier})\nTasks: ${vc.tasks_completed} | Stolen: ${vc.stolen_tasks}\nBusy: ${vc.busy_ms}ms | Util: ${vc.utilization_pct}%`}
                >
                  <div className="vcore-tile-top">
                    <span className="vcore-id">{vc.label}</span>
                    {isFast && <span className="pcore-tag">2x</span>}
                  </div>
                  <div className="vcore-task-pill">
                    {activeTask ? (
                      <span className={`vcore-active tier-${activeTask.size_tier}`}>
                        {activeTask.task_id}
                      </span>
                    ) : (
                      <span className="vcore-util num-tabular">
                        {vc.utilization_pct}%
                      </span>
                    )}
                  </div>
                  <div className="vcore-bar-bg">
                    <div
                      className="vcore-bar-fill"
                      style={{ width: `${vc.utilization_pct}%` }}
                    />
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>
      )}

      {/* Scrollable Many-Core Virtual Gantt Chart */}
      {simResult && (
        <section className="surface-panel section-pad">
          <div className="section-header">
            <div className="section-title-group">
              <h2>Virtual Cluster Gantt Timeline ({simResult.cores.length} Lanes)</h2>
            </div>
            <span className="gantt-subtitle">
              {simResult.steals.length} cross-core steals · Scrollable lane matrix
            </span>
          </div>

          <div className="vgantt-scroll-box">
            {simResult.cores.map((vc) => {
              const bars = visibleTimeline.filter((b) => b.core_id === vc.core_id);
              return (
                <div key={vc.core_id} className="vgantt-row">
                  <div className="vgantt-label">
                    {vc.label}
                    {vc.speed > 1 ? " 2x" : ""}
                  </div>
                  <div className="vgantt-track">
                    {bars.map((b) => {
                      const leftPct = (b.start_ms / maxMs) * 100;
                      const curEnd = Math.min(b.end_ms, playheadMs);
                      const widthPct = Math.max(
                        0.6,
                        ((curEnd - b.start_ms) / maxMs) * 100
                      );
                      return (
                        <div
                          key={b.task_id}
                          className={`gantt-bar tier-${b.size_tier} ${
                            b.was_stolen ? "was-stolen" : ""
                          }`}
                          style={{
                            left: `${leftPct}%`,
                            width: `${Math.min(100 - leftPct, widthPct)}%`,
                          }}
                          title={`${b.task_id} on ${vc.label}${
                            b.was_stolen
                              ? ` (Stolen from VC${String(b.stolen_from).padStart(2, "0")})`
                              : ""
                          }\n${b.start_ms}ms → ${b.end_ms}ms (${b.duration_ms}ms)`}
                        >
                          <span className="gantt-bar-text">{b.task_id}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Multi-Strategy Virtual Comparison Charts & Summary Table */}
      {compareResults.length > 0 && (
        <section className="surface-panel section-pad">
          <div className="section-header">
            <div className="section-title-group">
              <h2>
                Strategy Comparison on {vConfig.num_cores} Virtual Cores (
                {vConfig.task_count} {vConfig.pattern} tasks)
              </h2>
            </div>
          </div>

          <div className="charts-grid two-by-two">
            <div className="chart-card">
              <h3 className="chart-title">Virtual Makespan (ms) — Lower is Faster</h3>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart
                  data={compareResults.map((r) => ({
                    ...r,
                    name: STRATEGY_NAMES[r.strategy] || r.strategy,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="name" stroke={axisColor} fontSize={12} />
                  <YAxis stroke={axisColor} fontSize={12} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    itemStyle={{ color: "var(--text-primary)" }}
                    labelStyle={{ color: "var(--text-primary)", fontWeight: 700 }}
                  />
                  <Bar dataKey="makespan_ms" name="Makespan (ms)" radius={[6, 6, 0, 0]}>
                    {compareResults.map((r) => (
                      <Cell
                        key={r.strategy}
                        fill={STRATEGY_COLORS[r.strategy] || "#2563eb"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="chart-card">
              <h3 className="chart-title">Speedup &amp; Load Balance Score</h3>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart
                  data={compareResults.map((r) => ({
                    ...r,
                    name: STRATEGY_NAMES[r.strategy] || r.strategy,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="name" stroke={axisColor} fontSize={12} />
                  <YAxis stroke={axisColor} fontSize={12} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    itemStyle={{ color: "var(--text-primary)" }}
                    labelStyle={{ color: "var(--text-primary)", fontWeight: 700 }}
                  />
                  <Bar dataKey="speedup" name="Speedup (x)" fill="#2563eb" radius={[6, 6, 0, 0]} />
                  <Bar
                    dataKey="balance_score_pct"
                    name="Balance Score %"
                    fill="#f97316"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="benchmark-table-wrap">
            <table className="benchmark-table">
              <thead>
                <tr>
                  <th>Strategy</th>
                  <th>VCores</th>
                  <th>Makespan</th>
                  <th>Speedup</th>
                  <th>Efficiency</th>
                  <th>Avg Util</th>
                  <th>Balance</th>
                  <th>Steals</th>
                </tr>
              </thead>
              <tbody>
                {compareResults.map((r) => (
                  <tr key={r.strategy}>
                    <td>
                      <span className="table-strat-cell">
                        <span
                          className="strat-color-dot"
                          style={{ background: STRATEGY_COLORS[r.strategy] }}
                        />
                        {STRATEGY_NAMES[r.strategy] || r.strategy}
                      </span>
                    </td>
                    <td>{r.num_cores}</td>
                    <td>
                      <strong>{r.makespan_ms.toFixed(1)} ms</strong>
                    </td>
                    <td className="text-emerald">
                      <strong>{r.speedup.toFixed(2)}x</strong>
                    </td>
                    <td>{r.efficiency_pct.toFixed(1)}%</td>
                    <td>{r.avg_utilization_pct.toFixed(1)}%</td>
                    <td>
                      <span
                        className={`score-pill ${
                          r.balance_score_pct >= 80
                            ? "good"
                            : r.balance_score_pct < 50
                            ? "bad"
                            : "mid"
                        }`}
                      >
                        {r.balance_score_pct.toFixed(1)}%
                      </span>
                    </td>
                    <td>{r.steals_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
