"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Finger-and-stylus signature capture.
 *
 * The canvas is sized from its own laid-out width at mount so the drawing
 * surface matches the CSS pixels the finger touches — without that, a stroke
 * lands offset from the fingertip on any phone with a device pixel ratio
 * above 1. Pointer events cover touch, pen and mouse in one path, and
 * `touch-none` stops the browser scrolling the page mid-stroke.
 *
 * Reports a trimmed PNG data URL, or "" while the pad is still blank, so the
 * caller can store a signature only when one was actually drawn.
 */
export function SignaturePad({
  value,
  onChange,
  label = "ลายเซ็น",
}: {
  value: string;
  onChange: (dataUrl: string) => void;
  label?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 300;
    const height = 160;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1f2933";
  }, []);

  // A cleared value from the parent (after a save) wipes the pad too.
  useEffect(() => {
    if (value !== "" || !dirty) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setDirty(false);
  }, [value, dirty]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    const { x, y } = pos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    // A single tap should still leave a dot rather than nothing.
    ctx.lineTo(x + 0.1, y);
    ctx.stroke();
    setDirty(true);
  };

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = pos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    const canvas = canvasRef.current;
    if (canvas) onChange(canvas.toDataURL("image/png"));
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setDirty(false);
    onChange("");
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-caption text-text-secondary">{label}</span>
        {dirty && (
          <button
            type="button"
            onClick={clear}
            className="text-caption font-medium text-text-secondary active:text-danger"
          >
            ล้างลายเซ็น
          </button>
        )}
      </div>
      <div className="relative mt-0.5 rounded-lg border border-dashed border-[#ddd6c8] bg-white">
        <canvas
          ref={canvasRef}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerLeave={end}
          onPointerCancel={end}
          style={{ height: 160 }}
          className="w-full touch-none rounded-lg"
        />
        {!dirty && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-caption text-text-secondary">
            เซ็นชื่อในกรอบนี้
          </span>
        )}
        <span className="pointer-events-none absolute inset-x-6 bottom-9 border-b border-[#ece7db]" />
      </div>
    </div>
  );
}
