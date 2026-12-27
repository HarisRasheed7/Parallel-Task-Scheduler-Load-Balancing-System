import React, { useMemo, useState } from "react";
import { ListChecks, Search, Zap, Clock } from "lucide-react";

/**
 * TracePage.jsx
 * Owner: Haris Rasheed (23021519-120) - Frontend & Live Visualization Lead
 *
 * Task-level Execution Inspector (start/end/wait/result) & Live Event Trace Log.
 */
export default function TracePage({ timeline, eventTrace, lastMetrics }) {
  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState("all");
  const [onlyStolen, setOnlyStolen] = useState(false);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (timeline || []).filter((t) => {
      if (tierFilter !== "all" && t.size_tier !== tierFilter) return false;
      if (onlyStolen && !t.was_stolen) return false;
      if (q) {
        const hay = `${t.task_id} core ${t.worker_id} ${t.result || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [timeline, search, tierFilter, onlyStolen]);

  return (
    <div className="page-stack">
      <div className="page-intro-bar surface-panel">
        <div>
          <h2 className="page-heading">Task Inspector &amp; Execution Trace</h2>
          <p className="page-lead">
            Inspect every task&apos;s exact queue wait time, worker core, steal origin, duration, and actual computed output.
          </p>
        </div>
        {lastMetrics && (
          <div className="hw-telemetry-pill">
            <span>
              Latest: <strong>{lastMetrics.strategy}</strong>
            </span>
            <span className="divider-dot" />
            <span className="num-tabular">{lastMetrics.task_count} Tasks</span>
            <span className="divider-dot" />
            <span className="num-tabular">{lastMetrics.steals_count} Steals</span>
          </div>
        )}
      </div>

      {/* Filters */}
      <section className="surface-panel section-pad">
        <div className="trace-toolbar">
          <div className="search-input-wrap">
            <Search size={15} className="search-icon" />
            <input
              type="text"
              placeholder="Search task ID, core, or computed result..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="trace-filter-pills">
            {["all", "light", "medium", "heavy"].map((tier) => (
              <button
                key={tier}
                type="button"
                className={`btn-ghost ${tierFilter === tier ? "is-filter-active" : ""}`}
                onClick={() => setTierFilter(tier)}
              >
                {tier === "all" ? "All Tiers" : tier.charAt(0).toUpperCase() + tier.slice(1)}
              </button>
            ))}

            <button
              type="button"
              className={`btn-ghost ${onlyStolen ? "is-filter-active" : ""}`}
              onClick={() => setOnlyStolen((v) => !v)}
            >
              <Zap size={14} />
              <span>Stolen Only</span>
            </button>
          </div>
        </div>

        {!filteredTasks.length ? (
          <div className="empty-analytics">
            No matching task records yet. Run a simulation in <strong>Live Simulator</strong> first.
          </div>
        ) : (
          <div className="benchmark-table-wrap">
            <table className="benchmark-table">
              <thead>
                <tr>
                  <th>Task ID</th>
                  <th>Worker / PID</th>
                  <th>Tier / Weight</th>
                  <th>Wait Time</th>
                  <th>Start → End</th>
                  <th>Duration</th>
                  <th>Steal / Chunk</th>
                  <th>Computed Output</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.map((t) => (
                  <tr key={`${t.task_id}-${t.worker_id}`}>
                    <td>
                      <strong>{t.task_id}</strong>
                    </td>
                    <td>
                      Core {t.worker_id}
                      {t.pid ? <span className="pid-inline"> ({t.pid})</span> : ""}
                    </td>
                    <td>
                      <span className={`tier-badge tier-${t.size_tier}`}>
                        {t.size_tier} (W:{t.weight})
                      </span>
                    </td>
                    <td>{Number(t.queue_wait_ms ?? t.start_ms).toFixed(1)} ms</td>
                    <td>
                      {t.start_ms.toFixed(1)} → {t.end_ms ? t.end_ms.toFixed(1) : "…"} ms
                    </td>
                    <td>
                      <strong>{t.duration_ms ? `${t.duration_ms.toFixed(1)} ms` : "running"}</strong>
                    </td>
                    <td>
                      {t.was_stolen ? (
                        <span className="steal-inline-badge">
                          <Zap size={12} /> From Core {t.stolen_from}
                        </span>
                      ) : t.chunk_size ? (
                        <span className="chunk-inline-badge">Chunk {t.chunk_size}</span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="result-cell">{t.result || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Chronological Event Audit Log */}
      <section className="surface-panel section-pad">
        <div className="section-header">
          <div className="section-title-group">
            <ListChecks size={17} className="icon-accent" />
            <h2>Live Event Audit Stream ({eventTrace.length} events)</h2>
          </div>
        </div>
        {!eventTrace.length ? (
          <div className="empty-analytics">
            Event stream populates in real time during any simulation run.
          </div>
        ) : (
          <div className="event-log-list">
            {eventTrace.map((ev) => (
              <div key={ev.id} className={`event-log-row kind-${ev.kind}`}>
                <span className="event-time num-tabular">
                  <Clock size={12} /> {Number(ev.atMs || 0).toFixed(1)} ms
                </span>
                <span className="event-kind-tag">{ev.kind.replace("_", " ")}</span>
                <span className="event-summary">{ev.summary}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
