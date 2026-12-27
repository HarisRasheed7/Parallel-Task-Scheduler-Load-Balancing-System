import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Sidebar from "./components/Sidebar";
import ControlDeck from "./components/ControlDeck";
import KpiMetricsRow from "./components/KpiMetricsRow";
import DiagnosticsBanner from "./components/DiagnosticsBanner";
import LiveCpuMonitor from "./components/LiveCpuMonitor";
import TopologyCanvas from "./components/TopologyCanvas";
import GanttTimeline from "./components/GanttTimeline";
import VirtualClusterPage from "./pages/VirtualClusterPage";
import AnalyticsPage from "./pages/AnalyticsPage";
import ScalingPage from "./pages/ScalingPage";
import TracePage from "./pages/TracePage";
import AlgorithmsPage from "./pages/AlgorithmsPage";
import { useSchedulerSocket } from "./hooks/useSchedulerSocket";

/**
 * App.jsx
 * Parallel Task Scheduling & Load Balancing System
 */

const PAGE_TITLES = {
  simulator: {
    title: "Parallel Task Scheduling & Load Balancing — Live Hardware",
    subtitle: "Real OS multi-core task distribution, utilization tracking & dynamic load balancing",
  },
  virtual: {
    title: "Virtual Many-Core Cluster (4–64 Cores)",
    subtitle: "Research sandbox for simulating large homogeneous & Big.LITTLE core clusters",
  },
  analytics: {
    title: "Benchmarks & Performance Analytics",
    subtitle: "Side-by-side comparison of Makespan, Efficiency, Radar Profile & Utilization",
  },
  scaling: {
    title: "Core Scaling & Amdahl's Law Lab",
    subtitle: "Empirical 1 → N core sweep compared against ideal and theoretical limits",
  },
  trace: {
    title: "Task Inspector & Execution Audit Log",
    subtitle: "Inspect per-task queue wait time, OS worker PID, steal lineage & computed output",
  },
  algorithms: {
    title: "Scheduling Algorithms & System Guide",
    subtitle: "Reference sheet for all 6 strategies, Python GIL vs. Multiprocessing & formulas",
  },
};

export default function App() {
  const [systemInfo, setSystemInfo] = useState(null);
  const [presentationMode, setPresentationMode] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activePage, setActivePage] = useState("simulator");

  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem("pdc-theme");
    if (saved === "light" || saved === "dark") return saved;
    return "light";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("pdc-theme", theme);
  }, [theme]);

  const [config, setConfig] = useState({
    strategy: "work_stealing",
    num_workers: 4,
    task_count: 24,
    task_type: "prime_count",
    pattern: "skewed",
    execution_mode: "process",
    seed: 42,
  });

  const {
    connected,
    runState,
    activeStrategy,
    activeWorkerCount,
    tasks,
    setTasks,
    workers,
    setWorkers,
    timeline,
    liveElapsedMs,
    packetFlows,
    stealArcs,
    stealLog,
    eventTrace,
    lastMetrics,
    benchmarkProgress,
    runHistory,
    scalingProgress,
    scalingResults,
    scalingStrategy,
    errorMsg,
    runSingle,
    runBenchmark,
    runScalingStudy,
    cancelRun,
    clearHistory,
  } = useSchedulerSocket(config.num_workers);

  useEffect(() => {
    fetch("/api/system-info")
      .then((res) => res.json())
      .then((data) => {
        setSystemInfo(data);
        if (data.recommended_workers) {
          setConfig((prev) => ({ ...prev, num_workers: data.recommended_workers }));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (runState !== "idle") return;
    const workerCount =
      config.strategy === "sequential" ? 1 : config.num_workers;
    setWorkers(
      Array.from({ length: workerCount }, (_, id) => ({
        id,
        pid: null,
        status: "idle",
        currentTask: null,
        completedCount: 0,
        stolenCount: 0,
        busyMs: 0,
        lastStealAt: 0,
      }))
    );

    fetch("/api/tasks/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        task_count: config.task_count,
        task_type: config.task_type,
        pattern: config.pattern,
        seed: config.seed,
      }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.tasks) {
          setTasks(
            data.tasks.map((t) => ({ ...t, status: "queued", workerId: null }))
          );
        }
      })
      .catch(() => {});
  }, [
    config.task_count,
    config.task_type,
    config.pattern,
    config.num_workers,
    config.strategy,
    config.seed,
    runState,
    setTasks,
    setWorkers,
  ]);

  const maxWorkers = systemInfo?.logical_cores
    ? Math.min(12, systemInfo.logical_cores)
    : 8;
  const pageMeta = PAGE_TITLES[activePage] || PAGE_TITLES.simulator;

  return (
    <div className={`app-layout ${presentationMode ? "is-presentation" : ""}`}>
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        activePage={activePage}
        onSelectPage={setActivePage}
        systemInfo={systemInfo}
        connected={connected}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        presentationMode={presentationMode}
        onTogglePresentation={() => setPresentationMode((v) => !v)}
        benchmarkCount={runHistory.length}
        traceCount={timeline.length}
      />

      <div className="workspace-area">
        <header className="top-context-bar">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h1 className="top-page-title">{pageMeta.title}</h1>
              <span className="topic-banner-pill">Parallel &amp; Distributed Computing</span>
            </div>
            <p className="top-page-sub">{pageMeta.subtitle}</p>
          </div>
          <div className="top-context-right">
            {systemInfo && (
              <span className="top-spec-pill num-tabular">
                {systemInfo.physical_cores}P / {systemInfo.logical_cores}L Cores
                {systemInfo.cpu_freq_mhz ? ` · ${systemInfo.cpu_freq_mhz} MHz` : ""}
              </span>
            )}
            <span className={`ws-status-pill ${connected ? "is-online" : "is-offline"}`}>
              <span className="ws-dot" />
              <span>{connected ? "Engine Connected" : "Reconnecting"}</span>
            </span>
          </div>
        </header>

        <div className="workspace-content">
          {presentationMode && (
            <div className="presentation-banner surface-panel">
              <span>
                <strong>Speedup:</strong> S = T_seq / T_par
              </span>
              <span>
                <strong>Efficiency:</strong> E = (S / N) × 100%
              </span>
              <span>
                <strong>Utilization:</strong> U = Busy / Makespan
              </span>
              <span>
                <strong>Amdahl:</strong> S(N) = 1 / ((1 − P) + P/N)
              </span>
            </div>
          )}

          {errorMsg && <div className="error-banner">{errorMsg}</div>}

          {benchmarkProgress && (
            <div className="benchmark-progress-banner surface-panel">
              <span>
                Running Full 6-Strategy Benchmark — Step{" "}
                <strong className="num-tabular">
                  {benchmarkProgress.stepIndex + 1}/{benchmarkProgress.totalRuns}
                </strong>
                : <code>{benchmarkProgress.strategy}</code>
              </span>
              <div className="benchmark-progress-track">
                <div
                  className="benchmark-progress-fill"
                  style={{
                    width: `${
                      ((benchmarkProgress.stepIndex + 1) /
                        benchmarkProgress.totalRuns) *
                      100
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.main
              key={activePage}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="page-stack"
            >
              {activePage === "simulator" && (
                <>
                  <ControlDeck
                    config={config}
                    onChange={setConfig}
                    maxWorkers={maxWorkers}
                    runState={runState}
                    benchmarkProgress={benchmarkProgress}
                    onRunSingle={() => runSingle(config)}
                    onRunBenchmark={() => runBenchmark(config)}
                    onCancel={cancelRun}
                  />
                  <KpiMetricsRow
                    metrics={lastMetrics}
                    liveElapsedMs={liveElapsedMs}
                    runState={runState}
                  />
                  <DiagnosticsBanner metrics={lastMetrics} />
                  <LiveCpuMonitor runState={runState} />
                  <TopologyCanvas
                    tasks={tasks}
                    workers={workers}
                    packetFlows={packetFlows}
                    stealArcs={stealArcs}
                    stealLog={stealLog}
                    eventTrace={eventTrace}
                    activeStrategy={activeStrategy}
                    runState={runState}
                    lastMetrics={lastMetrics}
                  />
                  <GanttTimeline
                    timeline={timeline}
                    workerCount={
                      runState !== "idle"
                        ? activeWorkerCount
                        : config.strategy === "sequential"
                        ? 1
                        : config.num_workers
                    }
                    liveElapsedMs={liveElapsedMs}
                    lastMetrics={lastMetrics}
                    runState={runState}
                  />
                </>
              )}

              {activePage === "virtual" && <VirtualClusterPage theme={theme} />}

              {activePage === "analytics" && (
                <AnalyticsPage
                  runHistory={runHistory}
                  lastMetrics={lastMetrics}
                  timeline={timeline}
                  theme={theme}
                  onClearHistory={clearHistory}
                  onRunBenchmark={() => runBenchmark(config)}
                  isBusy={runState !== "idle"}
                  onGoToLive={() => setActivePage("simulator")}
                />
              )}

              {activePage === "scaling" && (
                <ScalingPage
                  config={config}
                  maxWorkers={maxWorkers}
                  runState={runState}
                  scalingProgress={scalingProgress}
                  scalingResults={scalingResults}
                  scalingStrategy={scalingStrategy}
                  theme={theme}
                  onRunScalingStudy={runScalingStudy}
                  onCancel={cancelRun}
                />
              )}

              {activePage === "trace" && (
                <TracePage
                  timeline={timeline}
                  eventTrace={eventTrace}
                  lastMetrics={lastMetrics}
                />
              )}

              {activePage === "algorithms" && (
                <AlgorithmsPage onGoToLive={() => setActivePage("simulator")} />
              )}
            </motion.main>
          </AnimatePresence>

          <footer className="app-footer">
            <span>
              Parallel Task Scheduling &amp; Load Balancing System · Real-Time Multi-Core &amp; Virtual Cluster Simulator
            </span>
          </footer>
        </div>
      </div>
    </div>
  );
}
