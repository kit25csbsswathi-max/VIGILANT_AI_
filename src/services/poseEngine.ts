import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import {
  FallPhase,
  NormalizedLandmarkPoint,
  Posture,
  SENSITIVITY_PROFILES,
  SensitivityLevel,
} from "../types/monitoring";

// MediaPipe Pose 33-landmark indices
const LM = {
  NOSE: 0,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;

export const POSE_CONNECTIONS: Array<[number, number]> = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
  [0, 11],
  [0, 12],
];

const MEDIAPIPE_WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm";
const POSE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

let poseLandmarkerInstance: PoseLandmarker | null = null;
let poseInitPromise: Promise<PoseLandmarker> | null = null;

export async function getPoseLandmarker(): Promise<PoseLandmarker> {
  if (poseLandmarkerInstance) return poseLandmarkerInstance;
  if (poseInitPromise) return poseInitPromise;

  poseInitPromise = (async () => {
    const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
    try {
      const landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: POSE_MODEL_URL,
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numPoses: 1,
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
      poseLandmarkerInstance = landmarker;
      return landmarker;
    } catch {
      // Fallback to CPU delegate if WebGL GPU delegate is unavailable
      const landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: POSE_MODEL_URL,
          delegate: "CPU",
        },
        runningMode: "VIDEO",
        numPoses: 1,
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
      poseLandmarkerInstance = landmarker;
      return landmarker;
    }
  })();

  try {
    return await poseInitPromise;
  } catch (err) {
    poseInitPromise = null;
    throw err;
  }
}

function avgVisibility(points: NormalizedLandmarkPoint[]): number {
  if (points.length === 0) return 0;
  let total = 0;
  for (const p of points) total += p.visibility ?? 0.5;
  return total / points.length;
}

function jointAngleDeg(
  a: NormalizedLandmarkPoint,
  b: NormalizedLandmarkPoint,
  c: NormalizedLandmarkPoint
): number {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const dot = abx * cbx + aby * cby;
  const magAB = Math.hypot(abx, aby);
  const magCB = Math.hypot(cbx, cby);
  if (magAB < 1e-4 || magCB < 1e-4) return 180;
  const cosAngle = Math.max(-1, Math.min(1, dot / (magAB * magCB)));
  return (Math.acos(cosAngle) * 180) / Math.PI;
}

interface MotionSample {
  t: number; // seconds
  hipY: number;
  hipX: number;
  shoulderY: number;
  torsoAngleDeg: number;
  leftAnkleX: number;
  rightAnkleX: number;
  ankleSpread: number;
  posture: Posture;
  openCvMotion: number;
}

export interface FallTriggerEvent {
  fromPosture: Posture;
  toPosture: Posture;
  confidence: number;
  torsoAngleDeg: number;
  peakDropVelocity: number;
  motionEnergy: number;
  confirmationFrames: number;
  lyingDurationSeconds: number;
}

export interface AnalysisOutput {
  posture: Posture;
  rawPosture: Posture;
  confidence: number;
  torsoAngleDeg: number;
  kneeAngleDeg: number;
  aspectRatio: number;
  hipDropVelocity: number;
  strideMotionScore: number;
  fallPhase: FallPhase;
  confirmationProgress: number; // 0..1
  lyingElapsedSeconds: number;
  fallTriggered: FallTriggerEvent | null;
}

export class TemporalPostureAndFallAnalyzer {
  private samples: MotionSample[] = [];
  private postureWindow: Posture[] = [];
  private smoothedPosture: Posture = "UNKNOWN";

  private lastUprightTime = -1;
  private lastUprightPosture: Posture = "STANDING";

  private candidateStartTime: number | null = null;
  private candidateFrames = 0;
  private peakDropVelocityDuringEvent = 0;
  private peakAngleDuringEvent = 0;
  private peakMotionDuringEvent = 0;
  private candidateFromPosture: Posture = "STANDING";
  private lyingStartTime: number | null = null;

  private lastAlertTime = -999;
  private activeAlertTriggered = false;

  public reset(): void {
    this.samples = [];
    this.postureWindow = [];
    this.smoothedPosture = "UNKNOWN";
    this.lastUprightTime = -1;
    this.lastUprightPosture = "STANDING";
    this.candidateStartTime = null;
    this.candidateFrames = 0;
    this.peakDropVelocityDuringEvent = 0;
    this.peakAngleDuringEvent = 0;
    this.peakMotionDuringEvent = 0;
    this.lyingStartTime = null;
    this.activeAlertTriggered = false;
  }

  public acknowledgeCurrentAlert(): void {
    this.activeAlertTriggered = false;
    this.candidateStartTime = null;
    this.candidateFrames = 0;
  }

  public analyze(
    landmarks: NormalizedLandmarkPoint[],
    timestampMs: number,
    sensitivity: SensitivityLevel,
    openCvMotionEnergy = 0
  ): AnalysisOutput {
    const profile = SENSITIVITY_PROFILES[sensitivity];
    const t = timestampMs / 1000;

    const lShoulder = landmarks[LM.LEFT_SHOULDER];
    const rShoulder = landmarks[LM.RIGHT_SHOULDER];
    const lHip = landmarks[LM.LEFT_HIP];
    const rHip = landmarks[LM.RIGHT_HIP];
    const lKnee = landmarks[LM.LEFT_KNEE];
    const rKnee = landmarks[LM.RIGHT_KNEE];
    const lAnkle = landmarks[LM.LEFT_ANKLE];
    const rAnkle = landmarks[LM.RIGHT_ANKLE];

    const shoulderMid = {
      x: (lShoulder.x + rShoulder.x) / 2,
      y: (lShoulder.y + rShoulder.y) / 2,
      z: (lShoulder.z + rShoulder.z) / 2,
    };
    const hipMid = {
      x: (lHip.x + rHip.x) / 2,
      y: (lHip.y + rHip.y) / 2,
      z: (lHip.z + rHip.z) / 2,
    };

    // Torso angle relative to vertical axis (0° upright, 90° horizontal)
    const dx = Math.abs(shoulderMid.x - hipMid.x);
    const dy = Math.abs(shoulderMid.y - hipMid.y);
    const torsoAngleDeg = (Math.atan2(dx, Math.max(0.001, dy)) * 180) / Math.PI;

    // Bounding box of core body landmarks
    const corePoints = [lShoulder, rShoulder, lHip, rHip, lKnee, rKnee, lAnkle, rAnkle].filter(
      (p) => (p.visibility ?? 0.5) > 0.25
    );
    let minX = 1;
    let maxX = 0;
    let minY = 1;
    let maxY = 0;
    for (const p of corePoints) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const boxW = Math.max(0.01, maxX - minX);
    const boxH = Math.max(0.01, maxY - minY);
    const aspectRatio = boxW / boxH; // > 1.2 suggests wide/horizontal posture

    // Knee flexion angle (average of visible legs)
    const legsVisible = avgVisibility([lKnee, rKnee]) > 0.3;
    const leftKneeAngle = jointAngleDeg(lHip, lKnee, lAnkle);
    const rightKneeAngle = jointAngleDeg(rHip, rKnee, rAnkle);
    const kneeAngleDeg = legsVisible ? (leftKneeAngle + rightKneeAngle) / 2 : 165;

    // Hip-to-knee vertical compression (useful when camera is frontal)
    const torsoLen = Math.max(0.04, Math.hypot(shoulderMid.x - hipMid.x, shoulderMid.y - hipMid.y));
    const avgKneeY = (lKnee.y + rKnee.y) / 2;
    const hipToKneeRatio = Math.max(0, (avgKneeY - hipMid.y) / torsoLen);

    // Ankle spread normalized by torso length
    const ankleSpread = Math.abs(lAnkle.x - rAnkle.x) / torsoLen;

    // Maintain 5-second rolling history
    const recentHistory = this.samples.filter((s) => t - s.t <= 5.5);

    // Compute hip downward velocity over the last ~0.45s - 1.1s
    let hipDropVelocity = 0;
    let maxAngleJump = 0;
    for (const s of recentHistory) {
      const dt = t - s.t;
      if (dt >= 0.18 && dt <= 1.4) {
        const vel = (hipMid.y - s.hipY) / dt; // positive = downward in screen coords
        if (vel > hipDropVelocity) hipDropVelocity = vel;
        const jump = torsoAngleDeg - s.torsoAngleDeg;
        if (jump > maxAngleJump) maxAngleJump = jump;
      }
    }

    // Multi-frame stride & horizontal motion score (for WALKING classification)
    const walkWindow = recentHistory.filter((s) => t - s.t <= 1.25);
    let strideMotionScore = 0;
    if (walkWindow.length >= 4) {
      let spreadDiffSum = 0;
      let ankleShiftSum = 0;
      let hipShiftX = 0;
      for (let i = 1; i < walkWindow.length; i++) {
        spreadDiffSum += Math.abs(walkWindow[i].ankleSpread - walkWindow[i - 1].ankleSpread);
        ankleShiftSum +=
          Math.abs(walkWindow[i].leftAnkleX - walkWindow[i - 1].leftAnkleX) +
          Math.abs(walkWindow[i].rightAnkleX - walkWindow[i - 1].rightAnkleX);
        hipShiftX += Math.abs(walkWindow[i].hipX - walkWindow[i - 1].hipX);
      }
      const duration = Math.max(0.25, walkWindow[walkWindow.length - 1].t - walkWindow[0].t);
      const strideRate = spreadDiffSum / duration;
      const ankleVelocity = ankleShiftSum / duration;
      const bodyDrift = hipShiftX / duration;
      // Combine landmark stride oscillation with optional OpenCV motion energy
      strideMotionScore = Math.min(
        1,
        strideRate * 0.65 + ankleVelocity * 0.85 + bodyDrift * 0.6 + openCvMotionEnergy * 1.4
      );
    }

    // Base confidence from core landmark visibility
    const baseConfidence = Math.min(
      0.99,
      Math.max(0.35, avgVisibility([lShoulder, rShoulder, lHip, rHip, lKnee, rKnee]))
    );

    // 4-Posture Geometric + Temporal Classifier
    const isHorizontal =
      torsoAngleDeg >= profile.lyingAngleThresholdDeg ||
      (aspectRatio >= 1.32 && torsoAngleDeg >= 38) ||
      (hipMid.y > 0.78 && shoulderMid.y > 0.68 && torsoAngleDeg >= 40);

    let rawPosture: Posture = "STANDING";
    let postureConfidence = baseConfidence;

    if (isHorizontal) {
      rawPosture = "LYING DOWN";
      const tiltBoost = Math.min(0.15, Math.max(0, (torsoAngleDeg - 45) / 180));
      postureConfidence = Math.min(0.99, baseConfidence * 0.92 + tiltBoost);
    } else if (
      legsVisible &&
      (kneeAngleDeg < 132 || (hipToKneeRatio < 0.56 && torsoAngleDeg < profile.lyingAngleThresholdDeg))
    ) {
      rawPosture = "SITTING";
      const sitClarity = kneeAngleDeg < 115 ? 0.08 : 0.02;
      postureConfidence = Math.min(0.98, baseConfidence * 0.9 + sitClarity);
    } else if (strideMotionScore >= 0.32 && torsoAngleDeg < 34) {
      rawPosture = "WALKING";
      postureConfidence = Math.min(0.98, baseConfidence * 0.86 + Math.min(0.12, strideMotionScore * 0.2));
    } else {
      rawPosture = "STANDING";
      postureConfidence = Math.min(0.98, baseConfidence * 0.94);
    }

    // Push sample into rolling history
    this.samples.push({
      t,
      hipY: hipMid.y,
      hipX: hipMid.x,
      shoulderY: shoulderMid.y,
      torsoAngleDeg,
      leftAnkleX: lAnkle.x,
      rightAnkleX: rAnkle.x,
      ankleSpread,
      posture: rawPosture,
      openCvMotion: openCvMotionEnergy,
    });
    if (this.samples.length > 180) {
      this.samples = this.samples.filter((s) => t - s.t <= 5.5);
    }

    // Majority smoothing over last 7 frames to eliminate flicker
    this.postureWindow.push(rawPosture);
    if (this.postureWindow.length > 7) this.postureWindow.shift();
    const counts = new Map<Posture, number>();
    for (const p of this.postureWindow) {
      counts.set(p, (counts.get(p) ?? 0) + 1);
    }
    let bestPosture: Posture = rawPosture;
    let bestCount = 0;
    counts.forEach((c, p) => {
      if (c > bestCount) {
        bestCount = c;
        bestPosture = p;
      }
    });
    this.smoothedPosture = bestPosture;

    // Update upright reference when clearly upright
    if (rawPosture === "STANDING" || rawPosture === "WALKING" || rawPosture === "SITTING") {
      if (torsoAngleDeg < 36) {
        this.lastUprightTime = t;
        this.lastUprightPosture = this.smoothedPosture === "LYING DOWN" ? rawPosture : this.smoothedPosture;
      }
      this.lyingStartTime = null;
      this.candidateStartTime = null;
      this.candidateFrames = 0;
      this.peakDropVelocityDuringEvent = 0;
      this.peakAngleDuringEvent = 0;
      this.peakMotionDuringEvent = 0;
      if (this.activeAlertTriggered && t - this.lastAlertTime > 2) {
        this.activeAlertTriggered = false;
      }
    }

    // Track lying duration
    let lyingElapsedSeconds = 0;
    if (isHorizontal) {
      if (this.lyingStartTime === null) this.lyingStartTime = t;
      lyingElapsedSeconds = Math.max(0, t - this.lyingStartTime);
    }

    // Temporal Fall Detection State Machine
    let fallPhase: FallPhase = "monitoring";
    let confirmationProgress = 0;
    let fallTriggered: FallTriggerEvent | null = null;

    const inCooldown = t - this.lastAlertTime < profile.cooldownSeconds;
    if (inCooldown) {
      fallPhase = this.activeAlertTriggered ? "alert_triggered" : "cooldown";
    } else if (isHorizontal) {
      const recentlyUpright =
        this.lastUprightTime >= 0 && t - this.lastUprightTime <= profile.uprightLookbackSeconds;
      const suddenImpactDetected =
        hipDropVelocity >= profile.dropVelocityThreshold ||
        maxAngleJump >= profile.angleJumpThresholdDeg ||
        openCvMotionEnergy >= 0.22;

      if (this.candidateStartTime === null) {
        // Only enter candidate fall state if preceded by an upright posture AND rapid transition
        // Voluntary slow lying down without rapid drop or angle swing is NOT flagged as a fall.
        if (recentlyUpright && suddenImpactDetected) {
          this.candidateStartTime = t;
          this.candidateFrames = 1;
          this.candidateFromPosture = this.lastUprightPosture;
          this.peakDropVelocityDuringEvent = hipDropVelocity;
          this.peakAngleDuringEvent = torsoAngleDeg;
          this.peakMotionDuringEvent = openCvMotionEnergy;
        }
      } else {
        this.candidateFrames += 1;
        this.peakDropVelocityDuringEvent = Math.max(this.peakDropVelocityDuringEvent, hipDropVelocity);
        this.peakAngleDuringEvent = Math.max(this.peakAngleDuringEvent, torsoAngleDeg);
        this.peakMotionDuringEvent = Math.max(this.peakMotionDuringEvent, openCvMotionEnergy);

        const elapsed = t - this.candidateStartTime;
        const timeRatio = Math.min(1, elapsed / profile.persistenceSeconds);
        const frameRatio = Math.min(1, this.candidateFrames / profile.minConfirmationFrames);
        confirmationProgress = Math.min(timeRatio, frameRatio);
        fallPhase = "candidate";

        if (elapsed >= profile.persistenceSeconds && this.candidateFrames >= profile.minConfirmationFrames) {
          this.lastAlertTime = t;
          this.activeAlertTriggered = true;
          fallPhase = "alert_triggered";
          confirmationProgress = 1;

          fallTriggered = {
            fromPosture: this.candidateFromPosture,
            toPosture: "LYING DOWN",
            confidence: Math.min(0.99, postureConfidence),
            torsoAngleDeg: this.peakAngleDuringEvent,
            peakDropVelocity: this.peakDropVelocityDuringEvent,
            motionEnergy: this.peakMotionDuringEvent,
            confirmationFrames: this.candidateFrames,
            lyingDurationSeconds: Math.max(elapsed, lyingElapsedSeconds),
          };

          this.candidateStartTime = null;
          this.candidateFrames = 0;
        }
      }
    }

    return {
      posture: this.smoothedPosture,
      rawPosture,
      confidence: postureConfidence,
      torsoAngleDeg,
      kneeAngleDeg,
      aspectRatio,
      hipDropVelocity: Math.max(0, hipDropVelocity),
      strideMotionScore,
      fallPhase,
      confirmationProgress,
      lyingElapsedSeconds,
      fallTriggered,
    };
  }
}

export function drawPoseSkeleton(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedLandmarkPoint[],
  width: number,
  height: number,
  fallPhase: FallPhase,
  mirror: boolean
): void {
  const accentColor =
    fallPhase === "alert_triggered"
      ? "#ef4444"
      : fallPhase === "candidate"
      ? "#f59e0b"
      : "#22d3ee";
  const jointColor =
    fallPhase === "alert_triggered"
      ? "#fecaca"
      : fallPhase === "candidate"
      ? "#fde68a"
      : "#34d399";

  const px = (x: number) => (mirror ? (1 - x) * width : x * width);
  const py = (y: number) => y * height;

  ctx.save();
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.strokeStyle = accentColor;

  for (const [startIdx, endIdx] of POSE_CONNECTIONS) {
    const a = landmarks[startIdx];
    const b = landmarks[endIdx];
    if (!a || !b) continue;
    if ((a.visibility ?? 0.5) < 0.25 || (b.visibility ?? 0.5) < 0.25) continue;
    ctx.beginPath();
    ctx.moveTo(px(a.x), py(a.y));
    ctx.lineTo(px(b.x), py(b.y));
    ctx.stroke();
  }

  // Draw key landmark nodes
  const keyIndices = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  for (const idx of keyIndices) {
    const lm = landmarks[idx];
    if (!lm || (lm.visibility ?? 0.5) < 0.25) continue;
    const x = px(lm.x);
    const y = py(lm.y);
    ctx.beginPath();
    ctx.arc(x, y, idx === 0 ? 5.5 : 4.5, 0, Math.PI * 2);
    ctx.fillStyle = jointColor;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#081120";
    ctx.stroke();
  }

  // Draw torso center axis vector for visual clarity of angle analysis
  const ls = landmarks[LM.LEFT_SHOULDER];
  const rs = landmarks[LM.RIGHT_SHOULDER];
  const lh = landmarks[LM.LEFT_HIP];
  const rh = landmarks[LM.RIGHT_HIP];
  if (ls && rs && lh && rh) {
    const sx = px((ls.x + rs.x) / 2);
    const sy = py((ls.y + rs.y) / 2);
    const hx = px((lh.x + rh.x) / 2);
    const hy = py((lh.y + rh.y) / 2);
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,255,255,0.65)";
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(hx, hy);
    ctx.stroke();
  }

  ctx.restore();
}
