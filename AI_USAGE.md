# AI usage

QoreChain Wrapped was built by one human builder working with an AI coding agent: **Claude (Anthropic), running in Claude Code**, with access to a terminal, the QoreChain testnet and mainnet REST APIs, and the builder's own browser (where QoreX runs). This file documents the workflow, what the agent generated, what the human decided, and how every AI-generated claim was checked.

| | |
|---|---|
| Agent | Claude in Claude Code (terminal + browser automation) |
| Builder | @Oluwatimothy: direction, design judgement, accounts, approvals, review |
| Build time | first working version on 28 Nov, then daily iterations to 1 Dec |
| Generated | `WrappedSeal.sol` (280 lines), story engine, chain layer and app (~2,700 lines TS/TSX), CSS (270 lines) |
| Tests | 75 web tests (vitest) + 17 Foundry tests, all generated, all run before every push |
| On chain | seals verified by `WrappedSeal`, 5 stamps on the wall, including one by an outside user |

## Division of labour

| Work | Agent | Builder |
|---|---|---|
| Choosing to enter and the quality bar | | ✓ |
| Idea shortlist; checking that nothing similar existed | ✓ | picked "Wrapped" |
| Data model from real chain answers, engine, contract, tests | ✓ | reviewed |
| Visual design | proposed, iterated | **rejected the first design**, judged every iteration |
| QoreX seal and stamp | drove the browser | authorised, own wallet |
| Finding bugs in the live app | | ✓ (see below) |
| Publishing: repo, X video, project page | prepared | owns the accounts, approved each post |

## Workflow

1. **Idea check.** Before building, the agent searched every fest project (names, taglines and full descriptions) to confirm no activity recap existed.
2. **Data first.** It queried QoreChain's REST API on both networks to learn what an account's history really exposes (hybrid-signature extensions, PQ key registration, swaps, EVM deploys vs calls, heartbeats) and wrote the story engine against those exact shapes.
3. **Build and test.** `WrappedSeal` (a free `check()` that rebuilds the QoreSign bytes, reads the key from `pqcKeyStatus` and calls `pqcVerify`) with Foundry tests; the engine (personas, streaks, readiness) with fixture tests; the story and card UI.
4. **Design driven by the builder.** The first landing used gradients and glows; the builder called it generic. The agent redesigned around a gift-wrap concept: flat wrapping paper, ribbon, bow, gift tag, postage stamps, wax seal.
5. **On chain.** Seals (ML-DSA-87 over the card's one-line summary, verified by `WrappedSeal`) and stamps (hybrid-signed 0.001 QOR transfers to the wall) were made through QoreX in the builder's browser.
6. **Keep proving it after launch.** `npm run verify` probes the contract live and audits every stamp; the wall applies the same rules in the app; golden tests use the real wall transactions as a fixture; seal tests sign with a real ML-DSA-87 key.

## How AI-generated work was checked

- **Real chain shapes, not guesses.** Fixtures are trimmed copies of real REST answers (`web/src/lib/__fixtures__/wall-diana.json`).
- **Real cryptography in tests.** The seal is signed with a generated ML-DSA-87 key over the exact bytes the contract rebuilds; a changed number, persona, chain id or key must fail.
- **Live probes.** `npm run verify` confirms `check()` answers MALFORMED, NO_TRUSTED_KEY and BAD_SIGNATURE correctly on testnet, proving both precompiles respond.
- **Nothing pushed without `npm test` + `npm run build` + `forge test`;** CI repeats all three plus the on-chain verification.

## Where the agent was wrong, and how it was caught

- **Generic first design.** Caught by the builder; redesigned (above).
- **Saved card image used fallback fonts**, so long persona names overflowed. The builder found it by saving an image after stamping; the agent inlined the fonts for image export (`fonts.ts`) and fixed the layout.
- **Card text invisible inside the story** (a CSS variable from the story overrode the card's). Found in review, fixed with card-scoped variables.
- **Upper-case qor1 addresses rejected.** A new test (written by the agent) failed on an all-upper-case address, which bech32 allows; the agent fixed address handling rather than the test.
- **An overclaim in the UI.** The wall said every card on it "was sealed"; a stamp proves a hybrid-signed transfer from the owner, not a seal. The agent caught this while writing the verifier and changed the copy to say exactly what is checked.
- **Where QoreX puts the signature.** While auditing real stamps, the agent found QoreX places `PQCHybridSignature` in `extension_options`, not where the original tests assumed; the code already read both fields, and a test now pins the real placement.

## Audit it yourself

```bash
cd contracts && npm install && npm run verify   # probes WrappedSeal and audits the stamp wall, no keys
cd web && npm install && npm test                # 75 tests
cd contracts && forge test                       # 17 tests
```
