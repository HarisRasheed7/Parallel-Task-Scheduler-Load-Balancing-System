"""
schedulers.py
Owner: Hamza Tahir (23021519-097) - Scheduling & Load Balancing Algorithms Lead

Implements 6 task scheduling & load balancing strategies across OS processes
(true multi-core parallelism) or Python threads (for GIL comparison):
  1. sequential     - Single-worker FIFO baseline
  2. round_robin    - Static cyclic pre-assignment (task[i] -> worker[i % N])
  3. lpt            - Static Greedy Longest Processing Time First
  4. dynamic_queue  - Dynamic Master-Worker shared pull queue
  5. guided_self    - Guided Self-Scheduling (adaptive decreasing chunk sizes)
  6. work_stealing  - Dynamic local deques with cross-worker task stealing
"""

from __future__ import annotations

import math
import multiprocessing as mp
import os
import queue
import threading
import time
from typing import Any, Callable, Dict, List, Optional

from .metrics import compute_run_metrics
from .workloads import execute_task


STRATEGIES = {
    "sequential": {
        "name": "Sequential (1 Core)",
        "category": "Baseline",
        "description": "Executes all tasks one after another on a single worker to establish T_seq.",
    },
    "round_robin": {
        "name": "Static Round-Robin",
        "category": "Static",
        "description": "Pre-assigns task i to worker (i mod N) upfront. Suffers when task sizes vary.",
    },
    "lpt": {
        "name": "Greedy LPT",
        "category": "Static Optimized",
        "description": "Sorts tasks heaviest-first and assigns each to the lightest-loaded worker bin.",
    },
    "dynamic_queue": {
        "name": "Dynamic Work Queue",
        "category": "Dynamic",
        "description": "Shared pull queue: free workers immediately pull the next task on demand.",
    },
    "guided_self": {
        "name": "Guided Self-Sched",
        "category": "Dynamic Chunked",
        "description": "Workers pull decreasing chunk sizes ceil(R / 2N) to minimize both lock contention and tail lag.",
    },
    "work_stealing": {
        "name": "Dynamic Work Stealing",
        "category": "Dynamic Advanced",
        "description": "Each worker has a local deque; idle workers steal tail tasks from busy peers.",
    },
}


# ---------------------------------------------------------------------------
# Worker Entrypoints (Top-level functions so Windows 'spawn' can pickle them)
# ---------------------------------------------------------------------------

def _static_worker(
    worker_id: int,
    assigned_tasks: List[Dict[str, Any]],
    ready_barrier: Any,
    start_event: Any,
    t0_shared: Any,
    event_q: Any,
) -> None:
    """Executes a statically assigned list of tasks."""
    ready_barrier.wait()
    start_event.wait()
    t0 = t0_shared.value
    pid = os.getpid()

    for task in assigned_tasks:
        start_ms = (time.perf_counter() - t0) * 1000.0
        event_q.put(
            {
                "type": "task_started",
                "worker_id": worker_id,
                "pid": pid,
                "task_id": task["id"],
                "task_type": task["type"],
                "weight": task["weight"],
                "size_tier": task["size_tier"],
                "start_ms": round(start_ms, 2),
                "was_stolen": False,
            }
        )
        preview = execute_task(task)
        end_ms = (time.perf_counter() - t0) * 1000.0
        event_q.put(
            {
                "type": "task_completed",
                "worker_id": worker_id,
                "pid": pid,
                "task_id": task["id"],
                "task_type": task["type"],
                "weight": task["weight"],
                "size_tier": task["size_tier"],
                "start_ms": round(start_ms, 2),
                "end_ms": round(end_ms, 2),
                "duration_ms": round(end_ms - start_ms, 2),
                "result": preview,
                "was_stolen": False,
            }
        )

    event_q.put({"type": "worker_finished", "worker_id": worker_id})


def _dynamic_queue_worker(
    worker_id: int,
    task_q: Any,
    ready_barrier: Any,
    start_event: Any,
    t0_shared: Any,
    event_q: Any,
) -> None:
    """Pulls tasks dynamically from a shared concurrent queue until sentinel None."""
    ready_barrier.wait()
    start_event.wait()
    t0 = t0_shared.value
    pid = os.getpid()

    while True:
        task = task_q.get()
        if task is None:
            break

        start_ms = (time.perf_counter() - t0) * 1000.0
        event_q.put(
            {
                "type": "task_started",
                "worker_id": worker_id,
                "pid": pid,
                "task_id": task["id"],
                "task_type": task["type"],
                "weight": task["weight"],
                "size_tier": task["size_tier"],
                "start_ms": round(start_ms, 2),
                "was_stolen": False,
            }
        )
        preview = execute_task(task)
        end_ms = (time.perf_counter() - t0) * 1000.0
        event_q.put(
            {
                "type": "task_completed",
                "worker_id": worker_id,
                "pid": pid,
                "task_id": task["id"],
                "task_type": task["type"],
                "weight": task["weight"],
                "size_tier": task["size_tier"],
                "start_ms": round(start_ms, 2),
                "end_ms": round(end_ms, 2),
                "duration_ms": round(end_ms - start_ms, 2),
                "result": preview,
                "was_stolen": False,
            }
        )

    event_q.put({"type": "worker_finished", "worker_id": worker_id})


def _guided_self_worker(
    worker_id: int,
    num_workers: int,
    shared_pool: Any,
    pool_lock: Any,
    ready_barrier: Any,
    start_event: Any,
    t0_shared: Any,
    event_q: Any,
) -> None:
    """
    Guided Self-Scheduling (GSS):
    Pulls adaptive chunks of size max(1, ceil(remaining / (2 * N))).
    Large chunks early reduce synchronization; 1-task chunks at the end prevent stragglers.
    """
    ready_barrier.wait()
    start_event.wait()
    t0 = t0_shared.value
    pid = os.getpid()

    while True:
        chunk: List[Dict[str, Any]] = []
        with pool_lock:
            remaining = len(shared_pool)
            if remaining > 0:
                chunk_size = max(1, math.ceil(remaining / (2 * num_workers)))
                for _ in range(min(chunk_size, remaining)):
                    chunk.append(shared_pool.pop(0))

        if not chunk:
            break

        for task in chunk:
            start_ms = (time.perf_counter() - t0) * 1000.0
            event_q.put(
                {
                    "type": "task_started",
                    "worker_id": worker_id,
                    "pid": pid,
                    "task_id": task["id"],
                    "task_type": task["type"],
                    "weight": task["weight"],
                    "size_tier": task["size_tier"],
                    "start_ms": round(start_ms, 2),
                    "was_stolen": False,
                    "chunk_size": len(chunk),
                }
            )
            preview = execute_task(task)
            end_ms = (time.perf_counter() - t0) * 1000.0
            event_q.put(
                {
                    "type": "task_completed",
                    "worker_id": worker_id,
                    "pid": pid,
                    "task_id": task["id"],
                    "task_type": task["type"],
                    "weight": task["weight"],
                    "size_tier": task["size_tier"],
                    "start_ms": round(start_ms, 2),
                    "end_ms": round(end_ms, 2),
                    "duration_ms": round(end_ms - start_ms, 2),
                    "result": preview,
                    "was_stolen": False,
                    "chunk_size": len(chunk),
                }
            )

    event_q.put({"type": "worker_finished", "worker_id": worker_id})


def _work_stealing_worker(
    worker_id: int,
    num_workers: int,
    deques: List[Any],
    locks: List[Any],
    ready_barrier: Any,
    start_event: Any,
    t0_shared: Any,
    event_q: Any,
) -> None:
    """
    Executes tasks from its own local deque (pop front).
    When empty, steals a task from the tail of the busiest peer's deque.
    """
    ready_barrier.wait()
    start_event.wait()
    t0 = t0_shared.value
    pid = os.getpid()

    while True:
        task = None
        stolen_from: Optional[int] = None

        with locks[worker_id]:
            if len(deques[worker_id]) > 0:
                task = deques[worker_id].pop(0)

        if task is None:
            candidates = sorted(
                [w for w in range(num_workers) if w != worker_id],
                key=lambda w: len(deques[w]),
                reverse=True,
            )
            for victim in candidates:
                with locks[victim]:
                    if len(deques[victim]) > 0:
                        task = deques[victim].pop()
                        stolen_from = victim
                        break

        if task is None:
            break

        if stolen_from is not None:
            steal_ms = (time.perf_counter() - t0) * 1000.0
            event_q.put(
                {
                    "type": "task_stolen",
                    "from_worker": stolen_from,
                    "to_worker": worker_id,
                    "task_id": task["id"],
                    "at_ms": round(steal_ms, 2),
                }
            )

        start_ms = (time.perf_counter() - t0) * 1000.0
        was_stolen = stolen_from is not None
        event_q.put(
            {
                "type": "task_started",
                "worker_id": worker_id,
                "pid": pid,
                "task_id": task["id"],
                "task_type": task["type"],
                "weight": task["weight"],
                "size_tier": task["size_tier"],
                "start_ms": round(start_ms, 2),
                "was_stolen": was_stolen,
                "stolen_from": stolen_from,
            }
        )
        preview = execute_task(task)
        end_ms = (time.perf_counter() - t0) * 1000.0
        event_q.put(
            {
                "type": "task_completed",
                "worker_id": worker_id,
                "pid": pid,
                "task_id": task["id"],
                "task_type": task["type"],
                "weight": task["weight"],
                "size_tier": task["size_tier"],
                "start_ms": round(start_ms, 2),
                "end_ms": round(end_ms, 2),
                "duration_ms": round(end_ms - start_ms, 2),
                "result": preview,
                "was_stolen": was_stolen,
                "stolen_from": stolen_from,
            }
        )

    event_q.put({"type": "worker_finished", "worker_id": worker_id})


# ---------------------------------------------------------------------------
# Static Partition Helpers
# ---------------------------------------------------------------------------

def _partition_round_robin(tasks: List[Dict[str, Any]], num_workers: int) -> List[List[Dict[str, Any]]]:
    bins: List[List[Dict[str, Any]]] = [[] for _ in range(num_workers)]
    for idx, task in enumerate(tasks):
        bins[idx % num_workers].append(task)
    return bins


def _partition_lpt(tasks: List[Dict[str, Any]], num_workers: int) -> List[List[Dict[str, Any]]]:
    """Longest Processing Time First: sort descending by weight, assign to lightest bin."""
    bins: List[List[Dict[str, Any]]] = [[] for _ in range(num_workers)]
    bin_loads = [0] * num_workers
    sorted_tasks = sorted(tasks, key=lambda t: t["weight"], reverse=True)
    for task in sorted_tasks:
        lightest = min(range(num_workers), key=lambda w: bin_loads[w])
        bins[lightest].append(task)
        bin_loads[lightest] += task["weight"]
    return bins


# ---------------------------------------------------------------------------
# Unified Orchestrator
# ---------------------------------------------------------------------------

class _SharedFloat:
    def __init__(self, val: float = 0.0) -> None:
        self.value = val


def run_schedule(
    tasks: List[Dict[str, Any]],
    strategy: str = "dynamic_queue",
    num_workers: int = 4,
    execution_mode: str = "process",
    emit: Optional[Callable[[Dict[str, Any]], None]] = None,
    sequential_baseline_ms: Optional[float] = None,
    cancel_event: Optional[threading.Event] = None,
) -> Dict[str, Any]:
    """
    Execute `tasks` using the requested scheduling strategy and execution mode
    ('process' for multiprocessing or 'thread' for threading/GIL comparison).
    """
    if strategy not in STRATEGIES:
        raise ValueError(f"Unknown strategy '{strategy}'")
    if execution_mode not in ("process", "thread"):
        raise ValueError("execution_mode must be 'process' or 'thread'")

    effective_workers = 1 if strategy == "sequential" else max(1, int(num_workers))
    emit_fn = emit or (lambda _ev: None)

    spawn_start = time.perf_counter()

    if execution_mode == "process":
        ctx = mp.get_context("spawn")
        manager = ctx.Manager()
        event_q = ctx.Queue()
        ready_barrier = ctx.Barrier(effective_workers + 1)
        start_event = ctx.Event()
        t0_shared = ctx.Value("d", 0.0)
    else:
        manager = None
        event_q = queue.Queue()
        ready_barrier = threading.Barrier(effective_workers + 1)
        start_event = threading.Event()
        t0_shared = _SharedFloat(0.0)

    workers = []
    initial_assignments: Dict[int, List[str]] = {}

    if strategy in ("sequential", "round_robin", "lpt"):
        if strategy == "sequential":
            bins = [list(tasks)]
        elif strategy == "round_robin":
            bins = _partition_round_robin(tasks, effective_workers)
        else:
            bins = _partition_lpt(tasks, effective_workers)

        for w in range(effective_workers):
            initial_assignments[w] = [t["id"] for t in bins[w]]
            target_args = (w, bins[w], ready_barrier, start_event, t0_shared, event_q)
            proc = (
                ctx.Process(target=_static_worker, args=target_args, daemon=True)
                if execution_mode == "process"
                else threading.Thread(target=_static_worker, args=target_args, daemon=True)
            )
            workers.append(proc)

    elif strategy == "dynamic_queue":
        task_q = ctx.Queue() if execution_mode == "process" else queue.Queue()
        for t in tasks:
            task_q.put(t)
        for _ in range(effective_workers):
            task_q.put(None)

        for w in range(effective_workers):
            target_args = (w, task_q, ready_barrier, start_event, t0_shared, event_q)
            proc = (
                ctx.Process(target=_dynamic_queue_worker, args=target_args, daemon=True)
                if execution_mode == "process"
                else threading.Thread(target=_dynamic_queue_worker, args=target_args, daemon=True)
            )
            workers.append(proc)

    elif strategy == "guided_self":
        if execution_mode == "process":
            shared_pool = manager.list(list(tasks))
            pool_lock = manager.Lock()
        else:
            shared_pool = list(tasks)
            pool_lock = threading.Lock()

        for w in range(effective_workers):
            target_args = (
                w,
                effective_workers,
                shared_pool,
                pool_lock,
                ready_barrier,
                start_event,
                t0_shared,
                event_q,
            )
            proc = (
                ctx.Process(target=_guided_self_worker, args=target_args, daemon=True)
                if execution_mode == "process"
                else threading.Thread(target=_guided_self_worker, args=target_args, daemon=True)
            )
            workers.append(proc)

    elif strategy == "work_stealing":
        bins = _partition_round_robin(tasks, effective_workers)
        if execution_mode == "process":
            deques = [manager.list(bins[w]) for w in range(effective_workers)]
            locks = [manager.Lock() for _ in range(effective_workers)]
        else:
            deques = [list(bins[w]) for w in range(effective_workers)]
            locks = [threading.Lock() for _ in range(effective_workers)]

        for w in range(effective_workers):
            initial_assignments[w] = [t["id"] for t in bins[w]]
            target_args = (
                w,
                effective_workers,
                deques,
                locks,
                ready_barrier,
                start_event,
                t0_shared,
                event_q,
            )
            proc = (
                ctx.Process(target=_work_stealing_worker, args=target_args, daemon=True)
                if execution_mode == "process"
                else threading.Thread(target=_work_stealing_worker, args=target_args, daemon=True)
            )
            workers.append(proc)

    for w in workers:
        w.start()

    ready_barrier.wait(timeout=30)
    t0 = time.perf_counter()
    t0_shared.value = t0
    start_event.set()
    spawn_overhead_ms = round((t0 - spawn_start) * 1000.0, 2)

    emit_fn(
        {
            "type": "run_started",
            "strategy": strategy,
            "execution_mode": execution_mode,
            "num_workers": effective_workers,
            "task_count": len(tasks),
            "spawn_overhead_ms": spawn_overhead_ms,
            "initial_assignments": initial_assignments,
            "tasks": [
                {"id": t["id"], "weight": t["weight"], "size_tier": t["size_tier"], "type": t["type"]}
                for t in tasks
            ],
        }
    )

    records: List[Dict[str, Any]] = []
    steal_events: List[Dict[str, Any]] = []
    finished_workers = 0

    try:
        while finished_workers < effective_workers:
            if cancel_event and cancel_event.is_set():
                if execution_mode == "process":
                    for w in workers:
                        if w.is_alive():
                            w.terminate()
                raise RuntimeError("Execution cancelled by user")

            try:
                ev = event_q.get(timeout=0.05)
            except queue.Empty:
                if all(not w.is_alive() for w in workers) and event_q.empty():
                    break
                continue

            ev_type = ev["type"]
            if ev_type == "worker_finished":
                finished_workers += 1
            elif ev_type == "task_completed":
                records.append(ev)
                emit_fn(ev)
            elif ev_type == "task_stolen":
                steal_events.append(ev)
                emit_fn(ev)
            else:
                emit_fn(ev)
    finally:
        for w in workers:
            w.join(timeout=2)
        if manager is not None:
            manager.shutdown()

    makespan_ms = (time.perf_counter() - t0) * 1000.0
    if records:
        makespan_ms = max(makespan_ms, max(float(r["end_ms"]) for r in records))

    metrics = compute_run_metrics(
        strategy=strategy,
        execution_mode=execution_mode,
        num_workers=effective_workers,
        makespan_ms=makespan_ms,
        records=records,
        steals_count=len(steal_events),
        sequential_baseline_ms=sequential_baseline_ms,
    )
    metrics["spawn_overhead_ms"] = spawn_overhead_ms

    timeline = sorted(
        [
            {
                "task_id": r["task_id"],
                "task_type": r.get("task_type", ""),
                "worker_id": r["worker_id"],
                "pid": r.get("pid"),
                "start_ms": r["start_ms"],
                "end_ms": r["end_ms"],
                "duration_ms": r["duration_ms"],
                "queue_wait_ms": r["start_ms"],
                "weight": r["weight"],
                "size_tier": r["size_tier"],
                "was_stolen": r.get("was_stolen", False),
                "stolen_from": r.get("stolen_from"),
                "chunk_size": r.get("chunk_size"),
                "result": r.get("result", ""),
            }
            for r in records
        ],
        key=lambda item: (item["start_ms"], item["worker_id"]),
    )

    payload = {
        "type": "run_completed",
        "metrics": metrics,
        "timeline": timeline,
        "steals": steal_events,
    }
    emit_fn(payload)
    return payload
