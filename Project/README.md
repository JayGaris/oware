# OWARE — The African Strategy Game

A browser-first, two-player local game of Ghanaian Oware Abapa, created by Jason Mgbola Amihere. The MVP is a static site built with HTML, CSS, and vanilla JavaScript, ready for GitHub Pages. It has no build step, framework, runtime service, or external asset dependency.

## Play locally

Open the repository's `index.html` in a modern browser. For a local web server, run `python3 -m http.server 8000` from the repository root and visit `http://localhost:8000`.

## Tests

The rules engine is independent of the UI and exports `OwareGame` for browser use and CommonJS for tests. The test suite uses Node's built-in test runner and has no package dependencies:

```sh
node --test tests/game.test.cjs
```

## GitHub Pages

Push the repository to GitHub. In the repository, open **Settings → Pages**, choose **Deploy from a branch**, select the branch to publish and the `/ (root)` folder, then save. GitHub Pages serves `index.html` from the repository root. The site can run directly from the downloaded files after loading because all gameplay code, styles, and artwork are local.

## Contents

- `index.html` — game screen, instructions, rule notes, and victory dialog.
- `styles.css` — responsive presentation and CSS-rendered carved-wood board and seeds.
- `game.js` — Oware rules engine and browser interaction.
- `tests/game.test.cjs` — deterministic tests for sowing, captures, feeding, grand slams, endings, and seed conservation.
- `Documentation/GAME_RULES.md` — sourced rules summary and implementation decisions.

The earlier Python/FastAPI architecture was deferred for this urgent static-site release. The empty planned directories and other project documents remain in place.
