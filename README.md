# Jackaroo Engine

A standalone TypeScript/React game and analysis workbench for a custom four-player, two-team Jackaroo game. The UI offers a guided automatic match flow alongside a separate manual analysis mode. The rules engine is UI-independent and documents confirmed behavior in `RULES.md`. This checkout intentionally does not connect to any other Jackaroo product, database, API, authentication system, or deployment.

## Run locally

```sh
npm install
npm run dev
```

Vite binds to `0.0.0.0`. Production build and test commands:

```sh
npm test
npm run build
npx vite preview --host 0.0.0.0
```

`dist/` is a static deployable build (for example, any static hosting provider that serves `index.html` fallback routes). No backend or external service is required. Node.js 20+ is recommended.

## Current capabilities

- Arabic RTL responsive interface, interactive 76-point board with four private finish lanes, four color-coded seats with opposite-seat teams, two visibility modes, stone placement and manual analysis tools outside live matches, move recording, history, undo/redo, and reset. In live matches, clicking a unique legal destination executes it immediately; ambiguous choices are resolved from the legal-move list. Board cells also support Enter/Space keyboard activation.
- Confirmed legal actions implemented: Ace/King planting; ordinary movement; 4 backward on the outer track but not in the finish lane; 5 movement for any player's stone; King clears ordinary track stones on its 13-step route but never safe or finish-lane stones; Jack exchanges eligible stone positions without capture and cannot move a stone into another player's finish lane; and 10 burns one random card from the player immediately to the current player's right. Teammates occupy opposite seats. Safe squares are movement destinations, including across the 18→0→1 section boundary; planting on an occupied own safe square removes its occupant. Captured, King-cleared, and displaced stones return to their owner's yard and may be replanted. The owner-section position-17 exit and private finish-lane movement are implemented: only the lane owner can enter, occupied destinations block landing, finish stones are never captured or displaced, and finish-lane stones may jump occupied intermediate slots. Overshooting slot 3 is illegal. A 7 may be split across two distinct stones when both parts are legal.
- Team-oriented static evaluation with opposite seats assigned as teammates. Visible-hand search evaluates a move and one available reply; private-hand analysis uses a clearly identified heuristic risk adjustment.
- Private-hand rank estimates use a 52-card / four-copies-per-rank pool and hypergeometric marginal probabilities from the entered hand, recorded plays, and estimated opponent hand sizes. These are probability estimates, not revealed card identities.
- Live match flow randomly selects the initial dealer, deals each 4/4/5 batch counter-clockwise, starts after the dealer, waits for all hands to empty before the next batch, and rotates the dealer only after a completed cycle. A completed team victory ends the match immediately, records completion in the match phase, displays the winning team, and blocks further play/dealing. No-legal-move turns require discarding a card; legal moves are revalidated against the active player and hand.
- Koush counters are independent per player and updated from every complete distribution. Receiving Ace/King resets that player's counter even if the card is later burned by a 10; planting also resets it. Declaration preserves that counter but requires the declarer to complete three new consecutive no-Ace/King batches before qualifying again. Declaration windows show all eligible players and accept one declaration. A full reshuffle restarts only later batches with the same dealer, or a fresh 4/4/5 cycle with that dealer after the final batch.
- Live-match controls prevent direct turn selection, hand editing, board edits, demo injection, history edits, and undo/redo from bypassing the match flow. Hand visibility can be switched between all hands and the selected private seat.

See [`RULES.md`](./RULES.md) for the formal specification, engine mapping, and integration boundaries. See [`DESIGN_NOTES.md`](./DESIGN_NOTES.md) for the board geometry assumptions and Pixel Art mapping.

## Architecture

- `src/engine/types.ts` — game state, cards, locations, seats, teams.
- `src/engine/rules.ts` — route mapping, legal move generation, move application.
- `src/engine/match.ts` — distribution helpers and Koush state.
- `src/engine/probability.ts` — hidden rank counts and hypergeometric marginals.
- `src/engine/analyze.ts` — team evaluation, one-reply search, tactical risk estimates.
- `src/ui/` — Arabic RTL interface, styles, engine-linked pixel board, and local Web Audio cues. IBM Plex font subsets are bundled locally under the OFL-1.1 license; the production UI makes no Google Fonts request.

## Validation status

Run `npm test` for the automated engine and jsdom UI suite and `npm run build` for strict TypeScript checking plus the production bundle. At the latest validation, 89/89 tests passed; the suite includes 30 seeded full-match simulations and UI-driven completion of a deal. `npm audit` reported zero vulnerabilities. No real Chromium/Playwright or physical-device viewport run is claimed in this environment; see [`DEVELOPMENT_AUDIT.md`](./DEVELOPMENT_AUDIT.md) for tool decisions, deployment status, and verification limits.
