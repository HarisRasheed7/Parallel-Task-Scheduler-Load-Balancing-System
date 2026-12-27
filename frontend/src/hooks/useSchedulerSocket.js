import { useCallback, useEffect, useRef, useState } from "react";

/**
 * useSchedulerSocket.js
 * Owner: Haris Rasheed (23021519-120) - Frontend & Live Visualization Lead
 */

const STRATEGY_ORDER = [
  "sequential",
  "round_robin",
  "lpt",
  "dynamic_queue",
  "guided_self",
  "work_stealing",
];

function createEmptyWorkers(count) {
  return Array.from({ length: count }, (_, id) => ({
    id,
    pid: null,
    status: "idle",
    currentTask: null,
    completedCount: 0,
    stolenCount: 0,
    busyMs: 0,
    lastStealAt: 0,
  }));
}

export function useSchedulerSocket(defaultWorkers = 4) {
  const wsRef = useRef(null);
  const runStartClientRef = useRef(0);
  const rafRef = useRef(null);

  const [connected, setConnected] = useState(false);
  const [runState, setRunState] = useState("idle"); // idle | running | benchmarking | scaling
  const [activeStrategy, setActiveStrategy] = useState("work_stealing");
  const [activeMode, setActiveMode] = useState("process");
  const [activeWorkerCount, setActiveWorkerCount] = useState(defaultWorkers);

  const [tasks, setTasks] = useState([]);
  const [workers, setWorkers] = useState(() => createEmptyWorkers(defaultWorkers));
  const [timeline, setTimeline] = useState([]);
  const [liveElapsedMs, setLiveElapsedMs] = useState(0);

  const [packetFlows, setPacketFlows] = useState([]);
  const [stealArcs, setStealArcs] = useState([]);
  const [stealLog, setStealLog] = useState([]);
  const [eventTrace, setEventTrace] = useState([]);

  const [lastMetrics, setLastMetrics] = useState(null);
  const [seqBaselineMs, setSeqBaselineMs] = useState(null);
  const [benchmarkProgress, setBenchmarkProgress] = useState(null);
  const [benchmarkResults, setBenchmarkResults] = useState([]);
  const [runHistory, setRunHistory] = useState([]);

  const [scalingProgress, setScalingProgress] = useState(null);
  const [scalingResults, setScalingResults] = useState([]);
  const [scalingStrategy, setScalingStrategy] = useState("work_stealing");

  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      setPacketFlows((prev) => prev.filter((p) => now - p.createdAt < 950));
      setStealArcs((prev) => prev.filter((s) => now - s.createdAt < 1350));
    }, 150);
    return () => clearInterval(timer);
  }, []);

  const stopClock = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const startClock = useCallback(() => {
    stopClock();
    runStartClientRef.current = performance.now();
    const tick = () => {
      setLiveElapsedMs(performance.now() - runStartClientRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [stopClock]);

  const appendTrace = useCallback((entry) => {
    setEventTrace((prev) => [entry, ...prev.slice(0, 149)]);
  }, []);

  const handleMessage = useCallback(
    (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }

      const t = msg.type;

      if (t === "error") {
        setErrorMsg(msg.message || "Execution error");
        setRunState("idle");
        setBenchmarkProgress(null);
        setScalingProgress(null);
        stopClock();
        return;
      }

      if (t === "scaling_started") {
        setErrorMsg(null);
        setRunState("scaling");
        setScalingResults([]);
        setScalingStrategy(msg.strategy);
        setScalingProgress({
          stepIndex: 0,
          totalRuns: msg.total_runs,
          workers: 1,
          strategy: "sequential",
        });
        return;
      }

      if (t === "scaling_step") {
        setScalingProgress({
          stepIndex: msg.step_index,
          totalRuns: msg.total_runs,
          workers: msg.workers,
          strategy: msg.strategy,
        });
        return;
      }

      if (t === "scaling_point") {
        setScalingResults((prev) => [...prev, msg.point]);
        return;
      }

      if (t === "scaling_completed") {
        setScalingResults(msg.points || []);
        setScalingProgress(null);
        setRunState("idle");
        return;
      }

      if (t === "benchmark_started") {
        setErrorMsg(null);
        setRunState("benchmarking");
        setBenchmarkResults([]);
        setBenchmarkProgress({
          stepIndex: 0,
          totalRuns: msg.total_runs,
          strategy: msg.strategies?.[0] || "sequential",
        });
        return;
      }

      if (t === "benchmark_step") {
        setBenchmarkProgress({
          stepIndex: msg.step_index,
          totalRuns: msg.total_runs,
          strategy: msg.strategy,
        });
        return;
      }

      if (t === "benchmark_completed") {
        setBenchmarkResults(msg.results || []);
        if (msg.sequential_baseline_ms) {
          setSeqBaselineMs(msg.sequential_baseline_ms);
        }
        setBenchmarkProgress(null);
        setRunState("idle");
        stopClock();
        return;
      }

      if (t === "run_started") {
        setErrorMsg(null);
        setRunState((prev) => (prev === "benchmarking" ? "benchmarking" : "running"));
        setActiveStrategy(msg.strategy);
        setActiveMode(msg.execution_mode);
        setActiveWorkerCount(msg.num_workers);

        setWorkers(createEmptyWorkers(msg.num_workers));
        setTasks(
          (msg.tasks || []).map((task) => ({
            ...task,
            status: "queued",
            workerId: null,
          }))
        );
        setTimeline([]);
        setStealLog([]);
        setPacketFlows([]);
        setStealArcs([]);
        setEventTrace([
          {
            id: `start-${Date.now()}`,
            kind: "run_started",
            atMs: 0,
            summary: `Started ${msg.strategy} across ${msg.num_workers} worker(s) (${msg.execution_mode}, spawn ${msg.spawn_overhead_ms}ms)`,
          },
        ]);
        startClock();
        return;
      }

      if (t === "task_started") {
        const now = Date.now();
        setPacketFlows((prev) => [
          ...prev.slice(-24),
          {
            id: `${msg.task_id}-${now}-${Math.random()}`,
            workerId: msg.worker_id,
            taskId: msg.task_id,
            sizeTier: msg.size_tier,
            wasStolen: Boolean(msg.was_stolen),
            createdAt: now,
          },
        ]);

        setWorkers((prev) =>
          prev.map((w) =>
            w.id === msg.worker_id
              ? {
                  ...w,
                  pid: msg.pid ?? w.pid,
                  status: "busy",
                  currentTask: {
                    id: msg.task_id,
                    weight: msg.weight,
                    size_tier: msg.size_tier,
                    wasStolen: Boolean(msg.was_stolen),
                  },
                }
              : w
          )
        );

        setTasks((prev) =>
          prev.map((item) =>
            item.id === msg.task_id
              ? { ...item, status: "running", workerId: msg.worker_id }
              : item
          )
        );

        setTimeline((prev) => [
          ...prev,
          {
            task_id: msg.task_id,
            task_type: msg.task_type || "",
            worker_id: msg.worker_id,
            pid: msg.pid ?? null,
            start_ms: msg.start_ms,
            end_ms: null,
            duration_ms: null,
            queue_wait_ms: msg.start_ms,
            weight: msg.weight,
            size_tier: msg.size_tier,
            was_stolen: Boolean(msg.was_stolen),
            stolen_from: msg.stolen_from ?? null,
            chunk_size: msg.chunk_size ?? null,
            running: true,
          },
        ]);

        appendTrace({
          id: `ts-${msg.task_id}-${now}`,
          kind: "task_started",
          atMs: msg.start_ms,
          workerId: msg.worker_id,
          taskId: msg.task_id,
          tier: msg.size_tier,
          summary: `Core ${msg.worker_id} started ${msg.task_id} (W:${msg.weight}, ${msg.size_tier}${
            msg.chunk_size ? `, chunk ${msg.chunk_size}` : ""
          })`,
        });
        return;
      }

      if (t === "task_stolen") {
        const now = Date.now();
        setStealArcs((prev) => [
          ...prev.slice(-12),
          {
            id: `steal-${msg.task_id}-${now}`,
            from: msg.from_worker,
            to: msg.to_worker,
            taskId: msg.task_id,
            createdAt: now,
          },
        ]);
        setStealLog((prev) => [
          {
            taskId: msg.task_id,
            from: msg.from_worker,
            to: msg.to_worker,
            atMs: msg.at_ms,
          },
          ...prev.slice(0, 24),
        ]);
        setWorkers((prev) =>
          prev.map((w) =>
            w.id === msg.to_worker ? { ...w, lastStealAt: now } : w
          )
        );
        appendTrace({
          id: `steal-${msg.task_id}-${now}`,
          kind: "task_stolen",
          atMs: msg.at_ms,
          workerId: msg.to_worker,
          taskId: msg.task_id,
          summary: `Core ${msg.to_worker} stole ${msg.task_id} from Core ${msg.from_worker}`,
        });
        return;
      }

      if (t === "task_completed") {
        setWorkers((prev) =>
          prev.map((w) =>
            w.id === msg.worker_id
              ? {
                  ...w,
                  status: "idle",
                  currentTask: null,
                  completedCount: w.completedCount + 1,
                  stolenCount: w.stolenCount + (msg.was_stolen ? 1 : 0),
                  busyMs: w.busyMs + Number(msg.duration_ms || 0),
                }
              : w
          )
        );

        setTasks((prev) =>
          prev.map((item) =>
            item.id === msg.task_id
              ? {
                  ...item,
                  status: "completed",
                  workerId: msg.worker_id,
                  durationMs: msg.duration_ms,
                  result: msg.result,
                }
              : item
          )
        );

        setTimeline((prev) =>
          prev.map((bar) =>
            bar.task_id === msg.task_id
              ? {
                  ...bar,
                  end_ms: msg.end_ms,
                  duration_ms: msg.duration_ms,
                  result: msg.result,
                  running: false,
                }
              : bar
          )
        );

        appendTrace({
          id: `tc-${msg.task_id}-${Date.now()}`,
          kind: "task_completed",
          atMs: msg.end_ms,
          workerId: msg.worker_id,
          taskId: msg.task_id,
          tier: msg.size_tier,
          summary: `Core ${msg.worker_id} finished ${msg.task_id} in ${msg.duration_ms}ms — ${msg.result}`,
        });
        return;
      }

      if (t === "run_completed") {
        stopClock();
        const m = msg.metrics;
        setLastMetrics(m);
        if (msg.timeline) {
          setTimeline(msg.timeline.map((b) => ({ ...b, running: false })));
        }
        setLiveElapsedMs(m?.makespan_ms || 0);
        setWorkers((prev) =>
          prev.map((w) => {
            const summary = m?.per_worker?.find((pw) => pw.worker_id === w.id);
            return {
              ...w,
              status: "finished",
              currentTask: null,
              busyMs: summary ? summary.busy_ms : w.busyMs,
              utilizationPct: summary ? summary.utilization_pct : 0,
            };
          })
        );

        if (m?.strategy === "sequential") {
          setSeqBaselineMs(m.makespan_ms);
        }

        if (m) {
          appendTrace({
            id: `done-${Date.now()}`,
            kind: "run_completed",
            atMs: m.makespan_ms,
            summary: `Run completed in ${m.makespan_ms}ms · Speedup ${m.speedup}x · Efficiency ${m.efficiency_pct}% · Balance ${m.balance_score_pct}%`,
          });
          setRunHistory((prev) => {
            const filtered = prev.filter((item) => item.strategy !== m.strategy);
            const next = [...filtered, m];
            return next.sort(
              (a, b) =>
                STRATEGY_ORDER.indexOf(a.strategy) -
                STRATEGY_ORDER.indexOf(b.strategy)
            );
          });
        }

        setRunState((prev) => (prev === "benchmarking" ? "benchmarking" : "idle"));
      }
    },
    [appendTrace, startClock, stopClock]
  );

  useEffect(() => {
    let closedByUnmount = false;
    let reconnectTimer = null;

    function connect() {
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${protocol}//${window.location.host}/ws/scheduler`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        setErrorMsg(null);
      };
      ws.onmessage = (event) => handleMessage(event.data);
      ws.onclose = () => {
        setConnected(false);
        if (!closedByUnmount) {
          reconnectTimer = setTimeout(connect, 1500);
        }
      };
      ws.onerror = () => ws.close();
    }

    connect();
    return () => {
      closedByUnmount = true;
      stopClock();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, [handleMessage, stopClock]);

  const sendPayload = useCallback((payload) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    } else {
      setErrorMsg("WebSocket disconnected. Waiting for backend server...");
    }
  }, []);

  const runSingle = useCallback(
    (config) => {
      sendPayload({
        action: "run_single",
        ...config,
        sequential_baseline_ms:
          config.strategy === "sequential" ? null : seqBaselineMs,
      });
    },
    [sendPayload, seqBaselineMs]
  );

  const runBenchmark = useCallback(
    (config) => {
      setRunHistory([]);
      sendPayload({
        action: "run_benchmark",
        ...config,
      });
    },
    [sendPayload]
  );

  const runScalingStudy = useCallback(
    (config) => {
      sendPayload({
        action: "run_scaling_study",
        ...config,
      });
    },
    [sendPayload]
  );

  const cancelRun = useCallback(() => {
    sendPayload({ action: "cancel" });
  }, [sendPayload]);

  const clearHistory = useCallback(() => {
    setRunHistory([]);
    setBenchmarkResults([]);
    setSeqBaselineMs(null);
  }, []);

  return {
    connected,
    runState,
    activeStrategy,
    activeMode,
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
    seqBaselineMs,
    benchmarkProgress,
    benchmarkResults,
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
  };
}
