import React, { useEffect, useRef } from "react";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  Eye,
  FlipHorizontal2,
  Loader2,
  Play,
  Square,
  Waves,
} from "lucide-react";
import { useMonitoring } from "../context/MonitoringContext";
import { SENSITIVITY_PROFILES, formatDuration } from "../types/monitoring";

interface LiveMonitorPageProps {
  onVideoContainerRect: (rect: DOMRect | null) => void;
}

const POSTURE_STYLES: Record<string, string> = {
  STANDING: "text-cyan-300",
  SITTING: "text-sky-300",
  WALKING: "text-emerald-300",
  "LYING DOWN": "text-amber-300",
  UNKNOWN: "text-slate-400",
};

export const LiveMonitorPage: React.FC<LiveMonitorPageProps> = ({ onVideoContainerRect }) => {
  const {
    isMonitoring,
    cameraStatus,
    cameraError,
    availableCameras,
    openCvStatus,
    openCvError,
    sessionSeconds,
    liveMetrics,
    recentTransitions,
    settings,
    activeEmergencyAlert,
    startMonitoring,
    stopMonitoring,
    updateSettings,
  } = useMonitoring();

  const slotRef = useRef<HTMLDivElement | null>(null);
  const profile = SENSITIVITY_PROFILES[settings.sensitivity];

  // Report live viewport coordinates to AppShell so the persistent <video>+<canvas> stays mounted over this slot
  useEffect(() => {
    const report = () => {
      if (slotRef.current) {
        onVideoContainerRect(slotRef.current.getBoundingClientRect());
      }
    };
    report();
    const rafId = requestAnimationFrame(report);
    const ro = new ResizeObserver(report);
    if (slotRef.current) ro.observe(slotRef.current);
    window.addEventListener("scroll", report, true);
    window.addEventListener("resize", report);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("scroll", report, true);
      window.removeEventListener("resize", report);
      onVideoContainerRect(null);
    };
  }, [onVideoContainerRect, isMonitoring, activeEmergencyAlert]);

  const isLoading = cameraStatus === "requesting" || cameraStatus === "loading_model";

  const handleCameraChange = (newDeviceId: string) => {
    updateSettings({ selectedCameraId: newDeviceId });
    if (isMonitoring) {
      startMonitoring(newDeviceId);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#1B2F4D]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Live Camera Monitoring
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Real-time MediaPipe Pose Landmarker tracking with temporal fall confirmation. Video stays
            in your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {availableCameras.length > 0 && (
            <select
              aria-label="Select camera"
              value={settings.selectedCameraId}
              onChange={(e) => handleCameraChange(e.target.value)}
              className="px-3 py-2.5 rounded-lg text-xs font-medium bg-[#0D192C] text-slate-200 border border-[#1B2F4D] focus:outline-none focus:ring-2 focus:ring-cyan-400 max-w-[210px]"
            >
              <option value="">Default Camera</option>
              {availableCameras.map((cam, idx) => (
                <option key={cam.deviceId || idx} value={cam.deviceId}>
                  {cam.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>
          )}

          {!isMonitoring ? (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => startMonitoring()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-cyan-400 text-[#061221] hover:bg-cyan-300 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {cameraStatus === "loading_model" ? "Loading Pose AI..." : "Connecting..."}
                  </span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  <span>Start Monitoring</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => stopMonitoring()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-red-600 text-white hover:bg-red-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Stop Monitoring</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Split: Video Feed + Telemetry */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Camera Feed Column */}
        <div className="xl:col-span-2 space-y-4">
          <div className="bg-[#0D192C] border border-[#1B2F4D] rounded-xl overflow-hidden">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#1B2F4D] bg-[#0A1424]">
              <div className="flex items-center gap-2.5 text-xs">
                {isMonitoring ? (
                  <>
                    <span
                      className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"
                      aria-hidden="true"
                    />
                    <span className="font-semibold text-emerald-300">Camera On</span>
                    <span className="text-slate-500">·</span>
                    <span className="font-mono text-slate-300 tabular-nums">
                      {formatDuration(sessionSeconds)}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {liveMetrics.fps} fps
                    </span>
                  </>
                ) : (
                  <>
                    <CameraOff className="h-3.5 w-3.5 text-slate-400" />
                    <span className="text-slate-400">Camera Off</span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({ showSkeletonOverlay: !settings.showSkeletonOverlay })
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    settings.showSkeletonOverlay
                      ? "bg-cyan-500/15 text-cyan-300 border border-cyan-400/30"
                      : "text-slate-400 border border-[#1B2F4D] hover:text-white"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Skeleton</span>
                </button>

                <button
                  type="button"
                  onClick={() => updateSettings({ mirrorVideo: !settings.mirrorVideo })}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    settings.mirrorVideo
                      ? "bg-cyan-500/15 text-cyan-300 border border-cyan-400/30"
                      : "text-slate-400 border border-[#1B2F4D] hover:text-white"
                  }`}
                >
                  <FlipHorizontal2 className="h-3.5 w-3.5" />
                  <span>Mirror</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !settings.enableOpenCvMotion;
                    updateSettings({
                      enableOpenCvMotion: next,
                      showOpenCvOverlay: next ? true : false,
                    });
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    settings.enableOpenCvMotion
                      ? "bg-emerald-500/15 text-emerald-300 border border-emerald-400/30"
                      : "text-slate-400 border border-[#1B2F4D] hover:text-white"
                  }`}
                >
                  <Waves className="h-3.5 w-3.5" />
                  <span>
                    OpenCV Motion
                    {settings.enableOpenCvMotion && openCvStatus === "loading" ? " (...)" : ""}
                  </span>
                </button>
              </div>
            </div>

            {/* Video Slot (AppShell overlays the persistent <video>+<canvas> here when active) */}
            <div
              ref={slotRef}
              className="relative aspect-video w-full bg-[#060D18] flex items-center justify-center overflow-hidden"
            >
              {!isMonitoring && !isLoading && (
                <div className="relative z-10 flex flex-col items-center justify-center text-center px-6 py-8 max-w-md">
                  <div className="h-14 w-14 rounded-2xl bg-[#112036] border border-[#1B2F4D] flex items-center justify-center text-cyan-400 mb-4">
                    <Camera className="h-7 w-7" />
                  </div>
                  <h2 className="font-display text-lg font-semibold text-white">
                    {cameraStatus === "permission_denied"
                      ? "Camera Permission Required"
                      : cameraStatus === "error"
                      ? "Camera Unavailable"
                      : "Ready to Monitor"}
                  </h2>
                  <p className="mt-2 text-xs sm:text-sm text-slate-400 leading-relaxed">
                    {cameraError ??
                      "Click Start Monitoring to request webcam access and run real-time MediaPipe pose recognition locally in your browser."}
                  </p>
                  <button
                    type="button"
                    onClick={() => startMonitoring()}
                    className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-cyan-400 text-[#061221] hover:bg-cyan-300 transition-colors cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>
                      {cameraStatus === "permission_denied" || cameraStatus === "error"
                        ? "Retry Camera Access"
                        : "Start Monitoring"}
                    </span>
                  </button>
                </div>
              )}

              {isLoading && (
                <div className="relative z-10 flex flex-col items-center justify-center text-center px-6">
                  <Loader2 className="h-8 w-8 text-cyan-400 animate-spin mb-3" />
                  <p className="text-sm font-medium text-white">
                    {cameraStatus === "requesting"
                      ? "Requesting camera permission..."
                      : "Initializing MediaPipe Pose Landmarker..."}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    The first model load takes a few seconds to download WASM assets.
                  </p>
                </div>
              )}

              {/* Subtle status bar at bottom when live */}
              {isMonitoring && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 py-3 flex items-end justify-between gap-4">
                  <div>
                    <div className="text-[11px] text-slate-300">Detected Posture</div>
                    <div
                      className={`font-display text-lg font-bold tracking-tight ${
                        POSTURE_STYLES[
                          liveMetrics.personDetected ? liveMetrics.posture : "UNKNOWN"
                        ]
                      }`}
                    >
                      {liveMetrics.personDetected
                        ? liveMetrics.posture
                        : "Searching for person..."}
                    </div>
                  </div>
                  {liveMetrics.personDetected && (
                    <div className="text-right font-mono text-xs text-slate-200 tabular-nums">
                      <div>{Math.round(liveMetrics.confidence * 100)}% confidence</div>
                      <div className="text-slate-400">
                        Torso {liveMetrics.torsoAngleDeg.toFixed(0)}°
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {openCvError && settings.enableOpenCvMotion && (
            <div className="flex items-start gap-2.5 px-4 py-3 rounded-lg bg-amber-950/50 border border-amber-500/35 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
              <span>{openCvError}</span>
            </div>
          )}

          {/* Temporal Fall Detection Status Bar */}
          <div className="bg-[#0D192C] border border-[#1B2F4D] rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  Temporal Fall Analysis
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Profile: {profile.label} · Requires rapid upright-to-horizontal change +{" "}
                  {profile.persistenceSeconds.toFixed(1)}s persistence &amp;{" "}
                  {profile.minConfirmationFrames} frames
                </p>
              </div>
              <span
                className={`text-xs font-mono font-semibold ${
                  liveMetrics.fallPhase === "alert_triggered"
                    ? "text-red-400"
                    : liveMetrics.fallPhase === "candidate"
                    ? "text-amber-300"
                    : "text-emerald-400"
                }`}
              >
                {liveMetrics.fallPhase === "alert_triggered"
                  ? "POSSIBLE FALL"
                  : liveMetrics.fallPhase === "candidate"
                  ? `Confirming ${Math.round(liveMetrics.confirmationProgress * 100)}%`
                  : liveMetrics.fallPhase === "cooldown"
                  ? "Cooldown"
                  : "Nominal"}
              </span>
            </div>

            <div className="h-2 w-full rounded-full bg-[#112036] overflow-hidden">
              <div
                className={`h-full transition-all duration-150 ${
                  liveMetrics.fallPhase === "alert_triggered"
                    ? "bg-red-500"
                    : liveMetrics.fallPhase === "candidate"
                    ? "bg-amber-400"
                    : "bg-cyan-400/35"
                }`}
                style={{
                  width: `${
                    liveMetrics.fallPhase === "alert_triggered"
                      ? 100
                      : liveMetrics.fallPhase === "candidate"
                      ? Math.max(8, Math.round(liveMetrics.confirmationProgress * 100))
                      : isMonitoring && liveMetrics.personDetected
                      ? 4
                      : 0
                  }%`,
                }}
              />
            </div>

            <p className="mt-2.5 text-[11px] text-slate-400">
              Slow voluntary transitions to lying down are not classified as falls. Multi-frame
              confirmation helps reduce false positives.
            </p>
          </div>
        </div>

        {/* Right Telemetry & Transitions Column */}
        <div className="space-y-4">
          {/* Biomechanical Telemetry */}
          <div className="bg-[#0D192C] border border-[#1B2F4D] rounded-xl p-5">
            <h2 className="font-display text-sm font-semibold text-white mb-4">
              Pose Telemetry
            </h2>
            <dl className="divide-y divide-[#172842] text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-400">Torso angle from vertical</dt>
                <dd className="font-mono text-white tabular-nums">
                  {liveMetrics.personDetected ? `${liveMetrics.torsoAngleDeg.toFixed(1)}°` : "—"}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-400">Avg knee flexion angle</dt>
                <dd className="font-mono text-white tabular-nums">
                  {liveMetrics.personDetected ? `${liveMetrics.kneeAngleDeg.toFixed(1)}°` : "—"}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-400">Body width / height ratio</dt>
                <dd className="font-mono text-white tabular-nums">
                  {liveMetrics.personDetected ? liveMetrics.aspectRatio.toFixed(2) : "—"}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-400">Hip descent velocity</dt>
                <dd className="font-mono text-white tabular-nums">
                  {liveMetrics.personDetected
                    ? `${liveMetrics.hipDropVelocity.toFixed(2)} u/s`
                    : "—"}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-400">Stride motion score</dt>
                <dd className="font-mono text-white tabular-nums">
                  {liveMetrics.personDetected
                    ? `${Math.round(liveMetrics.strideMotionScore * 100)}%`
                    : "—"}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-400">OpenCV motion energy</dt>
                <dd className="font-mono text-white tabular-nums">
                  {settings.enableOpenCvMotion
                    ? openCvStatus === "ready"
                      ? `${(liveMetrics.openCvMotionEnergy * 100).toFixed(1)}%`
                      : openCvStatus === "loading"
                      ? "Loading..."
                      : "Unavailable"
                    : "Off"}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-400">Lying persistence</dt>
                <dd className="font-mono text-white tabular-nums">
                  {liveMetrics.lyingElapsedSeconds > 0
                    ? `${liveMetrics.lyingElapsedSeconds.toFixed(1)}s`
                    : "0.0s"}
                </dd>
              </div>
            </dl>
          </div>

          {/* Posture Transition Log */}
          <div className="bg-[#0D192C] border border-[#1B2F4D] rounded-xl p-5">
            <h2 className="font-display text-sm font-semibold text-white mb-3">
              Posture Transitions
            </h2>
            {recentTransitions.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center border border-dashed border-[#1E3250] rounded-lg bg-[#081120]/40">
                Transitions between Standing, Sitting, Walking, and Lying Down will log here during
                active monitoring.
              </p>
            ) : (
              <ul className="divide-y divide-[#172842] max-h-[280px] overflow-y-auto -my-1">
                {recentTransitions.map((tr) => (
                  <li key={tr.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="text-slate-400">{tr.from === "UNKNOWN" ? "Start" : tr.from}</span>
                      <span className="mx-1.5 text-slate-500">→</span>
                      <span className={`font-semibold ${POSTURE_STYLES[tr.to]}`}>{tr.to}</span>
                    </div>
                    <div className="text-right font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                      <div>
                        {new Date(tr.timestamp).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </div>
                      <div className="text-slate-500">{Math.round(tr.confidence * 100)}%</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
