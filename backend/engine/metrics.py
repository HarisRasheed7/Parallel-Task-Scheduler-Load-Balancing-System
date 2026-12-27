"""
metrics.py
Owner: Umer Arslan (23021519-137) - Backend & Parallel Engine Lead

Computes Parallel & Distributed Computing performance metrics:
Makespan, Speedup, Parallel Efficiency, Per-Worker Utilization, and Load Imbalance.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional


def compute_run_metrics(
    strategy: str,
    execution_mode: str,
    num_workers: int,
    makespan_ms: float,
    records: List[Dict[str, Any]],
    steals_count: int = 0,
    sequential_baseline_ms: Optional[float] = None,
) -> Dict[str, Any]:
    """Compute comprehensive PDC scheduling and load-balancing metrics."""
    effective_workers = 1 if strategy == "sequential" else max(1, num_workers)
    makespan_ms = max(0.01, float(makespan_ms))

    total_work_ms = sum(float(r["duration_ms"]) for r in records)
    baseline_ms = (
        float(sequential_baseline_ms)
        if sequential_baseline_ms and sequential_baseline_ms > 0
        else total_work_ms
    )
    baseline_source = "measured" if (sequential_baseline_ms and sequential_baseline_ms > 0) else "sum_of_tasks"

    if strategy == "sequential":
        speedup = 1.0
        efficiency_pct = 100.0
    else:
        speedup = baseline_ms / makespan_ms
        efficiency_pct = (speedup / effective_workers) * 100.0

    # Aggregate per-worker stats
    worker_busy = {w: 0.0 for w in range(effective_workers)}
    worker_tasks = {w: 0 for w in range(effective_workers)}
    worker_stolen = {w: 0 for w in range(effective_workers)}

    for r in records:
        w = int(r["worker_id"])
        if w in worker_busy:
            worker_busy[w] += float(r["duration_ms"])
            worker_tasks[w] += 1
            if r.get("was_stolen"):
                worker_stolen[w] += 1

    per_worker: List[Dict[str, Any]] = []
    busy_values: List[float] = []
    for w in range(effective_workers):
        busy = min(worker_busy[w], makespan_ms)
        idle = max(0.0, makespan_ms - worker_busy[w])
        util = min(100.0, (worker_busy[w] / makespan_ms) * 100.0)
        busy_values.append(worker_busy[w])
        per_worker.append(
            {
                "worker_id": w,
                "label": f"Core {w}",
                "tasks_completed": worker_tasks[w],
                "stolen_tasks": worker_stolen[w],
                "busy_ms": round(worker_busy[w], 2),
                "idle_ms": round(idle, 2),
                "utilization_pct": round(util, 1),
            }
        )

    avg_busy = sum(busy_values) / effective_workers if effective_workers else 0.0
    max_busy = max(busy_values) if busy_values else 0.0
    min_busy = min(busy_values) if busy_values else 0.0

    avg_utilization_pct = (
        sum(w["utilization_pct"] for w in per_worker) / effective_workers
        if effective_workers
        else 0.0
    )

    # Load Imbalance Factor: (Max - Avg) / Avg (0 = ideal balance)
    if effective_workers == 1 or avg_busy <= 0.0:
        imbalance_factor = 0.0
    else:
        imbalance_factor = max(0.0, (max_busy - avg_busy) / avg_busy)

    balance_score_pct = max(0.0, min(100.0, (1.0 - imbalance_factor) * 100.0))
    throughput_tps = (len(records) / makespan_ms) * 1000.0

    return {
        "strategy": strategy,
        "execution_mode": execution_mode,
        "num_workers": effective_workers,
        "task_count": len(records),
        "makespan_ms": round(makespan_ms, 2),
        "total_work_ms": round(total_work_ms, 2),
        "sequential_baseline_ms": round(baseline_ms, 2),
        "baseline_source": baseline_source,
        "speedup": round(speedup, 2),
        "efficiency_pct": round(min(100.0, efficiency_pct), 1),
        "avg_utilization_pct": round(avg_utilization_pct, 1),
        "imbalance_factor": round(imbalance_factor, 3),
        "balance_score_pct": round(balance_score_pct, 1),
        "spread_ms": round(max_busy - min_busy, 2),
        "throughput_tps": round(throughput_tps, 2),
        "steals_count": steals_count,
        "per_worker": per_worker,
    }
