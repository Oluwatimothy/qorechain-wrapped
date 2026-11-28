import { describe, expect, it } from "vitest";
import { bytesFeel, int, longDate, qor, shortAddr, shortDate, timeOfDay, token, what } from "./format";

describe("formatting for the story", () => {
  it("names the tokens of QoreChain's pools", () => {
    expect(token("uqor")).toBe("QOR");
    expect(token("erc20:0x97143B771D34ddb9130b807b135Ae675A5a963CA")).toBe("fUSD");
    expect(token("erc20:0x36a4D630898e22dedD8eF5978FC8C527D1698456")).toBe("QCAT");
    expect(token("erc20:0xABCDEF0000000000000000000000000000000001")).toBe("0xABCD…");
    expect(token("uatom")).toBe("ATOM");
  });

  it("shows QOR amounts readably at any size", () => {
    expect(qor(1_550_000n)).toBe("1.55");
    expect(qor(43_200_000n)).toBe("43.2");
    expect(qor(1_063_000_000n)).toBe("1,063");
    expect(qor(5_644_018_840_663n)).toBe("5.64M");
    expect(qor(0n)).toBe("0");
  });

  it("writes dates and times in UTC, so everyone sees the same day", () => {
    const d = new Date("2026-11-27T23:59:00Z");
    expect(longDate(d)).toBe("November 27, 2026");
    expect(shortDate("2026-11-27")).toBe("Nov 27");
    expect(timeOfDay(new Date("2026-11-27T19:38:51Z"))).toBe("19:38 UTC");
    expect(int(1234567)).toBe("1,234,567");
  });

  it("says what a first transaction was, in words", () => {
    expect(what(["MsgSend"])).toBe("a transfer");
    expect(what(["MsgRegisterPQCKeyV2"])).toBe("registering your quantum-safe key");
    expect(what(["MsgHeartbeat"])).toBe("a light-node heartbeat");
    expect(what(["MsgClaimLightNodeRewards"])).toBe("claim light node rewards");
    expect(what([])).toBe("");
  });

  it("makes signature bytes feel like something", () => {
    expect(bytesFeel(512)).toBe("512 bytes");
    expect(bytesFeel(55_524)).toBe("54.2 KB, about 198 tweets of pure post-quantum signature");
    expect(bytesFeel(930_027)).toMatch(/^908 KB, about 3,322 tweets/);
  });

  it("shortens addresses but leaves short strings alone", () => {
    expect(shortAddr("qor1n4vnwzvdkaw898ntcpf9fpxclkenp9n4tfnh55")).toBe("qor1n4vnw…fnh55");
    expect(shortAddr("qor1short")).toBe("qor1short");
  });
});
