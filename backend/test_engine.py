"""Quick CLI verification script for all 6 scheduling strategies."""

from engine.schedulers import run_schedule
from engine.workloads import generate_tasks


def main() -> None:
    tasks = generate_tasks(count=16, task_type="prime_count", pattern="skewed", seed=42)
    seq = run_schedule(tasks, strategy="sequential", num_workers=4, execution_mode="process")
    seq_ms = seq["metrics"]["makespan_ms"]
    print(f"sequential     -> {seq_ms:7.2f} ms | speedup={seq['metrics']['speedup']}x")

    for strat in ["round_robin", "lpt", "dynamic_queue", "guided_self", "work_stealing"]:
        res = run_schedule(
            tasks,
            strategy=strat,
            num_workers=4,
            execution_mode="process",
            sequential_baseline_ms=seq_ms,
        )
        m = res["metrics"]
        print(
            f"{strat:<14} -> {m['makespan_ms']:7.2f} ms | speedup={m['speedup']}x "
            f"| eff={m['efficiency_pct']}% | bal={m['balance_score_pct']}% | steals={m['steals_count']}"
        )

    hash_tasks = generate_tasks(count=8, task_type="hash_mining", pattern="uniform", seed=7)
    h_res = run_schedule(hash_tasks, strategy="guided_self", num_workers=4, execution_mode="process")
    print(f"hash_mining (guided_self) -> {h_res['metrics']['makespan_ms']:7.2f} ms | sample={h_res['timeline'][0]['result']}")


if __name__ == "__main__":
    main()
