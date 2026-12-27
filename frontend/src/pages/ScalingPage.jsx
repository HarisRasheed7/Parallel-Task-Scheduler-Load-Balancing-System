import React, { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { TrendingUp, Play, Square, Sliders } from "lucide-react";

/**
 * ScalingPage.jsx
 * Owner: Haris Rasheed (23021519-120) - Frontend & Live Visualization Lead
 *
 * Empirical Core Scaling (1..N workers) & Interactive Amdahl's Law Simulator.
 */
export default function ScalingPage({
  config,
  maxWorkers,
  runState,
  scalingProgress,
  scalingResults,
  scalingStrategy,
  theme,
  onRunScalingStudy,
  onCancel,
}) {
  const [selectedStrat, setSelectedStrat] = useState(
    config.strategy === "sequential" ? "work_stealing" : config.strategy
  );
  const [parallelFraction, setParallelFraction] = useState(0.9);
  const isBusy = runState !== "idle";

  const isLight = theme === "light";
  const axisColor = isLight ? "#334155" : "#cbd5e1";
  const gridColor = isLight
    ? "rgba(15, 23, 42, 0.08)"
    : "rgba(148, 163, 184, 0.14)";

  const amdahlChartData = useMemo(() => {
    const nMax = Math.max(4, maxWorkers);
    const points = [];
    for (let n = 1; n <= nMax; n++) {
      const amdahl = 1 / ((1 - parallelFraction) + parallelFraction / n);
      const measured = scalingResults.find((r) => r.workers === n);
      points.push({
        cores: `${n} Core${n > 1 ? "s" : ""}`,
        workers: n,
        ideal: n,
        amdahl: Number(amdahl.toFixed(2)),
        measured: measured ? Number(measured.speedup.toFixed(2)) : null,
      });
    }
    return points;
  }, [maxWorkers, parallelFraction, scalingResults]);

  const maxTheoreticalSpeedup = (1 / (1 - parallelFraction)).toFixed(2);

  return (
    <div className="page-stack">
      <div className="page-intro-bar surface-panel">
        <div>
          <h2 className="page-heading">Core Scaling &amp; Amdahl&apos;s Law Lab</h2>
          <p className="page-lead">
            Sweep worker count from 1 to {maxWorkers} cores using real CPU tasks and compare measured speedup against Amdahl&apos;s theoretical curve.
          </p>
        </div>

        <div className="page-intro-actions">
          <select
            disabled={isBusy}
            value={selectedStrat}
            onChange={(e) => setSelectedStrat(e.target.value)}
            aria-label="Scaling strategy"
          >
            <option value="work_stealing">Work Stealing</option>
            <option value="guided_self">Guided Self-Scheduling</option>
            <option value="dynamic_queue">Dynamic Work Queue</option>
            <option value="lpt">Greedy LPT</option>
            <option value="round_robin">Static Round-Robin</option>
          </select>

          {!isBusy ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() =>
                onRunScalingStudy({
                  strategy: selectedStrat,
                  max_workers: maxWorkers,
                  task_count: config.task_count,
                  task_type: config.task_type,
                  pattern: config.pattern,
                  execution_mode: config.execution_mode,
                  seed: config.seed,
                })
              }
            >
              <Play size={15} />
              <span>Run 1 → {maxWorkers} Core Sweep</span>
            </button>
          ) : (
            <button type="button" className="btn-danger" onClick={onCancel}>
              <Square size={15} />
              <span>
                {scalingProgress
                  ? `Stop (${scalingProgress.stepIndex + 1}/${scalingProgress.totalRuns})`
                  : "Stop"}
              </span>
            </button>
          )}
        </div>
      </div>

      {scalingProgress && (
        <div className="benchmark-progress-banner surface-panel">
          <span>
            Scaling Sweep ({scalingStrategy}) — Testing{" "}
            <strong className="num-tabular">{scalingProgress.workers} Worker(s)</strong> (Step{" "}
            {scalingProgress.stepIndex + 1}/{scalingProgress.totalRuns})
          </span>
          <div className="benchmark-progress-track">
            <div
              className="benchmark-progress-fill"
              style={{
                width: `${
                  ((scalingProgress.stepIndex + 1) / scalingProgress.totalRuns) * 100
                }%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Amdahl Interactive Controls + Chart */}
      <section className="surface-panel section-pad">
        <div className="section-header">
          <div className="section-title-group">
            <TrendingUp size={17} className="icon-accent" />
            <h2>Speedup Scaling Curve: Ideal vs. Amdahl&apos;s Law vs. Measured</h2>
          </div>

          <div className="amdahl-slider-box">
            <Sliders size={14} className="icon-accent" />
            <span>Parallelizable Fraction (P):</span>
            <input
              type="range"
              min={0.5}
              max={0.99}
              step={0.01}
              value={parallelFraction}
              onChange={(e) => setParallelFraction(Number(e.target.value))}
            />
            <span className="control-value-badge">
              {Math.round(parallelFraction * 100)}% (Max {maxTheoreticalSpeedup}x)
            </span>
          </div>
        </div>

        <div className="scaling-chart-box">
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={amdahlChartData} margin={{ top: 10, right: 24, left: 4, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
              <XAxis dataKey="cores" stroke={axisColor} fontSize={13} />
              <YAxis stroke={axisColor} fontSize={13} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--bg-surface)",
                  border: "1px solid var(--border-strong)",
                  borderRadius: "8px",
                  color: "var(--text-primary)",
                }}
                itemStyle={{ color: "var(--text-primary)" }}
                labelStyle={{ color: "var(--text-primary)", fontWeight: 700 }}
              />
              <Legend />
              <Line
                type="monotone"
                dataKey="ideal"
                name="Ideal Linear Speedup"
                stroke="#94a3b8"
                strokeDasharray="5 5"
                strokeWidth={2}
              />
              <Line
                type="monotone"
                dataKey="amdahl"
                name={`Amdahl Limit (P=${Math.round(parallelFraction * 100)}%)`}
                stroke="#7c3aed"
                strokeWidth={2.5}
              />
              <Line
                type="monotone"
                dataKey="measured"
                name="Real Measured Speedup"
                stroke="#10b981"
                strokeWidth={3}
                dot={{ r: 5 }}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {scalingResults.length > 0 && (
        <section className="surface-panel section-pad">
          <div className="section-header">
            <div className="section-title-group">
              <h2>Empirical Scaling Results ({scalingStrategy.replace("_", " ")})</h2>
            </div>
          </div>
          <div className="benchmark-table-wrap">
            <table className="benchmark-table">
              <thead>
                <tr>
                  <th>Workers (N)</th>
                  <th>Strategy</th>
                  <th>Makespan</th>
                  <th>Measured Speedup</th>
                  <th>Ideal Linear</th>
                  <th>Efficiency</th>
                  <th>Balance Score</th>
                </tr>
              </thead>
              <tbody>
                {scalingResults.map((pt) => (
                  <tr key={pt.workers}>
                    <td>
                      <strong>{pt.workers} Core{pt.workers > 1 ? "s" : ""}</strong>
                    </td>
                    <td>{pt.strategy}</td>
                    <td>{pt.makespan_ms.toFixed(1)} ms</td>
                    <td className="text-emerald">
                      <strong>{pt.speedup.toFixed(2)}x</strong>
                    </td>
                    <td>{pt.ideal_speedup}.00x</td>
                    <td>{pt.efficiency_pct.toFixed(1)}%</td>
                    <td>
                      <span
                        className={`score-pill ${
                          pt.balance_score_pct >= 80
                            ? "good"
                            : pt.balance_score_pct < 50
                            ? "bad"
                            : "mid"
                        }`}
                      >
                        {pt.balance_score_pct.toFixed(1)}%
                      </span>
                    </td>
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
