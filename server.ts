import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

interface IncidentMetadataPayload {
  id?: string;
  timestamp: string;
  fromPosture: string;
  toPosture: string;
  lyingDurationSeconds: number;
  confidence: number;
  torsoAngleDeg?: number;
  peakDropVelocity?: number;
  motionEnergy?: number;
  sensitivityMode?: string;
  confirmationFrames?: number;
}

const VALID_POSTURES = new Set(["STANDING", "SITTING", "WALKING", "LYING DOWN", "UNKNOWN"]);

function validateIncidentPayload(body: unknown): { ok: true; data: IncidentMetadataPayload } | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Request body must be a JSON object containing event metadata." };
  }
  const raw = body as Record<string, unknown>;

  if ("image" in raw || "video" in raw || "frame" in raw || "media" in raw || "snapshot" in raw) {
    return {
      ok: false,
      error: "Privacy policy: camera footage, video frames, and images are not accepted by the incident summary endpoint.",
    };
  }

  const timestamp = typeof raw.timestamp === "string" && raw.timestamp.length > 0 && raw.timestamp.length <= 64
    ? raw.timestamp
    : "";
  const fromPosture = typeof raw.fromPosture === "string" ? raw.fromPosture.toUpperCase() : "";
  const toPosture = typeof raw.toPosture === "string" ? raw.toPosture.toUpperCase() : "";
  const lyingDurationSeconds = Number(raw.lyingDurationSeconds);
  const confidence = Number(raw.confidence);

  if (!timestamp) {
    return { ok: false, error: "A valid ISO timestamp is required." };
  }
  if (!VALID_POSTURES.has(fromPosture) || !VALID_POSTURES.has(toPosture)) {
    return { ok: false, error: "Invalid posture transition values provided." };
  }
  if (!Number.isFinite(lyingDurationSeconds) || lyingDurationSeconds < 0 || lyingDurationSeconds > 86400) {
    return { ok: false, error: "lyingDurationSeconds must be a finite number between 0 and 86400." };
  }
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
    return { ok: false, error: "confidence must be a finite number between 0 and 1." };
  }

  const torsoAngleDeg = raw.torsoAngleDeg !== undefined ? Number(raw.torsoAngleDeg) : undefined;
  const peakDropVelocity = raw.peakDropVelocity !== undefined ? Number(raw.peakDropVelocity) : undefined;
  const motionEnergy = raw.motionEnergy !== undefined ? Number(raw.motionEnergy) : undefined;
  const confirmationFrames = raw.confirmationFrames !== undefined ? Number(raw.confirmationFrames) : undefined;
  const sensitivityMode = typeof raw.sensitivityMode === "string" ? raw.sensitivityMode.slice(0, 32) : undefined;

  return {
    ok: true,
    data: {
      id: typeof raw.id === "string" ? raw.id.slice(0, 64) : undefined,
      timestamp,
      fromPosture,
      toPosture,
      lyingDurationSeconds: Math.round(lyingDurationSeconds * 10) / 10,
      confidence: Math.round(confidence * 1000) / 1000,
      torsoAngleDeg: torsoAngleDeg !== undefined && Number.isFinite(torsoAngleDeg) ? Math.round(torsoAngleDeg * 10) / 10 : undefined,
      peakDropVelocity: peakDropVelocity !== undefined && Number.isFinite(peakDropVelocity) ? Math.round(peakDropVelocity * 1000) / 1000 : undefined,
      motionEnergy: motionEnergy !== undefined && Number.isFinite(motionEnergy) ? Math.round(motionEnergy * 1000) / 1000 : undefined,
      confirmationFrames: confirmationFrames !== undefined && Number.isFinite(confirmationFrames) ? Math.round(confirmationFrames) : undefined,
      sensitivityMode,
    },
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "32kb" }));

  app.get("/api/health", (_req, res) => {
    const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY");
    res.json({ ok: true, geminiConfigured: hasGeminiKey });
  });

  app.post("/api/incidents/summarize", async (req, res) => {
    const validation = validateIncidentPayload(req.body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: "Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to generate AI incident summaries.",
      });
      return;
    }

    const d = validation.data;
    const confidencePct = `${Math.round(d.confidence * 100)}%`;

    const metadataLines = [
      `Event timestamp: ${d.timestamp}`,
      `Detected posture transition: ${d.fromPosture} -> ${d.toPosture}`,
      `Observed horizontal posture persistence: ${d.lyingDurationSeconds.toFixed(1)} seconds`,
      `Pose detection confidence: ${confidencePct}`,
    ];
    if (d.torsoAngleDeg !== undefined) {
      metadataLines.push(`Peak torso angle from vertical: ${d.torsoAngleDeg.toFixed(1)} degrees`);
    }
    if (d.peakDropVelocity !== undefined) {
      metadataLines.push(`Peak hip/shoulder descent velocity: ${d.peakDropVelocity.toFixed(3)} normalized units/sec`);
    }
    if (d.motionEnergy !== undefined) {
      metadataLines.push(`OpenCV frame motion energy ratio: ${(d.motionEnergy * 100).toFixed(1)}%`);
    }
    if (d.confirmationFrames !== undefined) {
      metadataLines.push(`Multi-frame confirmation count: ${d.confirmationFrames} frames`);
    }
    if (d.sensitivityMode) {
      metadataLines.push(`Detector sensitivity profile: ${d.sensitivityMode}`);
    }

    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        system_instruction:
          "You write concise, calm, factual incident summaries for VigilantAI, an educational elderly-monitoring prototype. " +
          "Only use the structured numeric metadata provided. Never invent visual details you were not given (clothing, room furniture, injuries, facial expressions). " +
          "Never claim emergency services or contacts were notified. Never provide a medical diagnosis. " +
          "Keep the summary to 2-3 clear sentences explaining the posture transition, timing, and confidence, plus one brief practical check-in reminder.",
        input:
          "Summarize this possible fall detection event using only the metadata below:\n\n" +
          metadataLines.join("\n"),
        store: false,
      });

      const summary = interaction.output_text?.trim();
      if (!summary) {
        res.status(502).json({ error: "Gemini returned an empty summary. Please try again." });
        return;
      }

      res.json({
        summary,
        generatedAt: new Date().toISOString(),
        model: "gemini-helium",
        metadataOnly: true,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to contact Gemini API.";
      const lower = message.toLowerCase();
      if (lower.includes("api_key_invalid") || lower.includes("permission_denied") || lower.includes("403")) {
        res.status(403).json({
          error: "Gemini API key was rejected. Please verify your GEMINI_API_KEY in Settings > Secrets.",
        });
        return;
      }
      if (lower.includes("resource_exhausted") || lower.includes("429")) {
        res.status(429).json({
          error: "Gemini API quota exceeded. Please try again shortly or verify your billing settings.",
        });
        return;
      }
      res.status(502).json({ error: `Unable to generate AI summary: ${message}` });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`VigilantAI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start VigilantAI server:", err);
  process.exit(1);
});
