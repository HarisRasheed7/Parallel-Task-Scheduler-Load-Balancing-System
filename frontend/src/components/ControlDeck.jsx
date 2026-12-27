import React from "react";
import {
  Play,
  Layers,
  Square,
  Sliders,
  Cpu,
  Shuffle,
  Terminal,
  Dices,
} from "lucide-react";

/**
 * ControlDeck.jsx
 * Owner: Haris Rasheed (23021519-120) - Frontend & Live Visualization Lead
 */

const STRATEGY_CARDS = [
  {
    id: "sequential",
    name: "Sequential",
    tag: "Baseline",
    desc: "1-core FIFO execution to measure T_seq.",
  },
  {
    id: "round_robin",
    name: "Round-Robin",
    tag: "Static",
    desc: "Cyclic task[i] -> Core (i mod N).",
  },
  {
    id: "lpt",
    name: "Greedy LPT",
    tag: "Static Opt",
    desc: "Heaviest tasks assigned to lightest bins.",
  },
  {
    id: "dynamic_queue",
    name: "Dynamic Queue",
    tag: "Dynamic",
    desc: "Free cores pull next task from shared queue.",
  },
  {
    id: "guided_self",
    name: "Guided Self-Sched",
    tag: "Chunked",
    desc: "Adaptive decreasing chunks ceil(R / 2N).",
  },
  {
    id: "work_stealing",
    name: "Work Stealing",
    tag: "Adaptive",
    desc: "Idle cores steal tasks from busy peers.",
  },
];

export default function ControlDeck({
  config,
  onChange,
  maxWorkers,
  runState,
  benchmarkProgress,
  onRunSingle,
  onRunBenchmark,
  onCancel,
}) {
  const isBusy = runState !== "idle";

  const update = (key, value) => {
    onChange((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <section className="control-deck surface-panel">
      <div className="section-header">
        <div className="section-title-group">
          <Sliders size={16} className="icon-accent" />
          <h2>Scheduler Configuration</h2>
        </div>

        <div className="mode-switch-group">
          <span className="control-label-inline">Runtime:</span>
          <div className="segmented-control">
            <button
              type="button"
              disabled={isBusy}
              className={config.execution_mode === "process" ? "active" : ""}
              onClick={() => update("execution_mode", "process")}
              title="True OS multi-core parallelism (bypasses Python GIL)"
            >
              Multiprocessing (Parallel)
            </button>
            <button
              type="button"
              disabled={isBusy}
              className={config.execution_mode === "thread" ? "active" : ""}
              onClick={() => update("execution_mode", "thread")}
              title="Python Threads share 1 core due to GIL (viva comparison)"
            >
              Threading (GIL Demo)
            </button>
          </div>
        </div>
      </div>

      <div className="strategy-grid six-cols">
        {STRATEGY_CARDS.map((strat) => {
          const selected = config.strategy === strat.id;
          return (
            <button
              key={strat.id}
              type="button"
              disabled={isBusy}
              className={`strategy-card ${selected ? "is-selected" : ""}`}
              onClick={() => update("strategy", strat.id)}
            >
              <div className="strategy-card-top">
                <span className="strategy-name">{strat.name}</span>
                <span className="strategy-tag">{strat.tag}</span>
              </div>
              <p className="strategy-desc">{strat.desc}</p>
            </button>
          );
        })}
      </div>

      <div className="controls-bottom-row">
        <div className="control-item">
          <div className="control-label-row">
            <label htmlFor="workers-range">
              <Cpu size={14} /> Workers (N)
            </label>
            <span className="control-value-badge">{config.num_workers} Cores</span>
          </div>
          <input
            id="workers-range"
            type="range"
            min={2}
            max={Math.max(4, maxWorkers)}
            step={1}
            disabled={isBusy}
            value={config.num_workers}
            onChange={(e) => update("num_workers", Number(e.target.value))}
          />
        </div>

        <div className="control-item">
          <div className="control-label-row">
            <label htmlFor="tasks-range">
              <Layers size={14} /> Tasks
            </label>
            <span className="control-value-badge">{config.task_count} Tasks</span>
          </div>
          <input
            id="tasks-range"
            type="range"
            min={8}
            max={40}
            step={4}
            disabled={isBusy}
            value={config.task_count}
            onChange={(e) => update("task_count", Number(e.target.value))}
          />
        </div>

        <div className="control-item">
          <label className="control-label-plain" htmlFor="task-type-select">
            <Terminal size={14} /> CPU Workload
          </label>
          <select
            id="task-type-select"
            disabled={isBusy}
            value={config.task_type}
            onChange={(e) => update("task_type", e.target.value)}
          >
            <option value="prime_count">Prime Number Counting</option>
            <option value="matrix_multiply">Matrix Multiplication (28x28)</option>
            <option value="monte_carlo_pi">Monte Carlo Pi Estimation</option>
            <option value="hash_mining">SHA-256 Hash Rounds</option>
          </select>
        </div>

        <div className="control-item">
          <div className="control-label-row">
            <label htmlFor="pattern-select">
              <Shuffle size={14} /> Distribution
            </label>
            <button
              type="button"
              disabled={isBusy}
              className="mini-seed-btn"
              onClick={() => update("seed", Math.floor(Math.random() * 900) + 10)}
              title={`Randomize task seed (current: ${config.seed})`}
            >
              <Dices size={12} /> Seed #{config.seed}
            </button>
          </div>
          <select
            id="pattern-select"
            disabled={isBusy}
            value={config.pattern}
            onChange={(e) => update("pattern", e.target.value)}
          >
            <option value="skewed">Skewed (Heavy-Tail Stragglers)</option>
            <option value="uniform">Uniform (Equal Weights)</option>
            <option value="burst">Burst (Clustered Waves)</option>
          </select>
        </div>

        <div className="action-buttons-group">
          {!isBusy ? (
            <>
              <button type="button" className="btn-primary" onClick={onRunSingle}>
                <Play size={15} />
                <span>Run Strategy</span>
              </button>
              <button
                type="button"
                className="btn-secondary-accent"
                onClick={onRunBenchmark}
                title="Runs all 6 strategies back-to-back for comparison"
              >
                <Layers size={15} />
                <span>Compare All 6</span>
              </button>
            </>
          ) : (
            <button type="button" className="btn-danger" onClick={onCancel}>
              <Square size={15} />
              <span>
                {benchmarkProgress
                  ? `Stop (${benchmarkProgress.stepIndex + 1}/${benchmarkProgress.totalRuns})`
                  : "Stop Run"}
              </span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
