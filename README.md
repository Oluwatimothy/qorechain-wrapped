# QoreChain Wrapped

[![Built on QoreChain](https://build.qorechain.io/badge/qorechain-wrapped.svg)](https://build.qorechain.io/p/qorechain-wrapped) [![ci](https://github.com/Oluwatimothy/qorechain-wrapped/actions/workflows/ci.yml/badge.svg)](https://github.com/Oluwatimothy/qorechain-wrapped/actions/workflows/ci.yml)

**Your year on QoreChain came wrapped.** Paste any QoreChain address, or connect QoreX, and your 2026 plays back as a story: your first move, how many transactions you signed, how many carried a **quantum-safe ML-DSA-87 signature**, the day you went quantum-safe, swaps, contracts shipped, light-node heartbeats, the people you moved value with, and your QoreChain persona. Then **seal** your card with your quantum-safe key (checked on chain by the `WrappedSeal` contract) and **stamp** it on a public wall with a hybrid-signed transaction.

**Live app:** [qorechain-wrapped.vercel.app](https://qorechain-wrapped.vercel.app) · **Demo video (2:20):** [on X](https://x.com/Tim_0x1/status/2126618035897192611) · **Project page:** [build.qorechain.io/p/qorechain-wrapped](https://build.qorechain.io/p/qorechain-wrapped) · Category: **Quantum Pass** · Testnet `qorechain-diana` (reads mainnet too) · License: MIT

![QoreChain Wrapped](docs/cover.png)

---

## Try it in one minute

1. Open the live app and click **Peek inside one** (a mainnet node runner, a testnet builder, a testnet trader). No wallet needed.
2. Tap through the story (arrows, tap left/right, space to pause).
3. On the last slide: **Save image**, **Share on X**, and, for your own address with QoreX on testnet, **Seal** then **Stamp**.
4. Or check the contract and the stamp wall without a browser or a wallet: `cd contracts && npm install && npm run verify` (see below). CI runs it on every push and weekly.

## Quantum Pass requirements, with proof

| Requirement | Where | Proof on `diana` |
|---|---|---|
| Built with `create-qorechain-dapp` | `web/` from `fullstack-web`, `contracts/` from `foundry` (`create-qorechain-dapp@0.14.0`) | `web/package.json`, `contracts/scripts/window.ts` |
| Connect QoreX | `web/src/lib/qorex.ts`: `enable`, `getKey`, `signArbitrary`, `signAndBroadcast` | **Connect QoreX** opens your own Wrapped |
| Deploy on testnet | `WrappedSeal` at [`0xBE347d6a933321F3768aF671a40995B0b642CCe0`](https://explore.qore.network/address/0xBE347d6a933321F3768aF671a40995B0b642CCe0) | deploy tx `0x2f22e31b8eca96b634c063d3a68c9cba613b2b1078049e74b47026aa7573228d` |
| A hybrid-signed transaction | Every **stamp** is a QoreX transfer signed with secp256k1 + ML-DSA-87 | first stamp: [`534DFCE0…C9AA02`](https://explore.qore.network/tx/534DFCE07447CF3CE115535E13930D5202D7F2C561E35F93708B1AB842C9AA02) |

## How it works.

**Reading the year.** Two event queries against QoreChain's REST API (`message.sender='<address>'` and `transfer.recipient='<address>'`), paged and merged, oldest first. A pure engine ([`web/src/lib/stats.ts`](web/src/lib/stats.ts)) turns them into the story:

- a transaction is **quantum-safe** when it carries QoreChain's `PQCHybridSignature` extension (secp256k1 + ML-DSA-87); 4,627 bytes of ML-DSA-87 each, which the story turns into kilobytes and tweets;
- **the day you went quantum-safe** is your `MsgRegisterPQCKey*` (or first hybrid transaction); an `MsgRegisterKEMKey` shows up as your encryption key;
- swaps come from `MsgSwapExactIn/Out`, EVM activity from `MsgEthereumTx` (a deployment is an `ethereum_tx` event with no recipient), windows from `MsgOpenEVMWindow`, node work from heartbeats and light-node claims;
- streaks, busiest day, months, QOR in and out (transfers only), fees (native `uqor` and EVM `aqor`), top counterparties;
- a **persona**: Node Runner, Builder, Trader, Connector, Explorer, Guardian, Founder or Newcomer, from the dominant behaviour;
- a small **Q-Day check**: key on chain, signs with ML-DSA-87, no EVM window left open.

Mainnet (`qorechain-vladi`) is read-only and works the same way.

**Sealing.** QoreX signs a one-line summary with your ML-DSA-87 key (QoreSign message-signing-v1):

```
qorechain-wrapped/v1 diana qor1n4vnw… txs 18 quantum-safe 12 swaps 12 persona Trader since 2026-11-27 height 10901277
```

[`WrappedSeal`](contracts/src/WrappedSeal.sol) rebuilds `"qorechain-msg-v1|qorechain-diana|" + line`, reads your key from QoreChain's registry (`pqcKeyStatus`, requiring registered, ML-DSA-87 and possession proven) and verifies it (`pqcVerify`). It is a view: anyone can check any card for free, and it never reverts on bad input; it says why (`VALID`, `NO_TRUSTED_KEY`, `BAD_SIGNATURE`, `MALFORMED`, `VERIFIER_UNAVAILABLE`).

**Stamping.** A 0.001 QOR transfer to the contract's address, hybrid-signed by QoreX, memo `qorechain-wrapped/v1 stamp <network> <address> <persona> <fingerprint>` (16 hex chars of SHA-256 of the sealed line). The **Wall of stamps** lists them, and only counts a stamp whose signer is the address on the card: nobody can stamp a card for someone else.

## Run it

```bash
cd web && npm install && npm run dev        # http://localhost:5175 (REST for both networks proxied)
npm test                                    # 75 tests: golden stamp wall, story engine, real ML-DSA-87 seals, personas, chain reads, wall, QoreX, formatting, fonts
cd contracts && npm install && forge test   # 17 tests, incl. fuzzing
npm run verify                              # re-verify WrappedSeal and every stamp on testnet: read-only, no keys
```

`npm run verify` probes the deployed WrappedSeal live (a bad request is `MALFORMED`, an account without an ML-DSA-87 key gets `NO_TRUSTED_KEY`, a registered account with a fake signature gets `BAD_SIGNATURE`, so both precompiles really answer), then audits every transfer to the stamp wall: a stamp counts only if it succeeded, its memo parses, the signer stamps their **own** card, it pays exactly 0.001 QOR, it carries the `PQCHybridSignature` extension and the chain logged `pqc_hybrid_verify = verified` for that signer. Output today:

```
  ok   a registered account with a fake signature gets BAD_SIGNATURE (pqcKeyStatus and pqcVerify both answered)
5 transfer(s) to the wall
  ok   534DFCE074… 2026-11-28 Trader by qor1n4vnwzvd…: hybrid-signed (secp256k1 + ML-DSA-87), verified
  …
  ok   E8610DCC3B… 2026-11-28 Founder by qor1drjmey88…: hybrid-signed (secp256k1 + ML-DSA-87), verified
5 valid stamp(s) from 2 account(s)
All checks passed.
```

## Tests

- `web/src/lib/stats.test.ts`, 17 tests on fixtures shaped like the chain's REST answers: hybrid detection, deployments vs calls, `uqor` + `aqor` fees, merging both result sets without double counting, failed transactions excluded, first move and quantum-safe day, signature bytes, streaks with gaps, months, swaps and pools, QOR in and out, top people, every persona rule, readiness with an open window, the exact seal line, fingerprints and stamp memos.
- `web/src/lib/chain.test.ts`, 14 tests with a mocked REST API: address checks, explorer links per network, paging both history queries up to the chain's total and merging them oldest first, mainnet read through its own proxy, and the stamp rules: a stamp counts only if it succeeded, pays exactly 0.001 QOR to the wall, stamps the signer's **own** card, carries the `PQCHybridSignature` extension and has a `pqc_hybrid_verify = verified` log for that signer (eight ways to fail, each tested; fixtures shaped like the real stamp `E8610DCC3B…`). The web app and `npm run verify` apply the same rules.
- `web/src/lib/golden.test.ts`, 4 tests on the real stamp wall from diana (`__fixtures__/wall-diana.json`, the REST answers trimmed to what the rules read): all five real stamps accepted, from two accounts; each went to the wall with a verified hybrid signature logged for its signer; the story counts them as quantum-safe; and any single change to a real stamp (whose card, the extension, the verification, the amount, the result) gets it rejected.
- `web/src/lib/seal.test.ts`, 19 tests: the seal signed and checked with a **real ML-DSA-87 key** over the exact bytes WrappedSeal rebuilds (4,627 bytes; broken by any changed number or persona, by another chain id or another key; same line for the same history), every persona surviving the seal line and stamp memo as one token, distinct persona colours, look-alike stamp memos rejected, persona rules in priority order with exact thresholds, and heartbeats and staking read from real message names (failed ones excluded).
- `web/src/lib/qorex.test.ts`, 8 tests with a mocked QoreX: missing QoreX, mainnet and declined requests explained in plain words, sealing the exact card line on testnet, refusing an answer without the ML-DSA-87 half, and the stamp decoded back to exactly 0.001 QOR from the owner to the wall with the card's memo (refusals surface the chain's log or code).
- `web/src/lib/chain.more.test.ts`, 5 tests: 0x and all-upper-case qor1 addresses resolve to the same account (mixed case rejected, as bech32 requires), the latest height per network through its own proxy, the seal outcomes in the contract's order, and `checkSeal` calling WrappedSeal with the account's EVM address, the line and the signature over a mocked RPC.
- `web/src/lib/format.test.ts`, 6 tests: token names, QOR amounts from 0 to millions, UTC dates, first-transaction wording, signature bytes in tweets, short addresses.
- `web/src/lib/fonts.test.ts`, 1 test: the card's export fonts keep only latin faces, inline every file as a data URL, and are fetched once.
- `contracts/test/WrappedSeal.t.sol`, 17 tests: the signed bytes, the constructor guard, a summary at exactly 1,024 bytes, signatures one byte short or long, the exact line the web app builds, valid / bad signature / other summary / other chain id, key not registered / no possession proof / wrong algorithm or length, malformed input, inactive precompiles, and three fuzz properties (any change to the summary breaks the seal; any wrong signature length is malformed; `check` never reverts).

## Design

The page is the present: wrapping paper (flat geometric pattern, lattice crosses among the shapes, since ML-DSA is lattice cryptography), a satin ribbon that crosses at the bow, and the address form on a gift tag hanging from it. The story is a run of full-bleed colour slides with numbers that count up; the shareable card is printed-style, with a wax seal once sealed. The wall uses real postage-stamp perforations.

## Honest limits

- Wrapped reads up to 1,500 transactions per direction per address; very busy accounts are summarised from that window.
- QoreX message signing and the precompiles live on testnet, so sealing and stamping happen on testnet even for a mainnet card (the account and its key are the same).
- A stamp's fingerprint proves which sealed line it refers to; the line itself is shown to the owner in QoreX before signing.

## Credits

Scaffolded with `create-qorechain-dapp` (QoreChain). Uses `@qorechain/sdk`, QoreX (`signArbitrary`, `signAndBroadcast`), QoreChain's `pqcKeyStatus` and `pqcVerify` precompiles, Foundry and forge-std, viem, html-to-image, React and Vite. Fonts: Bricolage Grotesque, Caveat and Martian Mono (Google Fonts). AI assistance is documented in [AI_USAGE.md](AI_USAGE.md).
