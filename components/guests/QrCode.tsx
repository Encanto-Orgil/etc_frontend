"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

type QrCodeProps = {
  value: string;
  size?: number;
  className?: string;
  alt?: string;
  dark?: string;
  light?: string;
};

export function qrDataUrl(value: string, size = 640, dark = "#0c0c0c", light = "#ffffff") {
  return QRCode.toDataURL(value, {
    width: size,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark, light },
  });
}

export async function downloadQrPng(value: string, filename: string) {
  const url = await qrDataUrl(value, 1024);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".png") ? filename : `${filename}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export default function QrCode({ value, size = 220, className, alt = "QR code", dark, light }: QrCodeProps) {
  const [src, setSrc] = useState("");

  useEffect(() => {
    let alive = true;
    qrDataUrl(value, size * 2, dark, light)
      .then((url) => {
        if (alive) setSrc(url);
      })
      .catch(() => setSrc(""));
    return () => {
      alive = false;
    };
  }, [value, size, dark, light]);

  return (
    <span
      className={className}
      style={{ display: "inline-block", width: size, height: size, lineHeight: 0 }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} width={size} height={size} style={{ width: size, height: size }} />
      ) : null}
    </span>
  );
}
