import { useEffect, useState } from "react";

/** A number that counts up when it appears. */
export function Count({ to, ms = 1400, format = (n: number) => Math.round(n).toLocaleString("en-US") }: { to: number; ms?: number; format?: (n: number) => string }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setV(to);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      const e = 1 - Math.pow(1 - p, 4);
      setV(to * e);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <>{format(v)}</>;
}

/** GitHub-style activity calendar from the first active week to the last. */
export function Calendar({ data, color }: { data: Record<string, number>; color: string }) {
  const days = Object.keys(data).sort();
  if (!days.length) return null;
  const start = new Date(`${days[0]}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());
  const end = new Date(`${days[days.length - 1]}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + (6 - end.getUTCDay()));
  const weeks: string[][] = [];
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 7)) {
    const w: string[] = [];
    for (let i = 0; i < 7; i++) {
      const x = new Date(d);
      x.setUTCDate(d.getUTCDate() + i);
      w.push(x.toISOString().slice(0, 10));
    }
    weeks.push(w);
  }
  const max = Math.max(...Object.values(data));
  return (
    <div className="cal" role="img" aria-label={`Activity on ${days.length} days`}>
      {weeks.map((w, i) => (
        <div key={i} className="cal__w">
          {w.map((d) => {
            const n = data[d] ?? 0;
            const a = n ? 0.25 + 0.75 * (n / max) : 0;
            return <i key={d} title={n ? `${d}: ${n}` : d} style={n ? { background: color, opacity: a } : undefined} />;
          })}
        </div>
      ))}
    </div>
  );
}

/** Two-part ring: quantum-safe vs classical signatures. */
export function Ring({ a, b, color, track }: { a: number; b: number; color: string; track: string }) {
  const total = a + b || 1;
  const r = 70;
  const c = 2 * Math.PI * r;
  const [p, setP] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setP(a / total), 120);
    return () => clearTimeout(t);
  }, [a, total]);
  return (
    <svg viewBox="0 0 180 180" className="ring" aria-hidden="true">
      <circle cx="90" cy="90" r={r} fill="none" stroke={track} strokeWidth="18" />
      <circle
        cx="90"
        cy="90"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="18"
        strokeLinecap="round"
        strokeDasharray={`${c * p} ${c}`}
        transform="rotate(-90 90 90)"
        style={{ transition: "stroke-dasharray 1.4s cubic-bezier(.2,.8,.2,1)" }}
      />
    </svg>
  );
}
