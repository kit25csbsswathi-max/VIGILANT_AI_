import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityEvent,
  AlertStatus,
  AppSettings,
  DEFAULT_SETTINGS,
  DailyPostureStats,
  FallAlertRecord,
  LiveDetectionMetrics,
  Posture,
  getLocalDateKey,
} from "../types/monitoring";
import {
  clearAllMonitoringData,
  createEmptyDailyStats,
  loadActivities,
  loadAlerts,
  loadDailyStats,
  loadSettings,
  saveActivity,
  saveAlert,
  saveDailyStats,
  saveSettings,
} from "../services/storage";
import { audioAlertService } from "../services/audioAlert";
import { OpenCvLoadStatus, openCvProcessor } from "../services/opencvProcessor";
import {
  TemporalPostureAndFallAnalyzer,
  drawPoseSkeleton,
  getPoseLandmarker,
} from "../services/poseEngine";
import { checkServerHealth, requestAiIncidentSummary } from "../services/incidentApi";

export type CameraConnectionStatus =
  | "disconnected"
  | "requesting"
  | "loading_model"
  | "connected"
  | "permission_denied"
  | "error";

interface PostureTransitionEntry {
  id: string;
  timestamp: string;
  from: Posture;
  to: Posture;
  confidence: number;
}

interface MonitoringContextValue {
  // Core state
  isMonitoring: boolean;
  cameraStatus: CameraConnectionStatus;
  cameraError: string | null;
  availableCameras: MediaDeviceInfo[];
  openCvStatus: OpenCvLoadStatus;
  openCvError: string | null;
  geminiConfigured: boolean;
  sessionSeconds: number;
  liveMetrics: LiveDetectionMetrics;
  recentTransitions: PostureTransitionEntry[];

  // Persisted data
  isHydrated: boolean;
  activities: ActivityEvent[];
  alerts: FallAlertRecord[];
  dailyStatsMap: Record<string, DailyPostureStats>;
  settings: AppSettings;

  // Derived active emergency alert
  activeEmergencyAlert: FallAlertRecord | null;

  // DOM refs for live video & overlay canvas
  videoRef: React.RefObject<HTMLVideoElement | null>;
  overlayCanvasRef: React.RefObject<HTMLCanvasElement | null>;

  // Actions
  refreshCameras: () => Promise<void>;
  startMonitoring: (deviceIdOverride?: string) => Promise<void>;
  stopMonitoring: (reason?: string) => void;
  updateAlertStatus: (alertId: string, status: AlertStatus) => Promise<void>;
  generateIncidentSummary: (alertId: string) => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => void;
  clearHistory: () => Promise<void>;
  testAlertSound: () => void;
}

const INITIAL_METRICS: LiveDetectionMetrics = {
  posture: "UNKNOWN",
  confidence: 0,
  torsoAngleDeg: 0,
  kneeAngleDeg: 0,
  aspectRatio: 0,
  hipDropVelocity: 0,
  strideMotionScore: 0,
  openCvMotionEnergy: 0,
  fallPhase: "monitoring",
  confirmationProgress: 0,
  lyingElapsedSeconds: 0,
  personDetected: false,
  fps: 0,
};

const MonitoringContext = createContext<MonitoringContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const MonitoringProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isHydrated, setIsHydrated] = useState(false);
  const [activities, setActivities] = useState<ActivityEvent[]>([]);
  const [alerts, setAlerts] = useState<FallAlertRecord[]>([]);
  const [dailyStatsMap, setDailyStatsMap] = useState<Record<string, DailyPostureStats>>({});
  const [settings, setSettings] = useState<AppSettings>(() =>
    typeof window !== "undefined" ? loadSettings() : DEFAULT_SETTINGS
  );

  const [isMonitoring, setIsMonitoring] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<CameraConnectionStatus>("disconnected");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [availableCameras, setAvailableCameras] = useState<MediaDeviceInfo[]>([]);
  const [openCvStatus, setOpenCvStatus] = useState<OpenCvLoadStatus>("idle");
  const [openCvError, setOpenCvError] = useState<string | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState(false);

  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [liveMetrics, setLiveMetrics] = useState<LiveDetectionMetrics>(INITIAL_METRICS);
  const [recentTransitions, setRecentTransitions] = useState<PostureTransitionEntry[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const isMonitoringRef = useRef(false);
  const settingsRef = useRef(settings);
  const analyzerRef = useRef(new TemporalPostureAndFallAnalyzer());

  const fpsFrameCountRef = useRef(0);
  const fpsWindowStartRef = useRef(performance.now());
  const currentFpsRef = useRef(0);

  const currentPostureRef = useRef<Posture>("UNKNOWN");
  const postureEnteredAtRef = useRef<number>(Date.now());
  const lastTickRef = useRef<number>(Date.now());
  const lastUiUpdateRef = useRef<number>(0);
  const lastStatsPersistRef = useRef<number>(0);
  const lastOpenCvFrameRef = useRef<number>(0);
  const lastOpenCvEnergyRef = useRef<number>(0);
  const dailyStatsRef = useRef<Record<string, DailyPostureStats>>({});

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    dailyStatsRef.current = dailyStatsMap;
  }, [dailyStatsMap]);

  // Initial hydration from IndexedDB / localStorage & health check
  useEffect(() => {
    let active = true;
    (async () => {
      const [loadedActivities, loadedAlerts, loadedDaily, health] = await Promise.all([
        loadActivities(),
        loadAlerts(),
        loadDailyStats(),
        checkServerHealth(),
      ]);
      if (!active) return;

      const map: Record<string, DailyPostureStats> = {};
      for (const row of loadedDaily) {
        map[row.dateKey] = row;
      }

      setActivities(loadedActivities);
      setAlerts(loadedAlerts);
      setDailyStatsMap(map);
      dailyStatsRef.current = map;
      setGeminiConfigured(health.geminiConfigured);
      setIsHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  const refreshCameras = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === "videoinput");
      setAvailableCameras(videoInputs);
    } catch {
      // Ignore enumeration errors before permission is granted
    }
  }, []);

  useEffect(() => {
    refreshCameras();
    const handleDeviceChange = () => {
      refreshCameras();
    };
    navigator.mediaDevices?.addEventListener?.("devicechange", handleDeviceChange);
    return () => {
      navigator.mediaDevices?.removeEventListener?.("devicechange", handleDeviceChange);
    };
  }, [refreshCameras]);

  // Load OpenCV.js lazily when enabled in settings
  useEffect(() => {
    if (!settings.enableOpenCvMotion) return;
    let cancelled = false;
    setOpenCvStatus(openCvProcessor.getStatus().status === "ready" ? "ready" : "loading");
    openCvProcessor.load().then((ok) => {
      if (cancelled) return;
      const st = openCvProcessor.getStatus();
      setOpenCvStatus(ok ? "ready" : "error");
      setOpenCvError(st.error);
    });
    return () => {
      cancelled = true;
    };
  }, [settings.enableOpenCvMotion]);

  const recordActivity = useCallback(async (event: ActivityEvent) => {
    setActivities((prev) => [event, ...prev].slice(0, 1000));
    await saveActivity(event);
  }, []);

  const activeEmergencyAlert = useMemo(
    () => alerts.find((a) => a.status === "unacknowledged") ?? null,
    [alerts]
  );

  // Stop sound loop automatically when no unacknowledged alerts remain or sound disabled
  useEffect(() => {
    if (!activeEmergencyAlert || !settings.alertSoundEnabled) {
      audioAlertService.stopEmergencyLoop();
    }
  }, [activeEmergencyAlert, settings.alertSoundEnabled]);

  const stopMonitoring = useCallback(
    (reason?: string) => {
      const wasMonitoring = isMonitoringRef.current;
      isMonitoringRef.current = false;
      setIsMonitoring(false);

      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }

      const video = videoRef.current;
      if (video) {
        video.srcObject = null;
      }

      const canvas = overlayCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }

      openCvProcessor.reset();
      analyzerRef.current.reset();
      currentPostureRef.current = "UNKNOWN";
      lastVideoTimeRef.current = -1;
      setLiveMetrics(INITIAL_METRICS);

      if (wasMonitoring) {
        setCameraStatus(reason ? "error" : "disconnected");
        if (reason) setCameraError(reason);

        // Persist latest daily stats immediately
        const dateKey = getLocalDateKey();
        const stats = dailyStatsRef.current[dateKey];
        if (stats) {
          saveDailyStats(stats).catch(() => {});
        }

        recordActivity({
          id: makeId("act"),
          timestamp: new Date().toISOString(),
          dateKey,
          eventType: "session_stop",
          note: reason ? `Monitoring stopped: ${reason}` : "Live monitoring session stopped",
        });
      }
    },
    [recordActivity]
  );

  const handleFallTriggered = useCallback(
    async (
      event: NonNullable<ReturnType<TemporalPostureAndFallAnalyzer["analyze"]>["fallTriggered"]>
    ) => {
      const now = new Date();
      const dateKey = getLocalDateKey(now);
      const alert: FallAlertRecord = {
        id: makeId("fall"),
        timestamp: now.toISOString(),
        dateKey,
        fromPosture: event.fromPosture,
        toPosture: event.toPosture,
        lyingDurationSeconds: Math.round(event.lyingDurationSeconds * 10) / 10,
        confidence: event.confidence,
        torsoAngleDeg: event.torsoAngleDeg,
        peakDropVelocity: event.peakDropVelocity,
        motionEnergy: event.motionEnergy,
        confirmationFrames: event.confirmationFrames,
        sensitivityMode: settingsRef.current.sensitivity,
        status: "unacknowledged",
      };

      setAlerts((prev) => [alert, ...prev]);
      await saveAlert(alert);

      const currentDaily = dailyStatsRef.current[dateKey] ?? createEmptyDailyStats(dateKey);
      const updatedDaily: DailyPostureStats = {
        ...currentDaily,
        fallAlertCount: currentDaily.fallAlertCount + 1,
      };
      dailyStatsRef.current = { ...dailyStatsRef.current, [dateKey]: updatedDaily };
      setDailyStatsMap(dailyStatsRef.current);
      await saveDailyStats(updatedDaily);

      await recordActivity({
        id: makeId("act"),
        timestamp: now.toISOString(),
        dateKey,
        eventType: "fall_alert",
        fromPosture: event.fromPosture,
        toPosture: event.toPosture,
        durationSeconds: event.lyingDurationSeconds,
        confidence: event.confidence,
        note: `Possible fall detected (${event.fromPosture} → ${event.toPosture}) after ${event.confirmationFrames} confirmation frames`,
      });

      if (settingsRef.current.alertSoundEnabled) {
        audioAlertService.startEmergencyLoop(settingsRef.current.alertVolume);
      }
    },
    [recordActivity]
  );

  // Accumulate real monitoring time & per-posture durations while active
  useEffect(() => {
    if (!isMonitoring) return;
    lastTickRef.current = Date.now();
    lastStatsPersistRef.current = Date.now();

    const interval = window.setInterval(() => {
      if (!isMonitoringRef.current) return;
      const now = Date.now();
      const dt = Math.min(2, Math.max(0.1, (now - lastTickRef.current) / 1000));
      lastTickRef.current = now;

      setSessionSeconds((prev) => prev + dt);

      const dateKey = getLocalDateKey();
      const prevDaily = dailyStatsRef.current[dateKey] ?? createEmptyDailyStats(dateKey);
      const p = currentPostureRef.current;

      const updated: DailyPostureStats = {
        ...prevDaily,
        monitoringSeconds: prevDaily.monitoringSeconds + dt,
        standingSeconds: prevDaily.standingSeconds + (p === "STANDING" ? dt : 0),
        sittingSeconds: prevDaily.sittingSeconds + (p === "SITTING" ? dt : 0),
        walkingSeconds: prevDaily.walkingSeconds + (p === "WALKING" ? dt : 0),
        lyingSeconds: prevDaily.lyingSeconds + (p === "LYING DOWN" ? dt : 0),
      };

      const nextMap = { ...dailyStatsRef.current, [dateKey]: updated };
      dailyStatsRef.current = nextMap;
      setDailyStatsMap(nextMap);

      if (now - lastStatsPersistRef.current >= 5000) {
        lastStatsPersistRef.current = now;
        saveDailyStats(updated).catch(() => {});
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isMonitoring]);

  const startMonitoring = useCallback(
    async (deviceIdOverride?: string) => {
      audioAlertService.unlock();
      setCameraError(null);
      setCameraStatus("requesting");

      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setCameraStatus("error");
        setCameraError("WebRTC camera access is not supported in this browser environment.");
        return;
      }

      // Stop existing stream if switching camera
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) track.stop();
        streamRef.current = null;
      }

      const targetDeviceId = deviceIdOverride ?? settingsRef.current.selectedCameraId;

      let stream: MediaStream;
      try {
        const videoConstraints: MediaTrackConstraints = targetDeviceId
          ? { deviceId: { exact: targetDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } };

        stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });
      } catch (err: unknown) {
        const e = err as DOMException;
        if (e?.name === "NotAllowedError" || e?.name === "PermissionDeniedError") {
          setCameraStatus("permission_denied");
          setCameraError(
            "Camera permission was denied. Please allow camera access in your browser settings and try again."
          );
        } else if (e?.name === "NotFoundError" || e?.name === "DevicesNotFoundError") {
          setCameraStatus("error");
          setCameraError("No camera device was detected. Connect a webcam and retry.");
        } else if (e?.name === "OverconstrainedError" && targetDeviceId) {
          // Retry with default camera
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { width: { ideal: 1280 }, height: { ideal: 720 } },
              audio: false,
            });
          } catch (fallbackErr: unknown) {
            setCameraStatus("error");
            setCameraError(
              fallbackErr instanceof Error ? fallbackErr.message : "Failed to access camera."
            );
            return;
          }
        } else {
          setCameraStatus("error");
          setCameraError(e?.message || "Unable to connect to camera.");
          return;
        }
        if (!stream!) return;
      }

      // Detect unexpected camera disconnection
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          if (isMonitoringRef.current) {
            stopMonitoring("Camera was disconnected unexpectedly.");
          }
        };
      }

      streamRef.current = stream;
      await refreshCameras();

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => {});
      }

      setCameraStatus("loading_model");
      let landmarker;
      try {
        landmarker = await getPoseLandmarker();
      } catch (err: unknown) {
        for (const track of stream.getTracks()) track.stop();
        streamRef.current = null;
        if (video) video.srcObject = null;
        setCameraStatus("error");
        setCameraError(
          err instanceof Error
            ? `Failed to initialize MediaPipe Pose Landmarker: ${err.message}`
            : "Failed to initialize MediaPipe Pose Landmarker. Ensure network access to load WASM/model assets."
        );
        return;
      }

      analyzerRef.current.reset();
      openCvProcessor.reset();
      currentPostureRef.current = "UNKNOWN";
      postureEnteredAtRef.current = Date.now();
      setSessionSeconds(0);
      setIsMonitoring(true);
      isMonitoringRef.current = true;
      setCameraStatus("connected");

      const dateKey = getLocalDateKey();
      await recordActivity({
        id: makeId("act"),
        timestamp: new Date().toISOString(),
        dateKey,
        eventType: "session_start",
        note: "Live camera monitoring session started",
      });

      const processFrame = () => {
        if (!isMonitoringRef.current) return;
        const vid = videoRef.current;
        const canvas = overlayCanvasRef.current;

        if (vid && vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
          const nowMs = performance.now();

          if (vid.currentTime !== lastVideoTimeRef.current) {
            lastVideoTimeRef.current = vid.currentTime;

            // Update FPS counter
            fpsFrameCountRef.current += 1;
            const elapsedFps = nowMs - fpsWindowStartRef.current;
            if (elapsedFps >= 1000) {
              currentFpsRef.current = Math.round((fpsFrameCountRef.current * 1000) / elapsedFps);
              fpsFrameCountRef.current = 0;
              fpsWindowStartRef.current = nowMs;
            }

            // Prepare canvas dimensions
            let ctx: CanvasRenderingContext2D | null = null;
            if (canvas) {
              if (canvas.width !== vid.videoWidth || canvas.height !== vid.videoHeight) {
                canvas.width = vid.videoWidth;
                canvas.height = vid.videoHeight;
              }
              ctx = canvas.getContext("2d");
              ctx?.clearRect(0, 0, canvas.width, canvas.height);
            }

            // Optional OpenCV.js motion analysis (~6-8 Hz to stay super responsive)
            const curSettings = settingsRef.current;
            if (
              curSettings.enableOpenCvMotion &&
              openCvProcessor.getStatus().status === "ready" &&
              nowMs - lastOpenCvFrameRef.current >= 140
            ) {
              lastOpenCvFrameRef.current = nowMs;
              lastOpenCvEnergyRef.current = openCvProcessor.analyzeFrame(
                vid,
                canvas,
                curSettings.showOpenCvOverlay,
                curSettings.mirrorVideo
              );
            } else if (!curSettings.enableOpenCvMotion) {
              lastOpenCvEnergyRef.current = 0;
            }

            let poseResult = null;
            try {
              poseResult = landmarker.detectForVideo(vid, nowMs);
            } catch {
              poseResult = null;
            }

            const firstPose = poseResult?.landmarks?.[0];
            if (firstPose && firstPose.length >= 29) {
              const analysis = analyzerRef.current.analyze(
                firstPose,
                nowMs,
                curSettings.sensitivity,
                lastOpenCvEnergyRef.current
              );

              if (ctx && curSettings.showSkeletonOverlay) {
                drawPoseSkeleton(
                  ctx,
                  firstPose,
                  canvas!.width,
                  canvas!.height,
                  analysis.fallPhase,
                  curSettings.mirrorVideo
                );
              }

              // Track posture transitions
              const prevPosture = currentPostureRef.current;
              if (analysis.posture !== prevPosture && analysis.posture !== "UNKNOWN") {
                const nowDate = Date.now();
                const durationSec = Math.max(0, (nowDate - postureEnteredAtRef.current) / 1000);
                currentPostureRef.current = analysis.posture;
                postureEnteredAtRef.current = nowDate;

                const transition: PostureTransitionEntry = {
                  id: makeId("tr"),
                  timestamp: new Date(nowDate).toISOString(),
                  from: prevPosture,
                  to: analysis.posture,
                  confidence: analysis.confidence,
                };
                setRecentTransitions((prev) => [transition, ...prev].slice(0, 20));

                if (prevPosture !== "UNKNOWN") {
                  recordActivity({
                    id: makeId("act"),
                    timestamp: new Date(nowDate).toISOString(),
                    dateKey: getLocalDateKey(new Date(nowDate)),
                    eventType: "posture_change",
                    fromPosture: prevPosture,
                    toPosture: analysis.posture,
                    durationSeconds: durationSec,
                    confidence: analysis.confidence,
                    note: `Transitioned from ${prevPosture} to ${analysis.posture}`,
                  });
                }
              }

              if (analysis.fallTriggered) {
                handleFallTriggered(analysis.fallTriggered);
              }

              if (nowMs - lastUiUpdateRef.current >= 110) {
                lastUiUpdateRef.current = nowMs;
                setLiveMetrics({
                  posture: analysis.posture,
                  confidence: analysis.confidence,
                  torsoAngleDeg: analysis.torsoAngleDeg,
                  kneeAngleDeg: analysis.kneeAngleDeg,
                  aspectRatio: analysis.aspectRatio,
                  hipDropVelocity: analysis.hipDropVelocity,
                  strideMotionScore: analysis.strideMotionScore,
                  openCvMotionEnergy: lastOpenCvEnergyRef.current,
                  fallPhase: analysis.fallPhase,
                  confirmationProgress: analysis.confirmationProgress,
                  lyingElapsedSeconds: analysis.lyingElapsedSeconds,
                  personDetected: true,
                  fps: currentFpsRef.current,
                });
              }
            } else if (nowMs - lastUiUpdateRef.current >= 220) {
              lastUiUpdateRef.current = nowMs;
              setLiveMetrics((prev) => ({
                ...prev,
                personDetected: false,
                openCvMotionEnergy: lastOpenCvEnergyRef.current,
                fps: currentFpsRef.current,
                confirmationProgress: 0,
              }));
            }
          }
        }

        rafRef.current = requestAnimationFrame(processFrame);
      };

      rafRef.current = requestAnimationFrame(processFrame);
    },
    [handleFallTriggered, recordActivity, refreshCameras, stopMonitoring]
  );

  useEffect(() => {
    return () => {
      audioAlertService.stopEmergencyLoop();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) track.stop();
      }
      openCvProcessor.reset();
    };
  }, []);

  const updateAlertStatus = useCallback(async (alertId: string, status: AlertStatus) => {
    const nowIso = new Date().toISOString();
    let updatedTarget: FallAlertRecord | null = null;
    setAlerts((prev) =>
      prev.map((a) => {
        if (a.id !== alertId) return a;
        updatedTarget = {
          ...a,
          status,
          acknowledgedAt: status !== "unacknowledged" ? nowIso : undefined,
        };
        return updatedTarget;
      })
    );
    if (updatedTarget) {
      await saveAlert(updatedTarget);
    }
    if (status !== "unacknowledged") {
      analyzerRef.current.acknowledgeCurrentAlert();
      audioAlertService.stopEmergencyLoop();
      if (settingsRef.current.alertSoundEnabled) {
        audioAlertService.playAcknowledgeChime(settingsRef.current.alertVolume);
      }
    }
  }, []);

  const generateIncidentSummary = useCallback(
    async (alertId: string) => {
      const target = alerts.find((a) => a.id === alertId);
      if (!target) return;
      if (!settingsRef.current.allowGeminiMetadataSummary) {
        throw new Error(
          "AI metadata summarization is disabled in Privacy Settings. Enable it to request a summary."
        );
      }
      const res = await requestAiIncidentSummary(target);
      const updated: FallAlertRecord = {
        ...target,
        aiSummary: res.summary,
        aiSummaryGeneratedAt: res.generatedAt,
        aiSummaryModel: res.model,
      };
      setAlerts((prev) => prev.map((a) => (a.id === alertId ? updated : a)));
      await saveAlert(updated);
    },
    [alerts]
  );

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      saveSettings(next);
      return next;
    });
  }, []);

  const clearHistory = useCallback(async () => {
    await clearAllMonitoringData();
    setActivities([]);
    setAlerts([]);
    setDailyStatsMap({});
    dailyStatsRef.current = {};
    setRecentTransitions([]);
    setSessionSeconds(0);
    audioAlertService.stopEmergencyLoop();
  }, []);

  const testAlertSound = useCallback(() => {
    audioAlertService.unlock();
    audioAlertService.playToneBurst(settingsRef.current.alertVolume);
  }, []);

  const value: MonitoringContextValue = {
    isMonitoring,
    cameraStatus,
    cameraError,
    availableCameras,
    openCvStatus,
    openCvError,
    geminiConfigured,
    sessionSeconds,
    liveMetrics,
    recentTransitions,
    isHydrated,
    activities,
    alerts,
    dailyStatsMap,
    settings,
    activeEmergencyAlert,
    videoRef,
    overlayCanvasRef,
    refreshCameras,
    startMonitoring,
    stopMonitoring,
    updateAlertStatus,
    generateIncidentSummary,
    updateSettings,
    clearHistory,
    testAlertSound,
  };

  return <MonitoringContext.Provider value={value}>{children}</MonitoringContext.Provider>;
};

export function useMonitoring(): MonitoringContextValue {
  const ctx = useContext(MonitoringContext);
  if (!ctx) throw new Error("useMonitoring must be used within MonitoringProvider");
  return ctx;
}
