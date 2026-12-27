import React, { useMemo } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from "recharts";
import { TrendingUp, Download, Trash2 } from "lucide-react";

/**
 * ComparisonPanel.jsx
 * Owner: Haris Rasheed (23021519-120) - Frontend & Live Visualization Lead
 */

const STRATEGY_LABELS = {
  sequential: "Sequential",
  round_robin: "Round-Robin",
  lpt: "Greedy LPT",
  dynamic_queue: "Dynamic Queue",
  guided_self: "Guided Self",
  work_stealing: "Work Stealing",
};

const STRATEGY_COLORS = {
  sequential: "#64748b",
  round_robin: "#e11d48",
  lpt: "#d97706",
  dynamic_queue: "#0284c7",
  guided_self: "#10b981",
  work_stealing: "#7c3aed",
};

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">{label}</div>
      {payload.map((entry) => (
        <div key={entry.name} className="chart-tooltip-row">
          <span style={{ color: entry.color }}>{entry.name}:</span>
          <strong>{entry.value}</strong>
        </div>
      ))}
    </div>
  );
}

export default function ComparisonPanel({
  runHistory,
  lastMetrics,
  timeline,
  theme,
  onClearHistory,
}) {
  const isLight = theme === "light";
  const axisColor = isLight ? "#334155" : "#cbd5e1";
  const gridColor = isLight
    ? "rgba(15, 23, 42, 0.08)"
    : "rgba(148, 163, 184, 0.14)";
  const idleBarColor = isLight
    ? "rgba(225, 29, 72, 0.25)"
    : "rgba(244, 63, 94, 0.35)";

  const chartData = runHistory.map((m) => ({
    name: STRATEGY_LABELS[m.strategy] || m.strategy,
    strategy: m.strategy,
    makespan_ms: Number(m.makespan_ms.toFixed(1)),
    speedup: Number(m.speedup.toFixed(2)),
    efficiency_pct: Number(m.efficiency_pct.toFixed(1)),
    balance_score_pct: Number(m.balance_score_pct.toFixed(1)),
    throughput_tps: Number((m.throughput_tps || 0).toFixed(1)),
  }));

  const perCoreData = (lastMetrics?.per_worker || []).map((w) => ({
    name: w.label,
    busy_ms: Number(w.busy_ms.toFixed(1)),
    idle_ms: Number(w.idle_ms.toFixed(1)),
    utilization_pct: w.utilization_pct,
  }));

  // Multi-dimensional Radar comparing top strategies normalized 0..100
  const radarData = useMemo(() => {
    if (!runHistory.length) return [];
    const maxSpeedup = Math.max(1, ...runHistory.map((m) => m.speedup));
    const maxTps = Math.max(1, ...runHistory.map((m) => m.throughput_tps || 1));

    const metricsKeys = [
      { metric: "Speedup", extract: (m) => Math.round((m.speedup / maxSpeedup) * 100) },
      { metric: "Efficiency", extract: (m) => Math.round(m.efficiency_pct) },
      { metric: "Utilization", extract: (m) => Math.round(m.avg_utilization_pct) },
      { metric: "Balance", extract: (m) => Math.round(m.balance_score_pct) },
      { metric: "Throughput", extract: (m) => Math.round(((m.throughput_tps || 0) / maxTps) * 100) },
    ];

    return metricsKeys.map((row) => {
      const point = { metric: row.metric };
      runHistory.forEach((m) => {
        point[m.strategy] = row.extract(m);
      });
      return point;
    });
  }, [runHistory]);

  // Task tier duration breakdown from latest timeline
  const tierStats = useMemo(() => {
    const tiers = { light: [], medium: [], heavy: [] };
    (timeline || []).forEach((t) => {
      if (t.duration_ms && tiers[t.size_tier]) {
        tiers[t.size_tier].push(t.duration_ms);
      }
    });
    return ["light", "medium", "heavy"]
      .filter((k) => tiers[k].length > 0)
      .map((k) => {
        const arr = tiers[k];
        const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
        return {
          tier: k.charAt(0).toUpperCase() + k.slice(1),
          count: arr.length,
          avg_ms: Number(avg.toFixed(1)),
          min_ms: Number(Math.min(...arr).toFixed(1)),
          max_ms: Number(Math.max(...arr).toFixed(1)),
        };
      });
  }, [timeline]);

  const exportCSV = () => {
    if (!runHistory.length) return;
    const headers = [
      "Strategy",
      "Mode",
      "Workers",
      "Tasks",
      "Makespan_ms",
      "Speedup",
      "Efficiency_pct",
      "Avg_Utilization_pct",
      "Balance_Score_pct",
      "Imbalance_Factor",
      "Throughput_tps",
      "Steals",
    ];
    const rows = runHistory.map((m) => [
      m.strategy,
      m.execution_mode,
      m.num_workers,
      m.task_count,
      m.makespan_ms,
      m.speedup,
      m.efficiency_pct,
      m.avg_utilization_pct,
      m.balance_score_pct,
      m.imbalance_factor,
      m.throughput_tps,
      m.steals_count,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pdc_scheduling_benchmark.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJSON = () => {
    if (!runHistory.length) return;
    const blob = new Blob([JSON.stringify(runHistory, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pdc_scheduling_benchmark.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="comparison-panel surface-panel">
      <div className="section-header">
        <div className="section-title-group">
          <TrendingUp size={16} className="icon-accent" />
          <h2>Performance Analytics &amp; Strategy Comparison</h2>
        </div>

        <div className="export-actions">
          <button
            type="button"
            className="btn-ghost"
            disabled={!runHistory.length}
            onClick={exportCSV}
          >
            <Download size={14} />
            <span>CSV</span>
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={!runHistory.length}
            onClick={exportJSON}
          >
            <Download size={14} />
            <span>JSON</span>
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={!runHistory.length}
            onClick={onClearHistory}
          >
            <Trash2 size={14} />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {!runHistory.length ? (
        <div className="empty-analytics">
          Run one or more strategies (or click <strong>Run Full 6-Strategy Benchmark</strong>) to generate Speedup, Radar Profile, Throughput, and Core Utilization charts.
        </div>
      ) : (
        <>
          <div className="charts-grid two-by-two">
            <div className="chart-card">
              <h3 className="chart-title">Makespan (ms) — Lower is Faster</h3>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={chartData} margin={{ top: 8, right: 14, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                    <XAxis dataKey="name" stroke={axisColor} fontSize={12} />
                    <YAxis stroke={axisColor} fontSize={12} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="makespan_ms" name="Makespan (ms)" radius={[6, 6, 0, 0]}>
                      {chartData.map((entry) => (
                        <Cell
                          key={entry.strategy}
                          fill={STRATEGY_COLORS[entry.strategy] || "#3b82f6"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="chart-card">
              <h3 className="chart-title">Efficiency &amp; Load Balance (%) — Higher is Better</h3>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={chartData} margin={{ top: 8, right: 14, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                    <XAxis dataKey="name" stroke={axisColor} fontSize={12} />
                    <YAxis domain={[0, 100]} stroke={axisColor} fontSize={12} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar
                      dataKey="efficiency_pct"
                      name="Efficiency %"
                      fill="#10b981"
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="balance_score_pct"
                      name="Balance Score %"
                      fill="#7c3aed"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="chart-card">
              <h3 className="chart-title">Multi-Dimensional Strategy Profile (Normalized 0–100)</h3>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height={240}>
                  <RadarChart data={radarData}>
                    <PolarGrid stroke={gridColor} />
                    <PolarAngleAxis dataKey="metric" stroke={axisColor} fontSize={12} />
                    <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    {runHistory.slice(-4).map((m) => (
                      <Radar
                        key={m.strategy}
                        name={STRATEGY_LABELS[m.strategy] || m.strategy}
                        dataKey={m.strategy}
                        stroke={STRATEGY_COLORS[m.strategy] || "#3b82f6"}
                        fill={STRATEGY_COLORS[m.strategy] || "#3b82f6"}
                        fillOpacity={0.14}
                      />
                    ))}
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="chart-card">
              <h3 className="chart-title">
                Per-Core Busy vs Idle ({STRATEGY_LABELS[lastMetrics?.strategy] || "Latest"})
              </h3>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={perCoreData} margin={{ top: 8, right: 14, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                    <XAxis dataKey="name" stroke={axisColor} fontSize={12} />
                    <YAxis stroke={axisColor} fontSize={12} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar dataKey="busy_ms" stackId="a" name="Busy (ms)" fill="#0284c7" />
                    <Bar
                      dataKey="idle_ms"
                      stackId="a"
                      name="Idle (ms)"
                      fill={idleBarColor}
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {tierStats.length > 0 && (
            <div className="tier-summary-row">
              {tierStats.map((ts) => (
                <div key={ts.tier} className="tier-stat-chip">
                  <strong>{ts.tier} Tasks ({ts.count}):</strong>{" "}
                  <span className="num-tabular">
                    Avg {ts.avg_ms}ms · Min {ts.min_ms}ms · Max {ts.max_ms}ms
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="benchmark-table-wrap">
            <table className="benchmark-table">
              <thead>
                <tr>
                  <th>Strategy</th>
                  <th>Runtime</th>
                  <th>Cores</th>
                  <th>Makespan</th>
                  <th>Speedup</th>
                  <th>Efficiency</th>
                  <th>Throughput</th>
                  <th>Avg Util</th>
                  <th>Balance</th>
                  <th>Steals</th>
                </tr>
              </thead>
              <tbody>
                {runHistory.map((m) => (
                  <tr key={m.strategy}>
                    <td>
                      <span className="table-strat-cell">
                        <span
                          className="strat-color-dot"
                          style={{ background: STRATEGY_COLORS[m.strategy] }}
                        />
                        {STRATEGY_LABELS[m.strategy] || m.strategy}
                      </span>
                    </td>
                    <td>{m.execution_mode === "process" ? "Multiprocess" : "Threads (GIL)"}</td>
                    <td>{m.num_workers}</td>
                    <td>
                      <strong>{m.makespan_ms.toFixed(1)} ms</strong>
                    </td>
                    <td className="text-emerald">
                      <strong>{m.speedup.toFixed(2)}x</strong>
                    </td>
                    <td>{m.efficiency_pct.toFixed(1)}%</td>
                    <td>{(m.throughput_tps || 0).toFixed(1)} tasks/s</td>
                    <td>{m.avg_utilization_pct.toFixed(1)}%</td>
                    <td>
                      <span
                        className={`score-pill ${
                          m.balance_score_pct >= 80
                            ? "good"
                            : m.balance_score_pct < 50
                            ? "bad"
                            : "mid"
                        }`}
                      >
                        {m.balance_score_pct.toFixed(1)}%
                      </span>
                    </td>
                    <td>{m.steals_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
