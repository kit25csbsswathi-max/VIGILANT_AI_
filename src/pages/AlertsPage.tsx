import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Info,
  Loader2,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { useMonitoring } from "../context/MonitoringContext";
import { AlertStatus } from "../types/monitoring";

type FilterOption = "all" | AlertStatus;

const STATUS_LABEL: Record<AlertStatus, string> = {
  unacknowledged: "Unacknowledged",
  acknowledged: "Acknowledged",
  false_alarm: "False Alarm",
};

const STATUS_COLOR: Record<AlertStatus, string> = {
  unacknowledged: "text-red-400",
  acknowledged: "text-emerald-400",
  false_alarm: "text-slate-400",
};

export const AlertsPage: React.FC = () => {
  const {
    alerts,
    settings,
    geminiConfigured,
    updateAlertStatus,
    generateIncidentSummary,
    updateSettings,
    testAlertSound,
  } = useMonitoring();

  const [filter, setFilter] = useState<FilterOption>("all");
  const [summarizingId, setSummarizingId] = useState<string | null>(null);
  const [summaryErrors, setSummaryErrors] = useState<Record<string, string>>({});

  const filteredAlerts = useMemo(() => {
    if (filter === "all") return alerts;
    return alerts.filter((a) => a.status === filter);
  }, [alerts, filter]);

  const counts = useMemo(() => {
    return {
      all: alerts.length,
      unacknowledged: alerts.filter((a) => a.status === "unacknowledged").length,
      acknowledged: alerts.filter((a) => a.status === "acknowledged").length,
      false_alarm: alerts.filter((a) => a.status === "false_alarm").length,
    };
  }, [alerts]);

  const handleSummarize = async (alertId: string) => {
    setSummarizingId(alertId);
    setSummaryErrors((prev) => {
      const copy = { ...prev };
      delete copy[alertId];
      return copy;
    });
    try {
      await generateIncidentSummary(alertId);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to generate AI incident summary.";
      setSummaryErrors((prev) => ({ ...prev, [alertId]: message }));
    } finally {
      setSummarizingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#1B2F4D]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Alert Management
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Review locally stored fall alerts, acknowledge incidents, mark false alarms, or request
            optional metadata-only AI summaries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => updateSettings({ alertSoundEnabled: !settings.alertSoundEnabled })}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              settings.alertSoundEnabled
                ? "bg-[#112036] text-emerald-300 border-emerald-400/30 hover:bg-[#162945]"
                : "bg-[#0D192C] text-slate-400 border-[#1B2F4D] hover:text-white"
            }`}
          >
            {settings.alertSoundEnabled ? (
              <>
                <Volume2 className="h-3.5 w-3.5" />
                <span>Alert Sound On</span>
              </>
            ) : (
              <>
                <VolumeX className="h-3.5 w-3.5" />
                <span>Alert Sound Off</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={testAlertSound}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0D192C] text-slate-200 border border-[#1B2F4D] hover:bg-[#15243B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Test Tone</span>
          </button>
        </div>
      </div>

      {/* Local-Only Transparency Notice */}
      <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-[#0D192C] border border-[#1B2F4D] text-xs text-slate-400">
        <Info className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          All alerts are stored locally in your browser. VigilantAI does not send SMS, email, or
          emergency dispatch notifications to other people. AI summaries send{" "}
          <span className="text-slate-200 font-medium">only structured event metadata</span>{" "}
          (transition, timestamp, duration, confidence) — never camera video or images.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#0D192C] border border-[#1B2F4D] rounded-lg">
          {(
            [
              { id: "all", label: `All (${counts.all})` },
              { id: "unacknowledged", label: `Unacknowledged (${counts.unacknowledged})` },
              { id: "acknowledged", label: `Acknowledged (${counts.acknowledged})` },
              { id: "false_alarm", label: `False Alarm (${counts.false_alarm})` },
            ] as Array<{ id: FilterOption; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? "bg-[#193052] text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-slate-400">
          AI Summaries:{" "}
          <span className={geminiConfigured ? "text-emerald-400" : "text-slate-300"}>
            {settings.allowGeminiMetadataSummary
              ? geminiConfigured
                ? "Ready (Metadata Only)"
                : "Server Key Not Set"
              : "Disabled in Privacy Settings"}
          </span>
        </span>
      </div>

      {/* Alert Cards */}
      {filteredAlerts.length === 0 ? (
        <div className="bg-[#0D192C] border border-[#1B2F4D] rounded-xl py-16 px-6 text-center">
          <AlertTriangle className="h-8 w-8 text-slate-500 mx-auto mb-3" />
          <h2 className="font-display text-base font-semibold text-white">
            {alerts.length === 0 ? "No Fall Alerts Recorded" : "No Alerts Match This Filter"}
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
            {alerts.length === 0
              ? "When temporal fall detection confirms a possible upright-to-horizontal fall during live monitoring, it will appear here for review."
              : "Try switching the status filter above to inspect other alert records."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredAlerts.map((alert) => {
            const dt = new Date(alert.timestamp);
            const dateStr = dt.toLocaleDateString([], {
              year: "numeric",
              month: "short",
              day: "numeric",
            });
            const timeStr = dt.toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            });
            const isSummarizing = summarizingId === alert.id;
            const errMsg = summaryErrors[alert.id];

            return (
              <article
                key={alert.id}
                className={`bg-[#0D192C] border rounded-xl p-5 sm:p-6 ${
                  alert.status === "unacknowledged"
                    ? "border-red-500/50"
                    : "border-[#1B2F4D]"
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                      <span className={`font-semibold ${STATUS_COLOR[alert.status]}`}>
                        {STATUS_LABEL[alert.status]}
                      </span>
                      <span className="text-slate-600">·</span>
                      <span className="font-mono text-slate-300 tabular-nums">
                        {dateStr} at {timeStr}
                      </span>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-400">
                        Sensitivity: {alert.sensitivityMode}
                      </span>
                    </div>

                    <h2 className="font-display text-lg font-semibold text-white">
                      Possible Fall: {alert.fromPosture} → {alert.toPosture}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-400 font-mono tabular-nums">
                      <span>
                        Confidence:{" "}
                        <strong className="text-slate-200">
                          {Math.round(alert.confidence * 100)}%
                        </strong>
                      </span>
                      <span>
                        Lying duration:{" "}
                        <strong className="text-slate-200">
                          {alert.lyingDurationSeconds.toFixed(1)}s
                        </strong>
                      </span>
                      <span>
                        Torso angle:{" "}
                        <strong className="text-slate-200">
                          {alert.torsoAngleDeg.toFixed(1)}°
                        </strong>
                      </span>
                      <span>
                        Descent velocity:{" "}
                        <strong className="text-slate-200">
                          {alert.peakDropVelocity.toFixed(2)} u/s
                        </strong>
                      </span>
                      <span>
                        Confirmation:{" "}
                        <strong className="text-slate-200">
                          {alert.confirmationFrames} frames
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {alert.status !== "acknowledged" && (
                      <button
                        type="button"
                        onClick={() => updateAlertStatus(alert.id, "acknowledged")}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-500 text-[#041D14] hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Acknowledge</span>
                      </button>
                    )}

                    {alert.status !== "false_alarm" && (
                      <button
                        type="button"
                        onClick={() => updateAlertStatus(alert.id, "false_alarm")}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#112036] text-slate-200 border border-[#294166] hover:bg-[#193052] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>False Alarm</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isSummarizing || !settings.allowGeminiMetadataSummary}
                      onClick={() => handleSummarize(alert.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 hover:bg-cyan-500/25 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isSummarizing ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Summarizing...</span>
                        </>
                      ) : (
                        <>
                          <FileText className="h-3.5 w-3.5" />
                          <span>{alert.aiSummary ? "Regenerate Summary" : "AI Summary"}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* AI Summary Output */}
                {alert.aiSummary && (
                  <div className="mt-4 pt-4 border-t border-[#1B2F4D]">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-cyan-300 mb-1.5">
                      <span className="font-semibold">AI Incident Summary (Metadata Only)</span>
                      {alert.aiSummaryGeneratedAt && (
                        <span className="font-mono text-slate-400 tabular-nums">
                          Generated{" "}
                          {new Date(alert.aiSummaryGeneratedAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-200 leading-relaxed">{alert.aiSummary}</p>
                  </div>
                )}

                {errMsg && (
                  <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-red-950/50 border border-red-500/35 text-xs text-red-200">
                    {errMsg}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
