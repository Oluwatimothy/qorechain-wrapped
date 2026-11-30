import { createPublicClient, defineChain, http, toHex, type Hex } from "viem";
import { mergeHistory, parseStamp, type RawTx, type TxRecord } from "./stats";

export type NetworkKey = "diana" | "vladi";

export interface Network {
  key: NetworkKey;
  label: string;
  chainId: string;
  rest: string;
}

export const NETWORKS: Record<NetworkKey, Network> = {
  diana: { key: "diana", label: "Testnet", chainId: "qorechain-diana", rest: (import.meta.env.VITE_REST_TESTNET as string | undefined) ?? "/lcd" },
  vladi: { key: "vladi", label: "Mainnet", chainId: "qorechain-vladi", rest: (import.meta.env.VITE_REST_MAINNET as string | undefined) ?? "/lcd-main" },
};

export const EXPLORER = "https://explore.qore.network";
export const txUrl = (h: string, net: NetworkKey = "diana") => `${EXPLORER}/tx/${h.toUpperCase()}${net === "vladi" ? "?network=mainnet" : ""}`;

/** WrappedSeal on qorechain-diana. Its qor1 address is also the wall that stamps are sent to. */
export const SEAL_ADDRESS = "0xBE347d6a933321F3768aF671a40995B0b642CCe0" as const;
export const WALL_ADDRESS = "qor1hc68665nxvslxa527ec6gzv4kzmy9n8qcelxtd";
export const STAMP_UQOR = 1_000n;

const EVM_RPC = (import.meta.env.VITE_QORE_EVM_RPC_URL as string | undefined) ?? "https://evm-testnet.qore.host";
const diana = defineChain({ id: 9800, name: "QoreChain diana", nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 }, rpcUrls: { default: { http: [EVM_RPC] } } });
export const evm = createPublicClient({ chain: diana, transport: http(EVM_RPC) });

async function getJson<T>(net: Network, path: string): Promise<T> {
  const res = await fetch(`${net.rest}${path}`);
  if (!res.ok) throw new Error(`${path.split("?")[0]}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

interface TxSearch {
  tx_responses?: RawTx[];
  total?: string;
  pagination?: { total?: string };
}

/** Up to `cap` transactions matching an event query, oldest first. */
async function search(net: Network, query: string, cap: number, onPage?: (n: number) => void): Promise<RawTx[]> {
  const out: RawTx[] = [];
  const limit = 100;
  for (let page = 1; out.length < cap; page++) {
    const q = encodeURIComponent(query);
    const r = await getJson<TxSearch>(net, `/cosmos/tx/v1beta1/txs?query=${q}&order_by=ORDER_BY_ASC&page=${page}&limit=${limit}`);
    const got = r.tx_responses ?? [];
    out.push(...got);
    onPage?.(out.length);
    const total = Number(r.total ?? r.pagination?.total ?? 0);
    if (got.length < limit || out.length >= total) break;
  }
  return out.slice(0, cap);
}

/** qor1 (bech32: all lower or all upper case, never mixed, as in QR codes) or 0x. */
export const isAddress = (a: string) => {
  const s = a.trim();
  const bech = s === s.toUpperCase() ? s.toLowerCase() : s;
  return /^qor1[02-9ac-hj-np-z]{38,58}$/.test(bech) || /^0x[0-9a-fA-F]{40}$/.test(s);
};

/** Accept qor1 or 0x; QoreChain's two encodings of the same 20 bytes. */
export async function normalize(a: string): Promise<string> {
  const s = a.trim();
  if (/^qor1/i.test(s)) return s.toLowerCase();
  const { evmToQor } = await import("@qorechain/sdk");
  return evmToQor(s);
}

export async function history(net: Network, address: string, onProgress?: (n: number) => void, cap = 1_500): Promise<TxRecord[]> {
  let a = 0;
  let b = 0;
  const tick = () => onProgress?.(a + b);
  const [signed, received] = await Promise.all([
    search(net, `message.sender='${address}'`, cap, (n) => ((a = n), tick())),
    search(net, `transfer.recipient='${address}'`, cap, (n) => ((b = n), tick())),
  ]);
  return mergeHistory(signed, received);
}

export async function latestHeight(net: Network): Promise<bigint> {
  const b = await getJson<{ block: { header: { height: string } } }>(net, "/cosmos/base/tendermint/v1beta1/blocks/latest");
  return BigInt(b.block.header.height);
}

// ---------------------------------------------------------------- seal (WrappedSeal.check, a free eth_call)

const SEAL_ABI = [
  {
    type: "function",
    name: "check",
    stateMutability: "view",
    inputs: [
      { name: "account", type: "address" },
      { name: "summary", type: "string" },
      { name: "signature", type: "bytes" },
    ],
    outputs: [
      { name: "status", type: "uint8" },
      { name: "keyHash", type: "bytes32" },
    ],
  },
] as const;

export const SEAL_STATUS = ["valid", "no trusted quantum-safe key on testnet", "signature does not match", "malformed", "verifier unavailable"] as const;

export async function checkSeal(account: string, summary: string, signature: Uint8Array): Promise<{ status: number; keyHash: Hex }> {
  const { qorToEvm } = await import("@qorechain/sdk");
  const [status, keyHash] = (await evm.readContract({
    address: SEAL_ADDRESS,
    abi: SEAL_ABI,
    functionName: "check",
    args: [qorToEvm(account) as Hex, summary, toHex(signature)],
  })) as readonly [number, Hex];
  return { status: Number(status), keyHash };
}

// ---------------------------------------------------------------- the wall

export interface Stamp {
  hash: string;
  time: Date;
  network: string;
  address: string;
  persona: string;
  fp: string;
  from: string;
}

/**
 * A wall transaction counts as a stamp only if: it succeeded; it is one transfer of exactly
 * 0.001 QOR to the wall; its memo is a stamp; the signer stamps their OWN card; it carries the
 * PQCHybridSignature extension; and the chain logged pqc_hybrid_verify = verified for the signer.
 * (contracts/scripts/verify.ts applies the same rules from Node.)
 */
export function stampFromTx(t: RawTx): Stamp | null {
  if (t.code !== 0 || t.tx.body.messages.length !== 1) return null;
  const s = parseStamp(t.tx.body.memo ?? "");
  const m = t.tx.body.messages[0] as { "@type"?: string; from_address?: string; to_address?: string; amount?: { denom: string; amount: string }[] };
  if (!s || m["@type"] !== "/cosmos.bank.v1beta1.MsgSend" || m.to_address !== WALL_ADDRESS || s.address !== m.from_address) return null;
  if (m.amount?.length !== 1 || m.amount[0].denom !== "uqor" || BigInt(m.amount[0].amount) !== STAMP_UQOR) return null;
  const ext = [...(t.tx.body.extension_options ?? []), ...(t.tx.body.non_critical_extension_options ?? [])];
  if (!ext.some((e) => /PQCHybridSignature/.test(e["@type"] ?? ""))) return null;
  const hv = (t.events ?? []).find((e) => e.type === "pqc_hybrid_verify");
  const attr = (k: string) => hv?.attributes.find((a) => a.key === k)?.value;
  if (attr("status") !== "verified" || attr("address") !== m.from_address) return null;
  return { ...s, hash: t.txhash, time: new Date(t.timestamp), from: m.from_address };
}

export async function wall(limit = 40): Promise<Stamp[]> {
  const net = NETWORKS.diana;
  const q = encodeURIComponent(`transfer.recipient='${WALL_ADDRESS}'`);
  const r = await getJson<TxSearch>(net, `/cosmos/tx/v1beta1/txs?query=${q}&order_by=ORDER_BY_DESC&limit=${limit}`);
  return (r.tx_responses ?? []).map(stampFromTx).filter((x): x is Stamp => x !== null);
}
