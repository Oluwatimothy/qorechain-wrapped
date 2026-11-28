# AI usage

QoreChain Wrapped was built by a human builder working with an AI coding agent (Claude, by Anthropic, in Claude Code, with access to the terminal and the builder's browser).

## Workflow

1. **Idea check.** Before building, the agent searched all 227 fest projects (names, taglines and full descriptions) to confirm nothing like an activity recap existed.
2. **Data first.** It queried QoreChain's REST API on both networks to confirm what an account's history exposes (hybrid-signature extensions, PQ key registration, swaps, EVM deploys vs calls, heartbeats) and wrote the story engine against those real shapes.
3. **Build and test.** `WrappedSeal` and its Foundry tests, the engine and its tests, the story and card UI.
4. **Design iterations driven by the builder.** The first landing used gradients and glows; the builder rejected it as generic, and the page was redesigned around the gift-wrap concept.
5. **On chain.** The first seal (verified by `WrappedSeal` with `pqcVerify`) and the first stamp were made through QoreX in the builder's browser.

## Human contribution

The builder chose the idea from a shortlist, set the design bar and rejected the first design direction, approved every signature and transaction in QoreX, owns the accounts it is published under, and reviewed the result.
