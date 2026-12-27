import React, { useState } from "react";
import { Zap, Activity, ArrowRightLeft, Info } from "lucide-react";

/**
 * TopologyCanvas.jsx
 * Owner: Haris Rasheed (23021519-120) - Frontend & Live Visualization Lead
 */

const TIER_COLORS = {
  light: "#0ea5e9",
  medium: "#f59e0b",
  heavy: "#e11d48",
};

export default function TopologyCanvas({
  tasks,
  workers,
  packetFlows,
  stealArcs,
  stealLog,
  eventTrace,
  activeStrategy,
  runState,
  lastMetrics,
}) {
  const [selectedTaskId, setSelectedTaskId] = useState(null);

  const count = Math.max(1, workers.length);
  const svgWidth = 960;
  const svgHeight = 148;
  const hubX = svgWidth / 2;
  const hubY = 22;
  const coreY = 132;

  const getCoreX = (idx) => {
    if (count === 1) return svgWidth / 2;
    const padding = 78;
    const usable = svgWidth - padding * 2;
    return padding + (idx / (count - 1)) * usable;
  };

  const completedTasks = tasks.filter((t) => t.status === "completed").length;
  const queuedTasks = tasks.filter((t) => t.status === "queued").length;
  const lightCount = tasks.filter((t) => t.size_tier === "light").length;
  const medCount = tasks.filter((t) => t.size_tier === "medium").length;
  const heavyCount = tasks.filter((t) => t.size_tier === "heavy").length;
  const totalWeight = tasks.reduce((acc, t) => acc + (t.weight || 0), 0);
  const selectedTask = tasks.find((t) => t.id === selectedTaskId);
  const latestEvent = eventTrace?.[0];

  return (
    <section className="topology-panel surface-panel">
      <div className="section-header">
        <div className="section-title-group">
          <Activity size={16} className="icon-accent" />
          <h2>Live Task Dispatch &amp; Core Topology</h2>
          <span className="strategy-pill-live">{activeStrategy.replace("_", " ")}</span>
        </div>

        <div className="legend-row">
          <span className="legend-item">
            <span className="dot dot-light" /> Light
          </span>
          <span className="legend-item">
            <span className="dot dot-medium" /> Medium
          </span>
          <span className="legend-item">
            <span className="dot dot-heavy" /> Heavy Straggler
          </span>
          <span className="legend-item">
            <span className="dot dot-steal" /> Stolen Task
          </span>
        </div>
      </div>

      {/* Task Queue Strip */}
      <div className="task-queue-strip">
        <div className="queue-strip-meta">
          <div className="workload-summary-chips">
            <span className="queue-label">Task Queue</span>
            {tasks.length > 0 && (
              <>
                <span className="wmix-chip">L:{lightCount} · M:{medCount} · H:{heavyCount}</span>
                <span className="wmix-chip">Total Weight: {totalWeight}</span>
              </>
            )}
          </div>
          <span className="queue-counts">
            {completedTasks}/{tasks.length} Done · {queuedTasks} Queued
          </span>
        </div>
        <div className="task-pills-row">
          {tasks.length === 0 ? (
            <span className="empty-hint">
              Click <strong>Run Strategy</strong> or <strong>Compare All 6</strong> to stream tasks live across CPU cores.
            </span>
          ) : (
            tasks.map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={() =>
                  setSelectedTaskId((cur) => (cur === task.id ? null : task.id))
                }
                className={`task-pill tier-${task.size_tier} status-${task.status} ${
                  selectedTaskId === task.id ? "is-selected-pill" : ""
                }`}
                title={`${task.id} · Weight ${task.weight} (${task.size_tier})`}
              >
                {task.id}
              </button>
            ))
          )}
        </div>

        {selectedTask && (
          <div className="task-inspector-strip">
            <Info size={14} className="icon-accent" />
            <span>
              <strong>{selectedTask.id}</strong> · Type:{" "}
              <code>{selectedTask.type}</code> · Weight:{" "}
              <strong>{selectedTask.weight}</strong> ({selectedTask.size_tier}) · Status:{" "}
              <strong>{selectedTask.status}</strong>
              {selectedTask.workerId !== null && ` on Core ${selectedTask.workerId}`}
              {selectedTask.durationMs && ` · Duration: ${selectedTask.durationMs}ms`}
              {selectedTask.result && ` · Output: ${selectedTask.result}`}
            </span>
          </div>
        )}
      </div>

      {/* Live Micro-Event Ticker */}
      {latestEvent && (
        <div className="live-ticker-bar">
          <span className="ticker-badge">LIVE EVENT</span>
          <span className="ticker-text">{latestEvent.summary}</span>
          <span className="ticker-time num-tabular">
            {Number(latestEvent.atMs || 0).toFixed(1)} ms
          </span>
        </div>
      )}

      {/* Animated SVG Dispatch & Work-Stealing Conduit Layer */}
      <div className="topology-svg-wrap">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          preserveAspectRatio="none"
          className="topology-svg"
        >
          <defs>
            <linearGradient id="steal-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#e11d48" />
              <stop offset="50%" stopColor="#8b5cf6" />
              <stop offset="100%" stopColor="#3b82f6" />
            </linearGradient>
          </defs>

          <rect
            x={hubX - 106}
            y={4}
            width={212}
            height={28}
            rx={14}
            className={`hub-node ${runState !== "idle" ? "is-active" : ""}`}
          />
          <text x={hubX} y={22} textAnchor="middle" className="hub-label">
            TASK DISPATCHER
          </text>

          {workers.map((w) => {
            const cx = getCoreX(w.id);
            const pathD = `M ${hubX} ${hubY + 10} C ${hubX} 72, ${cx} 65, ${cx} ${coreY}`;
            const isBusy = w.status === "busy";
            return (
              <g key={`conduit-${w.id}`}>
                <path
                  d={pathD}
                  className={`conduit-path ${isBusy ? "is-busy" : ""}`}
                />
                <circle
                  cx={cx}
                  cy={coreY}
                  r={4.5}
                  className={`conduit-node ${isBusy ? "is-busy" : ""}`}
                />
              </g>
            );
          })}

          {packetFlows.map((pkt) => {
            const cx = getCoreX(pkt.workerId);
            const pathD = `M ${hubX} ${hubY + 10} C ${hubX} 72, ${cx} 65, ${cx} ${coreY}`;
            const color = pkt.wasStolen
              ? "#8b5cf6"
              : TIER_COLORS[pkt.sizeTier] || "#3b82f6";
            return (
              <g key={pkt.id}>
                <circle r={5.5} fill={color}>
                  <animateMotion dur="0.5s" repeatCount="1" path={pathD} fill="freeze" />
                </circle>
              </g>
            );
          })}

          {stealArcs.map((arc) => {
            const x1 = getCoreX(arc.from);
            const x2 = getCoreX(arc.to);
            const midX = (x1 + x2) / 2;
            const arcHeight = Math.max(40, Math.abs(x2 - x1) * 0.24);
            const controlY = coreY - arcHeight;
            const stealPath = `M ${x1} ${coreY - 4} Q ${midX} ${controlY} ${x2} ${coreY - 4}`;
            return (
              <g key={arc.id}>
                <path
                  d={stealPath}
                  fill="none"
                  stroke="url(#steal-grad)"
                  strokeWidth={2.5}
                  strokeDasharray="6 5"
                  className="steal-arc-path"
                />
                <circle r={5.5} fill="#8b5cf6">
                  <animateMotion dur="0.6s" repeatCount="1" path={stealPath} fill="freeze" />
                </circle>
                <text
                  x={midX}
                  y={controlY + 13}
                  textAnchor="middle"
                  className="steal-arc-label"
                >
                  STOLE {arc.taskId}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Live Worker Core Cards Grid */}
      <div
        className="workers-grid"
        style={{ gridTemplateColumns: `repeat(${Math.min(count, 4)}, minmax(0, 1fr))` }}
      >
        {workers.map((w) => {
          const summary = lastMetrics?.per_worker?.find((pw) => pw.worker_id === w.id);
          const utilPct = summary ? summary.utilization_pct : null;
          const isBusy = w.status === "busy";
          const recentlyStole = Date.now() - w.lastStealAt < 1400;

          return (
            <div
              key={w.id}
              className={`worker-card ${isBusy ? "is-busy" : ""} ${
                recentlyStole ? "just-stole" : ""
              }`}
            >
              <div className="worker-card-header">
                <div className="worker-title">
                  <span className={`core-index-badge ${isBusy ? "active" : ""}`}>
                    C{w.id}
                  </span>
                  <span>Core {w.id}</span>
                  {w.pid && <span className="pid-badge">PID {w.pid}</span>}
                </div>
                <span className={`worker-badge ${isBusy ? "busy" : "idle"}`}>
                  {isBusy ? "ACTIVE" : w.status === "finished" ? "DONE" : "IDLE"}
                </span>
              </div>

              <div className="worker-current-task">
                {w.currentTask ? (
                  <div className={`active-task-box tier-${w.currentTask.size_tier}`}>
                    <span className="active-task-id">
                      {w.currentTask.wasStolen && <Zap size={12} className="steal-icon" />}
                      {w.currentTask.id}
                    </span>
                    <span className="active-task-weight">
                      W:{w.currentTask.weight} · {w.currentTask.size_tier}
                    </span>
                  </div>
                ) : (
                  <div className="idle-task-box">Standby</div>
                )}
              </div>

              <div className="worker-stats-row">
                <span>
                  Done: <strong>{w.completedCount}</strong>
                </span>
                <span>
                  Stolen: <strong>{w.stolenCount}</strong>
                </span>
                <span>
                  Busy: <strong>{Math.round(w.busyMs)}ms</strong>
                </span>
              </div>

              <div className="worker-util-bar-bg">
                <div
                  className="worker-util-bar-fill"
                  style={{
                    width: `${utilPct !== null ? utilPct : isBusy ? 72 : w.completedCount > 0 ? 55 : 0}%`,
                  }}
                />
              </div>
              {utilPct !== null && (
                <div className="worker-util-caption">Utilization: {utilPct}%</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Work-Stealing Live Feed */}
      {stealLog.length > 0 && (
        <div className="steal-feed">
          <div className="steal-feed-title">
            <ArrowRightLeft size={14} />
            <span>Dynamic Work-Stealing Events ({stealLog.length})</span>
          </div>
          <div className="steal-chips">
            {stealLog.slice(0, 8).map((ev, i) => (
              <span key={`${ev.taskId}-${i}`} className="steal-chip">
                <Zap size={11} className="steal-icon" />
                Core {ev.to} stole <strong>{ev.taskId}</strong> from Core {ev.from} ({Math.round(ev.atMs)}ms)
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
