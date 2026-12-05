# Milestone 1 browser QA

**Date checked:** 2026-12-05  
**Result:** Automated browser QA could not be run in this workspace. The manual checklist below is a test plan, not a claim that a browser run passed.

## Why Playwright was not run

The workspace has Node.js 18.20.4, but no `npm` or `npx`, no Playwright / `@playwright/test` / Puppeteer / jsdom packages, and no Chromium, Chrome, or Firefox executable. Installing Playwright would require a package manager and downloading a browser binary; neither is available here, so a dependable Playwright setup could not be established without changing the environment. No Playwright test result is claimed.

## Requirements for automated browser QA

1. Install a supported Node.js LTS distribution **with npm**.
2. Add a pinned Playwright test dependency and lockfile only when the project accepts a development dependency; the production game remains dependency-free.
3. Install at least the Playwright Chromium browser and its OS libraries. Add WebKit/Firefox only when those browser families are release targets.
4. Serve the repository root over HTTP (recommended) so browser storage, reload, and navigation behave consistently; opening `index.html` directly can have browser-specific `file://` storage behavior.
5. Run deterministic engine tests and browser flows in CI. Keep browser storage isolated per test; add a second run with storage unavailable/corrupted and reduced motion enabled.

Suggested eventual setup after Node/npm and network access are available:

```sh
npm install --save-dev @playwright/test
npx playwright install chromium
python3 -m http.server 8000
npx playwright test
```

These commands have **not** been run here. The repository currently has no Playwright config, npm manifest, or browser test suite.

## Manual browser checklist

Run in a current Chromium-based desktop browser and a real or emulated phone viewport. For consistent storage behavior, serve from the root with `python3 -m http.server 8000` and open `http://localhost:8000`.

### Existing-game baseline / regression

- [ ] Menu loads with no console errors; Play, Learn to Play, Strategy Puzzles, Statistics, Match History, and Settings each open the expected screen.
- [ ] Two-player setup accepts names, starts a 12-house board with four seeds per house, and marks the current turn.
- [ ] Empty/opponent pits cannot be played; a legal pit sows in the documented direction, moves the turn, and preserves all 48 seeds.
- [ ] Capture chains, feeding, void grand slam, no-feed finish, agreed cycle, score, draw/win dialog, and restart still follow `Documentation/GAME_RULES.md`.
- [ ] Computer mode completes legal moves at Easy, Medium, and Hard; the human cannot play during the computer turn.
- [ ] All seven tutorial lessons support next/back/skip/restart/demo; the tutorial board and main game remain separate.
- [ ] Existing sound/music and animation settings still work and survive reload; browser reduced-motion preference suppresses motion.

### AI Coach

- [ ] During a human turn, open **Coach a move**, select a highlighted legal pit, and confirm the panel names exact captures/feeding/next-reply facts.
- [ ] Check that the panel says it compares the selected move and alternatives through one opponent reply, and does not present its heuristic as perfect play.
- [ ] If an alternative is suggested, select it, then play it; confirm the actual engine applies that selected legal pit and advances normally.
- [ ] Close/reopen the coach, try keyboard activation, and verify it is unavailable during AI thinking or after game end.

### Strategy puzzles and daily challenge

- [ ] Open each beginner, intermediate, and advanced puzzle; verify the position’s selectable houses match the engine’s legal moves.
- [ ] Make a legal but incorrect move and an illegal/non-selectable attempt; confirm wrong legal choices do not change the position and illegal houses cannot be submitted.
- [ ] Reveal a hint, reset the position, solve correctly, and verify the explanation and completed status.
- [ ] Open Daily Challenge on two devices/browsers using the same UTC date and confirm the same puzzle ID/title. Check just before and after 00:00 UTC; the date and puzzle should advance together.
- [ ] Refresh, reopen Strategy Puzzles, and confirm attempts/completions and today’s completion remain on that browser. Confirm no global leaderboard or cross-device sync is implied.

### Match replay, analysis, and performance

- [ ] Finish a local two-player match and a computer match. Use **Review this match** and open each from Match History after reload.
- [ ] Step backward/forward through every move; verify seed layout and score snapshots change correctly, including captures and a cycle settlement when applicable.
- [ ] Confirm the review result, seats/mode, move count, capture totals, and any suggested alternative describe the saved position. The alternative label must retain the short-search limitation.
- [ ] Check Statistics for local-vs-computer separation, wins/losses/draws, captures, completed challenges, and monthly progress. Confirm old saved records without move logs remain readable but cannot be replayed.

### Persistence, responsive layout, and accessibility

- [ ] Reload after a completed match, a puzzle attempt, a puzzle solve, a daily solve, and preference changes; verify each supported record survives.
- [ ] With DevTools, simulate blocked/throwing local storage and corrupted saved JSON. The game should remain playable, avoid uncaught errors, and tell the user when a completed result or attempt cannot be saved.
- [ ] Test 320–375 px, 390 px, tablet, and desktop widths: no clipped board, unreachable controls, horizontal page overflow, or modal trapped off-screen.
- [ ] Keyboard through menu, puzzle board, coach, review controls, and victory controls; check visible focus and live feedback. Verify seed pits have useful accessible labels.

## QA evidence in this milestone

The deterministic Node suite exercises rules, AI legality, tutorial state, storage helpers, replay, move analysis, puzzle validation, daily date selection, and performance aggregation. It cannot establish browser rendering, focus behavior, audio, real local-storage policy, or mobile layout. Those items remain unchecked until a browser checklist run or Playwright environment is available.
