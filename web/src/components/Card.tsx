import { forwardRef } from "react";
import { PERSONAS, type Wrapped } from "../lib/stats";
import { int, longDate, shortAddr } from "../lib/format";
import type { NetworkKey } from "../lib/chain";
import { WaxSeal } from "./Gift";

/** The shareable card. 4:5, designed to read at thumbnail size. */
export const Card = forwardRef<HTMLDivElement, { w: Wrapped; net: NetworkKey; sealed?: boolean; id?: string }>(function Card({ w, net, sealed, id }, ref) {
  const P = PERSONAS[w.persona];
  const stats: [string, string][] = [
    ["Transactions", int(w.total)],
    ["Quantum-safe", int(w.hybrid)],
    ["Active days", int(w.activeDays)],
    [w.swaps ? "Swaps" : w.heartbeats ? "Heartbeats" : w.evmTxs ? "EVM txs" : "Longest streak", int(w.swaps || w.heartbeats || w.evmTxs || w.longestStreak)],
  ];
  return (
    <div className="card" ref={ref} id={id} style={{ ["--p" as string]: P.color }}>
      <svg className="card__paper" viewBox="0 0 400 96" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="400" height="96" fill="#f3ebdd" />
        {Array.from({ length: 9 }, (_, i) => (
          <g key={i} transform={`translate(${i * 48 - 8} ${i % 2 ? 10 : 46})`}>
            <circle cx="10" cy="10" r="9" fill="#3b1e8c" />
            <path d="M30 34 L30 18 A16 16 0 0 1 46 34 Z" fill="#ff5c39" />
            <rect x="2" y="34" width="8" height="8" fill="#c8ff2e" stroke="#1b1240" strokeWidth="2" />
          </g>
        ))}
        <rect x="176" width="48" height="96" fill="#c8ff2e" stroke="#1b1240" strokeWidth="3" />
      </svg>
      <div className="card__top">
        <span>QoreChain Wrapped</span>
        <span>2026 · {net === "vladi" ? "mainnet" : "testnet"}</span>
      </div>
      <div className="card__persona">
        <small>Persona</small>
        <b style={{ fontSize: w.persona.length > 8 ? 36 : 46 }}>The {w.persona}</b>
      </div>
      <div className="card__stats">
        {stats.map(([k, v]) => (
          <div key={k}>
            <b>{v}</b>
            <span>{k}</span>
          </div>
        ))}
      </div>
      <div className="card__foot">
        <span className="card__addr">{shortAddr(w.address)}</span>
        <span>{w.quantumSafeSince ? `Quantum-safe since ${longDate(w.quantumSafeSince.time)}` : "Not quantum-safe yet"}</span>
      </div>
      {sealed && (
        <div className="card__seal">
          <WaxSeal size={84} />
        </div>
      )}
    </div>
  );
});
