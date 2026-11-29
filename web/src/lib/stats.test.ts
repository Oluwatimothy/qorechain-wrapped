import { describe, expect, it } from "vitest";
import { fingerprint, mergeHistory, parseStamp, pickPersona, sealLine, stampMemo, toRecord, wrap, type RawTx } from "./stats";

const ME = "qor1n4vnwzvdkaw898ntcpf9fpxclkenp9n4tfnh55";
const FRIEND = "qor1p5j6d9jv52k58ma0x3amvvrsls54s8373mzswl";
const HYBRID = [{ "@type": "/qorechain.pqc.v1.PQCHybridSignature" }];

let n = 0;
/** A tx_response shaped like the chain's REST answer. */
function tx(t: string, messages: Record<string, unknown>[], opts: { hybrid?: boolean; code?: number; events?: RawTx["events"]; fee?: { denom: string; amount: string }[]; memo?: string } = {}): RawTx {
  n++;
  return {
    txhash: `HASH${n}`,
    height: String(10_000 + n),
    timestamp: t,
    code: opts.code ?? 0,
    events: opts.events ?? [],
    tx: {
      body: { messages, memo: opts.memo ?? "", non_critical_extension_options: opts.hybrid ? HYBRID : [] },
      auth_info: { fee: { amount: opts.fee ?? [{ denom: "uqor", amount: "100000" }] } },
    },
  };
}
const send = (from: string, to: string, uqor: number) => ({ "@type": "/cosmos.bank.v1beta1.MsgSend", from_address: from, to_address: to, amount: [{ denom: "uqor", amount: String(uqor) }] });
const swap = (pool: string) => ({ "@type": "/qorechain.amm.v1.MsgSwapExactIn", pool_id: pool, token_in: { denom: "uqor", amount: "100" }, denom_out: "erc20:0x97143B771D34ddb9130b807b135Ae675A5a963CA" });
const register = { "@type": "/qorechain.pqc.v1.MsgRegisterPQCKeyV2" };
const evmTx = { "@type": "/cosmos.evm.vm.v1.MsgEthereumTx" };
const window_ = { "@type": "/qorechain.pqc.v1.MsgOpenEVMWindow" };
const ethEvent = (recipient: boolean): RawTx["events"] => [
  { type: "ethereum_tx", attributes: [{ key: "ethereumTxHash", value: "0xabc" }] },
  { type: "ethereum_tx", attributes: [{ key: "amount", value: "0" }, { key: "txGasUsed", value: "21000" }, ...(recipient ? [{ key: "recipient", value: "0xdef" }] : [])] },
];

describe("reading one transaction", () => {
  it("knows a hybrid signature from QoreChain's PQCHybridSignature extension", () => {
    expect(toRecord(tx("2026-11-27T19:42:44Z", [send(ME, FRIEND, 5)], { hybrid: true }), true).hybrid).toBe(true);
    expect(toRecord(tx("2026-11-27T19:42:44Z", [register]), true).hybrid).toBe(false);
  });

  it("finds the hybrid signature where QoreX actually puts it: extension_options (as in stamp E8610DCC3B…)", () => {
    const t = tx("2026-11-28T21:40:00Z", [send(FRIEND, ME, 1000)]);
    t.tx.body.extension_options = HYBRID;
    expect(toRecord(t, true).hybrid).toBe(true);
    t.tx.body.extension_options = [{ "@type": "/cosmos.evm.vm.v1.ExtensionOptionsEthereumTx" }];
    expect(toRecord(t, true).hybrid).toBe(false);
  });

  it("tells an EVM deployment (no recipient) from an EVM call", () => {
    expect(toRecord(tx("2026-11-27T21:10:00Z", [evmTx], { events: ethEvent(false) }), true).evmDeploys).toBe(1);
    const call = toRecord(tx("2026-11-27T21:12:00Z", [evmTx], { events: ethEvent(true) }), true);
    expect(call.evmCalls).toBe(1);
    expect(call.evmDeploys).toBe(0);
  });

  it("adds native and EVM fees in uqor (aqor has 18 decimals)", () => {
    const r = toRecord(tx("2026-11-27T21:10:00Z", [evmTx], { fee: [{ denom: "aqor", amount: "328558000001642790" }] }), true);
    expect(r.feeUqor).toBe(328_558n);
  });

  it("reads swaps and transfers from the message bodies", () => {
    const r = toRecord(tx("2026-11-27T22:21:00Z", [swap("2"), swap("3"), send(ME, FRIEND, 7_000_000)], { hybrid: true }), true);
    expect(r.swaps.map((s) => s.pool)).toEqual(["2", "3"]);
    expect(r.sends[0].uqor).toBe(7_000_000n);
  });
});

describe("the year", () => {
  const signed = [
    tx("2026-11-27T19:42:44Z", [register]),
    tx("2026-11-27T19:50:00Z", [send(ME, FRIEND, 30_000_000)], { hybrid: true }),
    tx("2026-11-27T22:21:00Z", [swap("2"), swap("3"), swap("1")], { hybrid: true }),
    tx("2026-11-28T09:00:00Z", [swap("2"), swap("3"), swap("1")], { hybrid: true }),
    tx("2026-11-29T09:00:00Z", [swap("2")], { hybrid: true, code: 5 }), // failed: not counted as a swap
    tx("2026-12-01T10:00:00Z", [send(ME, FRIEND, 1_000_000)], { hybrid: true }),
  ];
  const received = [
    tx("2026-11-27T19:38:51Z", [send("qor1faucetxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", ME, 100_000_000)], { hybrid: true, memo: "chain-bridge: send" }),
    signed[1], // a self-involving tx appears in both result sets
  ];
  const w = wrap(ME, mergeHistory(signed, received));

  it("merges both result sets without double counting, oldest first", () => {
    expect(w.total).toBe(7);
    expect(w.signed).toBe(6);
    expect(w.received).toBe(1);
    expect(w.firstSeen?.memo).toBe("chain-bridge: send");
  });

  it("finds the first signed move and the day the account went quantum-safe", () => {
    expect(w.firstSigned?.types).toEqual(["MsgRegisterPQCKeyV2"]);
    expect(w.quantumSafeSince?.time.toISOString()).toBe("2026-11-27T19:42:44.000Z");
  });

  it("counts quantum-safe signatures and their bytes (ML-DSA-87: 4,627 bytes each)", () => {
    expect(w.hybrid).toBe(4); // the failed tx does not count
    expect(w.classical).toBe(1); // the registration itself is classical
    expect(w.pqBytes).toBe(4 * 4627);
    expect(w.failed).toBe(1);
  });

  it("counts days, the busiest day and the longest streak (gaps break it)", () => {
    expect(w.activeDays).toBe(4); // 27, 28, 29 Nov and 1 Dec
    expect(w.busiestDay).toEqual({ date: "2026-11-27", count: 4 });
    expect(w.longestStreak).toBe(3);
    expect(w.byMonth).toEqual([{ month: "2026-11", count: 6 }, { month: "2026-12", count: 1 }]);
  });

  it("counts successful swaps, pools and tokens only", () => {
    expect(w.swaps).toBe(6);
    expect(w.pools.sort()).toEqual(["1", "2", "3"]);
    expect(w.tokens).toContain("uqor");
  });

  it("sums QOR in and out from transfers, and ranks people", () => {
    expect(w.qorReceived).toBe(100_000_000n);
    expect(w.qorSent).toBe(31_000_000n);
    expect(w.topPeople[0]).toEqual({ address: FRIEND, count: 2 });
  });

  it("is a Trader, and scores full Q-Day readiness", () => {
    expect(w.persona).toBe("Trader");
    expect(w.readiness).toEqual({ key: true, hybrid: true, noOpenRisk: true, score: 100 });
  });
});

describe("personas", () => {
  const base = { total: 10, signed: 10, swaps: 0, evmTxs: 0, evmDeploys: 0, heartbeats: 0, staking: 0, peopleCount: 0, kinds: 1, quantumSafeSince: null };
  it("picks the dominant behaviour", () => {
    expect(pickPersona({ ...base, total: 0, signed: 0 })).toBe("Newcomer");
    expect(pickPersona({ ...base, heartbeats: 8 })).toBe("Node Runner");
    expect(pickPersona({ ...base, evmDeploys: 1 })).toBe("Builder");
    expect(pickPersona({ ...base, swaps: 6 })).toBe("Trader");
    expect(pickPersona({ ...base, peopleCount: 6 })).toBe("Connector");
    expect(pickPersona({ ...base, kinds: 6 })).toBe("Explorer");
    expect(pickPersona({ ...base, signed: 2, quantumSafeSince: {} as never })).toBe("Guardian");
    expect(pickPersona(base)).toBe("Founder");
  });

  it("an account with an open EVM window loses readiness points until it closes or expires", () => {
    const w2 = wrap(ME, mergeHistory([tx(new Date(Date.now() - 60_000).toISOString(), [window_], { hybrid: true })], []));
    expect(w2.readiness.noOpenRisk).toBe(false);
    expect(w2.readiness.score).toBe(80);
  });

  it("an empty account is a Newcomer with nothing to show", () => {
    const e = wrap(ME, []);
    expect(e.total).toBe(0);
    expect(e.persona).toBe("Newcomer");
    expect(e.firstSeen).toBeNull();
  });
});

describe("seal and stamp", () => {
  const w = wrap(ME, mergeHistory([tx("2026-11-27T19:42:44Z", [register]), tx("2026-11-27T22:00:00Z", [swap("2"), swap("1"), swap("3")], { hybrid: true })], []));

  it("builds the exact line QoreX shows and WrappedSeal verifies", () => {
    expect(sealLine(w, "diana", 10901277n)).toBe(
      `qorechain-wrapped/v1 diana ${ME} txs 2 quantum-safe 1 swaps 3 persona Trader since 2026-11-27 height 10901277`,
    );
  });

  it("fingerprints a line deterministically (16 hex chars of SHA-256)", async () => {
    const a = await fingerprint("hello");
    expect(a).toBe("2cf24dba5fb0a30e");
    expect(await fingerprint("hello")).toBe(a);
  });

  it("writes and reads a stamp memo, and rejects anything else", () => {
    const memo = stampMemo("diana", ME, "4dac08b241f45d8b", "Node Runner");
    expect(memo).toBe(`qorechain-wrapped/v1 stamp diana ${ME} Node-Runner 4dac08b241f45d8b`);
    expect(parseStamp(memo)).toEqual({ network: "diana", address: ME, persona: "Node Runner", fp: "4dac08b241f45d8b" });
    expect(parseStamp("hello")).toBeNull();
    expect(parseStamp(`qorechain-wrapped/v1 stamp diana ${ME} Trader nothex`)).toBeNull();
  });
});
