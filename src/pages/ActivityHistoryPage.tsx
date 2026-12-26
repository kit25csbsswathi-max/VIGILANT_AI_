import React, { useMemo, useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { useMonitoring } from "../context/MonitoringContext";
import { exportHistoryAsCsv } from "../services/storage";
import { formatDuration, getLocalDateKey } from "../types/monitoring";

type DatePreset = "all" | "today" | "7days" | "custom";
type EventFilter = "all" | "posture_change" | "fall_alert" | "session";

export const ActivityHistoryPage: React.FC = () => {
  const { activities, alerts, dailyStatsMap, clearHistory } = useMonitoring();

  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [customDate, setCustomDate] = useState<string>(getLocalDateKey());
  const [eventFilter, setEventFilter] = useState<EventFilter>("all");
  const [confirmClear, setConfirmClear] = useState(false);

  const allowedDates = useMemo(() => {
    if (datePreset === "all") return null;
    if (datePreset === "today") return new Set([getLocalDateKey()]);
    if (datePreset === "custom") return new Set([customDate]);
    const s = new Set<string>();
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      s.add(getLocalDateKey(d));
    }
    return s;
  }, [datePreset, customDate]);

  const durationTotals = useMemo(() => {
    let standing = 0;
    let sitting = 0;
    let walking = 0;
    let lying = 0;
    let falls = 0;
    Object.entries(dailyStatsMap).forEach(([key, day]) => {
      if (allowedDates && !allowedDates.has(key)) return;
      standing += day.standingSeconds;
      sitting += day.sittingSeconds;
      walking += day.walkingSeconds;
      lying += day.lyingSeconds;
      falls += day.fallAlertCount;
    });
    return { standing, sitting, walking, lying, falls };
  }, [dailyStatsMap, allowedDates]);

  const filteredEvents = useMemo(() => {
    return activities.filter((ev) => {
      if (allowedDates && !allowedDates.has(ev.dateKey)) return false;
      if (eventFilter === "posture_change" && ev.eventType !== "posture_change") return false;
      if (eventFilter === "fall_alert" && ev.eventType !== "fall_alert") return false;
      if (
        eventFilter === "session" &&
        ev.eventType !== "session_start" &&
        ev.eventType !== "session_stop"
      ) {
        return false;
      }
      return true;
    });
  }, [activities, allowedDates, eventFilter]);

  const handleExportCsv = () => {
    const filteredAlerts = alerts.filter((a) => !allowedDates || allowedDates.has(a.dateKey));
    const csv = exportHistoryAsCsv(filteredEvents, filteredAlerts);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vigilantai-history-${getLocalDateKey()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleClearConfirmed = async () => {
    await clearHistory();
    setConfirmClear(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#1B2F4D]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Activity History
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Cumulative posture durations, event classifications, and timestamps persisted locally in
            IndexedDB.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={activities.length === 0 && alerts.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0D192C] text-slate-200 border border-[#1B2F4D] hover:bg-[#15243B] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>

          {!confirmClear ? (
            <button
              type="button"
              disabled={activities.length === 0 && alerts.length === 0}
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-red-950/50 text-red-300 border border-red-500/35 hover:bg-red-900/50 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear History</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 bg-red-950/80 border border-red-500/50 px-3 py-1.5 rounded-lg">
              <span className="text-xs text-red-100">Delete all local logs?</span>
              <button
                type="button"
                onClick={handleClearConfirmed}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-red-500 text-white hover:bg-red-400 cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2 py-1 rounded text-xs text-slate-200 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Posture Duration Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: "Standing", val: formatDuration(durationTotals.standing), accent: "text-cyan-300" },
          { label: "Sitting", val: formatDuration(durationTotals.sitting), accent: "text-sky-300" },
          { label: "Walking", val: formatDuration(durationTotals.walking), accent: "text-emerald-300" },
          { label: "Lying Down", val: formatDuration(durationTotals.lying), accent: "text-amber-300" },
          { label: "Possible Falls", val: String(durationTotals.falls), accent: "text-red-400" },
        ].map((card) => (
          <div key={card.label} className="bg-[#0D192C] border border-[#1B2F4D] rounded-xl p-4">
            <div className="text-xs text-slate-400">{card.label}</div>
            <div className={`mt-2 font-mono text-xl font-semibold tabular-nums ${card.accent}`}>
              {card.val}
            </div>
          </div>
        ))}
      </div>

      {/* Date & Type Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-[#0D192C] border border-[#1B2F4D] rounded-lg">
            {(
              [
                { id: "all", label: "All Dates" },
                { id: "today", label: "Today" },
                { id: "7days", label: "Last 7 Days" },
                { id: "custom", label: "Pick Date" },
              ] as Array<{ id: DatePreset; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDatePreset(opt.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  datePreset === opt.id
                    ? "bg-[#193052] text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {datePreset === "custom" && (
            <input
              type="date"
              aria-label="Filter by date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              className="px-3 py-1.5 rounded-lg text-xs font-mono bg-[#0D192C] text-slate-200 border border-[#1B2F4D] focus:outline-none focus:ring-2 focus:ring-cyan-400"
            />
          )}
        </div>

        <select
          aria-label="Filter event classification"
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value as EventFilter)}
          className="px-3 py-2 rounded-lg text-xs font-medium bg-[#0D192C] text-slate-200 border border-[#1B2F4D] focus:outline-none focus:ring-2 focus:ring-cyan-400 self-start md:self-auto"
        >
          <option value="all">All Event Types</option>
          <option value="posture_change">Posture Transitions</option>
          <option value="fall_alert">Possible Fall Alerts</option>
          <option value="session">Session Events</option>
        </select>
      </div>

      {/* Activity Table */}
      <div className="bg-[#0D192C] border border-[#1B2F4D] rounded-xl overflow-hidden">
        {filteredEvents.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <h2 className="font-display text-base font-semibold text-white">No Events Found</h2>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
              Recorded posture transitions, session starts/stops, and possible fall alerts matching
              your filters will appear in this log.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1B2F4D] bg-[#0A1424] text-xs font-medium text-slate-400">
                  <th className="py-3 px-4 whitespace-nowrap">Date &amp; Time</th>
                  <th className="py-3 px-4 whitespace-nowrap">Classification</th>
                  <th className="py-3 px-4 whitespace-nowrap">Transition</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Duration</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Confidence</th>
                  <th className="py-3 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#172842] text-xs">
                {filteredEvents.map((ev) => {
                  const dt = new Date(ev.timestamp);
                  const isFall = ev.eventType === "fall_alert";
                  return (
                    <tr
                      key={ev.id}
                      className="hover:bg-[#112036]/60 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-slate-300 tabular-nums whitespace-nowrap">
                        {dt.toLocaleDateString([], { month: "short", day: "numeric" })}{" "}
                        <span className="text-slate-500">·</span>{" "}
                        {dt.toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </td>
                      <td
                        className={`py-3 px-4 font-medium whitespace-nowrap ${
                          isFall ? "text-red-400" : "text-slate-200"
                        }`}
                      >
                        {ev.eventType === "fall_alert"
                          ? "Possible Fall"
                          : ev.eventType === "posture_change"
                          ? "Posture Change"
                          : ev.eventType === "session_start"
                          ? "Session Start"
                          : "Session Stop"}
                      </td>
                      <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                        {ev.fromPosture || ev.toPosture
                          ? `${ev.fromPosture ?? "—"} → ${ev.toPosture ?? "—"}`
                          : "—"}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-300 tabular-nums text-right whitespace-nowrap">
                        {ev.durationSeconds !== undefined
                          ? `${ev.durationSeconds.toFixed(1)}s`
                          : "—"}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-300 tabular-nums text-right whitespace-nowrap">
                        {ev.confidence !== undefined
                          ? `${Math.round(ev.confidence * 100)}%`
                          : "—"}
                      </td>
                      <td className="py-3 px-4 text-slate-400 min-w-[220px]">{ev.note}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
