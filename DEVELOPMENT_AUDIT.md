# Jackaroo Engine — development and release audit

## Baseline and scope

- Checkout: `arena/2d10fab4-jackfish-engin`, based on the committed implementation at `2e0d3ec86644b3a9c64e8df5da4fa457233c1476`.
- Before this pass, the tracked tree was clean; `Jackaroo-Engine-local.zip` was already untracked. It was neither opened nor changed, and remains untracked.
- Existing product is a standalone React/Vite client with an independent TypeScript rules engine; no Jackaroo League repository, database, API, or credentials are connected.
- Rules, routes, UI, tests, Vite setup, deployment build, and external-network calls were inspected. Engine specification and confirmed assumptions are in `RULES.md`; geometry/reference limitations are in `DESIGN_NOTES.md`.
- No source video attachment was present in this message. The previously provided YouTube page exposed a transcript but not usable board frames. The design therefore does not claim pixel-for-pixel geometry from unavailable frames.

## Swarm reality check

Arena's tools available to this coding session provide workspace, shell, connectors, and parallel tool invocation, but no agent-spawn, agent-join, worktree orchestration, or autonomous reviewer/QA-agent interface. Parallel shell/test commands are not independent coding agents. **One agent (this Arena coding agent) actually performed the work**; Architect, Engine, UI, pixel-art, animation, QA, and reviewer responsibilities were handled sequentially by that same agent, not falsely attributed to a seven-agent swarm. No external coordination package was installed.

Packages reviewed from npm metadata on 2026-12-17:

| Tool | Registry version / license | Footprint / dependencies | Decision |
|---|---|---|---|
| Claude Flow (`claude-flow`) | 3.88.0 / MIT | ~23.5 MB unpacked; 29 declared dependencies, including service/MCP/agent-federation components | Not installed: this browser game repository has no agent host or runtime integration point, and Arena did not expose an agent-spawn facility. Installing a large coordinator would not create real Arena agents. |
| Vibe Kanban (`vibe-kanban`) | 0.1.48 / npm metadata omits a license field; metadata points at `BloopAI/vibe-kanban` | ~53 KB wrapper package, 2 dependencies; coordinates external coding sessions rather than browser-game behavior | Not installed: no multi-agent session runtime is available to connect, and it would add no value to the shipped application. |
| PixiJS (`pixi.js`) | 8.23.0 / MIT | ~80.4 MB unpacked, 10 declared dependencies | Not installed: current hand-authored SVG already maps every interactive cell and piece directly to engine coordinates; PixiJS would add a large rendering/runtime layer without solving a demonstrated rendering bottleneck. |
| Motion (`motion`) | 15.0.3 / MIT | ~1.13 MB unpacked; depends on `framer-motion` | Not installed: the game's short, crisp pixel motions already use CSS `steps()` and reduced-motion handling; a motion runtime is unnecessary. |
| Playwright (`@playwright/test`) | 1.66.1 / Apache-2.0 | ~28.5 KB test wrapper plus Playwright/browser binaries | Not installed: this environment has no Chromium, Chrome, Firefox, or Playwright browser. Browser downloads are not available through the configured outbound hosts. Adding a runner without an executable browser would produce no real browser coverage. Existing tests are Vitest/jsdom, not claimed as browser tests. |
| `pixelart` CLI | 0.0.2 / MIT | Native `canvas` and legacy utility dependencies; last package publication in 2016 | Not installed: low-maintenance-value/outdated utility, while the board/art is authored as engine-linked SVG rather than a raster sprite workflow. |
| `@fontsource/ibm-plex-sans-arabic` | 5.3.1 / OFL-1.1 | ~1.05 MB unpacked; no runtime dependencies | Installed; only Arabic and Latin regular/medium/semibold/bold subsets are imported and bundled. |
| `@fontsource/ibm-plex-mono` | 5.3.2 / OFL-1.1 | ~1.64 MB unpacked; no runtime dependencies | Installed; only Latin regular/semibold/bold subsets are imported and bundled. Total emitted WOFF2 font bytes: ~303 KB. Fonts now work offline without a Google Fonts request. |

## Code changes in this pass

- Board click behavior now executes a unique legal destination immediately; ambiguous same-square choices retain an explicit choice through the legal-move list rather than silently choosing one.
- SVG track and finish cells support Enter/Space keyboard activation as well as pointer clicks.
- Google Fonts network import was removed; licensed local WOFF2 assets are bundled.
- UI tests now include keyboard cell activation and progression through legal moves/forced discards across a complete 4-card deal into the next 4-card deal.
- No game rule or engine behavior was changed in this pass.

## Validation

- Initial inspection: `npm test` 87/87; `npm run build` succeeded; `git diff --check` clean.
- After changes: `npm test` 89/89 across six test files. The seeded engine simulation completed 30 matches / 10,877 turns, reporting 15 Koush windows, 9 declarations, and 15 wins for each team.
- `npm run build`: succeeded; generated JS ~196 KB (63.03 KB gzip), CSS ~22.5 KB (5.97 KB gzip), plus ~303 KB WOFF2 fonts.
- `npm audit`: 0 reported vulnerabilities.
- Responsive CSS breakpoints exist at 1220, 720, and 390 px and `prefers-reduced-motion` is respected. No real-device/viewport browser verification was possible here; those are code-inspected, not visually certified.
- No browser-based interaction, console, overlap, or network-resource test is claimed. The jsdom UI tests and engine simulation are not substitutes for Chromium/Playwright.

## Remaining verification limits

- Reference-board pixel geometry cannot be confirmed without accessible video frames; current documented geometry is an explicit approximation while preserving all 76 engine cells and four private finish paths.
- The updated production deployment `dpl_JMGFg4hgL26p3MoX9zBhJ4q626Ss` is `READY` for commit `2c726dc598978367fbf4b53bbe3cde627e5146b8`. The public canonical alias `https://jackfish-engin.vercel.app/` was fetched after promotion and returned the updated title and rendered Jackaroo UI. The deployment-specific URL redirects to Vercel login (deployment protection); use the public canonical alias. This fetch confirms published page content, not pointer-driven game completion or visual layout in a real browser.
