/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Lazy-loaded OpenCV.js frame-difference motion analysis utility.
 * Runs completely client-side to supplement MediaPipe pose tracking with
 * optical motion energy and optional motion-mask overlay rendering.
 */

export type OpenCvLoadStatus = "idle" | "loading" | "ready" | "error";

declare global {
  interface Window {
    cv?: any;
  }
}

const OPENCV_CDN_URL = "https://docs.opencv.org/4.9.0/opencv.js";

class OpenCvMotionProcessor {
  private status: OpenCvLoadStatus = "idle";
  private errorMessage: string | null = null;
  private loadPromise: Promise<boolean> | null = null;

  private workCanvas: HTMLCanvasElement | null = null;
  private workCtx: CanvasRenderingContext2D | null = null;
  private prevGray: any = null;

  private readonly width = 160;
  private readonly height = 120;

  public getStatus(): { status: OpenCvLoadStatus; error: string | null } {
    return { status: this.status, error: this.errorMessage };
  }

  public load(): Promise<boolean> {
    if (this.status === "ready") return Promise.resolve(true);
    if (this.loadPromise) return this.loadPromise;

    this.status = "loading";
    this.errorMessage = null;

    this.loadPromise = new Promise<boolean>((resolve) => {
      if (window.cv && typeof window.cv.Mat === "function") {
        this.status = "ready";
        resolve(true);
        return;
      }

      const existing = document.querySelector(`script[data-opencv="true"]`);
      const waitForRuntime = () => {
        const startedAt = Date.now();
        const check = () => {
          if (window.cv && typeof window.cv.Mat === "function") {
            this.status = "ready";
            resolve(true);
            return;
          }
          if (window.cv && window.cv.onRuntimeInitialized !== undefined) {
            window.cv.onRuntimeInitialized = () => {
              this.status = "ready";
              resolve(true);
            };
          }
          if (Date.now() - startedAt > 20000) {
            this.status = "error";
            this.errorMessage = "Timed out initializing OpenCV.js WASM runtime.";
            this.loadPromise = null;
            resolve(false);
            return;
          }
          window.setTimeout(check, 200);
        };
        check();
      };

      if (existing) {
        waitForRuntime();
        return;
      }

      const script = document.createElement("script");
      script.src = OPENCV_CDN_URL;
      script.async = true;
      script.defer = true;
      script.dataset.opencv = "true";
      script.crossOrigin = "anonymous";
      script.onload = () => waitForRuntime();
      script.onerror = () => {
        this.status = "error";
        this.errorMessage = "Failed to download OpenCV.js from CDN. Check network access.";
        this.loadPromise = null;
        resolve(false);
      };
      document.head.appendChild(script);
    });

    return this.loadPromise;
  }

  public reset(): void {
    if (this.prevGray && typeof this.prevGray.delete === "function") {
      try {
        this.prevGray.delete();
      } catch {
        // ignore
      }
    }
    this.prevGray = null;
  }

  /**
   * Computes frame-difference motion energy (0..1) using OpenCV.js
   * and optionally renders a translucent cyan motion mask into targetCanvas.
   */
  public analyzeFrame(
    video: HTMLVideoElement,
    overlayCanvas: HTMLCanvasElement | null,
    drawOverlay: boolean,
    mirror: boolean
  ): number {
    if (this.status !== "ready" || !window.cv || typeof window.cv.Mat !== "function") {
      return 0;
    }
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return 0;
    }

    if (!this.workCanvas) {
      this.workCanvas = document.createElement("canvas");
      this.workCanvas.width = this.width;
      this.workCanvas.height = this.height;
      this.workCtx = this.workCanvas.getContext("2d", { willReadFrequently: true });
    }
    if (!this.workCtx) return 0;

    this.workCtx.save();
    if (mirror) {
      this.workCtx.translate(this.width, 0);
      this.workCtx.scale(-1, 1);
    }
    this.workCtx.drawImage(video, 0, 0, this.width, this.height);
    this.workCtx.restore();

    const cv = window.cv;
    let src: any = null;
    let gray: any = null;
    let diff: any = null;
    let thresh: any = null;

    try {
      src = cv.imread(this.workCanvas);
      gray = new cv.Mat();
      cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
      cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);

      if (!this.prevGray) {
        this.prevGray = gray.clone();
        return 0;
      }

      diff = new cv.Mat();
      cv.absdiff(gray, this.prevGray, diff);

      thresh = new cv.Mat();
      cv.threshold(diff, thresh, 24, 255, cv.THRESH_BINARY);

      const activePixels = cv.countNonZero(thresh);
      const totalPixels = this.width * this.height;
      const motionRatio = Math.min(1, activePixels / totalPixels);

      if (drawOverlay && overlayCanvas) {
        const ctx = overlayCanvas.getContext("2d");
        if (ctx) {
          const imgData = new ImageData(this.width, this.height);
          const data = thresh.data as Uint8Array;
          for (let i = 0; i < data.length; i++) {
            if (data[i] > 0) {
              const offset = i * 4;
              imgData.data[offset] = 34; // cyan R
              imgData.data[offset + 1] = 211; // cyan G
              imgData.data[offset + 2] = 238; // cyan B
              imgData.data[offset + 3] = 85; // subtle alpha
            }
          }
          const tmp = document.createElement("canvas");
          tmp.width = this.width;
          tmp.height = this.height;
          const tctx = tmp.getContext("2d");
          if (tctx) {
            tctx.putImageData(imgData, 0, 0);
            ctx.drawImage(tmp, 0, 0, overlayCanvas.width, overlayCanvas.height);
          }
        }
      }

      this.prevGray.delete();
      this.prevGray = gray.clone();

      return motionRatio;
    } catch {
      return 0;
    } finally {
      if (src) src.delete();
      if (gray) gray.delete();
      if (diff) diff.delete();
      if (thresh) thresh.delete();
    }
  }
}

export const openCvProcessor = new OpenCvMotionProcessor();
