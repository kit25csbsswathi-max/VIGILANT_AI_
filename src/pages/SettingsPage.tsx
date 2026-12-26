import React, { useState } from "react";
import { Play, RefreshCw, Shield, Square, Trash2, Volume2 } from "lucide-react";
import { useMonitoring } from "../context/MonitoringContext";
import { SENSITIVITY_PROFILES, SensitivityLevel } from "../types/monitoring";

export const SettingsPage: React.FC = () => {
  const {
    isMonitoring,
    availableCameras,
    settings,
    openCvStatus,
    refreshCameras,
    startMonitoring,
    stopMonitoring,
    updateSettings,
    clearHistory,
    testAlertSound,
  } = useMonitoring();

  const [confirmClear, setConfirmClear] = useState(false);
  const [clearedNotice, setClearedNotice] = useState(false);

  const handleClearData = async () => {
    await clearHistory();
    setConfirmClear(false);
    setClearedNotice(true);
    window.setTimeout(() => setClearedNotice(false), 3000);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="pb-5 border-b border-[#1B2F4D]">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Settings
        </h1>
        <p className="mt-1.5 text-sm text-slate-400">
          Configure camera selection, fall detection sensitivity, audio alerts, OpenCV motion
          analysis, and local privacy options.
        </p>
      </div>

      {/* Camera & Monitoring */}
      <section className="bg-[#0D192C] border border-[#1B2F4D] rounded-xl p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Camera &amp; Monitoring Controls
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Choose which webcam device VigilantAI uses for pose landmarker processing.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex-1 max-w-md">
            <label htmlFor="camera-select" className="block text-xs font-medium text-slate-300 mb-1.5">
              Input Camera Device
            </label>
            <div className="flex items-center gap-2">
              <select
                id="camera-select"
                value={settings.selectedCameraId}
                onChange={(e) => {
                  const id = e.target.value;
                  updateSettings({ selectedCameraId: id });
                  if (isMonitoring) startMonitoring(id);
                }}
                className="flex-1 px-3 py-2.5 rounded-lg text-xs font-medium bg-[#081120] text-slate-200 border border-[#1B2F4D] focus:outline-none focus:ring-2 focus:ring-cyan-400"
              >
                <option value="">Default System Camera</option>
                {availableCameras.map((cam, idx) => (
                  <option key={cam.deviceId || idx} value={cam.deviceId}>
                    {cam.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={refreshCameras}
                aria-label="Refresh camera list"
                className="p-2.5 rounded-lg bg-[#081120] border border-[#1B2F4D] text-slate-300 hover:text-white hover:bg-[#112036] transition-colors cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="pt-2 sm:pt-5 shrink-0">
            {!isMonitoring ? (
              <button
                type="button"
                onClick={() => startMonitoring()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-cyan-400 text-[#061221] hover:bg-cyan-300 transition-colors cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Start Monitoring</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => stopMonitoring()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-500 transition-colors cursor-pointer"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Stop Monitoring</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#172842]">
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-white">Skeleton Landmark Overlay</div>
              <div className="text-xs text-slate-400 mt-0.5">
                Draw detected MediaPipe joints and torso angle line on the video canvas.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.showSkeletonOverlay}
              onChange={(e) => updateSettings({ showSkeletonOverlay: e.target.checked })}
              className="mt-1 h-4 w-4 accent-cyan-400 cursor-pointer"
            />
          </label>

          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-white">Mirror Live Feed</div>
              <div className="text-xs text-slate-400 mt-0.5">
                Flip horizontal orientation so movements match your natural perspective.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.mirrorVideo}
              onChange={(e) => updateSettings({ mirrorVideo: e.target.checked })}
              className="mt-1 h-4 w-4 accent-cyan-400 cursor-pointer"
            />
          </label>

          <label className="flex items-start justify-between gap-4 cursor-pointer sm:col-span-2">
            <div>
              <div className="text-sm font-medium text-white">
                OpenCV.js Frame-Difference Motion Analysis{" "}
                <span className="text-xs font-normal text-slate-400">
                  ({openCvStatus === "ready" ? "loaded" : openCvStatus === "loading" ? "loading" : "on-demand"})
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                Optionally loads OpenCV.js in the browser to compute pixel motion energy and render
                a subtle cyan movement mask to supplement walking and rapid-drop detection.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.enableOpenCvMotion}
              onChange={(e) =>
                updateSettings({
                  enableOpenCvMotion: e.target.checked,
                  showOpenCvOverlay: e.target.checked,
                })
              }
              className="mt-1 h-4 w-4 accent-cyan-400 cursor-pointer"
            />
          </label>
        </div>
      </section>

      {/* Fall Detection Sensitivity */}
      <section className="bg-[#0D192C] border border-[#1B2F4D] rounded-xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Fall Detection Sensitivity
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Tune the temporal thresholds used to distinguish possible falls from normal sitting or
            slow lying down.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(["low", "balanced", "high"] as SensitivityLevel[]).map((level) => {
            const p = SENSITIVITY_PROFILES[level];
            const active = settings.sensitivity === level;
            return (
              <button
                key={level}
                type="button"
                onClick={() => updateSettings({ sensitivity: level })}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? "bg-[#112036] border-cyan-400/60 text-white"
                    : "bg-[#081120]/60 border-[#1B2F4D] text-slate-300 hover:border-[#294166]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-semibold">{p.label}</span>
                  {active && <span className="text-[11px] font-medium text-cyan-300">Active</span>}
                </div>
                <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">{p.description}</p>
                <div className="mt-3 pt-3 border-t border-[#172842] font-mono text-[11px] text-slate-400 space-y-1 tabular-nums">
                  <div>Tilt threshold: {p.lyingAngleThresholdDeg}°</div>
                  <div>Drop velocity: {p.dropVelocityThreshold.toFixed(2)} u/s</div>
                  <div>Persistence: {p.persistenceSeconds.toFixed(1)}s</div>
                  <div>Frames: {p.minConfirmationFrames}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Alert Sound */}
      <section className="bg-[#0D192C] border border-[#1B2F4D] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">Alert Sound</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Play a repeating Web Audio warning tone when a possible fall alert is unacknowledged.
            </p>
          </div>
          <input
            type="checkbox"
            aria-label="Enable alert sound"
            checked={settings.alertSoundEnabled}
            onChange={(e) => updateSettings({ alertSoundEnabled: e.target.checked })}
            className="mt-1 h-4 w-4 accent-cyan-400 cursor-pointer"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-2">
          <div className="flex-1 max-w-sm">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-300">Tone Volume</span>
              <span className="font-mono text-slate-300 tabular-nums">
                {Math.round(settings.alertVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={settings.alertVolume}
              onChange={(e) => updateSettings({ alertVolume: Number(e.target.value) })}
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={testAlertSound}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-[#081120] text-slate-200 border border-[#1B2F4D] hover:bg-[#15243B] transition-colors self-start sm:self-end cursor-pointer"
          >
            <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
            <span>Play Test Tone</span>
          </button>
        </div>
      </section>

      {/* Privacy & Data Management */}
      <section className="bg-[#0D192C] border border-[#1B2F4D] rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <Shield className="h-4 w-4 text-emerald-400" />
          <h2 className="font-display text-base font-semibold text-white">
            Privacy &amp; Local Data
          </h2>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          All webcam frames, pose landmarks, and motion calculations run strictly inside your
          browser memory. Activity history and alerts are saved locally in IndexedDB and are never
          uploaded automatically.
        </p>

        <label className="flex items-start justify-between gap-4 pt-3 border-t border-[#172842] cursor-pointer">
          <div>
            <div className="text-sm font-medium text-white">
              Allow Metadata-Only AI Incident Summaries
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              When you click AI Summary on an alert, only numeric metadata (posture transition,
              timestamp, lying duration, angle, velocity, confidence) is sent to Gemini. Video and
              images are strictly rejected by the server.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.allowGeminiMetadataSummary}
            onChange={(e) => updateSettings({ allowGeminiMetadataSummary: e.target.checked })}
            className="mt-1 h-4 w-4 accent-cyan-400 cursor-pointer"
          />
        </label>

        <div className="pt-4 border-t border-[#172842] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-white">Clear All Local Monitoring Data</div>
            <div className="text-xs text-slate-400 mt-0.5">
              Permanently deletes activity logs, daily summaries, and fall alert history from this
              browser.
            </div>
          </div>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-red-950/50 text-red-300 border border-red-500/35 hover:bg-red-900/60 transition-colors shrink-0 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear All Data</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 bg-red-950/80 border border-red-500/50 px-3 py-1.5 rounded-lg shrink-0">
              <span className="text-xs text-red-100">Confirm delete?</span>
              <button
                type="button"
                onClick={handleClearData}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-red-500 text-white hover:bg-red-400 cursor-pointer"
              >
                Delete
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

        {clearedNotice && (
          <p className="text-xs text-emerald-400">All local activity history and alerts were cleared.</p>
        )}
      </section>
    </div>
  );
};
