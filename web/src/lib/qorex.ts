import { NETWORKS, STAMP_UQOR, WALL_ADDRESS } from "./chain";

interface QorexNative {
  capabilities?: string[];
  enable(chainId: string): Promise<void>;
  getKey(chainId: string): Promise<{ bech32Address: string; name?: string }>;
  signAndBroadcast(req: { chainId: string; messages: { typeUrl: string; value: Uint8Array }[]; memo?: string; gasLimit?: number }): Promise<{
    txHash: string;
    code: number;
    shield?: string;
    rawLog?: string;
  }>;
  signArbitrary(chainId: string, signer: string, data: string): Promise<{ pq?: { algorithmId: number; signature: string } }>;
}

declare global {
  interface Window {
    qorex?: { native?: QorexNative };
  }
}

const q = () => {
  const n = window.qorex?.native;
  if (!n) throw new Error("QoreX is not installed in this browser.");
  return n;
};
export const hasQorex = () => typeof window !== "undefined" && !!window.qorex?.native;
const TESTNET = NETWORKS.diana.chainId;

const friendly = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  if (/does not match|active network|vladi/i.test(m)) {
    return new Error("QoreX is on mainnet. Sealing and stamping happen on testnet: click the version number at the bottom of QoreX 7 times, then “Switch to testnet (diana)”.");
  }
  if (/4001|rejected|declined/i.test(m)) return new Error("You declined in QoreX. Nothing was signed.");
  return e instanceof Error ? e : new Error(m);
};

export async function connect(): Promise<string> {
  try {
    await q().enable(TESTNET);
    return (await q().getKey(TESTNET)).bech32Address;
  } catch (e) {
    throw friendly(e);
  }
}

/** Seal: ML-DSA-87 over "qorechain-msg-v1|qorechain-diana|<line>" (4,627 bytes). Moves no funds. */
export async function seal(address: string, line: string): Promise<Uint8Array> {
  try {
    const r = await q().signArbitrary(TESTNET, address, line);
    const b64 = r.pq?.signature;
    if (!b64) throw new Error("QoreX returned no ML-DSA-87 signature. Please update QoreX.");
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch (e) {
    throw friendly(e);
  }
}

/** Stamp: a 0.001 QOR transfer to the wall, hybrid-signed by QoreX, carrying the card's fingerprint. */
export async function stamp(address: string, memo: string) {
  try {
    const { msg, qorechainRegistry } = await import("@qorechain/sdk");
    const m = msg.bank.send({ fromAddress: address, toAddress: WALL_ADDRESS, amount: [{ denom: "uqor", amount: String(STAMP_UQOR) }] });
    const r = await q().signAndBroadcast({ chainId: TESTNET, messages: [{ typeUrl: m.typeUrl, value: qorechainRegistry().encode(m) }], memo, gasLimit: 300_000 });
    if (r.code !== 0) throw new Error(r.rawLog || `refused (code ${r.code})`);
    return r;
  } catch (e) {
    throw friendly(e);
  }
}
