# Parallel Task Scheduling & Load Balancing System

A real-time **Parallel & Distributed Computing (PDC)** simulator, virtual cluster lab, and live benchmarking dashboard built with **React + Vite (Custom CSS)** and **Python FastAPI + Multiprocessing + WebSockets**.

---

## Author

* **Haris Rasheed 23021519-120**

---

## Implemented Scheduling & Load Balancing Strategies

1. **Sequential (1 Core Baseline):** Executes tasks sequentially to establish $T_{\text{seq}}$ for true Speedup calculation.
2. **Static Round-Robin:** Pre-assigns `task[i]` to `worker[i % N]`. Demonstrates severe load imbalance ("straggler problem") on skewed workloads.
3. **Greedy LPT (Longest Processing Time First):** Sorts tasks heaviest-first and statically assigns each to the lightest worker bin.
4. **Dynamic Master-Worker Queue:** Uses a concurrent pull queue so idle workers immediately fetch the next available task.
5. **Guided Self-Scheduling (GSS):** Workers dynamically pull decreasing chunk sizes `ceil(R / 2N)` to minimize both synchronization overhead and tail lag.
6. **Dynamic Work Stealing:** Each worker maintains its own local deque; once empty, it locks and steals a task from the tail of the busiest peer's deque, emitting live steal arcs in the UI.

---

## Key Features

* **Live Hardware Runner:** Spawns real OS processes via Python `multiprocessing` (with a `Threading (GIL Demo)` toggle), live per-core `psutil` hardware telemetry, worker PIDs, and real-time Gantt timelines.
* **Virtual Many-Core Cluster (4–64 Cores):** Discrete-event research sandbox supporting homogeneous and heterogeneous Big.LITTLE architectures, adjustable steal overhead, and animated task-dispatcher playback.
* **Benchmarks, Scaling & Task Trace:** Side-by-side 6-strategy analytics (Makespan, Speedup, Efficiency, Radar Profile), 1→N Core Scaling & Amdahl's Law curves, task-level trace inspection, and CSV/JSON export.

---

## Quick Start (Windows)

### Option 1: One-Click Launcher
Double-click **`start.bat`** in the project root. It launches the FastAPI backend (`:8000`), the React + Vite frontend (`:5173`), and opens `http://localhost:5173`.

### Option 2: Manual Launch
**Terminal 1 — Backend:**
```bash
cd backend
pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

**Terminal 2 — Frontend:**
```bash
cd frontend
npm install
npm run dev
```
Open **`http://localhost:5173`** in Chrome/Edge.

### CLI Verification Test (Optional)
```bash
cd backend
python test_engine.py
```

---

## Live Presentation Demo Flow
1. Keep **Distribution = Skewed (Heavy-Tail)** and **Runtime = Multiprocessing**.
2. Run **Round-Robin** → observe heavy stragglers piling up on Core 0 in the Gantt chart while other cores sit idle.
3. Run **Work Stealing** (or **Guided Self-Sched**) → observe live steal arcs, distinct OS worker PIDs, and balanced Gantt lanes.
4. Click **Compare All 6** → automatically benchmarks all 6 strategies and plots **Makespan**, **Efficiency**, **Load Balance**, and **Radar Profile** charts.
5. *(Bonus)* Toggle **Threading (GIL Demo)** to compare Python threads against true OS `multiprocessing`, or open **Virtual Cluster** to simulate up to **64 virtual cores**.
