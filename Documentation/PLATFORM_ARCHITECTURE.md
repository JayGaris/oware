# OWARE platform architecture

**Status:** Proposed target architecture; no backend provider, vendor, or deployment is selected.  
**Current deployment:** Static HTML/CSS/vanilla JavaScript; GitHub Pages is suitable for the current local product only.  
**Rules boundary:** `Documentation/GAME_RULES.md` is authoritative for Oware Abapa. Each future Mancala variant must implement and test a separate engine.

## 1. Design goals

- Keep the current static game and its offline/local capabilities working while adding services incrementally.
- Keep the frontend as a static web client where practical; preserve the premium responsive visual direction.
- Make the server authoritative for online match state, legal moves, results, ratings, and entitlements.
- Treat browser input and stored client state as untrusted. Never award competitive value from a client assertion.
- Isolate Oware Abapa rules from any later African Mancala variant.
- Minimize sensitive data, especially for school and youth use.

## 2. Proposed system

```text
Browser
  ├─ static app (GitHub Pages initially; custom domain recommended for production)
  ├─ local-only engine, AI, tutorial, puzzle packs, preferences, and local history
  └─ HTTPS API / WSS real-time connection (only after backend launch)
             │
             ▼
     API + real-time game service
       ├─ identity/session adapter
       ├─ authoritative Abapa engine and match state machine
       ├─ matchmaking, rooms, reconnect, spectator policy
       ├─ results, rating, tournament and achievement services
       └─ payment entitlement adapter (later, never card handling)
          │                │                 │
          ▼                ▼                 ▼
   PostgreSQL         Redis (optional)     Providers
   durable records    presence/queues      identity, email,
   and transactions   only when needed     payment, monitoring
```

### Current static client

The present client is `index.html`, `styles.css`, and `game.js`, with no build or runtime dependency. The game, tutorial, AI opponent, preferences, match records, and statistics run locally. `localStorage` is user-editable and may be cleared, so it must not become an authority for online ratings, achievements, payments, or identities.

Keep GitHub Pages for an initial public static release if useful. For production accounts and cross-origin sessions, use a custom domain and a controlled API origin under the same registrable domain where feasible (for example `play.example` and `api.example`). Configure exact-origin CORS and credential behavior; do not use wildcard CORS with credentials. GitHub Pages cannot run the API, keep secrets, open a WebSocket server, or persist authoritative state.

### Backend recommendation

Start with a **modular monolith** rather than microservices:

- A maintained Node.js LTS + TypeScript HTTP API and WebSocket endpoint. Reuse the existing deterministic JavaScript rules engine on the server only after establishing a shared contract and server-side tests; keep a server-owned copy/build so a browser client cannot alter it.
- PostgreSQL as the source of truth for users, profiles, completed matches, move/event logs, rating history, relationships, tournaments, and subscription entitlements.
- One real-time process or managed WebSocket-capable host for rooms and live matches. Persist each accepted move transactionally before acknowledging it.
- Add Redis only when measured load or multi-instance deployment requires shared presence, matchmaking queues, or short-lived room coordination. Do not use cache/presence as the durable match record.
- Keep static web hosting, API hosting, database, and identity provider as replaceable adapters. Select the actual host after cost, region, data residency, uptime, and operating ownership are understood.

An all-in-one managed platform can reduce launch effort, but it still needs reviewed access policies, backup/restore, migrations, monitoring, and server-side rules validation. Avoid coupling gameplay correctness to vendor-specific database triggers.

## 3. Service boundaries and data flow

### API responsibilities

- Account session, profile/privacy settings, account deletion/export, friend/block actions.
- Create/join/leave room, invite-code redemption, matchmaking, match recovery, history, puzzles, tournament schedules, leaderboard reads, rating reads, and billing entitlement reads.
- Validate request shape, authentication, ownership, rate limits, and current match revision.
- Commit accepted match events and derived state atomically. Return a versioned state/event so clients can detect stale or duplicate messages.

### Real-time match protocol

- Use WSS. The server owns seat assignment, turn, clock (if introduced), legal move validation, captures, score, terminal status, and result.
- A client submits `{matchId, expectedRevision, pit}`. The server checks authenticated seat ownership and revision, applies the selected ruleset, stores the event and resulting revision, then broadcasts the accepted event/state.
- Use idempotency/event sequence numbers to handle reconnect and retries. Reject stale revisions. On reconnect, send a server snapshot followed by newer events or a verified full snapshot.
- Room codes must be generated with a cryptographic random source, expire, have attempt/rate limits, and be redeemable without exposing private profile data. A room code is a join capability, not an account credential.
- Spectator access is a separate permission; default private rooms to no spectators. Decide whether public ranked games need a delay to limit assistance or collusion.
- Keep the server-side Abapa engine deterministic and validate seed conservation, legal move availability, capture, feeding, grand-slam, and end conditions on every accepted action. Log engine/rules version with each result.

### Ratings and tournaments

- Decide rating system and public rules before launch. Glicko-2 is a reasonable candidate where rating uncertainty and inactivity matter; Elo is simpler. Version the algorithm and retain rating changes so recalculation is auditable.
- Only server-verified eligible matches update rating. Define disconnect/forfeit, rematch, provisional rating, smurf, collusion, and appeals policies before ranked release.
- A tournament service can initially be part of the modular API: event, ruleset, seats, round schedule, pairings, match references, standings, and organizer actions. Record organizer actions and provide dispute/void workflows.
- Regional leaderboards need an explicit region source and privacy choice. Do not infer or publish precise location; allow user-selected broad region where suitable.

### Separate variants

The Abapa engine remains the engine selected for the current product and default match. Future variants must have distinct, sourced modules such as `rules/abapa` and `rules/<documented-variant>`, each with independent fixtures, tests, identifiers, tutorial copy, and UI labeling. Shared board rendering is acceptable; shared variant-specific transition logic is not. Never import a rule into Abapa merely because another Mancala variant uses it.

## 4. Identity and account security

- Prefer a reviewed OpenID Connect provider for password storage, recovery, MFA options, and account lifecycle. The provider is a candidate dependency, not selected. If self-hosting identity, budget for password hashing (Argon2id or an approved equivalent), breach response, recovery, MFA, abuse defense, and security maintenance.
- Use Authorization Code with PKCE. Prefer secure, `HttpOnly`, `Secure`, appropriately `SameSite` session cookies from a backend-for-frontend/session endpoint; do not put long-lived bearer/refresh tokens in `localStorage`. If a browser-token design is chosen, keep access tokens in memory and document the XSS/session tradeoffs.
- Enforce exact CORS origins, CSRF protections for cookie-authenticated mutations, session rotation, expiry/revocation, rate limits, and server-side authorization on every object. IDs in URLs are not authorization.
- Add Content Security Policy, output encoding, dependency/update scanning, secrets management, TLS, audit logs for privileged actions, encrypted backups, restore drills, and least-privilege production access.
- Do not collect date of birth, school rosters, precise location, or real names unless there is a documented product and legal need. Establish retention and deletion before launch.
- Design reporting, blocking, moderation queues, and an incident contact before exposing social profiles or public chat. Avoid open text chat initially; consider fixed messages with mute/block controls.

## 5. Payments and premium access

- No payment code or paid feature exists today. Use a hosted checkout from a reputable payment provider if subscriptions are approved. The browser must never receive secret API keys or decide paid entitlement.
- Verify signed provider webhooks on the server, handle duplicate/out-of-order events idempotently, reconcile subscription status, and grant/revoke entitlements server-side. Keep card data with the processor; do not store PAN/CVV.
- Define pricing, renewal, taxes, cancellation, refunds, chargebacks, customer support, receipts, regional availability, and consumer disclosures before accepting payment. Treat school/institution invoices and sponsored events as separate business flows.

## 6. Storage model (initial proposal)

PostgreSQL entities, subject to product decisions:

- `users`, `profiles`, `privacy_preferences`, `provider_identities`
- `friendships` (request/accept/block state), `devices_or_sessions`
- `matches`, `match_seats`, append-only `match_events`, `match_results`
- `rating_accounts`, `rating_events`, `seasons`, `divisions`
- `puzzles`, `puzzle_attempts`, versioned `rulesets`
- `achievements`, `user_achievements`, streak events
- `tournaments`, `rounds`, `pairings`, organizer audit events
- `subscriptions`, `entitlements`, provider webhook receipt IDs (no payment-card details)

Store timestamps in UTC; display local time in clients. Use foreign keys, unique/idempotency constraints, migrations, backups, and explicit retention/deletion policies. Keep match events compact and versioned so post-game review can replay the exact ruleset. Local browser history remains a separate offline feature and may later be optionally imported with explicit user action; it is never silently treated as verified.

## 7. Third-party services and hosting choices

| Need | Candidate service type | Requirement before selection |
| --- | --- | --- |
| Static frontend | GitHub Pages initially; any static host later | Custom-domain control, HTTPS, headers/CSP support or proxy, deploy rollback. |
| API and WSS | Node-capable managed app/container host | WebSocket support, region/latency, health checks, autoscaling limits, logs, deploy rollback, secrets, DDoS protections. |
| Database | Managed PostgreSQL | Region/data residency, encryption, point-in-time recovery, backup restore tests, migration access. |
| Identity | OIDC identity provider | MFA/recovery, account deletion/export support, data processing terms, supported regions, cost, school/age fit. |
| Email | Transactional mail service | Verified sending domain, suppression/bounce handling, abuse controls, template accessibility, privacy terms. |
| Payments | Hosted checkout provider | Supported countries/currencies, subscription lifecycle/webhooks, taxes/refunds, school/institution needs. |
| Operations | Error/uptime monitoring and alerting | Scrub personal data/secrets, retention limit, on-call owner, incident process. |
| Optional AI coaching | Model API or local rule-based system | Local explanatory coach first; for a model API: cost ceiling, consent, data minimization, safety, latency, and vendor terms. |

Vendor examples are not endorsements or a decision. A first backend pilot can use one API host, managed PostgreSQL, and an OIDC provider; add Redis, queues, analytics, push, or model services only when a feature needs them.

## 8. Deployment environments and operations

- **Local/offline:** open `index.html`; local features need no service.
- **Preview:** static preview plus isolated API/database project, fake payment provider, non-production credentials and test accounts.
- **Production:** custom domain, TLS, separate production credentials/data, automated migrations with rollback plan, encrypted backups, monitoring, alert ownership, and documented incident/restore steps.
- Keep frontend deploy independent from server deploy, but version API/protocol and ruleset compatibility. Use additive schema changes and support at least the currently deployed client during rollout.
- CI should run Node unit/integration tests, browser end-to-end tests, accessibility checks on key flows, lint/type checks if adopted, dependency audit, and build/deploy validation. Secrets belong in host-managed secret storage, never repository files or GitHub Pages JS.

## 9. Privacy, safety, and legal gates

Before accounts or schools: appoint a data owner; map data and vendors; publish privacy/terms; define data access/export/deletion, retention and breach process; review applicable jurisdictions and age requirements with qualified counsel. For children/school use, do not launch student accounts or collect classroom rosters until child privacy, school contracts, parental/guardian consent where required, data-processing agreements, and safeguarding are approved.

Before cultural publishing: maintain per-claim citations, reviewer attribution and permissions; distinguish documented history from interpretation; license commissioned art, photography, fonts, music, and variant names/content. Before regional tournaments, establish local organizers, dispute/appeal rules, eligibility, prize and tax review, moderation, accessibility, and event support.

## 10. Explicit non-goals for GitHub Pages

GitHub Pages may host the public static frontend. It cannot safely provide secrets, authenticate a user by itself, authorize private data, store authoritative matches, calculate trusted ranks, run private room codes, receive payment webhooks, or operate real-time multiplayer. Do not simulate these features in the browser and label them online.
