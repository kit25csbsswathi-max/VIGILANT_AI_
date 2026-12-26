import React, { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  Info,
  Play,
  Square,
  UserCheck,
} from "lucide-react";
import { useMonitoring } from "../context/MonitoringContext";
import { ActivePage, formatDuration, getLocalDateKey } from "../types/monitoring";

interface DashboardPageProps {
  onNavigate: (page: ActivePage) => void;
}

const CAMERA_LABELS: Record<string, string> = {
  disconnected: "Disconnected",
  requesting: "Requesting Access",
  loading_model: "Loading Pose Model",
  connected: "Connected",
  permission_denied: "Permission Denied",
  error: "Connection Error",
};

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const {
    isMonitoring,
    cameraStatus,
    liveMetrics,
    sessionSeconds,
    alerts,
    activities,
    dailyStatsMap,
    startMonitoring,
    stopMonitoring,
    isHydrated,
  } = useMonitoring();

  const totalMonitoringSeconds = useMemo(() => {
    return Object.values(dailyStatsMap).reduce((sum, day) => sum + day.monitoringSeconds, 0);
  }, [dailyStatsMap]);

  const acknowledgedCount = useMemo(
    () => alerts.filter((a) => a.status === "acknowledged").length,
    [alerts]
  );

  const unackCount = useMemo(
    () => alerts.filter((a) => a.status === "unacknowledged").length,
    [alerts]
  );

  const todayKey = getLocalDateKey();
  const todayStats = dailyStatsMap[todayKey];

  // Build real 7-day chart series from stored daily stats (zero fabricated data)
  const chartData = useMemo(() => {
    const days: Array<{
      date: string;
      standing: number;
      sitting: number;
      walking: number;
      lying: number;
    }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = getLocalDateKey(d);
      const stats = dailyStatsMap[key];
      const label = d.toLocaleDateString([], { weekday: "short", month: "numeric", day: "numeric" });
      days.push({
        date: label,
        standing: Math.round(((stats?.standingSeconds ?? 0) / 60) * 10) / 10,
        sitting: Math.round(((stats?.sittingSeconds ?? 0) / 60) * 10) / 10,
        walking: Math.round(((stats?.walkingSeconds ?? 0) / 60) * 10) / 10,
        lying: Math.round(((stats?.lyingSeconds ?? 0) / 60) * 10) / 10,
      });
    }
    return days;
  }, [dailyStatsMap]);

  const hasChartActivity = useMemo(
    () => chartData.some((d) => d.standing + d.sitting + d.walking + d.lying > 0),
    [chartData]
  );

  const postureTotalsToday = useMemo(
    () => [
      { label: "Standing", seconds: todayStats?.standingSeconds ?? 0, color: "bg-cyan-400" },
      { label: "Sitting", seconds: todayStats?.sittingSeconds ?? 0, color: "bg-sky-400" },
      { label: "Walking", seconds: todayStats?.walkingSeconds ?? 0, color: "bg-emerald-400" },
      { label: "Lying Down", seconds: todayStats?.lyingSeconds ?? 0, color: "bg-amber-400" },
    ],
    [todayStats]
  );

  const totalTodayTracked = Math.max(
    1,
    postureTotalsToday.reduce((s, p) => s + p.seconds, 0)
  );

  const recentTimeline = useMemo(() => activities.slice(0, 7), [activities]);

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#1B2F4D]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Monitoring Overview
          </h1>
          <p className="mt-1.5 text-sm text-slate-400 max-w-2xl">
            Live pose classification, temporal fall analysis, and locally stored posture records.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {!isMonitoring ? (
            <button
              type="button"
              onClick={() => {
                onNavigate("monitor");
                startMonitoring();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-cyan-400 text-[#061221] hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Start Monitoring</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onNavigate("monitor")}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#112036] text-cyan-300 border border-cyan-400/30 hover:bg-[#162945] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="h-4 w-4" />
                <span>View Live Feed</span>
              </button>
              <button
                type="button"
                onClick={() => stopMonitoring()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#1B2F4D] text-white hover:bg-[#243D63] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Stop</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Primary KPI Grid (100% live & persisted data) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#0D192C] border border-[#1B2F4D] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Monitoring Duration</span>
            <Clock className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-3 font-mono text-2xl font-semibold text-white tabular-nums">
            {isHydrated ? formatDuration(totalMonitoringSeconds) : "0s"}
          </div>
          <div className="mt-1.5 text-xs text-slate-400">
            Current session:{" "}
            <span className="font-mono text-slate-200 tabular-nums">
              {formatDuration(sessionSeconds)}
            </span>
          </div>
        </div>

        <div className="bg-[#0D192C] border border-[#1B2F4D] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Monitoring &amp; Camera</span>
            <Camera
              className={`h-4 w-4 ${cameraStatus === "connected" ? "text-emerald-400" : "text-slate-400"}`}
            />
          </div>
          <div className="mt-3 flex items-center gap-2 font-display text-2xl font-semibold text-white">
            {isMonitoring && (
              <span
                className="h-2.5 w-2.5 rounded-full bg-emerald-400 shrink-0 animate-pulse"
                aria-hidden="true"
              />
            )}
            <span>{isMonitoring ? "Active" : "Standby"}</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-400">
            Camera: <span className="text-slate-200">{CAMERA_LABELS[cameraStatus]}</span>
          </div>
        </div>

        <div className="bg-[#0D192C] border border-[#1B2F4D] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Current Detected Posture</span>
            <UserCheck className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-3 font-display text-2xl font-semibold text-white">
            {isMonitoring && liveMetrics.personDetected ? liveMetrics.posture : "No Active Feed"}
          </div>
          <div className="mt-1.5 text-xs text-slate-400">
            {isMonitoring && liveMetrics.personDetected ? (
              <>
                Confidence:{" "}
                <span className="font-mono text-emerald-300 tabular-nums">
                  {Math.round(liveMetrics.confidence * 100)}%
                </span>
              </>
            ) : isMonitoring ? (
              "Waiting for person in camera view"
            ) : (
              "Start monitoring to classify posture"
            )}
          </div>
        </div>

        <div className="bg-[#0D192C] border border-[#1B2F4D] rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Possible Fall Incidents</span>
            <AlertTriangle
              className={`h-4 w-4 ${unackCount > 0 ? "text-red-400" : "text-slate-400"}`}
            />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="font-mono text-2xl font-semibold text-white tabular-nums">
              {alerts.length}
            </span>
            {unackCount > 0 && (
              <span className="text-xs font-medium text-red-400 tabular-nums">
                {unackCount} unacknowledged
              </span>
            )}
          </div>
          <div className="mt-1.5 text-xs text-slate-400 flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            <span className="tabular-nums">{acknowledgedCount} acknowledged alerts</span>
          </div>
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Daily Activity Summary Chart */}
        <section className="xl:col-span-2 bg-[#0D192C] border border-[#1B2F4D] rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Daily Activity Summary
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Minutes spent per detected posture over the last 7 days
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("history")}
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200 transition-colors self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Full History</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {hasChartActivity ? (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1B2F4D" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                    axisLine={{ stroke: "#1B2F4D" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    unit="m"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#081120",
                      borderColor: "#1B2F4D",
                      borderRadius: "8px",
                      fontSize: "12px",
                      color: "#F1F5F9",
                    }}
                  />
                  <Bar dataKey="standing" name="Standing" stackId="a" fill="#22D3EE" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="sitting" name="Sitting" stackId="a" fill="#38BDF8" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="walking" name="Walking" stackId="a" fill="#34D399" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="lying" name="Lying Down" stackId="a" fill="#FBBF24" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[260px] flex flex-col items-center justify-center text-center px-6 border border-dashed border-[#1E3250] rounded-lg bg-[#081120]/50">
              <Camera className="h-7 w-7 text-cyan-400/70 mb-3" />
              <h3 className="text-sm font-semibold text-white">No Recorded Activity Yet</h3>
              <p className="mt-1 text-xs text-slate-400 max-w-sm">
                Start a live camera session to track posture durations and display real daily charts
                stored locally in your browser.
              </p>
              <button
                type="button"
                onClick={() => onNavigate("monitor")}
                className="mt-4 px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-400 text-[#061221] hover:bg-cyan-300 transition-colors cursor-pointer"
              >
                Open Live Monitor
              </button>
            </div>
          )}

          {/* Today breakdown */}
          <div className="mt-6 pt-5 border-t border-[#1B2F4D] grid grid-cols-2 sm:grid-cols-4 gap-4">
            {postureTotalsToday.map((item) => {
              const pct = todayStats?.monitoringSeconds
                ? Math.round((item.seconds / totalTodayTracked) * 100)
                : 0;
              return (
                <div key={item.label}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">{item.label}</span>
                    <span className="font-mono text-slate-300 tabular-nums">{pct}%</span>
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                    {formatDuration(item.seconds)}
                  </div>
                  <div className="mt-2 h-1.5 w-full bg-[#112036] rounded-full overflow-hidden">
                    <div
                      className={`h-full ${item.color} transition-all duration-300`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Recent Activity Timeline */}
        <section className="bg-[#0D192C] border border-[#1B2F4D] rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-lg font-semibold text-white">Recent Activity</h2>
            <button
              type="button"
              onClick={() => onNavigate("alerts")}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              View Alerts
            </button>
          </div>

          {recentTimeline.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 border border-dashed border-[#1E3250] rounded-lg bg-[#081120]/50">
              <p className="text-sm font-medium text-slate-300">Timeline is empty</p>
              <p className="mt-1 text-xs text-slate-400">
                Session starts, posture transitions, and possible fall alerts will appear here in
                real time.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#172842] -my-1">
              {recentTimeline.map((item) => {
                const timeText = new Date(item.timestamp).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                });
                const isFall = item.eventType === "fall_alert";
                return (
                  <li key={item.id} className="py-3 flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-medium ${
                          isFall ? "text-red-400" : "text-slate-200"
                        }`}
                      >
                        {item.eventType === "fall_alert"
                          ? "Possible Fall Alert"
                          : item.eventType === "posture_change"
                          ? `${item.fromPosture ?? "—"} → ${item.toPosture ?? "—"}`
                          : item.eventType === "session_start"
                          ? "Monitoring Started"
                          : "Monitoring Stopped"}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                        {timeText}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{item.note}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Educational Disclaimer */}
      <div className="flex items-start gap-3 px-4 py-3.5 rounded-xl bg-[#0D192C] border border-[#1B2F4D] text-xs text-slate-400">
        <Info className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <span className="font-semibold text-slate-200">Educational Monitoring Prototype:</span>{" "}
          VigilantAI demonstrates client-side MediaPipe Pose Landmarker tracking, OpenCV.js frame
          motion analysis, and temporal fall detection rules. It is not a certified medical device
          and does not automatically contact caregivers or emergency services.
        </p>
      </div>
    </div>
  );
};
