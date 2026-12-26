/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useState } from "react";
import { Menu, ShieldCheck } from "lucide-react";
import { MonitoringProvider, useMonitoring } from "./context/MonitoringContext";
import { Sidebar } from "./components/Sidebar";
import { EmergencyBanner } from "./components/EmergencyBanner";
import { DashboardPage } from "./pages/DashboardPage";
import { LiveMonitorPage } from "./pages/LiveMonitorPage";
import { AlertsPage } from "./pages/AlertsPage";
import { ActivityHistoryPage } from "./pages/ActivityHistoryPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ActivePage } from "./types/monitoring";

const AppShell: React.FC = () => {
  const [activePage, setActivePage] = useState<ActivePage>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [videoRect, setVideoRect] = useState<DOMRect | null>(null);

  const { videoRef, overlayCanvasRef, isMonitoring, settings, alerts } = useMonitoring();
  const unackCount = alerts.filter((a) => a.status === "unacknowledged").length;

  const handleVideoContainerRect = useCallback((rect: DOMRect | null) => {
    setVideoRect(rect);
  }, []);

  const showVideoLayer = activePage === "monitor" && isMonitoring && videoRect !== null;

  return (
    <div className="min-h-screen flex bg-[#081120] text-[#F1F5F9]">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Header (compact, stays well under 15% viewport height) */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-4 px-4 py-3 bg-[#060D18]/95 backdrop-blur-xs border-b border-[#1B2F4D]">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="p-2 -ml-2 rounded-lg text-slate-300 hover:text-white hover:bg-[#112036] transition-colors"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2 font-display text-base font-bold text-white whitespace-nowrap">
            <ShieldCheck className="h-4 w-4 text-cyan-400" />
            <span>VigilantAI</span>
          </div>
          <button
            type="button"
            onClick={() => setActivePage("alerts")}
            className="text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0 tabular-nums"
          >
            Alerts{unackCount > 0 ? ` (${unackCount})` : ""}
          </button>
        </header>

        {/* Persistent emergency warning banner */}
        <EmergencyBanner />

        {/* Main View Canvas */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {activePage === "dashboard" && <DashboardPage onNavigate={setActivePage} />}
          {activePage === "monitor" && (
            <LiveMonitorPage onVideoContainerRect={handleVideoContainerRect} />
          )}
          {activePage === "alerts" && <AlertsPage />}
          {activePage === "history" && <ActivityHistoryPage />}
          {activePage === "settings" && <SettingsPage />}
        </main>
      </div>

      {/*
        Persistent WebRTC <video> and pose overlay <canvas>.
        Kept mounted across route changes so active pose & fall detection
        continues uninterrupted when checking Dashboard, Alerts, or History.
      */}
      <div
        aria-hidden={!showVideoLayer}
        className={
          showVideoLayer
            ? "fixed z-10 overflow-hidden bg-black pointer-events-none"
            : "fixed -left-[9999px] top-0 w-[320px] h-[240px] opacity-0 pointer-events-none overflow-hidden"
        }
        style={
          showVideoLayer && videoRect
            ? {
                left: `${videoRect.left}px`,
                top: `${videoRect.top}px`,
                width: `${videoRect.width}px`,
                height: `${videoRect.height}px`,
              }
            : undefined
        }
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`w-full h-full object-cover ${settings.mirrorVideo ? "scale-x-[-1]" : ""}`}
        />
        <canvas
          ref={overlayCanvasRef}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />
      </div>
    </div>
  );
};

export default function App() {
  return (
    <MonitoringProvider>
      <AppShell />
    </MonitoringProvider>
  );
}
