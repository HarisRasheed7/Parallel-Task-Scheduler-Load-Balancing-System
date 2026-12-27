import React from "react";
import { Lightbulb } from "lucide-react";

/**
 * DiagnosticsBanner.jsx
 * Generates a live plain-English PDC diagnosis explaining why the latest run
 * succeeded or suffered load imbalance.
 */
export default function DiagnosticsBanner({ metrics }) {
  if (!metrics) return null;

  const {
    strategy,
    num_workers,
    execution_mode,
    balance_score_pct,
    efficiency_pct,
    speedup,
    steals_count,
    spread_ms,
    per_worker,
  } = metrics;

  let diagnosis = "";
  if (execution_mode === "thread" && strategy !== "sequential" && num_workers > 1) {
    diagnosis = `Threading (GIL Demo) active: Python threads serialized CPU bytecode on a single interpreter lock (${speedup.toFixed(
      2
    )}x speedup). Switch to Multiprocessing to unlock true parallel speedup across ${num_workers} cores.`;
  } else if (strategy === "sequential") {
    diagnosis = `Baseline measured on 1 core in ${metrics.makespan_ms.toFixed(
      1
    )} ms. Parallel strategies will compute exact Speedup (T_seq / T_par) against this baseline.`;
  } else if (strategy === "round_robin" && balance_score_pct < 65) {
    const busiest = per_worker?.reduce(
      (a, b) => (b.busy_ms > a.busy_ms ? b : a),
      per_worker[0]
    );
    diagnosis = `Load Imbalance Detected (${balance_score_pct.toFixed(
      1
    )}% balance): Static Round-Robin piled heavy stragglers onto ${
      busiest?.label || "Core 0"
    }, creating a ${Math.round(
      spread_ms || 0
    )} ms gap while faster cores waited idle.`;
  } else if (strategy === "work_stealing" && steals_count > 0) {
    diagnosis = `Adaptive Load Balancing: Idle workers rescued ${steals_count} queued task(s) from busy peers, achieving ${balance_score_pct.toFixed(
      1
    )}% balance and ${speedup.toFixed(2)}x speedup (${efficiency_pct.toFixed(
      1
    )}% efficiency).`;
  } else {
    diagnosis = `${strategy.replace(
      "_",
      " "
    )} achieved ${speedup.toFixed(2)}x speedup with ${efficiency_pct.toFixed(
      1
    )}% efficiency and ${balance_score_pct.toFixed(
      1
    )}% load balance across ${num_workers} workers.`;
  }

  return (
    <div className="diagnostics-card surface-panel">
      <div className="diagnostics-icon">
        <Lightbulb size={18} />
      </div>
      <div>
        <strong>Scheduling &amp; Load Balance Diagnosis:</strong>{" "}
        <span>{diagnosis}</span>
      </div>
    </div>
  );
}
