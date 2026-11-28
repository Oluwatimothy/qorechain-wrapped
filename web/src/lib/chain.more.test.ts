import { afterEach, describe, expect, it, vi } from "vitest";
import { encodeAbiParameters, keccak256, toHex } from "viem";
import { checkSeal, isAddress, latestHeight, NETWORKS, normalize, SEAL_ADDRESS, SEAL_STATUS } from "./chain";

afterEach(() => vi.unstubAllGlobals());

describe("addresses in either form", () => {
  it("turns an EVM address into the same account's qor1 address", async () => {
    expect(await normalize("0x0d25A6964CA2AD43eFaf347Bb63070fc29581e3E")).toBe("qor1p5j6d9jv52k58ma0x3amvvrsls54s8373mzswl");
  });

  it("accepts an all-upper-case qor1 address (as QR codes write it), but never mixed case", async () => {
    expect(isAddress(" QOR1P5J6D9JV52K58MA0X3AMVVRSLS54S8373MZSWL ")).toBe(true);
    expect(await normalize(" QOR1P5J6D9JV52K58MA0X3AMVVRSLS54S8373MZSWL ")).toBe("qor1p5j6d9jv52k58ma0x3amvvrsls54s8373mzswl");
    expect(isAddress("qor1P5J6D9JV52K58MA0X3AMVVRSLS54S8373MZSWL")).toBe(false);
  });
});

describe("chain reads per network", () => {
  it("reads the latest height through each network's own proxy", async () => {
    const f = vi.fn(async (url: string) => ({ ok: true, json: async () => ({ block: { header: { height: url.startsWith("/lcd-main") ? "123" : "10912345" } } }) }));
    vi.stubGlobal("fetch", f);
    expect(await latestHeight(NETWORKS.diana)).toBe(10_912_345n);
    expect(await latestHeight(NETWORKS.vladi)).toBe(123n);
  });
});

describe("checking a seal (WrappedSeal.check, a free eth_call)", () => {
  it("lists the outcomes in the contract's order", () => {
    expect(SEAL_STATUS).toEqual(["valid", "no trusted quantum-safe key on testnet", "signature does not match", "malformed", "verifier unavailable"]);
  });

  it("calls the contract with the account's EVM address, the line and the signature, and reads its answer", async () => {
    const keyHash = keccak256(toHex("ml-dsa-87 key"));
    const calls: { to: string; data: string }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const req = JSON.parse(String(init?.body));
        calls.push(req.params[0]);
        const result = encodeAbiParameters([{ type: "uint8" }, { type: "bytes32" }], [0, keyHash]);
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: req.id, result }), { headers: { "content-type": "application/json" } });
      }),
    );
    const r = await checkSeal("qor1p5j6d9jv52k58ma0x3amvvrsls54s8373mzswl", "qorechain-wrapped/v1 line", new Uint8Array(4627).fill(9));
    expect(r).toEqual({ status: 0, keyHash });
    expect(calls[0].to.toLowerCase()).toBe(SEAL_ADDRESS.toLowerCase());
    expect(calls[0].data.toLowerCase()).toContain("0d25a6964ca2ad43efaf347bb63070fc29581e3e");
    expect(calls[0].data).toContain(toHex("qorechain-wrapped/v1 line").slice(2));
  });
});
