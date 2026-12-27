import React from "react";
import {
  Cpu,
  GitBranch,
  PlayCircle,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

/**
 * AlgorithmsPage.jsx
 * Owner: Haris Rasheed (23021519-120) - Frontend & Live Visualization Lead
 */

const ALGORITHMS = [
  {
    name: "1. Sequential (1-Core Baseline)",
    badge: "Baseline",
    complexity: "O(N)",
    how: "Executes every task one after another on a single worker process (Core 0).",
    pros: "Zero scheduling or synchronization overhead; establishes true T_seq.",
    cons: "Leaves N − 1 CPU cores completely idle; Speedup = 1.0x.",
    code: "for task in tasks: execute(task)",
  },
  {
    name: "2. Static Round-Robin",
    badge: "Static Cyclic",
    complexity: "O(N)",
    how: "Pre-assigns task[i] to worker[i mod N] before execution starts.",
    pros: "Simple O(1) assignment per task, zero runtime locking.",
    cons: "Severe load imbalance ('straggler problem') when heavy tasks land on one core.",
    code: "bins[i % num_workers].append(task[i])",
  },
  {
    name: "3. Greedy LPT (Longest Processing Time)",
    badge: "Static Optimized",
    complexity: "O(N log N)",
    how: "Sorts tasks descending by estimated weight and assigns each to the lightest worker bin.",
    pros: "Near-optimal static load balancing when task costs are known beforehand.",
    cons: "Requires prior task cost estimates; cannot adapt to unexpected runtime delays.",
    code: "for t in sort_desc(tasks): assign_to_min_load_bin(t)",
  },
  {
    name: "4. Dynamic Master-Worker Queue",
    badge: "Dynamic Pull",
    complexity: "O(N) + Queue Sync",
    how: "All tasks sit in a concurrent shared queue; free cores pull the next task on demand.",
    pros: "Automatically balances uneven workloads without prior task-weight knowledge.",
    cons: "Single shared queue can experience lock contention at very high core counts.",
    code: "while (task := shared_queue.get()) is not None: execute(task)",
  },
  {
    name: "5. Guided Self-Scheduling (GSS)",
    badge: "Dynamic Chunked",
    complexity: "O(log N) Syncs",
    how: "Workers dynamically pull decreasing chunk sizes ceil(Remaining / 2N) from the pool.",
    pros: "Large chunks early minimize locking; single-task chunks at the end prevent stragglers.",
    cons: "Slightly uneven if the final chunk happens to contain an extra-heavy task.",
    code: "chunk_size = max(1, ceil(remaining / (2 * num_workers)))",
  },
  {
    name: "6. Dynamic Work Stealing",
    badge: "Dynamic Adaptive",
    complexity: "Local O(1) + Steal",
    how: "Each core pops from its own deque front; when empty, it steals from the busiest peer's tail.",
    pros: "Low contention locally while actively rescuing stragglers across cores.",
    cons: "Requires careful per-deque locking to stay deadlock-free.",
    code: "task = my_deque.pop_front() or steal_tail(busiest_peer)",
  },
];

export default function AlgorithmsPage({ onGoToLive }) {
  return (
    <div className="page-stack">
      <div className="page-intro-bar surface-panel">
        <div>
          <h2 className="page-heading">Algorithms, Architecture &amp; PDC Formulas</h2>
          <p className="page-lead">
            Reference guide for your live demonstration and viva: 6 scheduling strategies, Python GIL vs. Multiprocessing, and evaluation math.
          </p>
        </div>
        <button type="button" className="btn-primary" onClick={onGoToLive}>
          <PlayCircle size={16} />
          <span>Try Live in Simulator</span>
        </button>
      </div>

      <section className="surface-panel section-pad">
        <div className="section-header">
          <div className="section-title-group">
            <BookOpen size={17} className="icon-accent" />
            <h2>Recommended 3-Step Live Presentation Script</h2>
          </div>
        </div>
        <div className="demo-steps-grid">
          <div className="demo-step-card">
            <span className="step-num">Step 1</span>
            <h3>Expose Load Imbalance</h3>
            <p>
              Select <strong>Skewed (Heavy-Tail)</strong> workload and run{" "}
              <strong>Round-Robin</strong>. Point to the Gantt chart: Core 0 gets stuck with heavy
              stragglers while Cores 1–3 finish early and sit idle.
            </p>
          </div>
          <div className="demo-step-card">
            <span className="step-num">Step 2</span>
            <h3>Demonstrate Dynamic Stealing</h3>
            <p>
              Switch to <strong>Work Stealing</strong> or <strong>Guided Self-Sched</strong> on the
              same workload. Watch idle cores steal tasks and fill every Gantt lane evenly.
            </p>
          </div>
          <div className="demo-step-card">
            <span className="step-num">Step 3</span>
            <h3>Benchmark &amp; Core Scaling</h3>
            <p>
              Click <strong>Compare All 6</strong>, inspect the Radar &amp; Bar charts in{" "}
              <strong>Benchmarks</strong>, and run a <strong>1 → 4 Core Sweep</strong> in{" "}
              <strong>Scaling &amp; Amdahl</strong>.
            </p>
          </div>
        </div>
      </section>

      <section className="algo-cards-grid">
        {ALGORITHMS.map((algo) => (
          <article key={algo.name} className="algo-card surface-panel">
            <div className="algo-card-top">
              <h3>{algo.name}</h3>
              <span className="algo-badge">{algo.badge}</span>
            </div>
            <p className="algo-how">{algo.how}</p>
            <div className="algo-code-line">
              <code>{algo.code}</code>
              <span className="complexity-pill">{algo.complexity}</span>
            </div>
            <div className="algo-pros-cons">
              <div className="algo-point good">
                <CheckCircle2 size={15} />
                <span>{algo.pros}</span>
              </div>
              <div className="algo-point warn">
                <AlertTriangle size={15} />
                <span>{algo.cons}</span>
              </div>
            </div>
          </article>
        ))}
      </section>

      <div className="two-col-grid">
        <section className="surface-panel section-pad">
          <div className="section-header">
            <div className="section-title-group">
              <Cpu size={17} className="icon-accent" />
              <h2>Core PDC Evaluation Formulas</h2>
            </div>
          </div>
          <div className="formula-grid">
            <div className="formula-box">
              <div className="formula-name">Speedup (S)</div>
              <code>S = T_sequential / T_parallel</code>
            </div>
            <div className="formula-box">
              <div className="formula-name">Parallel Efficiency (E)</div>
              <code>E = (S / N_workers) × 100%</code>
            </div>
            <div className="formula-box">
              <div className="formula-name">Amdahl&apos;s Law Limit</div>
              <code>S(N) = 1 / ((1 − P) + P / N)</code>
            </div>
            <div className="formula-box">
              <div className="formula-name">Load Imbalance Factor (IF)</div>
              <code>IF = (MaxBusy − AvgBusy) / AvgBusy</code>
            </div>
          </div>
        </section>

        <section className="surface-panel section-pad">
          <div className="section-header">
            <div className="section-title-group">
              <GitBranch size={17} className="icon-accent" />
              <h2>Why Multiprocessing vs. Threading (Python GIL)?</h2>
            </div>
          </div>
          <div className="gil-explain-list">
            <div className="gil-box">
              <strong>Multiprocessing (True Parallelism)</strong>
              <p>
                Spawns separate OS processes (<code>multiprocessing.Process</code>), each with its
                own Python interpreter—saturating all physical CPU cores simultaneously (visible in
                the Live Hardware Telemetry widget).
              </p>
            </div>
            <div className="gil-box">
              <strong>Threading (GIL Demo Mode)</strong>
              <p>
                Python’s Global Interpreter Lock allows only one thread to execute Python bytecode
                at a time. Toggle <em>Threading (GIL Demo)</em> to prove why CPU-bound threads
                serialize on one core.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
