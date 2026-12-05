# OWARE — Inspection Report

## Summary

The repository is at **project initialization**. It contains two project documents and a `.gitignore`, plus empty directories for planned code, assets, saves, tools, and builds. There is no source code or dependency/configuration file from which to identify an implemented technology stack.

The README proposes **Python for the engine and AI** and **HTML, CSS, and JavaScript for the interface**, but that is a plan, not evidence of an existing development environment.

## What I inspected

- `Documentation/PROJECT_BRIEF.txt`
- `Project/README.md`
- Tracked and untracked project files, directory structure, and Git status

The working tree was clean at the time of inspection. Beyond those two documents and `.gitignore`, no project files were present.

## Existing structure and gaps

The directories align with the intended project areas:

- `Project/engine/`, `Project/interface/css/`, `Project/interface/js/`, and `Project/tests/`
- `Assets/` with `Audio/`, `Fonts/`, `Graphics/`, `images/`, and `sounds/`
- `Saves/`, `Builds/Linux/`, `Builds/Windows/`, and `Tools/`
- `Documentation/` and `Backups/`

These directories were empty. There was no game engine, UI, AI, test suite, asset, save format, build configuration, package manifest, or development instructions.

## Technology and development environment

**Verified:** The README proposes a Python game engine and AI with an HTML/CSS/JavaScript interface.

**Not established:** How those pieces communicate; whether the interface runs in a browser or desktop shell; which Python or JavaScript runtimes, frameworks, or tooling are intended; and how either platform’s build will be produced. No manifests, configuration, or source files were available to answer those questions.

A sensible initial decision is whether this should be a browser-based game or a packaged desktop application. That choice affects interface integration, save locations, packaging, and the cross-platform build plan.

## Proposed modular architecture

1. **Rules engine** — A deterministic, UI-independent module for board representation, legal moves, sowing, captures, feeding, scoring, and game termination. It should encode only rules confirmed for the agreed Oware Abapa variant.
2. **Game state management** — A separate layer to track the current position, player to move, match status, move history, and undo/replay needs. It should ask the engine for legal transitions rather than duplicate rules.
3. **AI opponent** — A module that consumes engine states and legal moves. Difficulty levels can progress from simple legal choices to deeper search, with a configurable search limit and reproducible behavior where practical.
4. **Automated testing** — Engine-focused unit and scenario tests first, including rule edge cases and independent reference positions. Add AI, save/load, and interface integration checks as those components exist.
5. **User interface** — A presentation layer that renders the board and seeds and submits player choices through game state management. Keep layout responsive so a desktop-first design can later support mobile.
6. **Save/load** — A versioned save format for game state and any required match context. Validate loaded data and reject unsupported or invalid states safely.
7. **Audio and visual effects** — A presentation-only layer for restrained seed movement, capture feedback, and sound. Effects should follow completed game-state changes and never determine game logic.

## Rules needing reliable verification

Before implementation, confirm the rules against trustworthy sources or knowledgeable Ghanaian Oware Abapa practitioners. In particular:

- Board orientation, pit numbering, starting seed distribution, and first-player selection
- Sowing direction, turn sequence, and any rules for skipping the opponent’s store or pits
- Capture conditions, including chains of captures and any restrictions on capturing all opposing seeds
- Feeding obligations when the opponent has no seeds, and what happens if feeding is impossible
- Game-ending conditions, including repetition, starvation, or remaining-seed collection
- How captured and remaining seeds count toward match scoring and draws

These are verification questions, not asserted rules. Neither project document provides enough detail to resolve them. Avoid treating generic Mancala behavior as authoritative for this variant.

## Recommended roadmap

1. **Settle the rules and platform decisions.** Record sourced rule decisions and examples, including edge cases; choose browser or packaged desktop delivery.
2. **Define the engine contract.** Specify board/state representation, move inputs and outputs, and the rules covered by tests.
3. **Implement and validate the rules engine.** Prioritize rule scenarios and independent review before building gameplay features around it.
4. **Add game state and save/load.** Define move history and a versioned persistence format, then check state restoration.
5. **Add AI difficulty levels.** Build on the tested legal-move and state-transition APIs.
6. **Build the interface and integrate gameplay.** Start with clear, usable board interaction; refine the premium visual direction after gameplay is reliable.
7. **Add audio, effects, and platform builds.** Keep audiovisual behavior separate from rules and verify packaged output for chosen targets.

## Technical risks and prevention

- **Variant ambiguity:** Incorrect or generic Mancala assumptions can invalidate play. Resolve rules first, document sources and edge cases, and test them independently.
- **Duplicated game logic:** If UI or AI reimplements rules, behavior can diverge. Make the engine the sole authority for legal moves and transitions.
- **AI correctness and responsiveness:** Search may be slow or choose from invalid actions if disconnected from the engine. Use engine-generated legal moves and bounded search.
- **Fragile saves:** A changing state model can break saved games. Version saves and validate them when loading.
- **Visual polish outrunning gameplay:** Premium assets can consume effort before rules are dependable. Follow the gameplay-first roadmap.
- **Cross-platform rework:** Desktop and mobile input, sizing, and packaging differ. Choose the initial delivery model early and keep presentation adaptable.

## Unresolved decisions

- What authoritative sources or subject-matter reviewers should be used to verify Ghanaian Oware Abapa rules?
- Should the first release run in a browser or as a packaged desktop application?
- Is Python plus a web interface the desired stack, or only an initial README suggestion?
- What match formats, AI difficulty expectations, and save/resume behavior are required?

## Inspection constraints

This report records the inspection findings and recommendations only. No source files were modified and no packages were installed as part of the inspection.
