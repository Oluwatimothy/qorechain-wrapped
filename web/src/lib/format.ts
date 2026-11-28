const TOKENS: Record<string, string> = {
  uqor: "QOR",
  "erc20:0x97143B771D34ddb9130b807b135Ae675A5a963CA": "fUSD",
  "erc20:0x02292293c13880a26242690eb70a0e42B8E91c28": "fETH",
  "erc20:0x4604e7E45b2ecdbfbDc157103f5B2b62cb16451A": "fBTC",
  "erc20:0xa5b3c3Fb92E2E89555F9909b9004C65F3542eE23": "QWAKK",
  "erc20:0x36a4D630898e22dedD8eF5978FC8C527D1698456": "QCAT",
};
export const token = (d: string) => TOKENS[d] ?? (d.startsWith("erc20:") ? `${d.slice(6, 12)}…` : d.replace(/^u/, "").toUpperCase());

export const qor = (uqor: bigint) => {
  const v = Number(uqor) / 1e6;
  if (v >= 1e6) return new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 3 }).format(v);
  if (v >= 100) return Math.round(v).toLocaleString("en-US");
  return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
};

export const int = (n: number) => n.toLocaleString("en-US");

export const longDate = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
export const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const timeOfDay = (d: Date) => d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", timeZone: "UTC", hour12: false }) + " UTC";

export const shortAddr = (a: string) => (a.length > 18 ? `${a.slice(0, 9)}…${a.slice(-5)}` : a);

/** Human names for what a first transaction was. */
export function what(types: string[]): string {
  const t = types[0] ?? "";
  const map: Record<string, string> = {
    MsgSend: "a transfer",
    MsgRegisterPQCKeyV2: "registering your quantum-safe key",
    MsgRegisterPQCKey: "registering your quantum-safe key",
    MsgSwapExactIn: "a swap",
    MsgSwapExactOut: "a swap",
    MsgEthereumTx: "an EVM transaction",
    MsgOpenEVMWindow: "opening an EVM window",
    MsgDelegate: "staking",
    MsgVote: "a governance vote",
    MsgHeartbeat: "a light-node heartbeat",
    MsgRegisterKEMKey: "publishing your encryption key",
  };
  return map[t] ?? t.replace(/^Msg/, "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
}

/** Make a byte count feel like something. */
export function bytesFeel(bytes: number): string {
  const tweets = Math.round(bytes / 280);
  if (bytes < 1024) return `${bytes} bytes`;
  const kb = bytes / 1024;
  return `${kb < 100 ? kb.toFixed(1) : Math.round(kb)} KB, about ${tweets.toLocaleString("en-US")} tweets of pure post-quantum signature`;
}
