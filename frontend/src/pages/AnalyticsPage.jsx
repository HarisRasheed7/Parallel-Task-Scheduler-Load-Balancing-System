import React from "react";
import { Award, ArrowRight } from "lucide-react";
import ComparisonPanel from "../components/ComparisonPanel";

/**
 * AnalyticsPage.jsx
 * Owner: Haris Rasheed (23021519-120) - Frontend & Live Visualization Lead
 */

const STRATEGY_NAMES = {
  sequential: "Sequential (1 Core)",
  round_robin: "Static Round-Robin",
  lpt: "Greedy LPT",
  dynamic_queue: "Dynamic Work Queue",
  guided_self: "Guided Self-Scheduling",
  work_stealing: "Dynamic Work Stealing",
};

export default function AnalyticsPage({
  runHistory,
  lastMetrics,
  timeline,
  theme,
  onClearHistory,
  onRunBenchmark,
  isBusy,
  onGoToLive,
}) {
  const parallelRuns = runHistory.filter((m) => m.strategy !== "sequential");
  const fastest =
    parallelRuns.length > 0
      ? parallelRuns.reduce((best, cur) =>
          cur.makespan_ms < best.makespan_ms ? cur : best
        )
      : null;
  const bestBalanced =
    parallelRuns.length > 0
      ? parallelRuns.reduce((best, cur) =>
          cur.balance_score_pct > best.balance_score_pct ? cur : best
        )
      : null;
  const roundRobin = runHistory.find((m) => m.strategy === "round_robin");

  return (
    <div className="page-stack">
      <div className="page-intro-bar surface-panel">
        <div>
          <h2 className="page-heading">Benchmark &amp; Performance Analytics</h2>
          <p className="page-lead">
            Compare Makespan, Parallel Speedup, Efficiency, Radar Profiles, and Core Utilization across all 6 strategies.
          </p>
        </div>
        <div className="page-intro-actions">
          <button type="button" className="btn-ghost" onClick={onGoToLive}>
            <span>Back to Live Runner</span>
            <ArrowRight size={15} />
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={isBusy}
            onClick={onRunBenchmark}
          >
            <span>{isBusy ? "Running Benchmark..." : "Run Full 6-Strategy Benchmark"}</span>
          </button>
        </div>
      </div>

      {fastest && (
        <div className="insight-banner surface-panel">
          <div className="insight-icon">
            <Award size={20} />
          </div>
          <div className="insight-text">
            <strong>Key Benchmark Finding:</strong>{" "}
            <span>
              <strong>{STRATEGY_NAMES[fastest.strategy] || fastest.strategy}</strong> finished fastest in{" "}
              <strong className="num-tabular">{fastest.makespan_ms.toFixed(1)} ms</strong> (
              <strong className="num-tabular">{fastest.speedup.toFixed(2)}x</strong> speedup,{" "}
              <strong className="num-tabular">{fastest.efficiency_pct.toFixed(1)}%</strong> efficiency).
              {roundRobin && fastest.strategy !== "round_robin" && (
                <>
                  {" "}
                  Compared to Static Round-Robin ({roundRobin.makespan_ms.toFixed(1)} ms,{" "}
                  {roundRobin.balance_score_pct.toFixed(1)}% balance),{" "}
                  {STRATEGY_NAMES[bestBalanced?.strategy || fastest.strategy]} improved load balance to{" "}
                  <strong className="num-tabular">
                    {(bestBalanced || fastest).balance_score_pct.toFixed(1)}%
                  </strong>
                  .
                </>
              )}
            </span>
          </div>
        </div>
      )}

      <ComparisonPanel
        runHistory={runHistory}
        lastMetrics={lastMetrics}
        timeline={timeline}
        theme={theme}
        onClearHistory={onClearHistory}
      />
    </div>
  );
}
