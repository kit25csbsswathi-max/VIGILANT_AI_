import React from "react";
import {
  Activity,
  AlertTriangle,
  Camera,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import { ActivePage } from "../types/monitoring";
import { useMonitoring } from "../context/MonitoringContext";

interface SidebarProps {
  activePage: ActivePage;
  onSelectPage: (page: ActivePage) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: ActivePage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "monitor", label: "Live Monitor", icon: Camera },
  { id: "alerts", label: "Alerts", icon: AlertTriangle },
  { id: "history", label: "Activity History", icon: Activity },
  { id: "settings", label: "Settings", icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onSelectPage,
  mobileOpen,
  onCloseMobile,
}) => {
  const { isMonitoring, alerts } = useMonitoring();
  const unackCount = alerts.filter((a) => a.status === "unacknowledged").length;

  const content = (
    <div className="flex h-full flex-col bg-[#060D18] border-r border-[#1B2F4D]">
      {/* Brand Lockup */}
      <div className="flex items-start justify-between px-5 pt-6 pb-5 border-b border-[#14253D]">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/12 text-cyan-300 border border-cyan-400/25">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
              VigilantAI
            </span>
          </div>
          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400">
            Intelligent Monitoring. Faster Response. Safer Living.
          </p>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden -mr-1 -mt-1 p-2 rounded-md text-slate-400 hover:text-white hover:bg-[#112036] transition-colors"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Primary" className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectPage(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                isActive
                  ? "bg-[#112036] text-cyan-300 border border-cyan-400/25"
                  : "text-slate-300 border border-transparent hover:bg-[#0D192C] hover:text-white"
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${isActive ? "text-cyan-300" : "text-slate-400"}`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === "monitor" && isMonitoring && (
                <span className="text-[11px] font-mono text-emerald-400 tabular-nums">Live</span>
              )}
              {item.id === "alerts" && unackCount > 0 && (
                <span className="text-xs font-mono font-semibold text-red-400 tabular-nums">
                  {unackCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Notice */}
      <div className="px-5 py-4 border-t border-[#14253D] text-[11px] leading-relaxed text-slate-400 space-y-1.5">
        <div className="font-medium text-slate-300">Educational Prototype</div>
        <p>
          Local browser processing only. Not a certified medical device or emergency response
          service.
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 h-screen sticky top-0">
        {content}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[268px] max-w-[85vw] h-full">{content}</aside>
        </div>
      )}
    </>
  );
};
