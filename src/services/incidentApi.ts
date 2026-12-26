import { FallAlertRecord } from "../types/monitoring";

export interface IncidentSummaryResponse {
  summary: string;
  generatedAt: string;
  model: string;
  metadataOnly: boolean;
}

export async function checkServerHealth(): Promise<{ ok: boolean; geminiConfigured: boolean }> {
  try {
    const res = await fetch("/api/health");
    if (!res.ok) return { ok: false, geminiConfigured: false };
    return (await res.json()) as { ok: boolean; geminiConfigured: boolean };
  } catch {
    return { ok: false, geminiConfigured: false };
  }
}

export async function requestAiIncidentSummary(
  alert: FallAlertRecord
): Promise<IncidentSummaryResponse> {
  // Strictly send structured numeric/text metadata only — never images or video frames
  const metadataPayload = {
    id: alert.id,
    timestamp: alert.timestamp,
    fromPosture: alert.fromPosture,
    toPosture: alert.toPosture,
    lyingDurationSeconds: alert.lyingDurationSeconds,
    confidence: alert.confidence,
    torsoAngleDeg: alert.torsoAngleDeg,
    peakDropVelocity: alert.peakDropVelocity,
    motionEnergy: alert.motionEnergy,
    confirmationFrames: alert.confirmationFrames,
    sensitivityMode: alert.sensitivityMode,
  };

  const res = await fetch("/api/incidents/summarize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(metadataPayload),
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    summary?: string;
    generatedAt?: string;
    model?: string;
    metadataOnly?: boolean;
  };

  if (!res.ok || !data.summary) {
    throw new Error(data.error || "Unable to generate AI incident summary.");
  }

  return {
    summary: data.summary,
    generatedAt: data.generatedAt || new Date().toISOString(),
    model: data.model || "gemini-helium",
    metadataOnly: true,
  };
}
