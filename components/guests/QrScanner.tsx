"use client";

import jsQR from "jsqr";
import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./QrScanner.module.css";

export type ScanFeedback = {
  tone: "ok" | "warn" | "error";
  title: string;
  detail?: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  /** Called once per decoded QR. Resolve with what to show the guard. */
  onScan: (code: string) => Promise<ScanFeedback>;
};

const SCAN_INTERVAL_MS = 180;
const SAME_CODE_COOLDOWN_MS = 4000;
const FEEDBACK_MS = 2600;

export default function QrScanner({ open, onClose, onScan }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  const lastRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  const [checking, setChecking] = useState(false);
  const feedbackTimer = useRef<number | null>(null);
  // Keep the latest callback without restarting the camera on every parent render.
  const onScanRef = useRef(onScan);
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const stop = useCallback(() => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const handleCode = useCallback(
    async (code: string) => {
      const now = Date.now();
      if (busyRef.current) return;
      if (code === lastRef.current.code && now - lastRef.current.at < SAME_CODE_COOLDOWN_MS) return;
      lastRef.current = { code, at: now };
      busyRef.current = true;
      setChecking(true);
      try {
        const result = await onScanRef.current(code);
        setFeedback(result);
        if (typeof navigator.vibrate === "function") {
          navigator.vibrate(result.tone === "ok" ? 80 : [60, 60, 60]);
        }
      } catch {
        setFeedback({ tone: "error", title: "Алдаа гарлаа", detail: "Дахин уншуулна уу." });
      } finally {
        busyRef.current = false;
        setChecking(false);
        lastRef.current = { code, at: Date.now() };
        if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
        feedbackTimer.current = window.setTimeout(() => setFeedback(null), FEEDBACK_MS);
      }
    },
    [],
  );

  const tick = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || busyRef.current) return;
    const width = Math.min(video.videoWidth, 720);
    const height = Math.round((video.videoHeight / video.videoWidth) * width);
    if (!width || !height) return;
    if (!canvasRef.current) canvasRef.current = document.createElement("canvas");
    const canvas = canvasRef.current;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const image = ctx.getImageData(0, 0, width, height);
    const found = jsQR(image.data, width, height, { inversionAttempts: "dontInvert" });
    if (found?.data) handleCode(found.data.trim());
  }, [handleCode]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError(null);
    setFeedback(null);

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("Энэ browser камер дэмжихгүй байна. Chrome эсвэл Safari ашиглана уу (https холбоос шаардлагатай).");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        timerRef.current = window.setInterval(tick, SCAN_INTERVAL_MS);
      } catch (err) {
        const name = err instanceof DOMException ? err.name : "";
        setError(
          name === "NotAllowedError"
            ? "Камерын зөвшөөрөл олгоогүй байна. Browser-ын тохиргооноос камерыг зөвшөөрнө үү."
            : "Камер нээж чадсангүй.",
        );
      }
    })();

    return () => {
      cancelled = true;
      stop();
      if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
    };
  }, [open, stop, tick]);

  if (!open) return null;

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="QR уншигч">
      <div className={styles.top}>
        <span>QR уншуулах</span>
        <button type="button" className={styles.close} onClick={onClose}>
          Хаах
        </button>
      </div>

      <div className={styles.stage}>
        <video ref={videoRef} className={styles.video} playsInline muted autoPlay />
        <div className={styles.frame} aria-hidden>
          <span />
        </div>
        {error && <div className={styles.error}>{error}</div>}
      </div>

      <div className={styles.bottom}>
        {feedback ? (
          <div className={`${styles.feedback} ${styles[`feedback_${feedback.tone}`]}`}>
            <strong>{feedback.title}</strong>
            {feedback.detail && <span>{feedback.detail}</span>}
          </div>
        ) : (
          <p className={styles.hint}>{checking ? "Шалгаж байна…" : "Урилгын QR кодыг хүрээн дотор барина уу."}</p>
        )}
      </div>
    </div>
  );
}
