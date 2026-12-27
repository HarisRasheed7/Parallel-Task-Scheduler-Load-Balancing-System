import React, { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  YAxis,
  Tooltip,
} from "recharts";
import { Cpu, HardDrive, Activity, ChevronDown, ChevronUp } from "lucide-react";

/**
 * LiveCpuMonitor.jsx
 * Polls real OS per-core CPU %, frequency, context switches, and RAM
 * and renders a rolling live CPU % sparkline alongside per-core meters.
 */
export default function LiveCpuMonitor({ runState }) {
  const [expanded, setExpanded] = useState(true);
  const [telemetry, setTelemetry] = useState(null);
  const [cpuHistory, setCpuHistory] = useState([]);

  useEffect(() => {
    let active = true;
    const poll = () => {
      fetch("/api/live-telemetry")
        .then((r) => r.json())
        .then((data) => {
          if (!active) return;
          setTelemetry(data);
          setCpuHistory((prev) => [
            ...prev.slice(-27),
            {
              sample: prev.length + 1,
              cpu: data.cpu_avg_pct,
            },
          ]);
        })
        .catch(() => {});
    };
    poll();
    const interval = setInterval(poll, runState !== "idle" ? 650 : 1600);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [runState]);

  if (!telemetry) return null;

  return (
    <section className="cpu-monitor surface-panel">
      <div className="cpu-monitor-header">
        <div className="section-title-group">
          <Activity size={16} className="icon-accent" />
          <h2>Live Host Hardware Telemetry</h2>
          <span className="hw-mini-badge num-tabular">
            CPU Avg {telemetry.cpu_avg_pct}%
          </span>
          {telemetry.cpu_freq_mhz && (
            <span className="hw-mini-badge num-tabular">
              {telemetry.cpu_freq_mhz} MHz
            </span>
          )}
          <span className="hw-mini-badge num-tabular">
            <HardDrive size={12} /> {telemetry.memory_used_gb}/{telemetry.memory_total_gb} GB
          </span>
          {telemetry.ctx_switches && (
            <span className="hw-mini-badge num-tabular">
              {(telemetry.ctx_switches / 1e6).toFixed(1)}M Ctx Sw
            </span>
          )}
        </div>

        <button
          type="button"
          className="btn-ghost"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          <span>{expanded ? "Hide Hardware" : "Show Hardware"}</span>
        </button>
      </div>

      {expanded && (
        <div className="telemetry-grid-layout">
          <div className="hw-cores-strip" style={{ marginTop: 0 }}>
            {telemetry.per_core_pct.map((pct, idx) => {
              const level = pct >= 75 ? "high" : pct >= 35 ? "mid" : "low";
              return (
                <div key={idx} className="hw-core-meter">
                  <div className="hw-core-label-row">
                    <span>
                      <Cpu size={12} /> OS Core {idx}
                    </span>
                    <strong className="num-tabular">{Math.round(pct)}%</strong>
                  </div>
                  <div className="hw-core-bar-bg">
                    <div
                      className={`hw-core-bar-fill level-${level}`}
                      style={{ width: `${Math.min(100, Math.max(2, pct))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="sparkline-card">
            <div className="sparkline-title-row">
              <span>Live Host CPU Utilization Wave</span>
              <span className="num-tabular" style={{ color: "var(--accent)" }}>
                {telemetry.cpu_avg_pct}%
              </span>
            </div>
            <div style={{ width: "100%", height: 84 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cpuHistory} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id="cpuAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#f97316" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <YAxis domain={[0, 100]} hide />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--bg-surface)",
                      border: "1px solid var(--border-strong)",
                      borderRadius: "8px",
                      color: "var(--text-primary)",
                    }}
                    itemStyle={{ color: "var(--text-primary)" }}
                    labelStyle={{ color: "var(--text-primary)", fontWeight: 700 }}
                    formatter={(val) => [`${val}%`, "CPU Avg"]}
                    labelFormatter={() => "Live Sample"}
                  />
                  <Area
                    type="monotone"
                    dataKey="cpu"
                    stroke="#2563eb"
                    strokeWidth={2.2}
                    fill="url(#cpuAreaGrad)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
