"""
main.py
Owner: Umer Arslan (23021519-137) - Backend & Parallel Engine Lead

FastAPI + WebSocket server exposing live hardware telemetry, task preview,
real-time parallel execution streaming, 6-strategy benchmarks, and core scaling sweeps.
"""

from __future__ import annotations

import asyncio
import json
import os
import platform
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional

import psutil
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from engine.schedulers import STRATEGIES, run_schedule
from engine.virtual_cluster import compare_virtual_cluster, simulate_virtual_cluster
from engine.workloads import TASK_TYPES, generate_tasks


app = FastAPI(
    title="Parallel Task Scheduling & Load Balancing System",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ALL_STRATEGIES = [
    "sequential",
    "round_robin",
    "lpt",
    "dynamic_queue",
    "guided_self",
    "work_stealing",
]


class PreviewRequest(BaseModel):
    task_count: int = Field(default=20, ge=4, le=60)
    task_type: str = "prime_count"
    pattern: str = "skewed"
    seed: int = 42


class VirtualClusterRequest(BaseModel):
    num_cores: int = Field(default=16, ge=2, le=64)
    task_count: int = Field(default=48, ge=4, le=160)
    strategy: str = "work_stealing"
    pattern: str = "skewed"
    heterogeneous: bool = False
    steal_overhead_ms: float = Field(default=4.0, ge=0.0, le=50.0)
    seed: int = 42


@app.get("/api/health")
def health() -> Dict[str, Any]:
    return {"status": "ok"}


@app.post("/api/virtual-cluster/run")
def virtual_cluster_run(req: VirtualClusterRequest) -> Dict[str, Any]:
    return simulate_virtual_cluster(
        num_cores=req.num_cores,
        task_count=req.task_count,
        strategy=req.strategy,
        pattern=req.pattern,
        heterogeneous=req.heterogeneous,
        steal_overhead_ms=req.steal_overhead_ms,
        seed=req.seed,
    )


@app.post("/api/virtual-cluster/compare")
def virtual_cluster_compare(req: VirtualClusterRequest) -> Dict[str, Any]:
    return compare_virtual_cluster(
        num_cores=req.num_cores,
        task_count=req.task_count,
        pattern=req.pattern,
        heterogeneous=req.heterogeneous,
        steal_overhead_ms=req.steal_overhead_ms,
        seed=req.seed,
    )


@app.get("/api/live-telemetry")
def live_telemetry() -> Dict[str, Any]:
    """Non-blocking snapshot of real-time per-core CPU %, frequency, context switches, and RAM."""
    per_core_pct = psutil.cpu_percent(interval=None, percpu=True)
    freq = psutil.cpu_freq()
    mem = psutil.virtual_memory()
    stats = psutil.cpu_stats()
    return {
        "per_core_pct": per_core_pct,
        "cpu_avg_pct": round(sum(per_core_pct) / max(1, len(per_core_pct)), 1),
        "cpu_freq_mhz": round(freq.current, 0) if freq else None,
        "ctx_switches": stats.ctx_switches,
        "interrupts": stats.interrupts,
        "memory_used_gb": round(mem.used / (1024 ** 3), 2),
        "memory_total_gb": round(mem.total / (1024 ** 3), 2),
        "memory_used_pct": mem.percent,
    }


@app.get("/api/system-info")
def system_info() -> Dict[str, Any]:
    logical = psutil.cpu_count(logical=True) or os.cpu_count() or 4
    physical = psutil.cpu_count(logical=False) or max(1, logical // 2)
    per_core_pct = psutil.cpu_percent(interval=0.05, percpu=True)
    mem = psutil.virtual_memory()
    freq = psutil.cpu_freq()
    return {
        "logical_cores": logical,
        "physical_cores": physical,
        "recommended_workers": min(8, max(2, physical)),
        "per_core_pct": per_core_pct,
        "cpu_freq_mhz": round(freq.current, 0) if freq else None,
        "memory_used_pct": mem.percent,
        "memory_total_gb": round(mem.total / (1024 ** 3), 2),
        "os_name": f"{platform.system()} {platform.release()}",
        "architecture": platform.machine(),
        "processor": platform.processor() or platform.machine(),
        "python_version": platform.python_version(),
        "strategies": STRATEGIES,
        "task_types": TASK_TYPES,
        "group_members": [
            {
                "name": "Haris Rasheed",
                "roll": "23021519-120",
                "role": "Frontend & Live Visualization (React + Vite)",
            },
            {
                "name": "Hamza Tahir",
                "roll": "23021519-097",
                "role": "Scheduling & Load Balancing Algorithms",
            },
            {
                "name": "Umer Arslan",
                "roll": "23021519-137",
                "role": "Backend, Parallel Engine & PDC Metrics",
            },
        ],
    }


@app.post("/api/tasks/preview")
def preview_tasks(req: PreviewRequest) -> Dict[str, Any]:
    tasks = generate_tasks(
        count=req.task_count,
        task_type=req.task_type,
        pattern=req.pattern,
        seed=req.seed,
    )
    return {"tasks": tasks}


@app.websocket("/ws/scheduler")
async def scheduler_ws(websocket: WebSocket) -> None:
    await websocket.accept()
    loop = asyncio.get_running_loop()
    cancel_event = threading.Event()
    active_task: Optional[asyncio.Task] = None

    def send_threadsafe(payload: Dict[str, Any]) -> None:
        async def _send() -> None:
            try:
                await websocket.send_text(json.dumps(payload))
            except Exception:
                pass

        asyncio.run_coroutine_threadsafe(_send(), loop)

    try:
        while True:
            raw = await websocket.receive_text()
            msg = json.loads(raw)
            action = msg.get("action")

            if action == "cancel":
                cancel_event.set()
                continue

            if active_task and not active_task.done():
                await websocket.send_text(
                    json.dumps({"type": "error", "message": "A simulation is already running."})
                )
                continue

            cancel_event.clear()

            if action == "run_single":
                task_count = int(msg.get("task_count", 20))
                task_type = msg.get("task_type", "prime_count")
                pattern = msg.get("pattern", "skewed")
                seed = int(msg.get("seed", 42))
                strategy = msg.get("strategy", "work_stealing")
                num_workers = int(msg.get("num_workers", 4))
                execution_mode = msg.get("execution_mode", "process")
                seq_baseline = msg.get("sequential_baseline_ms")

                tasks = generate_tasks(
                    count=task_count,
                    task_type=task_type,
                    pattern=pattern,
                    seed=seed,
                )

                def _worker_job() -> None:
                    try:
                        run_schedule(
                            tasks=tasks,
                            strategy=strategy,
                            num_workers=num_workers,
                            execution_mode=execution_mode,
                            emit=send_threadsafe,
                            sequential_baseline_ms=seq_baseline,
                            cancel_event=cancel_event,
                        )
                    except Exception as exc:
                        send_threadsafe({"type": "error", "message": str(exc)})

                active_task = asyncio.create_task(asyncio.to_thread(_worker_job))

            elif action == "run_benchmark":
                task_count = int(msg.get("task_count", 20))
                task_type = msg.get("task_type", "prime_count")
                pattern = msg.get("pattern", "skewed")
                seed = int(msg.get("seed", 42))
                num_workers = int(msg.get("num_workers", 4))
                execution_mode = msg.get("execution_mode", "process")
                strategies_list: List[str] = msg.get("strategies", ALL_STRATEGIES)

                tasks = generate_tasks(
                    count=task_count,
                    task_type=task_type,
                    pattern=pattern,
                    seed=seed,
                )

                def _benchmark_job() -> None:
                    try:
                        results: List[Dict[str, Any]] = []
                        measured_seq_ms: Optional[float] = None
                        send_threadsafe(
                            {
                                "type": "benchmark_started",
                                "strategies": strategies_list,
                                "total_runs": len(strategies_list),
                            }
                        )

                        for idx, strat in enumerate(strategies_list):
                            if cancel_event.is_set():
                                raise RuntimeError("Benchmark cancelled by user")

                            send_threadsafe(
                                {
                                    "type": "benchmark_step",
                                    "step_index": idx,
                                    "total_runs": len(strategies_list),
                                    "strategy": strat,
                                }
                            )

                            outcome = run_schedule(
                                tasks=tasks,
                                strategy=strat,
                                num_workers=num_workers,
                                execution_mode=execution_mode,
                                emit=send_threadsafe,
                                sequential_baseline_ms=measured_seq_ms,
                                cancel_event=cancel_event,
                            )

                            if strat == "sequential":
                                measured_seq_ms = outcome["metrics"]["makespan_ms"]
                            results.append(outcome["metrics"])

                        send_threadsafe(
                            {
                                "type": "benchmark_completed",
                                "results": results,
                                "sequential_baseline_ms": measured_seq_ms,
                            }
                        )
                    except Exception as exc:
                        send_threadsafe({"type": "error", "message": str(exc)})

                active_task = asyncio.create_task(asyncio.to_thread(_benchmark_job))

            elif action == "run_scaling_study":
                task_count = int(msg.get("task_count", 16))
                task_type = msg.get("task_type", "prime_count")
                pattern = msg.get("pattern", "skewed")
                seed = int(msg.get("seed", 42))
                max_workers = max(2, min(8, int(msg.get("max_workers", 4))))
                strategy = msg.get("strategy", "work_stealing")
                execution_mode = msg.get("execution_mode", "process")

                tasks = generate_tasks(
                    count=task_count,
                    task_type=task_type,
                    pattern=pattern,
                    seed=seed,
                )

                def _scaling_job() -> None:
                    try:
                        worker_counts = list(range(1, max_workers + 1))
                        points: List[Dict[str, Any]] = []
                        seq_ms: Optional[float] = None

                        send_threadsafe(
                            {
                                "type": "scaling_started",
                                "strategy": strategy,
                                "worker_counts": worker_counts,
                                "total_runs": len(worker_counts),
                            }
                        )

                        for idx, n in enumerate(worker_counts):
                            if cancel_event.is_set():
                                raise RuntimeError("Scaling study cancelled by user")

                            cur_strat = "sequential" if n == 1 else strategy
                            send_threadsafe(
                                {
                                    "type": "scaling_step",
                                    "step_index": idx,
                                    "total_runs": len(worker_counts),
                                    "workers": n,
                                    "strategy": cur_strat,
                                }
                            )

                            outcome = run_schedule(
                                tasks=tasks,
                                strategy=cur_strat,
                                num_workers=n,
                                execution_mode=execution_mode,
                                emit=None,  # keep scaling sweep crisp without flooding topology
                                sequential_baseline_ms=seq_ms,
                                cancel_event=cancel_event,
                            )

                            m = outcome["metrics"]
                            if n == 1:
                                seq_ms = m["makespan_ms"]
                            points.append(
                                {
                                    "workers": n,
                                    "strategy": cur_strat,
                                    "makespan_ms": m["makespan_ms"],
                                    "speedup": m["speedup"],
                                    "ideal_speedup": n,
                                    "efficiency_pct": m["efficiency_pct"],
                                    "balance_score_pct": m["balance_score_pct"],
                                }
                            )
                            send_threadsafe(
                                {
                                    "type": "scaling_point",
                                    "point": points[-1],
                                }
                            )

                        send_threadsafe(
                            {
                                "type": "scaling_completed",
                                "strategy": strategy,
                                "points": points,
                            }
                        )
                    except Exception as exc:
                        send_threadsafe({"type": "error", "message": str(exc)})

                active_task = asyncio.create_task(asyncio.to_thread(_scaling_job))

    except WebSocketDisconnect:
        cancel_event.set()


_dist_dir = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if _dist_dir.exists():
    app.mount("/", StaticFiles(directory=str(_dist_dir), html=True), name="static")
