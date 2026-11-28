import { useEffect, useRef } from "react";

/**
 * A slowly breathing 2-D lattice: the points a + i·b1 + j·b2 of a skewed basis.
 * ML-DSA, the signature QoreChain's quantum-safe keys use, is lattice cryptography;
 * this is its visual signature here. Canvas, devicePixelRatio-aware, paused when hidden
 * and frozen for people who prefer reduced motion.
 */
export function Lattice({ color = "#ffffff", density = 38, className = "", intensity = 1 }: { color?: string; density?: number; className?: string; intensity?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let w = 0;
    let h = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      const r = c.getBoundingClientRect();
      w = r.width;
      h = r.height;
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(c);
    const t0 = performance.now();
    const draw = (now: number) => {
      const t = (now - t0) / 1000;
      ctx.clearRect(0, 0, w, h);
      const s = density;
      const skew = 0.32 + Math.sin(t * 0.15) * 0.08;
      const b1 = [s, 0];
      const b2 = [s * skew, s * 0.86];
      const cols = Math.ceil(w / s) + 6;
      const rows = Math.ceil(h / b2[1]) + 4;
      const cx = w * 0.62;
      const cy = h * 0.38;
      for (let j = -2; j < rows; j++) {
        for (let i = -4; i < cols; i++) {
          const x0 = i * b1[0] + j * b2[0] - (j * b2[0]) % s - s * 2;
          const y0 = j * b2[1];
          const dx = x0 - cx;
          const dy = y0 - cy;
          const d = Math.sqrt(dx * dx + dy * dy);
          const wave = Math.sin(d / 90 - t * 0.9) * 6 * intensity;
          const x = x0 + (dx / (d || 1)) * wave;
          const y = y0 + (dy / (d || 1)) * wave;
          const glow = 0.5 + 0.5 * Math.sin(d / 120 - t * 0.9);
          const r = 0.9 + glow * 1.5 * intensity;
          ctx.globalAlpha = 0.12 + glow * 0.38 * intensity;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (!still) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const vis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !still) raf = requestAnimationFrame(draw);
    };
    document.addEventListener("visibilitychange", vis);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener("visibilitychange", vis);
    };
  }, [color, density, intensity]);
  return <canvas ref={ref} className={`lattice ${className}`} aria-hidden="true" />;
}
