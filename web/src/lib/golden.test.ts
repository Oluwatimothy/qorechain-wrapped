import { describe, expect, it } from "vitest";
import WALL from "./__fixtures__/wall-diana.json";
import { stampFromTx, WALL_ADDRESS } from "./chain";
import { mergeHistory, toRecord, type RawTx } from "./stats";

/** Golden: every transfer to the stamp wall on qorechain-diana, as REST returned them on 1 Dec 2026. */
const txs = WALL as unknown as RawTx[];
const copy = (t: RawTx): RawTx => JSON.parse(JSON.stringify(t));

describe("golden: the real stamp wall on diana", () => {
  it("accepts all five real stamps, from two different accounts", () => {
    const stamps = txs.map(stampFromTx);
    expect(stamps.every(Boolean)).toBe(true);
    expect(new Set(stamps.map((s) => s!.address))).toEqual(new Set(["qor1n4vnwzvdkaw898ntcpf9fpxclkenp9n4tfnh55", "qor1drjmey88nldc5zztyqtpq3unncgsf9gdc40345"]));
    expect(stamps.find((s) => s!.hash.startsWith("E8610DCC3B"))).toMatchObject({ persona: "Founder", network: "diana", fp: "53b5fcd1bd35a772" });
  });

  it("each one went to the wall, and the chain logged a verified hybrid signature for its signer", () => {
    for (const t of txs) {
      const m = t.tx.body.messages[0] as { to_address: string; from_address: string };
      expect(m.to_address).toBe(WALL_ADDRESS);
      const hv = t.events!.find((e) => e.type === "pqc_hybrid_verify")!;
      expect(Object.fromEntries(hv.attributes.map((a) => [a.key, a.value]))).toMatchObject({ address: m.from_address, algorithm_id: "dilithium5", status: "verified" });
    }
  });

  it("the story counts them as quantum-safe (QoreX puts the signature in extension_options)", () => {
    const recs = mergeHistory(txs, []);
    expect(recs).toHaveLength(5);
    expect(recs.every((r) => r.hybrid)).toBe(true);
    expect(toRecord(txs[0], true).sends[0].uqor).toBe(1_000n);
  });

  it("any one change to a real stamp gets it rejected", () => {
    const t = txs.find((x) => x.txhash.startsWith("E8610DCC3B"))!;
    const tamper: ((c: RawTx) => void)[] = [
      (c) => (c.tx.body.memo = c.tx.body.memo!.replace("qor1drjmey88nldc5zztyqtpq3unncgsf9gdc40345", "qor1n4vnwzvdkaw898ntcpf9fpxclkenp9n4tfnh55")),
      (c) => (c.tx.body.extension_options = []),
      (c) => (c.events = c.events!.map((e) => (e.type === "pqc_hybrid_verify" ? { ...e, attributes: e.attributes.map((a) => (a.key === "status" ? { ...a, value: "failed" } : a)) } : e))),
      (c) => ((c.tx.body.messages[0] as { amount: { amount: string }[] }).amount[0].amount = "1001"),
      (c) => (c.code = 11),
    ];
    for (const f of tamper) {
      const c = copy(t);
      f(c);
      expect(stampFromTx(c)).toBeNull();
    }
    expect(stampFromTx(copy(t))).not.toBeNull();
  });
});
