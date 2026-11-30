import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { checkSeal, history, isAddress, latestHeight, NETWORKS, normalize, SEAL_STATUS, txUrl, wall, type NetworkKey, type Stamp } from "./lib/chain";
import { fingerprint, PERSONAS, sealLine, stampMemo, wrap, type Persona, type Wrapped } from "./lib/stats";
import { connect, hasQorex, seal, stamp } from "./lib/qorex";
import { shortAddr } from "./lib/format";
import { cardFontCSS } from "./lib/fonts";
import { Bow, Paper } from "./components/Gift";
import { Story } from "./components/Story";
import { Card } from "./components/Card";

const EXAMPLES: { label: string; sub: string; address: string; net: NetworkKey }[] = [
  { label: "A mainnet node runner", sub: "200+ heartbeats", address: "qor1wphhrxctvvlaxpuzzdczxlsn44eyq6uu9keudf", net: "vladi" },
  { label: "A testnet builder", sub: "ships contracts", address: "qor1p5j6d9jv52k58ma0x3amvvrsls54s8373mzswl", net: "diana" },
  { label: "A testnet trader", sub: "swaps every pool", address: "qor1n4vnwzvdkaw898ntcpf9fpxclkenp9n4tfnh55", net: "diana" },
];

type SealState = { k: "idle" } | { k: "busy"; what: string } | { k: "sealed"; status: number; line: string } | { k: "stamped"; hash: string; line: string } | { k: "err"; msg: string };

export function App(): JSX.Element {
  const [input, setInput] = useState("");
  const [net, setNet] = useState<NetworkKey>("diana");
  const [wallet, setWallet] = useState<string | null>(null);
  const [loading, setLoading] = useState<{ address: string; n: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [w, setW] = useState<Wrapped | null>(null);
  const [wNet, setWNet] = useState<NetworkKey>("diana");
  const [sealState, setSealState] = useState<SealState>({ k: "idle" });
  const [stamps, setStamps] = useState<Stamp[] | null>(null);
  const exportRef = useRef<HTMLDivElement>(null);

  const loadWall = useCallback(() => {
    wall().then(setStamps).catch(() => setStamps([]));
  }, []);
  useEffect(loadWall, [loadWall]);

  const open = useCallback(async (raw: string, n: NetworkKey) => {
    setErr(null);
    if (!isAddress(raw)) {
      setErr("That doesn’t look like a QoreChain address. Paste a qor1… or 0x… address.");
      return;
    }
    try {
      const address = await normalize(raw);
      setLoading({ address, n: 0 });
      const txs = await history(NETWORKS[n], address, (k) => setLoading({ address, n: k }));
      setSealState({ k: "idle" });
      setWNet(n);
      setW(wrap(address, txs));
      const u = new URL(location.href);
      u.searchParams.set("a", address);
      u.searchParams.set("n", n);
      history_replace(u);
    } catch (e) {
      setErr(`Could not read the chain: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLoading(null);
    }
  }, []);

  // Deep links: ?a=<address>&n=<diana|vladi>
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const a = p.get("a");
    const n = (p.get("n") === "vladi" ? "vladi" : "diana") as NetworkKey;
    if (a) {
      setInput(a);
      setNet(n);
      void open(a, n);
    }
  }, [open]);

  async function doConnect(thenOpen = true) {
    setErr(null);
    try {
      const a = await connect();
      setWallet(a);
      if (thenOpen) {
        setInput(a);
        await open(a, net);
      }
      return a;
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      return null;
    }
  }

  const isMine = !!w && !!wallet && wallet === w.address;

  async function doSeal() {
    if (!w) return;
    const me = wallet ?? (await doConnect(false));
    if (!me) return;
    if (me !== w.address) {
      setSealState({ k: "err", msg: "This Wrapped belongs to another address. Open your own to seal it." });
      return;
    }
    try {
      setSealState({ k: "busy", what: "Approve in QoreX…" });
      const h = await latestHeight(NETWORKS[wNet]);
      const line = sealLine(w, wNet, h);
      const sig = await seal(me, line);
      setSealState({ k: "busy", what: "Checking it on chain…" });
      const r = await checkSeal(me, line, sig);
      setSealState({ k: "sealed", status: r.status, line });
    } catch (e) {
      setSealState({ k: "err", msg: e instanceof Error ? e.message : String(e) });
    }
  }

  async function doStamp() {
    if (!w || !wallet || sealState.k !== "sealed") return;
    const line = sealState.line;
    try {
      setSealState({ k: "busy", what: "Approve the stamp in QoreX…" });
      const fp = await fingerprint(line);
      const r = await stamp(wallet, stampMemo(wNet, w.address, fp, w.persona));
      setSealState({ k: "stamped", hash: r.txHash, line });
      setTimeout(loadWall, 6000);
    } catch (e) {
      setSealState({ k: "err", msg: e instanceof Error ? e.message : String(e) });
    }
  }

  async function saveImage() {
    if (!exportRef.current || !w) return;
    const fontEmbedCSS = await cardFontCSS().catch(() => undefined);
    await document.fonts.ready;
    const png = await toPng(exportRef.current, { pixelRatio: 2.7, cacheBust: true, fontEmbedCSS });
    const a = document.createElement("a");
    a.href = png;
    a.download = `qorechain-wrapped-${w.address.slice(0, 10)}.png`;
    a.click();
  }

  function shareX() {
    if (!w) return;
    const link = `${location.origin}/?a=${w.address}&n=${wNet}`;
    const text = `My 2026 on @QoreChain: ${w.total.toLocaleString("en-US")} transactions, ${w.hybrid.toLocaleString("en-US")} quantum-safe signatures. Persona: The ${w.persona}.\n\nGet your QoreChain Wrapped 👇\n${link}\n\n#BuildBeforeQDay`;
    window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  const actions = useMemo(() => {
    if (!w) return null;
    const sealed = sealState.k === "sealed" || sealState.k === "stamped";
    return (
      <>
        <div className="row">
          <button className="pill pill--solid" onClick={saveImage}>Save image</button>
          <button className="pill" onClick={shareX}>Share on X</button>
        </div>
        <div className="sealbox">
          {sealState.k === "idle" && (
            <>
              <button className="pill pill--accent" onClick={doSeal}>{isMine ? "Seal it with your quantum-safe key" : wallet ? "Seal (open your own Wrapped first)" : "Connect QoreX to seal yours"}</button>
              <p className="tiny">QoreX signs your card with ML-DSA-87. The WrappedSeal contract checks it against your key on chain. Moves no funds.</p>
            </>
          )}
          {sealState.k === "busy" && <p className="tiny tiny--live">{sealState.what}</p>}
          {sealState.k === "sealed" && (
            <>
              <p className={`tiny ${sealState.status === 0 ? "tiny--ok" : "tiny--bad"}`}>
                {sealState.status === 0 ? "Sealed. WrappedSeal checked your ML-DSA-87 signature with pqcVerify: valid." : `Not sealed: ${SEAL_STATUS[sealState.status] ?? "unknown"}.`}
              </p>
              {sealState.status === 0 && (
                <button className="pill pill--accent" onClick={doStamp}>Stamp it on the wall · 0.001 QOR</button>
              )}
            </>
          )}
          {sealState.k === "stamped" && (
            <p className="tiny tiny--ok">
              Stamped on the wall, hybrid-signed:{" "}
              <a href={txUrl(sealState.hash)} target="_blank" rel="noreferrer">{sealState.hash.slice(0, 10)}…</a>
            </p>
          )}
          {sealState.k === "err" && (
            <>
              <p className="tiny tiny--bad">{sealState.msg}</p>
              <button className="pill" onClick={() => setSealState({ k: "idle" })}>Try again</button>
            </>
          )}
          {sealed && <p className="tiny">Your card now shows the seal.</p>}
        </div>
      </>
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, wNet, wallet, sealState, isMine]);

  return (
    <>
      <header className="nav">
        <a className="logo" href="/" aria-label="QoreChain Wrapped, home">
          <span className="logo__mark" aria-hidden="true">
            <svg viewBox="0 0 32 32"><path d="M6 6h20v20H6z" /><path d="M6 16h20M16 6v20" /></svg>
          </span>
          <span>QoreChain <b>Wrapped</b></span>
        </a>
        <div className="nav__r">
          <a href="#wall">Wall of stamps</a>
          {wallet ? <span className="addr">{shortAddr(wallet)}</span> : (
            <button className="pill pill--sm" onClick={() => doConnect(true)} disabled={!hasQorex()} title={hasQorex() ? "" : "QoreX is not installed"}>
              Connect QoreX
            </button>
          )}
        </div>
      </header>

      <main>
        <section className="hero">
          <Paper />
          <div className="hero__in">
            <div className="label">
              <p className="label__kick">QoreChain Wrapped · <b>2026</b></p>
              <h1 className="title">
                Your year on QoreChain came <span className="title__hl">wrapped.</span>
              </h1>
              <p className="sub">
                Every transaction, every quantum-safe signature, the day you went quantum-safe. Open it as a story, then seal your
                card with your ML-DSA-87 key.
              </p>
              <div className="examples">
                <span className="examples__l">Peek inside one</span>
                {EXAMPLES.map((x) => (
                  <button key={x.address} className="ex" onClick={() => { setInput(x.address); setNet(x.net); void open(x.address, x.net); }}>
                    <b>{x.label}</b>
                    <span>{x.sub} · {NETWORKS[x.net].label.toLowerCase()}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="giftcol">
              <span className="rib rib--v" aria-hidden="true" />
              <span className="rib rib--h" aria-hidden="true" />
              <Bow />
              <span className="string" aria-hidden="true" />
            <form
              className="tag"
              onSubmit={(e) => {
                e.preventDefault();
                void open(input, net);
              }}
            >
              <span className="tag__hole" aria-hidden="true" />
              <p className="tag__row"><span>From</span><b>QoreChain</b></p>
              <label className="tag__row tag__to">
                <span>To</span>
                <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="qor1… or 0x… address" aria-label="QoreChain address" spellCheck={false} autoComplete="off" />
              </label>
              <div className="tag__row">
                <span>On</span>
                <div className="seg" role="radiogroup" aria-label="Network">
                  {(["diana", "vladi"] as NetworkKey[]).map((k) => (
                    <button type="button" key={k} role="radio" aria-checked={net === k} className={net === k ? "on" : ""} onClick={() => setNet(k)}>
                      {NETWORKS[k].label}
                    </button>
                  ))}
                </div>
              </div>
              <button className="unwrap" type="submit" disabled={!!loading}>
                {loading ? "Unwrapping…" : "Unwrap it"} <span aria-hidden="true">→</span>
              </button>
              <button type="button" className="linky" onClick={() => doConnect(true)} disabled={!hasQorex() || !!loading}>
                or connect QoreX to open yours
              </button>
              {err && <p className="err" role="alert">{err}</p>}
              {loading && (
                <p className="loading" aria-live="polite">
                  <span className="loading__dot" /> {loading.n.toLocaleString("en-US")} transactions read
                </p>
              )}
            </form>
            </div>
          </div>
        </section>

        <section className="how" aria-label="What’s inside">
          {[
            ["01", "Your story", "First move, busiest day, streaks, swaps, contracts, heartbeats: read straight from QoreChain."],
            ["02", "Quantum-safe, counted", "How many of your signatures carried ML-DSA-87, and the day you went quantum-safe."],
            ["03", "Seal and stamp", "Sign your card with your quantum-safe key, checked on chain, and stamp it on the public wall."],
          ].map(([n, t, d]) => (
            <article key={n}>
              <span>{n}</span>
              <h3>{t}</h3>
              <p>{d}</p>
            </article>
          ))}
        </section>

        <section className="wall" id="wall" aria-labelledby="wall-h">
          <div className="wall__head">
            <p className="eyebrow">Posted on chain</p>
            <h2 id="wall-h">The wall of stamps</h2>
            <p className="sub">Every stamp here is a transaction from the card’s own account, signed with its ordinary key and its ML-DSA-87 key together, and verified by the chain. Nobody can stamp a card for someone else, and a stamp the chain did not verify is not shown.</p>
          </div>
          {!stamps ? (
            <p className="sub">Reading the wall…</p>
          ) : stamps.length === 0 ? (
            <p className="sub">The wall is empty. Unwrap yours and be the first stamp.</p>
          ) : (
            <ul className="stamps">
              {stamps.map((s) => {
                const c = PERSONAS[s.persona as Persona]?.color ?? "#b79cff";
                return (
                  <li key={s.hash}>
                    <button className="stamp" style={{ ["--p" as string]: c }} onClick={() => { setInput(s.address); setNet(s.network === "vladi" ? "vladi" : "diana"); void open(s.address, s.network === "vladi" ? "vladi" : "diana"); }}>
                      <span className="stamp__val">0.001 QOR</span>
                      <span className="stamp__p">The {s.persona}</span>
                      <span className="stamp__a">{shortAddr(s.address)}</span>
                      <span className="stamp__m">{s.network === "vladi" ? "mainnet" : "testnet"} · {s.time.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                      <a className="stamp__tx" href={txUrl(s.hash)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>tx {s.hash.slice(0, 6)}</a>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>

      <footer className="foot">
        <span>QoreChain Wrapped · built for <a href="https://build.qorechain.io">Build Before Q-Day</a></span>
        <span>Reads QoreChain’s public chain data · seals verified by <a href="https://explore.qore.network/address/0xBE347d6a933321F3768aF671a40995B0b642CCe0">WrappedSeal</a> · <a href="https://github.com/Oluwatimothy/qorechain-wrapped">source (MIT)</a></span>
      </footer>

      {w && <Story w={w} net={wNet} onClose={() => setW(null)} actions={actions} sealed={(sealState.k === "sealed" && sealState.status === 0) || sealState.k === "stamped"} />}
      {w && (
        <div className="export" aria-hidden="true">
          <Card ref={exportRef} w={w} net={wNet} sealed={sealState.k === "sealed" ? sealState.status === 0 : sealState.k === "stamped"} />
        </div>
      )}
    </>
  );
}

function history_replace(u: URL) {
  window.history.replaceState(null, "", u.toString());
}
