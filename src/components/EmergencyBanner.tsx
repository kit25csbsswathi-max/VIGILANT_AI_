import React from "react";
import { AlertTriangle, CheckCircle2, Volume2, VolumeX, XCircle } from "lucide-react";
import { useMonitoring } from "../context/MonitoringContext";

export const EmergencyBanner: React.FC = () => {
  const { activeEmergencyAlert, updateAlertStatus, settings, updateSettings } = useMonitoring();

  if (!activeEmergencyAlert) return null;

  const formattedTime = new Date(activeEmergencyAlert.timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="bg-red-950/90 border-b border-red-500/60 px-4 py-3.5 sm:px-6"
    >
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-500/20 text-red-300 border border-red-400/40">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              <h2 className="font-display text-sm sm:text-base font-bold text-red-100">
                Possible Fall Detected — Immediate Check Recommended
              </h2>
              <span className="font-mono text-xs text-red-200 tabular-nums">{formattedTime}</span>
            </div>
            <p className="mt-0.5 text-xs sm:text-sm text-red-200/90">
              Transition {activeEmergencyAlert.fromPosture} → {activeEmergencyAlert.toPosture} ·{" "}
              {Math.round(activeEmergencyAlert.confidence * 100)}% confidence · Lying persisted{" "}
              <span className="font-mono tabular-nums">
                {activeEmergencyAlert.lyingDurationSeconds.toFixed(1)}s
              </span>{" "}
              · Local alert only (no external message was sent).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => updateSettings({ alertSoundEnabled: !settings.alertSoundEnabled })}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-red-900/60 text-red-100 border border-red-400/35 hover:bg-red-800/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {settings.alertSoundEnabled ? (
              <>
                <VolumeX className="h-3.5 w-3.5" />
                <span>Mute Sound</span>
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5" />
                <span>Unmute Sound</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => updateAlertStatus(activeEmergencyAlert.id, "false_alarm")}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#0D192C] text-slate-200 border border-[#294166] hover:bg-[#15243B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <XCircle className="h-3.5 w-3.5" />
            <span>False Alarm</span>
          </button>

          <button
            type="button"
            onClick={() => updateAlertStatus(activeEmergencyAlert.id, "acknowledged")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-white text-red-950 hover:bg-red-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Acknowledge Alert</span>
          </button>
        </div>
      </div>
    </div>
  );
};
