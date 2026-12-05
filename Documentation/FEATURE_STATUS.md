# OWARE feature status

**Inspected:** 2026-12-05  
**Scope:** Current root browser application, `game.js`, `tests/game.test.cjs`, and project documentation.  
**Rules authority:** [`GAME_RULES.md`](GAME_RULES.md) remains the authoritative Abapa ruleset for the existing game.

## Current product

The project is a static, browser-based application. `index.html`, `styles.css`, and `game.js` run without a build step, framework, remote asset, or server. The rules engine is UI-independent within `game.js` and exports `OwareGame` for browser use and CommonJS tests. Browser settings, match history, and statistics use local storage on one device.

The current visual style is a warm, dark wood-and-gold treatment. The pits and seeds are CSS-rendered, individual seeds animate during sowing and capture, and the app includes synthesized sound, keyboard pit navigation, reduced-motion support, and small-screen layouts. There are no shipped asset files in the planned `Assets/` directories.

## Implemented locally

| Capability | Current behavior and boundary |
| --- | --- |
| Abapa game | Twelve pits, 48 seeds, sowing, capture chains, feeding, void grand slam, scoring, no-feed settlement, cycle ending by agreement, restart, and winner/draw screen. The rules engine preserves the 48-seed total. Product decisions where the source is silent are documented in `GAME_RULES.md`. |
| Local two-player | Two people can share one device and enter seat names. This is hot-seat play, not a network match. |
| Computer opponent | Easy uses a random legal move; medium and hard use minimax with alpha-beta pruning at shallow fixed depths. The UI calls these Easy, Medium, and Hard. They are not evidence of a tournament-calibrated strategist or grandmaster strength. |
| Interactive learning | A seven-step, playable tutorial demonstrates the board, sowing, a circuit, captures, feeding, grand slams, and endings. Demonstrations use the Abapa engine. This is a rules tutorial, not yet a sourced cultural academy. |
| Local records and stats | Completed local and computer matches, result summaries, and difficulty breakdowns are stored in browser local storage. Records do not sync, survive device/browser storage loss, or establish an identity. |
| Preferences | Sowing speed, animation, synthesized sound/music toggles, and volume settings are stored locally. No commissioned regional sound library or purchasable theme is present. |
| Responsive interaction | Responsive CSS, keyboard navigation between pits, focus management, and reduced-motion handling are present. Automated tests currently exercise engine, tutorial state, history/settings helpers, and animation sequencing; there is no browser-level visual or accessibility suite. |

## Missing product capabilities

| Requested capability | Status | Dependencies / honest boundary |
| --- | --- | --- |
| AI Coach | Implemented locally (limited) | Evaluates a selected legal move against alternatives using the Abapa engine and one opponent reply, then explains captures, feeding, immediate reply facts, and its short-search limits. It is a shallow heuristic, not a grandmaster or perfect-play engine. |
| Move analysis and post-match review | Implemented locally | Completed records now include replayable pit/player moves and capture totals. Review steps through engine-replayed positions and reports the result, move facts, and alternatives found by the same limited search. Old records without move logs remain readable but cannot be replayed. |
| Daily challenges and practice puzzles | Implemented locally (starter pack) | Five bundled positions span beginner, intermediate, and advanced. Legal moves and puzzle objectives validate through the current engine. A UTC-date selection is deterministic across clients using this same puzzle pack; attempts, hints, completions, and daily completion save per browser. This is not a global leaderboard or synced streak. |
| Ranked matches, rating, divisions | Missing | Needs authenticated server-authoritative match results, rating algorithm and version, rating history, season/division rules, anti-abuse review, and a backend. Local AI games must not award online rating. |
| African/global leaderboards | Missing | Local statistics are not leaderboards. Needs account-bound verified results, privacy/consent controls, region definitions, abuse controls, and queryable backend data. |
| Achievements and streaks | Partial | Local completed-challenge totals and monthly match progress are shown. A full achievement catalogue and daily streak system are not implemented; cross-device durable awards need server records. |
| Scheduled tournaments / regional competitions | Missing | Needs tournament operations, scheduling/time zones, entry and eligibility rules, match reporting, standings, moderation, and backend services. Regional events additionally need partners and operations. |
| Online multiplayer / private rooms / invitation codes | Missing | No network protocol or backend exists. Requires authoritative real-time service, room lifecycle, cryptographically unpredictable expiring codes, reconnect/resume, rate limits, and abuse/reporting controls. |
| Friends, accounts, profiles | Missing | Names are local match labels only. Requires identity, profile/privacy model, relationship consent and blocking, account recovery, deletion/export, and persistent database. |
| Spectator mode | Missing | Requires server-published match state, access control, privacy defaults, and decisions on delay/anti-cheat. |
| Cross-device match history and statistics | Missing | Present records are local storage only. Requires authenticated synchronization, retention/deletion behavior, migration, and API/database. |
| Cultural academy and documented history | Missing beyond game-rule tutorial | No sourced history or cultural-significance curriculum is present. Needs named sources, Ghanaian/African practitioner and scholar review, attribution, permissions for media, and editorial maintenance. |
| Additional African Mancala variants | Missing | The app currently implements only Oware Abapa. Every added variant must have a separately identified and tested rules engine/mode; never blend rules in the Abapa engine. Requires practitioner/source review and distinct tutorials/labels. |
| Board themes and customisation | Missing | The current CSS board remains a single theme. Additional local free themes can work offline; premium delivery requires entitlements, commerce, support, and media rights. |
| Premium Coach subscription | Missing | No accounts, backend, subscription entitlements, or payment integration exists. Requires provider, server-side webhook validation, cancellation/refund/tax handling, support, and product/legal preparation. |
| School edition | Missing | Needs classroom/admin workflows, safeguarding, age-appropriate privacy, roster/data controls, accessibility, procurement, support, and likely a managed service. |
| Institutional licensing / sponsored tournaments | Missing | Requires contracts, rights/brand use, sponsor deliverables, invoicing, operational owner, moderation, and event support. |
| Mobile application | Future only | The responsive web app is not a native or store-distributed application. A PWA can be evaluated locally; store releases require packaging, device testing, signing, privacy disclosures, and ongoing release operations. |

## Delivery categories

### Can work in the current browser without a service

- The existing Abapa game, hot-seat play, local AI, tutorial, local puzzle sets, local move review, local achievements, settings, and non-paid board themes.
- These features can be hosted on GitHub Pages and run offline after files are loaded. Browser storage is per browser/device and is not a backup or identity service.
- Do not present a local rating or local completion as a verified online competition result.

### Requires a backend

- Accounts/profiles, cross-device sync, authoritative online games, private rooms, invitations, spectators, server-verified ranked results and ratings, divisions, global/regional leaderboards, durable achievements/streaks, scheduled online tournaments, and shared histories.
- Premium entitlements also need a trusted backend even if checkout is hosted by a payment provider.

### Requires third-party services or a deliberately operated equivalent

- Production backend and database hosting; identity provider or securely operated identity service; email delivery for recovery/notifications; domain/DNS and TLS; payment processor for subscriptions; monitoring/error reporting; and optional push notifications or AI model API.
- Service selection is not made yet. GitHub Pages can continue to serve the static frontend but cannot host the trusted API, database, secret keys, or real-time game server.

### Requires commercial, legal, or operational preparation

- Subscription pricing, tax/refunds/cancellation, terms, privacy notices, data retention and deletion, age and jurisdiction policy, incident response, and customer support.
- School edition requires child-data and school-procurement review before collecting student information. Sponsored/regional tournaments require agreements, rules, eligibility, scheduling, dispute handling, moderation, and staff/partners.
- Cultural history and variant content needs credible citations and review by relevant Ghanaian/African practitioners or scholars. Commissioned music, imagery, and board motifs need licenses and clear attribution.
- Mobile store publication requires a product decision, signing/release process, store disclosures, device QA, and maintenance capacity.

## Test evidence and gaps

On 2026-12-05, `node tests/game.test.cjs` completed with **29 passing tests, zero failures**. Coverage includes setup, sowing/source skip, capture chains, grand slams, feeding/no-feed endings, scoring, AI legal moves, tutorial transitions/scenarios, local history/statistics/settings storage, sow-animation sequencing/interruption, completed-match replay, move analysis, puzzle validation/hints, UTC daily selection, puzzle persistence, and performance aggregation. `node --check game.js`, `node --check tests/game.test.cjs`, and `git diff --check` also passed. Browser-level QA is still outstanding; see [`MILESTONE1_BROWSER_QA.md`](MILESTONE1_BROWSER_QA.md).

The suite is not a browser end-to-end test. It does not establish visual layout quality across real devices, screen-reader usability, audio behavior in browsers, online security, production AI strength, or any unimplemented network/commercial feature. `node --test tests/game.test.cjs` reports the file wrapper but no nested tests in this environment; the direct documented test invocation above does execute all 23 cases.

The older `CODEX_INSPECTION.md` describes an earlier project-initialization snapshot; `PROJECT_BRIEF.txt` also retains an earlier “Development and project setup” status. Both are historical planning context and are superseded for current implementation status by this document and the current `Project/README.md`.
