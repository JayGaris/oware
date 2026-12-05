# Oware Abapa rules used by the static MVP

## References consulted

1. [Oware Society: Abapa Rules](https://www.oware.org/abapa.asp) — the primary rules reference requested for this implementation. Its page identifies Abapa as a traditional competition variant and describes the board, sowing, captures, feeding, 25-seed victory, and agreed cycle endings. The page was available in search indexing during research, though direct page opening was unavailable in the research tool.
2. [Kofi C. Agudoawu, *Rules for Playing Oware: Abapa Version* (KofiTall, 1992)](https://books.google.com/books/about/Rules_for_Playing_Oware.html?id=A0PvAAAAMAAJ) — Google Books confirms author, title, publisher, year, and 19-page length; its accessible preview exposes snippets and terms including “Mandatory Leap or Skip,” but not enough of the book to verify each move rule independently. This reference is corroborative bibliographic evidence, not a complete text verification.

## Implemented rules

- The board has 12 houses, six in each player's territory, and begins with four seeds in every house (48 total).
- South moves first in this digital implementation. On a turn, the player lifts every seed from one non-empty house in their territory and sows counterclockwise, one seed per house. If the sowing returns to the source house, it skips that house and continues. Captured-seed stores are not part of the sowing path.
- A capture is made only when the last sown seed leaves an opponent's house with exactly two or three seeds. The capture continues backward over consecutive opponent houses that also contain two or three seeds, up to five houses. It stops at the mover's territory or at a count other than two or three.
- A player may choose a move that captures nothing. If the opponent has no seeds, a move that feeds at least one seed to their territory is mandatory when such a move exists.
- If the capture would take every seed from the opponent's territory, the move is legal but no seeds are captured (a void grand slam).
- A player who captures 25 or more seeds wins immediately. If both scores reach 24, the game is a draw.
- The Oware Society source describes ending a repeating cycle by mutual agreement, but does not define automatic repetition detection or an exact repetition procedure. The UI provides an explicit **End cycle** action that requires confirmation and awards each side the seeds in its territory.

## Decisions where the source is silent or the product chooses a default

- **Starting player:** The Oware Society says players decide who starts, for example by coin toss or agreement. The digital game defaults to South and identifies this as a product default in its on-page note.
- **No-feed settlement:** The source states that feeding is compulsory when possible but does not clearly prescribe the score settlement when no feeding move exists. This implementation ends the game and awards unclaimed seeds to the side on which they remain. This product interpretation is disclosed in the on-page note and instructions.
- **Cycle detection:** The source describes a cycle ending by agreement, not a mandatory automatic detector. The implementation does not infer repetitions; players end a cycle only by mutual agreement through the confirmation control.
- **Match format:** The MVP scores a single game. It does not create a multi-game match or carry a match tally forward.

These choices are deliberately documented rather than represented as text verified from the unavailable full rulebook. If a Ghanaian Oware Abapa tournament authority or practitioner supplies a different rule, update this decision record, the page's note, the engine, and its tests together.
