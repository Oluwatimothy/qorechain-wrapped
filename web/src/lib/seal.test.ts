import { describe, expect, it } from "vitest";
import { generatePqcKeypair, pqcSign, pqcVerify } from "@qorechain/sdk";
import { mergeHistory, ML_DSA_87_SIG_BYTES, parseStamp, pickPersona, PERSONAS, sealLine, stampMemo, wrap, type Persona, type RawTx } from "./stats";
import { STAMP_UQOR } from "./chain";

const ME = "qor1n4vnwzvdkaw898ntcpf9fpxclkenp9n4tfnh55";
const ALL = Object.keys(PERSONAS) as Persona[];

let n = 0;
const tx = (t: string, types: string[], hybrid = true, code = 0): RawTx => ({
  txhash: `H${++n}`,
  height: String(n),
  timestamp: t,
  code,
  events: [],
  tx: {
    body: { messages: types.map((ty) => ({ "@type": `/x.${ty}` })), memo: "", non_critical_extension_options: hybrid ? [{ "@type": "/qorechain.pqc.v1.PQCHybridSignature" }] : [] },
    auth_info: { fee: { amount: [] } },
  },
});
const days = (k: number, types: string[]) => Array.from({ length: k }, (_, i) => tx(`2026-11-${String(10 + i).padStart(2, "0")}T08:00:00Z`, types));

describe("the seal, signed and checked with real ML-DSA-87", () => {
  const kp = generatePqcKeypair();
  const w = wrap(ME, mergeHistory([tx("2026-11-27T19:42:44Z", ["MsgRegisterPQCKeyV2"], false), ...days(3, ["MsgSwapExactIn"])], []));
  const line = sealLine(w, "diana", 10_912_345n);
  const bytes = (chain: string, l: string) => new TextEncoder().encode(`qorechain-msg-v1|${chain}|${l}`);
  const sig = pqcSign(kp.secretKey, bytes("qorechain-diana", line));

  it("produces a 4,627-byte signature that verifies over the exact bytes WrappedSeal rebuilds", () => {
    expect(sig).toHaveLength(ML_DSA_87_SIG_BYTES);
    expect(pqcVerify(kp.publicKey, bytes("qorechain-diana", line), sig)).toBe(true);
  });

  it("breaks if any number on the card is changed", () => {
    expect(pqcVerify(kp.publicKey, bytes("qorechain-diana", line.replace("txs 4", "txs 40")), sig)).toBe(false);
    expect(pqcVerify(kp.publicKey, bytes("qorechain-diana", line.replace("persona Trader", "persona Builder")), sig)).toBe(false);
  });

  it("does not carry over to another chain, or to another key", () => {
    expect(pqcVerify(kp.publicKey, bytes("qorechain-vladi", line), sig)).toBe(false);
    expect(pqcVerify(generatePqcKeypair().publicKey, bytes("qorechain-diana", line), sig)).toBe(false);
  });

  it("is the same line for the same history and height, and changes with the height", () => {
    expect(sealLine(w, "diana", 10_912_345n)).toBe(line);
    expect(sealLine(w, "diana", 10_912_346n)).not.toBe(line);
  });
});

describe("every persona survives the seal line and the stamp memo", () => {
  it.each(ALL)("%s", (p) => {
    const memo = stampMemo("diana", ME, "0123456789abcdef", p);
    expect(memo).not.toMatch(/\s{2}/);
    expect(parseStamp(memo)).toEqual({ network: "diana", address: ME, persona: p, fp: "0123456789abcdef" });
    const line = sealLine({ ...wrap(ME, []), persona: p }, "vladi", 1n);
    const parts = line.split(" ");
    expect(parts).toHaveLength(15); // fixed field count: the persona is always one token
    expect(parts[10]).toBe(p.replace(" ", "-"));
  });

  it("each has its own colour and a line of its own", () => {
    const colours = ALL.map((p) => PERSONAS[p].color);
    expect(new Set(colours).size).toBe(ALL.length);
    expect(colours.every((c) => /^#[0-9a-f]{6}$/i.test(c))).toBe(true);
    expect(ALL.every((p) => PERSONAS[p].line.endsWith("."))).toBe(true);
  });
});

describe("stamps on the wall", () => {
  it("cost 0.001 QOR", () => expect(STAMP_UQOR).toBe(1_000n));

  it("rejects memos that only look like stamps", () => {
    const fp = "0123456789abcdef";
    expect(parseStamp(`  qorechain-wrapped/v1 stamp vladi ${ME} Founder ${fp}  `)?.network).toBe("vladi");
    expect(parseStamp(`qorechain-wrapped/v1 stamp diana ${ME} Founder ${fp.toUpperCase()}`)).toBeNull();
    expect(parseStamp(`qorechain-wrapped/v2 stamp diana ${ME} Founder ${fp}`)).toBeNull();
    expect(parseStamp(`qorechain-wrapped/v1 stamp diana ${ME} Founder ${fp} extra`)).toBeNull();
    expect(parseStamp(`qorechain-wrapped/v1 stamp diana ${ME} ${fp}`)).toBeNull();
  });
});

describe("persona rules, in priority order", () => {
  const base = { total: 30, signed: 30, swaps: 0, evmTxs: 0, evmDeploys: 0, heartbeats: 0, staking: 0, peopleCount: 0, kinds: 1, quantumSafeSince: null };
  it("a node runner with swaps is still a Node Runner; a builder who trades is a Builder", () => {
    expect(pickPersona({ ...base, heartbeats: 15, swaps: 15 })).toBe("Node Runner");
    expect(pickPersona({ ...base, evmDeploys: 1, swaps: 20 })).toBe("Builder");
  });

  it("thresholds are exact", () => {
    expect(pickPersona({ ...base, heartbeats: 15 })).toBe("Node Runner"); // half of 30
    expect(pickPersona({ ...base, heartbeats: 14 })).toBe("Founder");
    expect(pickPersona({ ...base, swaps: 10 })).toBe("Trader"); // a third of 30
    expect(pickPersona({ ...base, swaps: 9 })).toBe("Founder");
    expect(pickPersona({ ...base, evmTxs: 10 })).toBe("Builder");
    expect(pickPersona({ ...base, peopleCount: 4 })).toBe("Founder");
    expect(pickPersona({ ...base, signed: 4, total: 4, quantumSafeSince: {} as never })).toBe("Founder"); // Guardian needs 3 or fewer
  });

  it("only received transactions, nothing signed, is a Newcomer", () => {
    expect(pickPersona({ ...base, signed: 0 })).toBe("Newcomer");
  });

  it("reads heartbeats and staking from real message names", () => {
    const w = wrap(ME, mergeHistory([...days(6, ["MsgHeartbeat"]), tx("2026-11-20T08:00:00Z", ["MsgDelegate"]), tx("2026-11-21T08:00:00Z", ["MsgWithdrawDelegatorReward"]), tx("2026-11-22T08:00:00Z", ["MsgDelegate"], true, 11)], []));
    expect(w.heartbeats).toBe(6);
    expect(w.staking).toBe(2); // the failed delegation does not count
    expect(w.persona).toBe("Node Runner");
  });
});
