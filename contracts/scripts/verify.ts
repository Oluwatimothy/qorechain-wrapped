/**
 * Re-verify QoreChain Wrapped on testnet. Read-only: no keys, no .env, nothing is sent.
 *
 *   npm run verify
 *
 * 1. WrappedSeal is deployed for qorechain-diana and its precompiles answer: live probes of
 *    check() return MALFORMED for a bad request, NO_TRUSTED_KEY for an account without an
 *    ML-DSA-87 key, and BAD_SIGNATURE (not VALID) for a registered account with a fake signature.
 * 2. Every transfer to the stamp wall: a stamp counts only if it succeeded, its memo parses, the
 *    signer stamps their OWN card, it pays exactly 0.001 QOR, it carries the PQCHybridSignature
 *    extension and the chain logged pqc_hybrid_verify = verified for that signer.
 * Exits non-zero if the contract checks fail or any transfer that claims to be a stamp is not a valid one.
 */
import { evmToQor, qorToEvm } from "@qorechain/sdk";
import { createPublicClient, defineChain, http, type Hex } from "viem";
import { parseStamp } from "../../web/src/lib/stats";

const EVM_RPC = process.env.QORE_EVM_RPC_URL?.trim() || "https://evm-testnet.qore.host";
const REST = process.env.QORE_REST_URL?.trim() || "https://api-testnet.qore.host";
const SEAL = "0xBE347d6a933321F3768aF671a40995B0b642CCe0" as const;
const WALL = evmToQor(SEAL);
const KNOWN_KEY_HOLDER = "qor1n4vnwzvdkaw898ntcpf9fpxclkenp9n4tfnh55"; // registered ML-DSA-87 key, proof of possession

const diana = defineChain({ id: 9800, name: "QoreChain diana", nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 }, rpcUrls: { default: { http: [EVM_RPC] } } });
const pub = createPublicClient({ chain: diana, transport: http(EVM_RPC, { retryCount: 4 }) });
const SEAL_ABI = [
  { type: "function", name: "chainId", stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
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
const STATUS = ["VALID", "NO_TRUSTED_KEY", "BAD_SIGNATURE", "MALFORMED", "VERIFIER_UNAVAILABLE"];

let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "  ok  " : "  FAIL"} ${what}`);
  if (!ok) failures++;
};

type Tx = {
  txhash: string;
  code: number;
  timestamp: string;
  events: { type: string; attributes: { key: string; value: string }[] }[];
  tx: { body: { memo?: string; messages: Record<string, unknown>[]; extension_options?: { "@type": string }[]; non_critical_extension_options?: { "@type": string }[] } };
};

async function main() {
  console.log(`WrappedSeal ${SEAL} (stamp wall ${WALL})\n`);
  const code = await pub.getCode({ address: SEAL });
  check(!!code && code.length > 2, "WrappedSeal has code on chain");
  check((await pub.readContract({ address: SEAL, abi: SEAL_ABI, functionName: "chainId" })) === "qorechain-diana", "it binds seals to qorechain-diana");

  const line = "qorechain-wrapped/v1 diana probe";
  const fake = `0x${"00".repeat(4627)}` as Hex;
  const probe = async (account: Hex, sig: Hex) => STATUS[(await pub.readContract({ address: SEAL, abi: SEAL_ABI, functionName: "check", args: [account, line, sig] }))[0]];
  check((await probe(qorToEvm(KNOWN_KEY_HOLDER) as Hex, "0x1234")) === "MALFORMED", "a 2-byte signature is MALFORMED");
  check((await probe("0x000000000000000000000000000000000000dEaD", fake)) === "NO_TRUSTED_KEY", "an account with no ML-DSA-87 key gets NO_TRUSTED_KEY");
  const s = await probe(qorToEvm(KNOWN_KEY_HOLDER) as Hex, fake);
  check(s === "BAD_SIGNATURE", `a registered account with a fake signature gets ${s} (pqcKeyStatus and pqcVerify both answered)`);

  const txs: Tx[] = [];
  const q = encodeURIComponent(`transfer.recipient='${WALL}'`);
  for (let page = 1; page < 50; page++) {
    const r = (await (await fetch(`${REST}/cosmos/tx/v1beta1/txs?query=${q}&page=${page}&limit=100&order_by=ORDER_BY_ASC`)).json()) as { tx_responses?: Tx[]; total?: string };
    txs.push(...(r.tx_responses ?? []));
    if (!r.tx_responses?.length || txs.length >= Number(r.total ?? 0)) break;
  }
  console.log(`\n${txs.length} transfer(s) to the wall\n`);

  let valid = 0;
  for (const t of txs) {
    const stamp = parseStamp(t.tx.body.memo ?? "");
    const send = t.tx.body.messages[0] as { "@type"?: string; from_address?: string; to_address?: string; amount?: { denom: string; amount: string }[] };
    if (!stamp) {
      console.log(`  --   ${t.txhash.slice(0, 10)}… not a stamp (memo "${(t.tx.body.memo ?? "").slice(0, 30)}"), ignored`);
      continue;
    }
    const ext = [...(t.tx.body.extension_options ?? []), ...(t.tx.body.non_critical_extension_options ?? [])];
    const hv = t.events.find((e) => e.type === "pqc_hybrid_verify");
    const attr = (k: string) => hv?.attributes.find((a) => a.key === k)?.value;
    const problems = [
      t.code !== 0 && `failed (code ${t.code})`,
      t.tx.body.messages.length !== 1 && "more than one message",
      send.from_address !== stamp.address && "signer stamps someone else's card",
      send.to_address !== WALL && "not sent to the wall",
      JSON.stringify(send.amount) !== JSON.stringify([{ denom: "uqor", amount: "1000" }]) && "amount is not 0.001 QOR",
      !ext.some((e) => /PQCHybridSignature/.test(e["@type"])) && "no PQCHybridSignature extension",
      !(attr("status") === "verified" && attr("address") === send.from_address) && "chain did not log a verified hybrid signature for the signer",
    ].filter(Boolean);
    check(problems.length === 0, `${t.txhash.slice(0, 10)}… ${t.timestamp.slice(0, 10)} ${stamp.persona} by ${stamp.address.slice(0, 12)}…${problems.length ? ": " + problems.join(", ") : ": hybrid-signed (secp256k1 + ML-DSA-87), verified"}`);
    if (!problems.length) valid++;
  }
  console.log(`\n${valid} valid stamp(s) from ${new Set(txs.map((t) => parseStamp(t.tx.body.memo ?? "")?.address).filter(Boolean)).size} account(s)`);

  console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed.");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
