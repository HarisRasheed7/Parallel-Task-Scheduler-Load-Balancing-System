import React, { useMemo } from "react";
import { BarChart3, Zap } from "lucide-react";

/**
 * GanttTimeline.jsx
 * Owner: Haris Rasheed (23021519-120) - Frontend & Live Visualization Lead
 */
export default function GanttTimeline({
  timeline,
  workerCount,
  liveElapsedMs,
  lastMetrics,
  runState,
}) {
  const maxTimeMs = useMemo(() => {
    const barMax = timeline.reduce(
      (acc, b) => Math.max(acc, b.end_ms ?? liveElapsedMs),
      0
    );
    const metricMax = lastMetrics?.makespan_ms || 0;
    return Math.max(250, barMax, metricMax, runState !== "idle" ? liveElapsedMs : 0);
  }, [timeline, liveElapsedMs, lastMetrics, runState]);

  const rows = useMemo(() => {
    const grouped = Array.from({ length: Math.max(1, workerCount) }, () => []);
    for (const bar of timeline) {
      if (bar.worker_id >= 0 && bar.worker_id < grouped.length) {
        grouped[bar.worker_id].push(bar);
      }
    }
    return grouped;
  }, [timeline, workerCount]);

  const ticks = useMemo(() => {
    const steps = 5;
    return Array.from({ length: steps + 1 }, (_, i) =>
      Math.round((maxTimeMs * i) / steps)
    );
  }, [maxTimeMs]);

  return (
    <section className="gantt-panel surface-panel">
      <div className="section-header">
        <div className="section-title-group">
          <BarChart3 size={15} className="icon-accent" />
          <h2>Parallel Execution Gantt Timeline</h2>
        </div>
        <span className="gantt-subtitle">
          Compare idle straggler gaps (Round-Robin) vs. balanced lanes (Dynamic / Work Stealing)
        </span>
      </div>

      <div className="gantt-chart-wrap">
        <div className="gantt-axis-row">
          <div className="gantt-row-label">Worker</div>
          <div className="gantt-axis-track">
            {ticks.map((t, idx) => (
              <span
                key={idx}
                className="gantt-tick"
                style={{ left: `${(idx / (ticks.length - 1)) * 100}%` }}
              >
                {t}ms
              </span>
            ))}
          </div>
        </div>

        <div className="gantt-lanes">
          {rows.map((bars, workerId) => (
            <div key={workerId} className="gantt-lane-row">
              <div className="gantt-row-label">Core {workerId}</div>
              <div className="gantt-lane-track">
                {ticks.map((_, idx) => (
                  <span
                    key={idx}
                    className="gantt-gridline"
                    style={{ left: `${(idx / (ticks.length - 1)) * 100}%` }}
                  />
                ))}

                {bars.map((bar) => {
                  const endVal = bar.running
                    ? Math.max(bar.start_ms + 8, liveElapsedMs)
                    : bar.end_ms;
                  const leftPct = Math.min(99, (bar.start_ms / maxTimeMs) * 100);
                  const widthPct = Math.max(
                    1.1,
                    ((endVal - bar.start_ms) / maxTimeMs) * 100
                  );

                  return (
                    <div
                      key={`${bar.task_id}-${workerId}`}
                      className={`gantt-bar tier-${bar.size_tier} ${
                        bar.running ? "is-running" : ""
                      } ${bar.was_stolen ? "was-stolen" : ""}`}
                      style={{
                        left: `${leftPct}%`,
                        width: `${Math.min(100 - leftPct, widthPct)}%`,
                      }}
                      title={`${bar.task_id} | Core ${workerId}${
                        bar.was_stolen ? ` (Stolen from Core ${bar.stolen_from})` : ""
                      }\nWeight: ${bar.weight} (${bar.size_tier})\nStart: ${bar.start_ms}ms | Duration: ${
                        bar.duration_ms ? `${bar.duration_ms}ms` : "running..."
                      }${bar.result ? `\nResult: ${bar.result}` : ""}`}
                    >
                      <span className="gantt-bar-text">
                        {bar.was_stolen && <Zap size={10} />}
                        {bar.task_id}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
