/**
 * QoreChain Wrapped: turn an account's transactions into its year.
 * Pure functions over plain records, so the story is unit-tested on fixtures
 * shaped exactly like the chain's REST answers (see stats.test.ts).
 */

export const ML_DSA_87_SIG_BYTES = 4627;

export interface RawEvent {
  type: string;
  attributes: { key: string; value: string }[];
}

/** One tx_response from /cosmos/tx/v1beta1/txs, reduced to what we read. */
export interface RawTx {
  txhash: string;
  height: string;
  timestamp: string;
  code: number;
  events?: RawEvent[];
  tx: {
    body: {
      messages: Record<string, unknown>[];
      memo?: string;
      extension_options?: { "@type": string }[];
      non_critical_extension_options?: { "@type": string }[];
    };
    auth_info?: { fee?: { amount?: { denom: string; amount: string }[] } };
  };
}

export interface TxRecord {
  hash: string;
  height: number;
  time: Date;
  ok: boolean;
  /** Short message names, e.g. ["MsgSend", "MsgSwapExactIn"]. */
  types: string[];
  /** This account signed it (it is in the account's message.sender results). */
  signed: boolean;
  /** Carries QoreChain's PQCHybridSignature extension: secp256k1 + ML-DSA-87. */
  hybrid: boolean;
  feeUqor: bigint;
  memo: string;
  sends: { from: string; to: string; uqor: bigint }[];
  swaps: { pool: string; denomIn: string; denomOut: string }[];
  evmCalls: number;
  evmDeploys: number;
}

const short = (t: string) => t.split(".").pop() ?? t;

export function toRecord(raw: RawTx, signed: boolean): TxRecord {
  const msgs = raw.tx.body.messages;
  const types = msgs.map((m) => short(String(m["@type"] ?? "")));
  const ext = [...(raw.tx.body.extension_options ?? []), ...(raw.tx.body.non_critical_extension_options ?? [])];
  const hybrid = ext.some((e) => /PQCHybridSignature/i.test(e["@type"] ?? ""));
  const fee = raw.tx.auth_info?.fee?.amount ?? [];
  let feeUqor = 0n;
  for (const f of fee) {
    if (f.denom === "uqor") feeUqor += BigInt(f.amount);
    else if (f.denom === "aqor") feeUqor += BigInt(f.amount) / 1_000_000_000_000n;
  }
  const sends: TxRecord["sends"] = [];
  const swaps: TxRecord["swaps"] = [];
  for (const m of msgs) {
    const t = short(String(m["@type"] ?? ""));
    if (t === "MsgSend") {
      const amt = (m.amount as { denom: string; amount: string }[] | undefined) ?? [];
      const uqor = amt.filter((a) => a.denom === "uqor").reduce((s, a) => s + BigInt(a.amount), 0n);
      sends.push({ from: String(m.from_address ?? ""), to: String(m.to_address ?? ""), uqor });
    }
    if (t === "MsgSwapExactIn" || t === "MsgSwapExactOut") {
      const tin = m.token_in as { denom: string } | undefined;
      swaps.push({
        pool: String(m.pool_id ?? ""),
        denomIn: String(tin?.denom ?? m.denom_in ?? ""),
        denomOut: String(m.denom_out ?? (m.token_out as { denom: string } | undefined)?.denom ?? ""),
      });
    }
  }
  // An EVM transaction's ethereum_tx event names a recipient for a call, none for a deployment.
  let evmCalls = 0;
  let evmDeploys = 0;
  for (const e of raw.events ?? []) {
    if (e.type !== "ethereum_tx") continue;
    const keys = new Set(e.attributes.map((a) => a.key));
    if (!keys.has("txGasUsed")) continue;
    if (keys.has("recipient")) evmCalls++;
    else evmDeploys++;
  }
  return {
    hash: raw.txhash,
    height: Number(raw.height),
    time: new Date(raw.timestamp),
    ok: raw.code === 0,
    types,
    signed,
    hybrid,
    feeUqor,
    memo: raw.tx.body.memo ?? "",
    sends,
    swaps,
    evmCalls,
    evmDeploys,
  };
}

/** Merge the "signed by" and "received by" result sets, de-duplicated, oldest first. */
export function mergeHistory(signed: RawTx[], received: RawTx[]): TxRecord[] {
  const out = new Map<string, TxRecord>();
  for (const r of received) out.set(r.txhash, toRecord(r, false));
  for (const r of signed) out.set(r.txhash, toRecord(r, true));
  return [...out.values()].sort((a, b) => a.time.getTime() - b.time.getTime() || a.height - b.height);
}

// ---------------------------------------------------------------- the year

export type Persona = "Founder" | "Trader" | "Builder" | "Guardian" | "Node Runner" | "Connector" | "Explorer" | "Newcomer";

export interface Wrapped {
  address: string;
  total: number;
  signed: number;
  received: number;
  failed: number;
  firstSeen: TxRecord | null;
  firstSigned: TxRecord | null;
  last: TxRecord | null;
  activeDays: number;
  spanDays: number;
  busiestDay: { date: string; count: number } | null;
  longestStreak: number;
  byMonth: { month: string; count: number }[];
  /** day -> count, ISO dates. */
  calendar: Record<string, number>;
  hybrid: number;
  classical: number;
  pqBytes: number;
  quantumSafeSince: TxRecord | null;
  encryptionKey: TxRecord | null;
  swaps: number;
  pools: string[];
  tokens: string[];
  evmTxs: number;
  evmDeploys: number;
  windows: number;
  heartbeats: number;
  staking: number;
  votes: number;
  qorSent: bigint;
  qorReceived: bigint;
  feesUqor: bigint;
  topPeople: { address: string; count: number }[];
  kinds: number;
  persona: Persona;
  readiness: { key: boolean; hybrid: boolean; noOpenRisk: boolean; score: number };
}

const day = (d: Date) => d.toISOString().slice(0, 10);
const month = (d: Date) => d.toISOString().slice(0, 7);

export function wrap(address: string, txs: TxRecord[]): Wrapped {
  const mine = txs.filter((t) => t.signed);
  const ok = mine.filter((t) => t.ok);
  const calendar: Record<string, number> = {};
  const monthCount: Record<string, number> = {};
  for (const t of txs) {
    calendar[day(t.time)] = (calendar[day(t.time)] ?? 0) + 1;
    monthCount[month(t.time)] = (monthCount[month(t.time)] ?? 0) + 1;
  }
  const days = Object.keys(calendar).sort();
  let busiest: Wrapped["busiestDay"] = null;
  for (const d of days) if (!busiest || calendar[d] > busiest.count) busiest = { date: d, count: calendar[d] };

  let longest = 0;
  let run = 0;
  let prev = "";
  for (const d of days) {
    run = prev && (Date.parse(d) - Date.parse(prev)) / 86_400_000 === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }

  const has = (t: TxRecord, re: RegExp) => t.types.some((x) => re.test(x));
  const hybrid = ok.filter((t) => t.hybrid).length;
  const quantumSafeSince = ok.find((t) => has(t, /^MsgRegisterPQCKey/)) ?? ok.find((t) => t.hybrid) ?? null;
  const encryptionKey = ok.find((t) => has(t, /^MsgRegisterKEMKey/)) ?? null;
  const swapList = ok.flatMap((t) => t.swaps);
  const pools = [...new Set(swapList.map((s) => s.pool))].filter(Boolean);
  const tokens = [...new Set(swapList.flatMap((s) => [s.denomIn, s.denomOut]))].filter(Boolean);
  const evmTxs = ok.filter((t) => has(t, /^MsgEthereumTx$/)).length;
  const evmDeploys = ok.reduce((s, t) => s + t.evmDeploys, 0);
  const windows = ok.filter((t) => has(t, /^MsgOpenEVMWindow$/)).length;
  const heartbeats = ok.filter((t) => has(t, /Heartbeat|LightNode/)).length;
  const staking = ok.filter((t) => has(t, /^Msg(Delegate|Undelegate|BeginRedelegate|WithdrawDelegatorReward)$/)).length;
  const votes = ok.filter((t) => has(t, /^MsgVote/)).length;

  let qorSent = 0n;
  let qorReceived = 0n;
  const people = new Map<string, number>();
  for (const t of txs) {
    if (!t.ok) continue;
    for (const s of t.sends) {
      if (s.from === address && s.to !== address) {
        qorSent += s.uqor;
        people.set(s.to, (people.get(s.to) ?? 0) + 1);
      } else if (s.to === address && s.from !== address) {
        qorReceived += s.uqor;
        people.set(s.from, (people.get(s.from) ?? 0) + 1);
      }
    }
  }
  const topPeople = [...people.entries()]
    .map(([a, c]) => ({ address: a, count: c }))
    .sort((a, b) => b.count - a.count || a.address.localeCompare(b.address))
    .slice(0, 3);

  const kinds = new Set(ok.flatMap((t) => t.types)).size;
  const persona = pickPersona({ total: txs.length, signed: ok.length, swaps: swapList.length, evmTxs, evmDeploys, heartbeats, staking, peopleCount: people.size, kinds, quantumSafeSince });

  const keyOk = !!quantumSafeSince && ok.some((t) => has(t, /^MsgRegisterPQCKey/) || t.hybrid);
  const lastWindowOpen = [...ok].reverse().find((t) => has(t, /^MsgOpenEVMWindow$/));
  const lastWindowClose = [...ok].reverse().find((t) => has(t, /^MsgCloseEVMWindow$/));
  const noOpenRisk = !lastWindowOpen || (!!lastWindowClose && lastWindowClose.time >= lastWindowOpen.time) || Date.now() - lastWindowOpen.time.getTime() > 3 * 3600_000;
  const score = (keyOk ? 50 : 0) + (hybrid > 0 ? 30 : 0) + (noOpenRisk ? 20 : 0);

  const first = txs[0] ?? null;
  const last = txs[txs.length - 1] ?? null;
  return {
    address,
    total: txs.length,
    signed: mine.length,
    received: txs.length - mine.length,
    failed: mine.length - ok.length,
    firstSeen: first,
    firstSigned: ok[0] ?? null,
    last,
    activeDays: days.length,
    spanDays: first && last ? Math.max(1, Math.round((last.time.getTime() - first.time.getTime()) / 86_400_000) + 1) : 0,
    busiestDay: busiest,
    longestStreak: longest,
    byMonth: Object.keys(monthCount).sort().map((m) => ({ month: m, count: monthCount[m] })),
    calendar,
    hybrid,
    classical: ok.length - hybrid,
    pqBytes: hybrid * ML_DSA_87_SIG_BYTES,
    quantumSafeSince,
    encryptionKey,
    swaps: swapList.length,
    pools,
    tokens,
    evmTxs,
    evmDeploys,
    windows,
    heartbeats,
    staking,
    votes,
    qorSent,
    qorReceived,
    feesUqor: ok.reduce((s, t) => s + t.feeUqor, 0n),
    topPeople,
    kinds,
    persona,
    readiness: { key: keyOk, hybrid: hybrid > 0, noOpenRisk, score },
  };
}

export function pickPersona(s: {
  total: number;
  signed: number;
  swaps: number;
  evmTxs: number;
  evmDeploys: number;
  heartbeats: number;
  staking: number;
  peopleCount: number;
  kinds: number;
  quantumSafeSince: TxRecord | null;
}): Persona {
  if (s.total === 0) return "Newcomer";
  if (s.heartbeats >= 5 && s.heartbeats >= s.signed / 2) return "Node Runner";
  if (s.evmDeploys >= 1 || s.evmTxs >= Math.max(3, s.signed / 3)) return "Builder";
  if (s.swaps >= 3 && s.swaps >= s.signed / 3) return "Trader";
  if (s.peopleCount >= 5) return "Connector";
  if (s.kinds >= 5) return "Explorer";
  if (s.quantumSafeSince && s.signed <= 3) return "Guardian";
  if (s.signed === 0) return "Newcomer";
  return "Founder";
}

export const PERSONAS: Record<Persona, { line: string; color: string }> = {
  Founder: { line: "You were here early, and you moved with intent.", color: "#ff5c39" },
  Trader: { line: "You read the pools and you made your moves.", color: "#c8ff2e" },
  Builder: { line: "You didn’t just use QoreChain. You shipped on it.", color: "#3ce0ff" },
  Guardian: { line: "Few moves, all of them quantum-safe.", color: "#b79cff" },
  "Node Runner": { line: "You kept the lights on. Every heartbeat, on time.", color: "#ffd23f" },
  Connector: { line: "Value moved through you. People found you.", color: "#ff7ad9" },
  Explorer: { line: "You tried a bit of everything the chain can do.", color: "#7cf5c5" },
  Newcomer: { line: "Your story on QoreChain starts now.", color: "#fff4e0" },
};

/** The one line an owner seals with ML-DSA-87. Same input, same line. */
export function sealLine(w: Wrapped, network: string, height: bigint): string {
  const since = w.firstSeen ? day(w.firstSeen.time) : "none";
  return `qorechain-wrapped/v1 ${network} ${w.address} txs ${w.total} quantum-safe ${w.hybrid} swaps ${w.swaps} persona ${w.persona.replace(" ", "-")} since ${since} height ${height}`;
}

/** Short fingerprint of a sealed line, carried by a stamp's memo. */
export async function fingerprint(line: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(line)));
  return [...d.slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const stampMemo = (network: string, address: string, fp: string, persona: string) =>
  `qorechain-wrapped/v1 stamp ${network} ${address} ${persona.replace(" ", "-")} ${fp}`;

export function parseStamp(memo: string): { network: string; address: string; persona: string; fp: string } | null {
  const m = /^qorechain-wrapped\/v1 stamp (\S+) (\S+) (\S+) ([0-9a-f]{16})$/.exec(memo.trim());
  return m ? { network: m[1], address: m[2], persona: m[3].replace("-", " "), fp: m[4] } : null;
}
