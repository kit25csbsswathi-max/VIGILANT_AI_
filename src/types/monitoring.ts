export type Posture = "STANDING" | "SITTING" | "WALKING" | "LYING DOWN" | "UNKNOWN";

export type ActivePage = "dashboard" | "monitor" | "alerts" | "history" | "settings";

export type SensitivityLevel = "low" | "balanced" | "high";

export type AlertStatus = "unacknowledged" | "acknowledged" | "false_alarm";

export type FallPhase = "monitoring" | "candidate" | "alert_triggered" | "cooldown";

export interface NormalizedLandmarkPoint {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface ActivityEvent {
  id: string;
  timestamp: string; // ISO string
  dateKey: string; // YYYY-MM-DD local date
  eventType: "posture_change" | "fall_alert" | "session_start" | "session_stop";
  fromPosture?: Posture;
  toPosture?: Posture;
  durationSeconds?: number;
  confidence?: number;
  note: string;
}

export interface FallAlertRecord {
  id: string;
  timestamp: string; // ISO string
  dateKey: string; // YYYY-MM-DD local date
  fromPosture: Posture;
  toPosture: Posture;
  lyingDurationSeconds: number;
  confidence: number;
  torsoAngleDeg: number;
  peakDropVelocity: number;
  motionEnergy: number;
  confirmationFrames: number;
  sensitivityMode: SensitivityLevel;
  status: AlertStatus;
  acknowledgedAt?: string;
  aiSummary?: string;
  aiSummaryGeneratedAt?: string;
  aiSummaryModel?: string;
}

export interface DailyPostureStats {
  dateKey: string; // YYYY-MM-DD
  monitoringSeconds: number;
  standingSeconds: number;
  sittingSeconds: number;
  walkingSeconds: number;
  lyingSeconds: number;
  fallAlertCount: number;
}

export interface AppSettings {
  selectedCameraId: string;
  alertSoundEnabled: boolean;
  alertVolume: number; // 0 to 1
  sensitivity: SensitivityLevel;
  showSkeletonOverlay: boolean;
  mirrorVideo: boolean;
  enableOpenCvMotion: boolean;
  showOpenCvOverlay: boolean;
  allowGeminiMetadataSummary: boolean;
  localProcessingOnlyNoticeAccepted: boolean;
}

export interface SensitivityProfile {
  label: string;
  description: string;
  /** Minimum torso angle from vertical (degrees) considered horizontal */
  lyingAngleThresholdDeg: number;
  /** Minimum rapid downward velocity (normalized frame height / sec) */
  dropVelocityThreshold: number;
  /** Minimum angular jump (degrees) over recent window to qualify as sudden orientation change */
  angleJumpThresholdDeg: number;
  /** Required consecutive horizontal frames before confirmation starts */
  minConfirmationFrames: number;
  /** Seconds the lying posture must persist after sudden transition before triggering alert */
  persistenceSeconds: number;
  /** Maximum time since upright posture (seconds) for a transition to count as a fall */
  uprightLookbackSeconds: number;
  /** Seconds after alert before another fall alert can trigger */
  cooldownSeconds: number;
}

export const SENSITIVITY_PROFILES: Record<SensitivityLevel, SensitivityProfile> = {
  low: {
    label: "Low",
    description: "Fewer alerts — requires a steeper drop, greater torso tilt, and longer horizontal persistence.",
    lyingAngleThresholdDeg: 62,
    dropVelocityThreshold: 0.42,
    angleJumpThresholdDeg: 38,
    minConfirmationFrames: 12,
    persistenceSeconds: 3.0,
    uprightLookbackSeconds: 3.5,
    cooldownSeconds: 18,
  },
  balanced: {
    label: "Balanced",
    description: "Recommended balance between catching sudden upright-to-floor transitions and filtering slow reposes.",
    lyingAngleThresholdDeg: 54,
    dropVelocityThreshold: 0.30,
    angleJumpThresholdDeg: 30,
    minConfirmationFrames: 8,
    persistenceSeconds: 2.0,
    uprightLookbackSeconds: 4.5,
    cooldownSeconds: 12,
  },
  high: {
    label: "High",
    description: "Fastest warning response — triggers sooner with lighter downward velocity thresholds.",
    lyingAngleThresholdDeg: 48,
    dropVelocityThreshold: 0.22,
    angleJumpThresholdDeg: 24,
    minConfirmationFrames: 5,
    persistenceSeconds: 1.2,
    uprightLookbackSeconds: 5.5,
    cooldownSeconds: 8,
  },
};

export const DEFAULT_SETTINGS: AppSettings = {
  selectedCameraId: "",
  alertSoundEnabled: true,
  alertVolume: 0.7,
  sensitivity: "balanced",
  showSkeletonOverlay: true,
  mirrorVideo: true,
  enableOpenCvMotion: false,
  showOpenCvOverlay: false,
  allowGeminiMetadataSummary: true,
  localProcessingOnlyNoticeAccepted: true,
};

export interface LiveDetectionMetrics {
  posture: Posture;
  confidence: number;
  torsoAngleDeg: number;
  kneeAngleDeg: number;
  aspectRatio: number;
  hipDropVelocity: number;
  strideMotionScore: number;
  openCvMotionEnergy: number;
  fallPhase: FallPhase;
  confirmationProgress: number; // 0..1
  lyingElapsedSeconds: number;
  personDetected: boolean;
  fps: number;
}

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatDuration(totalSeconds: number): string {
  const secs = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) {
    return `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
  }
  if (m > 0) {
    return `${m}m ${String(s).padStart(2, "0")}s`;
  }
  return `${s}s`;
}

export function formatShortDuration(totalSeconds: number): string {
  const secs = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (h > 0) {
    return `${h}h ${m}m`;
  }
  if (m > 0) {
    return `${m}m ${secs % 60}s`;
  }
  return `${secs}s`;
}
