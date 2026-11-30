import { afterEach, describe, expect, it, vi } from "vitest";
import { history, isAddress, NETWORKS, stampFromTx, txUrl, wall, WALL_ADDRESS } from "./chain";

afterEach(() => vi.unstubAllGlobals());
const ME = "qor1n4vnwzvdkaw898ntcpf9fpxclkenp9n4tfnh55";
const ok = (body: unknown) => ({ ok: true, json: async () => body });
const raw = (hash: string, t: string, msg: Record<string, unknown>, memo = "", code = 0) => ({
  txhash: hash, height: "1", timestamp: t, code, events: [],
  tx: { body: { messages: [msg], memo, non_critical_extension_options: [] }, auth_info: { fee: { amount: [] } } },
});

describe("addresses", () => {
  it("accepts qor1 and 0x forms, rejects everything else", () => {
    expect(isAddress(ME)).toBe(true);
    expect(isAddress(" 0x0d25A6964CA2AD43eFaf347Bb63070fc29581e3E ")).toBe(true);
    expect(isAddress("cosmos1n4vnwzvdkaw898ntcpf9fpxclkenp9n4tfnh55")).toBe(false);
    expect(isAddress("0x1234")).toBe(false);
    expect(isAddress("qor1ABC")).toBe(false);
  });

  it("links mainnet transactions to the mainnet explorer", () => {
    expect(txUrl("abc", "diana")).toBe("https://explore.qore.network/tx/ABC");
    expect(txUrl("abc", "vladi")).toBe("https://explore.qore.network/tx/ABC?network=mainnet");
  });
});

describe("history: reading an account across pages", () => {
  it("pages through both queries until the chain's total, then merges them", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = decodeURIComponent(url);
        calls.push(u);
        const page = Number(/page=(\d+)/.exec(u)![1]);
        if (u.includes("message.sender")) {
          const n = page === 1 ? 100 : 20;
          return ok({ total: "120", tx_responses: Array.from({ length: n }, (_, i) => raw(`S${page}-${i}`, `2026-11-${10 + page}T00:00:${String(i % 60).padStart(2, "0")}Z`, { "@type": "/cosmos.bank.v1beta1.MsgSend", from_address: ME, to_address: "qor1x", amount: [] })) });
        }
        return ok({ total: "1", tx_responses: [raw("R1", "2026-11-01T00:00:00Z", { "@type": "/cosmos.bank.v1beta1.MsgSend", from_address: "qor1faucet", to_address: ME, amount: [] })] });
      }),
    );
    const progress: number[] = [];
    const txs = await history(NETWORKS.diana, ME, (n) => progress.push(n));
    expect(txs).toHaveLength(121);
    expect(txs[0].hash).toBe("R1"); // oldest first
    expect(calls.filter((c) => c.includes("message.sender"))).toHaveLength(2);
    expect(calls.every((c) => c.startsWith("/lcd/"))).toBe(true);
    expect(progress.at(-1)).toBe(121);
  });

  it("reads mainnet through its own proxy", async () => {
    const f = vi.fn(async (_url: string) => ok({ total: "0", tx_responses: [] }));
    vi.stubGlobal("fetch", f);
    await history(NETWORKS.vladi, ME);
    expect(String(f.mock.calls[0][0])).toMatch(/^\/lcd-main\//);
  });
});

describe("the wall only shows real stamps", () => {
  const memo = (a: string) => `qorechain-wrapped/v1 stamp diana ${a} Trader 4dac08b241f45d8b`;
  const send = (from: string, amount = "1000", to = WALL_ADDRESS) => ({ "@type": "/cosmos.bank.v1beta1.MsgSend", from_address: from, to_address: to, amount: [{ denom: "uqor", amount }] });
  /** Shaped like stamp E8610DCC3B… on diana: the hybrid signature sits in extension_options. */
  const stampTx = (hash: string, from: string, opts: { memo?: string; amount?: string; code?: number; hybrid?: boolean; verified?: string; verifiedFor?: string; to?: string } = {}) => {
    const t = raw(hash, "2026-11-28T10:00:00Z", send(from, opts.amount, opts.to), opts.memo ?? memo(from), opts.code ?? 0);
    (t.tx.body as Record<string, unknown>).extension_options = opts.hybrid === false ? [] : [{ "@type": "/qorechain.pqc.v1.PQCHybridSignature" }];
    (t as Record<string, unknown>).events = [
      { type: "pqc_hybrid_verify", attributes: [{ key: "address", value: opts.verifiedFor ?? from }, { key: "algorithm_id", value: "dilithium5" }, { key: "status", value: opts.verified ?? "verified" }] },
    ];
    return t;
  };

  it("accepts a hybrid-signed, chain-verified 0.001 QOR stamp of the signer's own card", () => {
    expect(stampFromTx(stampTx("OK", ME) as never)).toMatchObject({ hash: "OK", address: ME, persona: "Trader", network: "diana", fp: "4dac08b241f45d8b" });
  });

  it.each([
    ["someone else's card", stampTx("X", "qor1attacker", { memo: memo(ME) })],
    ["a failed transaction", stampTx("X", ME, { code: 5 })],
    ["a plain note", stampTx("X", ME, { memo: "thanks!" })],
    ["no hybrid signature", stampTx("X", ME, { hybrid: false })],
    ["a hybrid signature the chain did not verify", stampTx("X", ME, { verified: "failed" })],
    ["a verification logged for another account", stampTx("X", ME, { verifiedFor: "qor1other" })],
    ["the wrong amount", stampTx("X", ME, { amount: "999" })],
    ["a transfer to somewhere else", stampTx("X", ME, { to: "qor1elsewhere" })],
  ])("rejects %s", (_why, t) => {
    expect(stampFromTx(t as never)).toBeNull();
  });

  it("wall() keeps only the valid ones, in the order the chain returns them", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ok({ tx_responses: [stampTx("A", ME), stampTx("B", ME, { hybrid: false }), stampTx("C", ME)] })));
    expect((await wall()).map((x) => x.hash)).toEqual(["A", "C"]);
  });
});
