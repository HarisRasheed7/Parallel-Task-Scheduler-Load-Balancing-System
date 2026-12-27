"""
virtual_cluster.py
Owner: Hamza Tahir (23021519-097) & Umer Arslan (23021519-137)

Discrete-event Virtual Many-Core Cluster Simulator (4 to 64+ virtual cores)
for research & testing beyond physical host CPU limits.
Supports homogeneous and heterogeneous (Big.LITTLE) core speeds,
dispatch/steal latency modeling, and full strategy comparison.
"""

from __future__ import annotations

import heapq
import math
import random
from typing import Any, Dict, List


VIRTUAL_STRATEGIES = ["round_robin", "lpt", "dynamic_queue", "guided_self", "work_stealing"]


def generate_virtual_tasks(
    count: int = 48,
    pattern: str = "skewed",
    seed: int = 42,
) -> List[Dict[str, Any]]:
    """Generate synthetic computational tasks with base cost in ms."""
    rng = random.Random(seed)
    tasks: List[Dict[str, Any]] = []

    for i in range(count):
        if pattern == "uniform":
            base_cost = rng.uniform(95.0, 115.0)
        elif pattern == "skewed":
            # Heavy stragglers every 4th task
            if i % 4 == 0:
                base_cost = rng.uniform(320.0, 480.0)
            else:
                base_cost = rng.uniform(45.0, 95.0)
        elif pattern == "burst":
            block = (i // 4) % 2
            base_cost = rng.uniform(260.0, 400.0) if block == 0 else rng.uniform(40.0, 80.0)
        else:
            base_cost = rng.uniform(60.0, 240.0)

        tier = "heavy" if base_cost >= 240 else ("medium" if base_cost >= 115 else "light")
        tasks.append(
            {
                "id": f"VT{i + 1:03d}",
                "index": i,
                "base_cost_ms": round(base_cost, 1),
                "weight": max(1, min(10, round(base_cost / 45.0))),
                "size_tier": tier,
            }
        )
    return tasks


def build_virtual_cores(
    num_cores: int,
    heterogeneous: bool = False,
) -> List[Dict[str, Any]]:
    """
    Create virtual core definitions.
    If heterogeneous=True, top 25% are Fast Performance cores (2.0x speed),
    and the rest are Standard Efficiency cores (1.0x speed).
    """
    cores: List[Dict[str, Any]] = []
    fast_cutoff = max(1, num_cores // 4) if heterogeneous else 0
    for cid in range(num_cores):
        is_fast = cid < fast_cutoff
        speed = 2.0 if is_fast else 1.0
        cores.append(
            {
                "core_id": cid,
                "label": f"VC{cid:02d}",
                "tier": "P-Core (2.0x)" if is_fast else "E-Core (1.0x)",
                "speed": speed,
            }
        )
    return cores


def simulate_virtual_cluster(
    num_cores: int = 16,
    task_count: int = 48,
    strategy: str = "work_stealing",
    pattern: str = "skewed",
    heterogeneous: bool = False,
    steal_overhead_ms: float = 4.0,
    seed: int = 42,
) -> Dict[str, Any]:
    """
    Run an exact discrete-event simulation across `num_cores` virtual cores.
    Returns timeline bars, steal events, per-core utilization, and PDC metrics.
    """
    num_cores = max(2, min(64, int(num_cores)))
    task_count = max(4, min(160, int(task_count)))
    tasks = generate_virtual_tasks(count=task_count, pattern=pattern, seed=seed)
    cores = build_virtual_cores(num_cores=num_cores, heterogeneous=heterogeneous)

    # Sequential 1-core reference (on 1.0x standard core)
    seq_makespan_ms = sum(t["base_cost_ms"] for t in tasks)

    timeline: List[Dict[str, Any]] = []
    steals: List[Dict[str, Any]] = []
    core_busy = [0.0] * num_cores
    core_tasks = [0] * num_cores
    core_stolen = [0] * num_cores

    if strategy in ("round_robin", "lpt"):
        # Static assignment before execution
        bins: List[List[Dict[str, Any]]] = [[] for _ in range(num_cores)]
        if strategy == "round_robin":
            for idx, t in enumerate(tasks):
                bins[idx % num_cores].append(t)
        else:
            # LPT: sort heaviest first, assign to core with lowest projected completion time
            projected = [0.0] * num_cores
            for t in sorted(tasks, key=lambda x: x["base_cost_ms"], reverse=True):
                best = min(
                    range(num_cores),
                    key=lambda c: projected[c] + t["base_cost_ms"] / cores[c]["speed"],
                )
                bins[best].append(t)
                projected[best] += t["base_cost_ms"] / cores[best]["speed"]

        for cid in range(num_cores):
            clock = 0.0
            speed = cores[cid]["speed"]
            for t in bins[cid]:
                dur = t["base_cost_ms"] / speed
                start = clock
                end = clock + dur
                timeline.append(
                    {
                        "task_id": t["id"],
                        "core_id": cid,
                        "start_ms": round(start, 2),
                        "end_ms": round(end, 2),
                        "duration_ms": round(dur, 2),
                        "size_tier": t["size_tier"],
                        "weight": t["weight"],
                        "was_stolen": False,
                        "stolen_from": None,
                    }
                )
                core_busy[cid] += dur
                core_tasks[cid] += 1
                clock = end

    elif strategy in ("dynamic_queue", "guided_self"):
        # Shared pool discrete-event simulation using a min-heap of core free times
        pool = list(tasks)
        heap = [(0.0, cid) for cid in range(num_cores)]
        heapq.heapify(heap)

        while pool:
            free_time, cid = heapq.heappop(heap)
            speed = cores[cid]["speed"]
            if strategy == "dynamic_queue":
                chunk = [pool.pop(0)]
            else:
                chunk_size = max(1, math.ceil(len(pool) / (2 * num_cores)))
                chunk = [pool.pop(0) for _ in range(min(chunk_size, len(pool)))]

            clock = free_time + 1.5  # tiny dispatch sync overhead
            for t in chunk:
                dur = t["base_cost_ms"] / speed
                start = clock
                end = clock + dur
                timeline.append(
                    {
                        "task_id": t["id"],
                        "core_id": cid,
                        "start_ms": round(start, 2),
                        "end_ms": round(end, 2),
                        "duration_ms": round(dur, 2),
                        "size_tier": t["size_tier"],
                        "weight": t["weight"],
                        "was_stolen": False,
                        "stolen_from": None,
                    }
                )
                core_busy[cid] += dur
                core_tasks[cid] += 1
                clock = end

            heapq.heappush(heap, (clock, cid))

    elif strategy == "work_stealing":
        # Initial Round-Robin deques + dynamic tail stealing when a core becomes free
        deques: List[List[Dict[str, Any]]] = [[] for _ in range(num_cores)]
        for idx, t in enumerate(tasks):
            deques[idx % num_cores].append(t)

        heap = [(0.0, cid) for cid in range(num_cores)]
        heapq.heapify(heap)

        while heap:
            free_time, cid = heapq.heappop(heap)
            task = None
            stolen_from = None

            if deques[cid]:
                task = deques[cid].pop(0)
            else:
                # Steal from tail of core with most remaining tasks
                victims = [v for v in range(num_cores) if v != cid and len(deques[v]) > 0]
                if victims:
                    victim = max(victims, key=lambda v: len(deques[v]))
                    task = deques[victim].pop()
                    stolen_from = victim

            if task is None:
                continue

            start = free_time + (steal_overhead_ms if stolen_from is not None else 0.0)
            dur = task["base_cost_ms"] / cores[cid]["speed"]
            end = start + dur

            if stolen_from is not None:
                steals.append(
                    {
                        "task_id": task["id"],
                        "from_core": stolen_from,
                        "to_core": cid,
                        "at_ms": round(free_time, 2),
                    }
                )
                core_stolen[cid] += 1

            timeline.append(
                {
                    "task_id": task["id"],
                    "core_id": cid,
                    "start_ms": round(start, 2),
                    "end_ms": round(end, 2),
                    "duration_ms": round(dur, 2),
                    "size_tier": task["size_tier"],
                    "weight": task["weight"],
                    "was_stolen": stolen_from is not None,
                    "stolen_from": stolen_from,
                }
            )
            core_busy[cid] += dur
            core_tasks[cid] += 1
            heapq.heappush(heap, (end, cid))

    else:
        raise ValueError(f"Unknown virtual strategy: {strategy}")

    makespan_ms = max((b["end_ms"] for b in timeline), default=0.01)
    total_capacity_speed = sum(c["speed"] for c in cores)
    speedup = seq_makespan_ms / max(0.01, makespan_ms)
    efficiency_pct = min(100.0, (speedup / total_capacity_speed) * 100.0)

    per_core: List[Dict[str, Any]] = []
    for cid in range(num_cores):
        busy = core_busy[cid]
        idle = max(0.0, makespan_ms - busy)
        util = min(100.0, (busy / max(0.01, makespan_ms)) * 100.0)
        per_core.append(
            {
                "core_id": cid,
                "label": cores[cid]["label"],
                "tier": cores[cid]["tier"],
                "speed": cores[cid]["speed"],
                "tasks_completed": core_tasks[cid],
                "stolen_tasks": core_stolen[cid],
                "busy_ms": round(busy, 1),
                "idle_ms": round(idle, 1),
                "utilization_pct": round(util, 1),
            }
        )

    avg_util = sum(c["utilization_pct"] for c in per_core) / num_cores
    avg_busy = sum(core_busy) / num_cores
    max_busy = max(core_busy) if core_busy else 0.0
    imbalance = max(0.0, (max_busy - avg_busy) / avg_busy) if avg_busy > 0 else 0.0
    balance_score = max(0.0, min(100.0, (1.0 - imbalance) * 100.0))

    return {
        "metrics": {
            "strategy": strategy,
            "num_cores": num_cores,
            "heterogeneous": heterogeneous,
            "task_count": task_count,
            "pattern": pattern,
            "makespan_ms": round(makespan_ms, 1),
            "sequential_baseline_ms": round(seq_makespan_ms, 1),
            "speedup": round(speedup, 2),
            "efficiency_pct": round(efficiency_pct, 1),
            "avg_utilization_pct": round(avg_util, 1),
            "balance_score_pct": round(balance_score, 1),
            "imbalance_factor": round(imbalance, 3),
            "steals_count": len(steals),
        },
        "cores": per_core,
        "timeline": sorted(timeline, key=lambda b: (b["start_ms"], b["core_id"])),
        "steals": steals,
    }


def compare_virtual_cluster(
    num_cores: int = 16,
    task_count: int = 48,
    pattern: str = "skewed",
    heterogeneous: bool = False,
    steal_overhead_ms: float = 4.0,
    seed: int = 42,
) -> Dict[str, Any]:
    """Compare all 5 parallel strategies on the same virtual cluster configuration."""
    summaries = []
    for strat in VIRTUAL_STRATEGIES:
        res = simulate_virtual_cluster(
            num_cores=num_cores,
            task_count=task_count,
            strategy=strat,
            pattern=pattern,
            heterogeneous=heterogeneous,
            steal_overhead_ms=steal_overhead_ms,
            seed=seed,
        )
        summaries.append(res["metrics"])
    return {"results": summaries}
