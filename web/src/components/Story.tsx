import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PERSONAS, type Wrapped } from "../lib/stats";
import { bytesFeel, int, longDate, qor, shortAddr, shortDate, timeOfDay, token, what } from "../lib/format";
import type { NetworkKey } from "../lib/chain";
import { Calendar, Count, Ring } from "./Bits";
import { Lattice } from "./Lattice";
import { Card } from "./Card";

interface Slide {
  id: string;
  bg: string;
  ink: string;
  accent: string;
  body: ReactNode;
}

const DURATION = 6500;

export function Story({ w, net, onClose, actions, sealed = false }: { w: Wrapped; net: NetworkKey; onClose: () => void; actions: ReactNode; sealed?: boolean }) {
  const slides = useMemo(() => build(w, net, actions, sealed), [w, net, actions, sealed]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const last = i === slides.length - 1;
  const t0 = useRef(performance.now());
  const elapsed = useRef(0);

  const go = useCallback(
    (n: number) => {
      setI((x) => Math.max(0, Math.min(slides.length - 1, x + n)));
      elapsed.current = 0;
      t0.current = performance.now();
      setProgress(0);
    },
    [slides.length],
  );

  useEffect(() => {
    if (paused || last) return;
    let raf = 0;
    t0.current = performance.now() - elapsed.current;
    const tick = (now: number) => {
      elapsed.current = now - t0.current;
      const p = Math.min(1, elapsed.current / DURATION);
      setProgress(p);
      if (p >= 1) go(1);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [i, paused, last, go]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "Escape") onClose();
      else if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.classList.add("noscroll");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("noscroll");
    };
  }, [go, onClose]);

  const s = slides[i];
  return (
    <div className="story" style={{ background: s.bg, color: s.ink, ["--accent" as string]: s.accent, ["--ink" as string]: s.ink, ["--bg" as string]: s.bg }} role="dialog" aria-modal="true" aria-label="Your QoreChain Wrapped">
      <Lattice color={s.accent} className="story__lattice" intensity={last ? 0.6 : 1} />
      <div className="story__bars" aria-hidden="true">
        {slides.map((x, k) => (
          <span key={x.id}>
            <i style={{ transform: `scaleX(${k < i ? 1 : k === i ? (last ? 1 : progress) : 0})` }} />
          </span>
        ))}
      </div>
      <div className="story__top">
        <span className="story__brand">QoreChain Wrapped <b>2026</b></span>
        <span className="story__ctrl">
          {!last && (
            <button onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play" : "Pause"}>
              {paused ? (
                <svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z" /></svg>
              ) : (
                <svg viewBox="0 0 24 24"><path d="M7 5h3v14H7zM14 5h3v14h-3z" /></svg>
              )}
            </button>
          )}
          <button onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </span>
      </div>
      <div key={s.id} className={`story__slide story__slide--${s.id}`}>{s.body}</div>
      {!last && (
        <>
          <button className="story__tap story__tap--prev" aria-label="Previous" onClick={() => go(-1)} onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} />
          <button className="story__tap story__tap--next" aria-label="Next" onClick={() => go(1)} onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} />
        </>
      )}
      {last && i > 0 && (
        <button className="story__back" onClick={() => go(-1)} aria-label="Previous slide">
          <svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
      )}
    </div>
  );
}

function Kicker({ children }: { children: ReactNode }) {
  return <p className="kick">{children}</p>;
}

function build(w: Wrapped, net: NetworkKey, actions: ReactNode, sealed: boolean): Slide[] {
  const P = PERSONAS[w.persona];
  const netName = net === "vladi" ? "mainnet" : "testnet";
  const out: Slide[] = [];

  out.push({
    id: "intro",
    bg: "#0d0b1f",
    ink: "#fff4e0",
    accent: "#b79cff",
    body: (
      <div className="s s--intro">
        <Kicker>{shortAddr(w.address)} · QoreChain {netName}</Kicker>
        <h2 className="mega">
          2026,
          <br />
          <em>unwrapped.</em>
        </h2>
        <p className="lead">Every block you touched, every signature you made. Here’s your year on a quantum-safe chain.</p>
      </div>
    ),
  });

  if (w.total === 0) {
    out.push({
      id: "empty",
      bg: "#fff4e0",
      ink: "#14112b",
      accent: "#ff5c39",
      body: (
        <div className="s">
          <Kicker>Nothing here yet</Kicker>
          <h2 className="big">A blank page.</h2>
          <p className="lead">This address has no activity on {netName} yet. Make one transaction with QoreX and come back: your story starts with it.</p>
        </div>
      ),
    });
  } else {
    const f = w.firstSeen!;
    out.push({
      id: "begin",
      bg: "#ff5c39",
      ink: "#1a0d07",
      accent: "#fff4e0",
      body: (
        <div className="s">
          <Kicker>Where it began</Kicker>
          <h2 className="big">{longDate(f.time)}</h2>
          <p className="lead">
            Your first moment on QoreChain was {f.signed ? "" : "receiving "}
            <b>{what(f.types)}</b>, at {timeOfDay(f.time)}.
          </p>
          <p className="aside">{w.spanDays > 1 ? `${int(w.spanDays)} days of history since.` : "Day one. Everything since happened in a single day."}</p>
        </div>
      ),
    });

    out.push({
      id: "count",
      bg: "#c8ff2e",
      ink: "#10120a",
      accent: "#10120a",
      body: (
        <div className="s s--count">
          <Kicker>Transactions</Kicker>
          <h2 className="huge">
            <Count to={w.total} />
          </h2>
          <p className="lead">
            <b>{int(w.signed)}</b> signed by you, <b>{int(w.received)}</b> came your way.
          </p>
          {w.busiestDay && <p className="aside">Busiest day: {shortDate(w.busiestDay.date)}, with {int(w.busiestDay.count)} in a single day.</p>}
        </div>
      ),
    });

    if (w.activeDays > 1) {
      out.push({
        id: "calendar",
        bg: "#062925",
        ink: "#e6fff6",
        accent: "#7cf5c5",
        body: (
          <div className="s">
            <Kicker>Showing up</Kicker>
            <h2 className="big">
              <Count to={w.activeDays} /> active days
            </h2>
            <Calendar data={w.calendar} color="#7cf5c5" />
            <p className="lead">Your longest streak: <b>{w.longestStreak} days</b> in a row.</p>
          </div>
        ),
      });
    }

    if (w.signed > 0) {
      out.push({
        id: "quantum",
        bg: "#1c0a45",
        ink: "#f2ecff",
        accent: "#3ce0ff",
        body: (
          <div className="s s--quantum">
            <Kicker>Quantum-safe signatures</Kicker>
            <div className="ringwrap">
              <Ring a={w.hybrid} b={w.classical} color="#3ce0ff" track="rgba(242,236,255,.14)" />
              <span className="ringwrap__n">
                <Count to={w.hybrid} />
                <small>of {int(w.hybrid + w.classical)}</small>
              </span>
            </div>
            <p className="lead">
              {w.hybrid ? (
                <>Signed with two keys at once: classical <b>and</b> ML-DSA-87, the signature quantum computers can’t forge.</>
              ) : (
                <>None of your transactions carried a quantum-safe signature yet.</>
              )}
            </p>
            {w.pqBytes > 0 && <p className="aside">That’s {bytesFeel(w.pqBytes)}.</p>}
          </div>
        ),
      });
    }

    out.push(
      w.quantumSafeSince
        ? {
            id: "keyday",
            bg: "#fff4e0",
            ink: "#14112b",
            accent: "#7a5cff",
            body: (
              <div className="s">
                <Kicker>The day you went quantum-safe</Kicker>
                <h2 className="big">{longDate(w.quantumSafeSince.time)}</h2>
                <p className="lead">
                  {/^MsgRegisterPQCKey/.test(w.quantumSafeSince.types[0] ?? "") ? "You registered your ML-DSA-87 key on chain." : "Your first transaction with a quantum-safe signature."}{" "}
                  From then on, a stolen classical key alone couldn’t move your funds.
                </p>
                {w.encryptionKey && <p className="aside">You also published an ML-KEM encryption key on {longDate(w.encryptionKey.time)}.</p>}
              </div>
            ),
          }
        : {
            id: "keyday",
            bg: "#fff4e0",
            ink: "#14112b",
            accent: "#ff5c39",
            body: (
              <div className="s">
                <Kicker>Still to do</Kicker>
                <h2 className="big">No quantum-safe key yet.</h2>
                <p className="lead">Add your ML-DSA-87 key in QoreX before Q-Day. Until you do, whoever gets your classical key can register theirs first.</p>
              </div>
            ),
          },
    );

    if (w.swaps > 0) {
      out.push({
        id: "swaps",
        bg: "#3ce0ff",
        ink: "#03161b",
        accent: "#03161b",
        body: (
          <div className="s">
            <Kicker>Market moves</Kicker>
            <h2 className="big">
              <Count to={w.swaps} /> swap{w.swaps === 1 ? "" : "s"}
            </h2>
            <p className="lead">Across {w.pools.length} pool{w.pools.length === 1 ? "" : "s"} of QoreChain’s native exchange.</p>
            <div className="chips">{w.tokens.slice(0, 6).map((t) => <span key={t}>{token(t)}</span>)}</div>
          </div>
        ),
      });
    }

    if (w.evmTxs > 0 || w.evmDeploys > 0) {
      out.push({
        id: "builder",
        bg: "#0b0d10",
        ink: "#e9fbff",
        accent: "#3ce0ff",
        body: (
          <div className="s">
            <Kicker>On the EVM side</Kicker>
            <h2 className="big">
              {w.evmDeploys > 0 ? (
                <>
                  <Count to={w.evmDeploys} /> contract{w.evmDeploys === 1 ? "" : "s"} shipped
                </>
              ) : (
                <>
                  <Count to={w.evmTxs} /> EVM transaction{w.evmTxs === 1 ? "" : "s"}
                </>
              )}
            </h2>
            <p className="lead">
              {int(w.evmTxs)} EVM transaction{w.evmTxs === 1 ? "" : "s"}, {int(w.windows)} authorisation window{w.windows === 1 ? "" : "s"} opened with your quantum-safe key.
            </p>
          </div>
        ),
      });
    }

    if (w.heartbeats > 0) {
      out.push({
        id: "node",
        bg: "#ffd23f",
        ink: "#1d1700",
        accent: "#1d1700",
        body: (
          <div className="s">
            <Kicker>Keeping the lights on</Kicker>
            <h2 className="huge">
              <Count to={w.heartbeats} />
            </h2>
            <p className="lead">Light-node heartbeats and rewards claims. The network noticed.</p>
          </div>
        ),
      });
    }

    if (w.qorSent > 0n || w.qorReceived > 0n) {
      out.push({
        id: "money",
        bg: "#ffd23f",
        ink: "#1d1700",
        accent: "#1d1700",
        body: (
          <div className="s s--money">
            <Kicker>Value that moved</Kicker>
            <div className="money">
              <div>
                <span>In</span>
                <b>{qor(w.qorReceived)}</b>
                <small>QOR</small>
              </div>
              <div>
                <span>Out</span>
                <b>{qor(w.qorSent)}</b>
                <small>QOR</small>
              </div>
            </div>
            <p className="aside">Transfers only. You paid {qor(w.feesUqor)} QOR in network fees along the way.</p>
          </div>
        ),
      });
    }

    if (w.topPeople.length) {
      out.push({
        id: "people",
        bg: "#ff7ad9",
        ink: "#22041a",
        accent: "#22041a",
        body: (
          <div className="s">
            <Kicker>Your people</Kicker>
            <h2 className="big">Who you moved value with most</h2>
            <ol className="people">
              {w.topPeople.map((p, k) => (
                <li key={p.address}>
                  <span className="people__n">{k + 1}</span>
                  <span className="people__a">{shortAddr(p.address)}</span>
                  <span className="people__c">{p.count}×</span>
                </li>
              ))}
            </ol>
          </div>
        ),
      });
    }

    out.push({
      id: "persona",
      bg: "#0d0b1f",
      ink: "#fff4e0",
      accent: P.color,
      body: (
        <div className="s s--persona">
          <Kicker>Your QoreChain persona</Kicker>
          <h2 className="persona" style={{ color: P.color }}>
            The {w.persona}
          </h2>
          <p className="lead">{P.line}</p>
        </div>
      ),
    });

    out.push({
      id: "ready",
      bg: "#101418",
      ink: "#eef6ff",
      accent: "#c8ff2e",
      body: (
        <div className="s">
          <Kicker>Q-Day check</Kicker>
          <h2 className="big">
            <Count to={w.readiness.score} />
            <span className="of">/100</span>
          </h2>
          <ul className="checks">
            <li className={w.readiness.key ? "on" : ""}>Quantum-safe key on chain</li>
            <li className={w.readiness.hybrid ? "on" : ""}>Signs with ML-DSA-87</li>
            <li className={w.readiness.noOpenRisk ? "on" : ""}>No EVM window left open</li>
          </ul>
        </div>
      ),
    });
  }

  out.push({
    id: "card",
    bg: "#0d0b1f",
    ink: "#fff4e0",
    accent: P.color,
    body: (
      <div className="s s--card">
        <Card w={w} net={net} sealed={sealed} />
        <div className="cardactions">{actions}</div>
      </div>
    ),
  });
  return out;
}
