# OWARE product roadmap

**Product direction:** A premium, culturally grounded Oware platform with the learning depth and community reach of a major strategy-game site.  
**Current release:** Local browser MVP; see [`FEATURE_STATUS.md`](FEATURE_STATUS.md).  
**Architecture proposal:** [`PLATFORM_ARCHITECTURE.md`](PLATFORM_ARCHITECTURE.md).  
**Rules authority:** [`GAME_RULES.md`](GAME_RULES.md) for the current Abapa mode. Do not broaden or silently change that engine to implement another Mancala variant.

## Product principles

1. Protect and continuously verify the working local game before adding online features.
2. Teach strategy honestly: AI difficulty names describe tested behavior, not claimed grandmaster skill.
3. Source cultural and historical content and involve relevant reviewers; do not invent tradition or flatten distinct variants into a generic “African Mancala” ruleset.
4. Label local, online, ranked, premium, and school capabilities accurately. A disabled or planned feature must not appear as a working control.
5. Treat match integrity, user privacy, moderation, and child safety as product requirements, not post-launch polish.
6. Keep offline play useful even if online services are unavailable.

## Prioritised implementation sequence

The estimates below are planning ranges for **two experienced web engineers with part-time product/design and cultural review support**. They exclude procurement and external legal/vendor response time, and should be recalibrated after milestone 0. Work can overlap only where dependencies permit; it is not a delivery promise.

| Priority / milestone | Scope and outcome | Depends on | Indicative effort | Exit checks |
| --- | --- | --- | --- | --- |
| **P0 — Product and rules baseline** | Keep this roadmap/status/architecture aligned with the product; confirm the Abapa rules decision record with a Ghanaian practitioner/tournament authority; define audience, launch countries, initial data policy, brand/content ownership, and success measures. Mark the older inspection report as historical in planning references. | Product owner and qualified reviewers | 1–2 weeks plus review lead time | Written decisions for rules questions, audience/age target, first launch regions, ownership, and online MVP acceptance. No unresolved rule disagreement is merged into Abapa. |
| **P1 — Local foundation and browser QA** | Preserve current UI/engine; add browser-level smoke tests for menu, seven tutorial lessons, local and AI match, settings/history storage, restart/result flows, mobile widths, keyboard, and reduced motion. Verify the actual supported test command and document a single reliable command. Add regression scenarios for game termination and sow/capture bounds. | P0; existing code and 23 passing Node logic tests | 1–2 weeks | Unit suite and browser smoke suite run reliably in CI; no missing controls/IDs; manual review at narrow phone and desktop sizes; no regression to local/offline play. |
| **P2 — Local Skill & Review** | Turn the tutorial into an Oware Academy path; add a local rule-based AI Coach, move explanations, move/event history and post-match replay/review, curated offline puzzles/daily rotation, and local achievements/streaks. Rename current easy/medium/hard to Beginner/Strategist/Grandmaster only if benchmarks and human playtests support those claims; otherwise retain honest labels. | P1; review notation/state format; puzzle editorial process | 3–5 weeks | Coach explanations cite engine facts and expose uncertainty; replay reproduces recorded positions; puzzle solutions validate against the same Abapa engine; offline features work with storage unavailable; AI strength measured on a fixed test suite and reviewed by players. |
| **P3 — Cultural Academy and distinct modes** | Add sourced history/cultural learning, terminology, regional context, and media with attribution. Research one requested additional variant at a time. Add it only as a separate mode and separate rules engine with its own tests, tutorial and label. Add locally selectable free themes and reviewed sound/art assets. | P0; cultural scholar/practitioner review; rights/permissions | 3–6 weeks engineering per content/variant slice, plus uncapped editorial/review time | Every cultural claim has a source and reviewer; media rights recorded; variant fixtures reviewed; switching modes cannot change Abapa behavior or test results; accessibility and reduced-motion/audio controls retained. |
| **P4 — Online unranked pilot** | Establish a production-capable API and database, account/session lifecycle, private unranked rooms, expiring invitation codes, server-authoritative Abapa moves, reconnect/resume, reporting/blocking, and cross-device match history. Launch a small invite-only pilot before public matchmaking. | P0 and P1; vendor/domain/privacy/security decisions; backend owner | 6–10 weeks after access to selected services | Threat model and privacy review complete; authorization/rate-limit tests pass; reconnect and duplicate/stale move tests pass; load/soak and backup restore checks pass; pilot has support/moderation and incident owner. No ratings are granted in this milestone. |
| **P5 — Profiles and competition** | Add friend requests/blocks and privacy controls; verified match records; rating system with versioned history, provisional placement and division/season rules; public/global and opt-in regional leaderboard; cross-device achievements/streaks; spectator policy; tournament scheduling, pairings, standings, dispute tools, and regional event operations. | P4 pilot integrity; abuse/moderation capacity; rating and tournament rules | 6–10 weeks for a bounded ranked beta; tournament and regional operations continue thereafter | Only server-verified eligible results affect ratings; reconnect/disconnect/forfeit/appeal cases tested; leaderboard privacy/region choice explicit; tournament organizer actions audited; moderation and support staffed. |
| **P6 — Premium, school, institutional, sponsored and mobile offers** | Decide and pilot paid themes/Coach entitlement, hosted subscriptions, school edition, institutional licenses, sponsored tournaments, and mobile packaging/store path as separate offers. | Relevant P2/P3 or P4/P5 capabilities; business owner; legal and commercial review | 4–8 weeks engineering per offer after decisions; commercial/legal lead time is additional | Checkout/webhooks and entitlements tested without handling card data; cancellation/refund/tax/support policy published; school privacy/accessibility contract and safeguarding review done before student data; sponsor/event contracts and operational staffing ready; app signing/store/privacy release checks complete. |

## Dependency order

```text
P0 product/rules decisions
   └─ P1 local QA and regression foundation
       ├─ P2 local Academy, Coach, analysis, puzzles and achievements
       ├─ P3 reviewed cultural content, separate variants and themes
       └─ P4 accounts + authoritative unranked online pilot
             └─ P5 verified rankings, profiles, leaderboards and tournaments
                   └─ online premium entitlements (P6)

P3 themes ──> premium theme offer (P6)
P2 Coach  ──> premium Coach offer (P6)
P1/P3 accessibility + content governance ──> school edition (P6)
P3 cultural review + P5 event operations ──> regional/sponsored events (P6)
P1 responsive QA ──> mobile packaging evaluation (P6)
```

## Delivery categories

### Local browser work (no backend)

First add the local Skill & Review loop: deterministic coaching, move analysis/replay, bundled daily/practice puzzles, local achievement definitions, and free board choices. These can remain offline and on GitHub Pages. A locally calculated streak or puzzle score must be labeled device-local and may be reset with browser data.

### Backend-dependent work

Accounts/profiles, private invitation rooms over a network, spectators, cross-device records, verified achievements, ranked matches, ratings/divisions, global/regional leaderboards, friendships, and scheduled online tournaments need server-side identity, durable state, authorization, realtime hosting, monitoring, and support. Ranked competition follows an unranked integrity pilot; do not build rankings on self-reported client results.

### Third-party service dependencies

Identity/OIDC, API and WebSocket hosting, managed PostgreSQL, email, custom domain/TLS, operations monitoring, and payment processing are likely service dependencies. Push notifications and remote model APIs are optional. Choose vendors only after data region, age policy, operational ownership, cost ceiling, backup/export, and exit path are evaluated.

### Commercial, legal, and operational work

Subscriptions, school sales, institutional licenses, sponsored events, regional competitions, and mobile-store distribution each need pricing/contracts, support ownership, privacy and consumer disclosures, appropriate rights, and operating procedures. Child/student features require legal and safeguarding review before collection. Tournament services require arbiters/moderators and dispute handling, not only a bracket screen.

## Recommended first implementation milestone

**Start with P1: local foundation and browser QA.** The existing logic suite passes, but a static inspection or Node engine test does not prove the menu, tutorial, animations, mobile layout, audio, or screen-reader experience works in a browser. Add a small browser smoke suite and verify the test command, then protect the current product with those checks. This makes later local features and online integration safer without disrupting the working game.

When P1 exits, the first user-visible feature milestone should be **P2 Local Skill & Review**, because it adds meaningful Coach, analysis, puzzle, and Academy value without accounts, networking, payments, or weakening the offline game.

## Release gates

- Do not advertise online, ranked, accounts, friends, rooms, spectators, leaderboards, subscriptions, or school administration until each is connected to its real secured service and tested end to end.
- Do not mark an unimplemented feature as available in navigation. Planned offers belong in planning materials until their usable implementation is ready.
- Keep tests for Abapa in the required suite for every release and add variant-specific tests without changing Abapa fixtures.
- Before public online release: production privacy/security review, backups/restore rehearsal, abuse reporting and support route, service monitoring, and documented rollback/incident owner.
- Before cultural release: source review, named contributor/reviewer consent, media rights and attribution, and a path to correct disputed material.
