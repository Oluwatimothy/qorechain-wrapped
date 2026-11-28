import { afterEach, describe, expect, it, vi } from "vitest";
import { qorechainRegistry } from "@qorechain/sdk";
import { connect, hasQorex, seal, stamp } from "./qorex";
import { WALL_ADDRESS } from "./chain";

afterEach(() => vi.unstubAllGlobals());
const withQorex = (native: unknown) => vi.stubGlobal("window", { qorex: native ? { native } : undefined });
const ME = "qor1n4vnwzvdkaw898ntcpf9fpxclkenp9n4tfnh55";
const b64 = (n: number) => btoa(String.fromCharCode(...Array.from({ length: n }, (_, i) => (i * 7) % 256)));
const fail = (m: string) => async () => {
  throw new Error(m);
};

describe("QoreX: errors in plain words", () => {
  it("knows when QoreX is missing", async () => {
    withQorex(undefined);
    expect(hasQorex()).toBe(false);
    await expect(connect()).rejects.toThrow("QoreX is not installed in this browser.");
  });

  it("explains the testnet switch when QoreX is on mainnet", async () => {
    withQorex({ enable: fail("chain qorechain-diana does not match the active network qorechain-vladi") });
    await expect(connect()).rejects.toThrow(/Sealing and stamping happen on testnet/);
  });

  it("says nothing was signed when the user declines", async () => {
    withQorex({ signArbitrary: fail("User rejected the request (4001)") });
    await expect(seal(ME, "line")).rejects.toThrow("You declined in QoreX. Nothing was signed.");
  });

  it("connects on testnet even to wrap a mainnet card", async () => {
    const enable = vi.fn(async () => {});
    withQorex({ enable, getKey: async () => ({ bech32Address: ME }) });
    expect(await connect()).toBe(ME);
    expect(enable).toHaveBeenCalledWith("qorechain-diana");
  });
});

describe("QoreX: sealing", () => {
  it("signs the exact card line on testnet and decodes the ML-DSA-87 signature", async () => {
    const signArbitrary = vi.fn(async () => ({ pq: { algorithmId: 1, signature: b64(4627) } }));
    withQorex({ signArbitrary });
    const sig = await seal(ME, "qorechain-wrapped/v1 diana … height 10901277");
    expect(sig).toHaveLength(4627);
    expect(sig[5]).toBe(35);
    expect(signArbitrary).toHaveBeenCalledWith("qorechain-diana", ME, "qorechain-wrapped/v1 diana … height 10901277");
  });

  it("refuses an answer without the quantum-safe half", async () => {
    withQorex({ signArbitrary: async () => ({}) });
    await expect(seal(ME, "line")).rejects.toThrow(/no ML-DSA-87 signature/);
  });
});

describe("QoreX: stamping the wall", () => {
  it("sends exactly 0.001 QOR to the wall with the card's memo, in one transaction", async () => {
    const signAndBroadcast = vi.fn(async (_req: { chainId: string; messages: { typeUrl: string; value: Uint8Array }[]; memo?: string; gasLimit?: number }) => ({ txHash: "AB12", code: 0 }));
    withQorex({ signAndBroadcast });
    const memo = `qorechain-wrapped/v1 stamp diana ${ME} Trader 4dac08b241f45d8b`;
    expect((await stamp(ME, memo)).txHash).toBe("AB12");
    const req = signAndBroadcast.mock.calls[0][0];
    expect(req).toMatchObject({ chainId: "qorechain-diana", memo, gasLimit: 300_000 });
    expect(req.messages).toHaveLength(1);
    const sent = qorechainRegistry().decode(req.messages[0]) as { fromAddress: string; toAddress: string; amount: { denom: string; amount: string }[] };
    expect(sent.fromAddress).toBe(ME);
    expect(sent.toAddress).toBe(WALL_ADDRESS);
    expect(sent.amount).toEqual([{ denom: "uqor", amount: "1000" }]);
  });

  it("turns a refused stamp into an error, with the chain's log or its code", async () => {
    withQorex({ signAndBroadcast: async () => ({ txHash: "", code: 5, rawLog: "insufficient funds" }) });
    await expect(stamp(ME, "m")).rejects.toThrow("insufficient funds");
    withQorex({ signAndBroadcast: async () => ({ txHash: "", code: 13 }) });
    await expect(stamp(ME, "m")).rejects.toThrow("refused (code 13)");
  });
});
