import React from "react";
import {
  Activity,
  Server,
  BarChart3,
  TrendingUp,
  ListChecks,
  BookOpen,
  Sun,
  Moon,
  Presentation,
  PanelLeftClose,
  PanelLeftOpen,
  Cpu,
} from "lucide-react";
import BrandLogo from "./BrandLogo";

/**
 * Sidebar.jsx
 * Collapsible navigation rail for the Parallel Task Scheduling & Load Balancing System.
 */

const NAV_ITEMS = [
  { id: "simulator", label: "Live Hardware", desc: "Real OS cores", icon: Activity },
  { id: "virtual", label: "Virtual Cluster", desc: "4–64 virtual cores", icon: Server },
  { id: "analytics", label: "Benchmarks", desc: "Charts & export", icon: BarChart3 },
  { id: "scaling", label: "Scaling & Amdahl", desc: "1→N speedup curve", icon: TrendingUp },
  { id: "trace", label: "Task Trace", desc: "PIDs & audit log", icon: ListChecks },
  { id: "algorithms", label: "Algorithms & Guide", desc: "Strategies & math", icon: BookOpen },
];

export default function Sidebar({
  collapsed,
  onToggleCollapse,
  activePage,
  onSelectPage,
  systemInfo,
  connected,
  theme,
  onToggleTheme,
  presentationMode,
  onTogglePresentation,
  benchmarkCount,
  traceCount,
}) {
  return (
    <aside className={`app-sidebar ${collapsed ? "is-collapsed" : ""}`}>
      <div className="sidebar-brand-row">
        <div className="sidebar-brand-left">
          <BrandLogo size={38} />
          {!collapsed && (
            <div className="sidebar-brand-text">
              <div className="sidebar-title">Parallel Task</div>
              <div className="sidebar-sub">Scheduler &amp; Balancer</div>
            </div>
          )}
        </div>
        <button
          type="button"
          className="sidebar-collapse-btn"
          onClick={onToggleCollapse}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label="Toggle sidebar"
        >
          {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        </button>
      </div>

      <nav className="sidebar-nav" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          const badge =
            item.id === "analytics" && benchmarkCount > 0
              ? benchmarkCount
              : item.id === "trace" && traceCount > 0
              ? traceCount
              : null;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPage(item.id)}
              className={`sidebar-nav-item ${isActive ? "is-active" : ""}`}
              title={collapsed ? `${item.label} — ${item.desc}` : undefined}
            >
              <span className="sidebar-nav-icon">
                <Icon size={18} />
              </span>
              {!collapsed && (
                <>
                  <span className="sidebar-nav-labels">
                    <span className="sidebar-nav-title">{item.label}</span>
                    <span className="sidebar-nav-desc">{item.desc}</span>
                  </span>
                  {badge !== null && (
                    <span className="sidebar-badge">{badge}</span>
                  )}
                </>
              )}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        {!collapsed && systemInfo && (
          <div className="sidebar-hw-card">
            <div className="sidebar-hw-top">
              <span className="sidebar-hw-label">
                <Cpu size={13} /> Host Hardware
              </span>
              <span className={`ws-dot-pill ${connected ? "online" : "offline"}`}>
                <span className="ws-dot" />
                {connected ? "Live" : "Offline"}
              </span>
            </div>
            <div className="sidebar-hw-specs">
              <strong>{systemInfo.physical_cores}P / {systemInfo.logical_cores}L</strong> Cores ·{" "}
              {systemInfo.memory_total_gb} GB RAM
            </div>
            <div className="sidebar-hw-os">
              {systemInfo.os_name} · Python {systemInfo.python_version}
            </div>
          </div>
        )}

        <div className="sidebar-actions-row">
          <button
            type="button"
            className="sidebar-util-btn"
            onClick={onToggleTheme}
            title={`Switch to ${theme === "dark" ? "Light" : "Dark"} Theme`}
          >
            {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            {!collapsed && <span>{theme === "dark" ? "Light" : "Dark"}</span>}
          </button>

          <button
            type="button"
            className={`sidebar-util-btn present ${presentationMode ? "is-active" : ""}`}
            onClick={onTogglePresentation}
            title="Toggle projector Presentation Mode"
          >
            <Presentation size={15} />
            {!collapsed && <span>{presentationMode ? "Exit" : "Present"}</span>}
          </button>
        </div>
      </div>
    </aside>
  );
}
