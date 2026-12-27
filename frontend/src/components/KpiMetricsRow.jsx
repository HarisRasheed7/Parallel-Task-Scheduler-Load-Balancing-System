import React from "react";
import { motion } from "framer-motion";
import { Clock, Zap, Gauge, Activity, Scale } from "lucide-react";

/**
 * KpiMetricsRow.jsx
 * Live animated PDC KPI Cards.
 */
export default function KpiMetricsRow({ metrics, liveElapsedMs, runState }) {
  const isRunning = runState !== "idle";
  const makespanDisplay = isRunning
    ? `${Math.round(liveElapsedMs)} ms`
    : metrics
    ? `${metrics.makespan_ms.toFixed(0)} ms`
    : "—";

  const speedupDisplay = metrics ? `${metrics.speedup.toFixed(2)}x` : "—";
  const efficiencyDisplay = metrics ? `${metrics.efficiency_pct.toFixed(1)}%` : "—";
  const utilizationDisplay = metrics
    ? `${metrics.avg_utilization_pct.toFixed(1)}%`
    : "—";
  const balanceDisplay = metrics ? `${metrics.balance_score_pct.toFixed(1)}%` : "—";

  const cards = [
    {
      label: "Makespan (Total Time)",
      value: makespanDisplay,
      formula: metrics
        ? `${metrics.task_count} tasks · ${metrics.execution_mode}`
        : "T_p = max(end) − min(start)",
      icon: Clock,
      accent: "sky",
    },
    {
      label: "Parallel Speedup",
      value: speedupDisplay,
      formula:
        metrics && metrics.baseline_source === "measured"
          ? `S = ${metrics.sequential_baseline_ms.toFixed(0)}ms / T_p`
          : "S = T_seq / T_par",
      icon: Zap,
      accent: "emerald",
    },
    {
      label: "Parallel Efficiency",
      value: efficiencyDisplay,
      formula: metrics
        ? `E = ${metrics.speedup} / ${metrics.num_workers} cores`
        : "E = (S / N) × 100%",
      icon: Gauge,
      accent: "violet",
    },
    {
      label: "Avg Core Utilization",
      value: utilizationDisplay,
      formula: "Mean(Busy / Makespan)",
      icon: Activity,
      accent: "amber",
    },
    {
      label: "Load Balance Score",
      value: balanceDisplay,
      formula: metrics
        ? `IF: ${metrics.imbalance_factor} · Steals: ${metrics.steals_count}`
        : "1 − (Max − Avg) / Avg",
      icon: Scale,
      accent:
        metrics && metrics.balance_score_pct >= 80
          ? "emerald"
          : metrics && metrics.balance_score_pct < 50
          ? "rose"
          : "amber",
    },
  ];

  return (
    <section className="kpi-grid">
      {cards.map((card, idx) => {
        const Icon = card.icon;
        return (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: idx * 0.04 }}
            whileHover={{ y: -3 }}
            className={`kpi-card surface-panel accent-${card.accent}`}
          >
            <div className="kpi-card-top">
              <span className="kpi-label">{card.label}</span>
              <div className="kpi-icon-wrap">
                <Icon size={15} />
              </div>
            </div>
            <div className="kpi-value">
              {card.value}
              {isRunning && card.label.includes("Makespan") && (
                <span className="live-dot-inline" />
              )}
            </div>
            <div className="kpi-formula">{card.formula}</div>
          </motion.div>
        );
      })}
    </section>
  );
}
