"""
workloads.py
Owner: Umer Arslan (23021519-137) - Backend & Parallel Engine Lead

Real CPU-bound computational workloads and workload distribution generators
designed to demonstrate static vs. dynamic scheduling and load balancing.
"""

from __future__ import annotations

import hashlib
import math
import random
from typing import Any, Dict, List


TASK_TYPES = {
    "prime_count": {
        "name": "Prime Number Counting",
        "description": "Counts prime numbers up to N using trial division (CPU-bound).",
        "unit": "limit",
    },
    "matrix_multiply": {
        "name": "Matrix Multiplication",
        "description": "Performs dense NxN floating-point matrix multiplication loops.",
        "unit": "ops",
    },
    "monte_carlo_pi": {
        "name": "Monte Carlo Pi Estimation",
        "description": "Simulates random dart throws to approximate Pi.",
        "unit": "samples",
    },
    "hash_mining": {
        "name": "SHA-256 Hash Rounds",
        "description": "Executes iterative cryptographic SHA-256 hashing rounds.",
        "unit": "rounds",
    },
}


def _count_primes(limit: int) -> int:
    """Pure-Python CPU-intensive prime counter up to `limit`."""
    if limit < 2:
        return 0
    count = 1
    for n in range(3, limit + 1, 2):
        is_prime = True
        root = math.isqrt(n)
        for d in range(3, root + 1, 2):
            if n % d == 0:
                is_prime = False
                break
        if is_prime:
            count += 1
    return count


def _matrix_multiply(dim: int, repeats: int, seed: int) -> float:
    """Pure-Python nested-loop matrix multiplication (avoids hidden C BLAS threads)."""
    rng = random.Random(seed)
    a = [[rng.random() for _ in range(dim)] for _ in range(dim)]
    b = [[rng.random() for _ in range(dim)] for _ in range(dim)]
    checksum = 0.0
    for _ in range(repeats):
        c = [[0.0] * dim for _ in range(dim)]
        for i in range(dim):
            row_a = a[i]
            row_c = c[i]
            for k in range(dim):
                aik = row_a[k]
                row_b = b[k]
                for j in range(dim):
                    row_c[j] += aik * row_b[j]
        checksum += c[0][0]
    return round(checksum, 4)


def _monte_carlo_pi(samples: int, seed: int) -> float:
    """Estimates Pi with `samples` deterministic random points."""
    rng = random.Random(seed)
    inside = 0
    for _ in range(samples):
        x = rng.random()
        y = rng.random()
        if x * x + y * y <= 1.0:
            inside += 1
    return round(4.0 * inside / max(1, samples), 5)


def _hash_mining(rounds: int, seed: int) -> str:
    """Performs iterative SHA-256 hashing rounds for CPU-bound benchmarking."""
    digest = f"pdc-seed-{seed}".encode("utf-8")
    for _ in range(rounds):
        digest = hashlib.sha256(digest).digest()
    return f"0x{digest.hex()[:10]} ({rounds:,} rnds)"


def execute_task(task: Dict[str, Any]) -> str:
    """Execute a single CPU-bound task and return a compact result summary."""
    t_type = task["type"]
    param = int(task["param"])
    seed = int(task["seed"])

    if t_type == "prime_count":
        primes = _count_primes(param)
        return f"{primes:,} primes <= {param:,}"

    if t_type == "matrix_multiply":
        dim = 28
        checksum = _matrix_multiply(dim=dim, repeats=max(1, param), seed=seed)
        return f"{dim}x{dim} x{param} (chk {checksum})"

    if t_type == "monte_carlo_pi":
        pi_est = _monte_carlo_pi(samples=param, seed=seed)
        return f"Pi ~ {pi_est} ({param:,} pts)"

    if t_type == "hash_mining":
        return _hash_mining(rounds=param, seed=seed)

    raise ValueError(f"Unsupported task type: {t_type}")


def _scale_param(task_type: str, weight: int) -> int:
    """
    Map normalized task weight (1..10) to calibrated CPU workload parameters
    so runs take ~1.5-4.5 seconds for crisp live animation during presentations.
    """
    if task_type == "prime_count":
        return int(50_000 + (weight ** 1.38) * 12_300)
    if task_type == "matrix_multiply":
        return max(6, int(weight * 14))
    if task_type == "monte_carlo_pi":
        return int(weight * 240_000)
    if task_type == "hash_mining":
        return int(weight * 85_000)
    raise ValueError(f"Unsupported task type: {task_type}")


def generate_tasks(
    count: int = 20,
    task_type: str = "prime_count",
    pattern: str = "skewed",
    seed: int = 42,
) -> List[Dict[str, Any]]:
    """
    Generate a reproducible list of computational tasks.

    Patterns:
      - uniform: equal weight (~4) for every task
      - skewed: ~25% heavy straggler tasks (weight 8-10) and ~75% light tasks (weight 1-3)
      - burst: alternating clusters of heavy and light tasks
    """
    if task_type not in TASK_TYPES:
        raise ValueError(f"Unknown task_type '{task_type}'")

    rng = random.Random(seed)
    weights: List[int] = []

    if pattern == "uniform":
        weights = [4 for _ in range(count)]
    elif pattern == "skewed":
        for i in range(count):
            if i % 4 == 0:
                weights.append(rng.choice([8, 9, 10]))
            else:
                weights.append(rng.choice([1, 2, 2, 3]))
    elif pattern == "burst":
        for i in range(count):
            block = (i // 3) % 2
            weights.append(rng.choice([7, 8, 9]) if block == 0 else rng.choice([1, 2]))
    else:
        raise ValueError(f"Unknown workload pattern '{pattern}'")

    tasks: List[Dict[str, Any]] = []
    for idx, w in enumerate(weights):
        param = _scale_param(task_type, w)
        tasks.append(
            {
                "id": f"T{idx + 1:02d}",
                "index": idx,
                "type": task_type,
                "pattern": pattern,
                "weight": w,
                "param": param,
                "seed": seed + idx * 17,
                "size_tier": "heavy" if w >= 7 else ("medium" if w >= 4 else "light"),
            }
        )
    return tasks
