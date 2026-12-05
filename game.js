/* Oware Abapa rules engine and browser presentation. No network calls or dependencies. */
(function (root) {
  'use strict';

  const PIT_COUNT = 12;
  const SEED_TOTAL = 48;
  const WINNING_SCORE = 25;
  const HISTORY_KEY = 'oware.match-history.v1';
  const PUZZLE_PROGRESS_KEY = 'oware.puzzle-progress.v1';
  const REWARDS_KEY = 'oware.rewards.v1';
  const BEAD_DESIGNS = Object.freeze(['bronze', 'polished-gold', 'emerald', 'royal-purple', 'obsidian', 'legendary-african-gold']);
  const VICTORY_EFFECTS = Object.freeze(['golden-burst', 'emerald-glow', 'royal-gold', 'legendary-fireworks']);
  const REWARD_MILESTONES = Object.freeze([{ days: 3, bead: 'bronze' }, { days: 7, bead: 'polished-gold', effect: 'golden-burst' }, { days: 14, bead: 'emerald', effect: 'emerald-glow' }, { days: 30, bead: 'royal-purple', effect: 'royal-gold' }, { days: 60, bead: 'obsidian' }, { days: 100, bead: 'legendary-african-gold', effect: 'legendary-fireworks' }]);
  function emptyRewards() { return { version: 1, currentStreak: 0, longestStreak: 0, lastCompletedDate: null, totalCompleted: 0, creditedDates: [], unlockedBeads: ['bronze'], equippedBead: 'bronze', unlockedEffects: [], equippedEffect: null, claimedMilestones: [] }; }
  function readRewards(storage) {
    const base = emptyRewards();
    try {
      const old = JSON.parse(storage.getItem(REWARDS_KEY) || 'null');
      if (!old || old.version !== 1) return base;
      const dates = Array.isArray(old.creditedDates) ? [...new Set(old.creditedDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d))].sort() : [];
      return { ...base, creditedDates: [...new Set(dates)], lastCompletedDate: dates.at(-1) || null, totalCompleted: Math.max(Number(old.totalCompleted) || 0, new Set(dates).size), currentStreak: Math.max(0, Number(old.currentStreak) || 0), longestStreak: Math.max(0, Number(old.longestStreak) || 0), unlockedBeads: [...new Set(['bronze', ...(old.unlockedBeads || []).filter((x) => BEAD_DESIGNS.includes(x))])], unlockedEffects: [...new Set((old.unlockedEffects || []).filter((x) => VICTORY_EFFECTS.includes(x)))], equippedBead: (old.unlockedBeads || []).includes(old.equippedBead) ? old.equippedBead : 'bronze', equippedEffect: (old.unlockedEffects || []).includes(old.equippedEffect) ? old.equippedEffect : null, claimedMilestones: [...new Set((old.claimedMilestones || []).filter(Number.isInteger))] };
    } catch (_) { return base; }
  }
  function writeRewards(storage, state) { try { storage.setItem(REWARDS_KEY, JSON.stringify({ ...state, version: 1 })); return true; } catch (_) { return false; } }
  function recordDailyReward(storage, date) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) return { ok: false, duplicate: false };
    const state = readRewards(storage);
    if (state.creditedDates.includes(date) || (state.lastCompletedDate && date <= state.lastCompletedDate)) return { ok: true, duplicate: true, state };
    const previous = state.lastCompletedDate;
    const dayDiff = previous ? (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${previous}T00:00:00Z`)) / 86400000 : 0;
    state.currentStreak = dayDiff === 1 ? state.currentStreak + 1 : 1;
    state.longestStreak = Math.max(state.longestStreak, state.currentStreak);
    state.lastCompletedDate = date; state.creditedDates.push(date); state.totalCompleted += 1;
    const unlocked = [];
    for (const milestone of REWARD_MILESTONES) if (state.currentStreak >= milestone.days && !state.claimedMilestones.includes(milestone.days)) {
      state.claimedMilestones.push(milestone.days); if (milestone.bead && !state.unlockedBeads.includes(milestone.bead)) { state.unlockedBeads.push(milestone.bead); unlocked.push(milestone.bead); }
      if (milestone.effect && !state.unlockedEffects.includes(milestone.effect)) { state.unlockedEffects.push(milestone.effect); unlocked.push(milestone.effect); }
    }
    return { ok: writeRewards(storage, state), duplicate: false, state, unlocked };
  }
  function equipReward(storage, type, id) { const s = readRewards(storage); const key = type === 'bead' ? 'unlockedBeads' : 'unlockedEffects'; if (!s[key].includes(id)) return false; if (type === 'bead') s.equippedBead = id; else s.equippedEffect = id; return writeRewards(storage, s); }
  const SETTINGS_KEY = 'oware.preferences.v2';
  const DEFAULT_SETTINGS = Object.freeze({ musicEnabled: false, musicVolume: 0.18, sfxEnabled: true, sfxVolume: 0.32, animationsEnabled: true, sowingSpeed: 'normal' });

  function createGame() {
    return {
      pits: Array(PIT_COUNT).fill(4),
      scores: { south: 0, north: 0 },
      turn: 'south',
      status: 'playing',
      winner: null,
      lastMove: null,
      message: 'Select a highlighted pit on your side to sow.'
    };
  }

  function ownerOf(pit) { return pit < 6 ? 'south' : 'north'; }
  function sideIndices(player) { return player === 'south' ? [0, 1, 2, 3, 4, 5] : [6, 7, 8, 9, 10, 11]; }
  function sideSeedCount(state, player) { return sideIndices(player).reduce((sum, pit) => sum + state.pits[pit], 0); }
  function opponentOf(player) { return player === 'south' ? 'north' : 'south'; }

  function sowingPath(pits, source) {
    const path = [];
    let pit = source;
    for (let i = 0; i < pits[source]; i += 1) {
      pit = (pit + 1) % PIT_COUNT;
      if (pit === source) pit = (pit + 1) % PIT_COUNT;
      path.push(pit);
    }
    return path;
  }

  function getSowingSequence(pits, source) { return sowingPath(pits, source); }

  function createAnimationController() {
    let generation = 0;
    return {
      begin() { generation += 1; return generation; },
      cancel() { generation += 1; },
      isCurrent(token) { return generation === token; }
    };
  }

  function resolveAnimationState(current, pending, commitPending) {
    return commitPending && pending ? pending : current;
  }

  async function runSowingSequence(sequence, animateOne, isActive = () => true) {
    let completedSteps = 0;
    for (let index = 0; index < sequence.length; index += 1) {
      if (!isActive()) return { completed: false, completedSteps };
      await animateOne(sequence[index], index);
      if (!isActive()) return { completed: false, completedSteps };
      completedSteps += 1;
    }
    return { completed: true, completedSteps };
  }

  function legalMoves(state, player = state.turn) {
    const opponent = opponentOf(player);
    const candidates = sideIndices(player).filter((pit) => state.pits[pit] > 0);
    if (sideSeedCount(state, opponent) > 0) return candidates;
    return candidates.filter((source) => sowingPath(state.pits, source).some((pit) => ownerOf(pit) === opponent));
  }

  function seedTotal(state) {
    return state.pits.reduce((sum, count) => sum + count, state.scores.south + state.scores.north);
  }

  function capitalize(word) { return word.charAt(0).toUpperCase() + word.slice(1); }

  function finishByBoardOwnership(state, reason) {
    state.scores.south += sideSeedCount(state, 'south');
    state.scores.north += sideSeedCount(state, 'north');
    state.pits = Array(PIT_COUNT).fill(0);
    state.status = 'finished';
    state.winner = state.scores.south === state.scores.north ? 'draw' : (state.scores.south > state.scores.north ? 'south' : 'north');
    state.message = reason;
    return state;
  }

  function applyMove(current, source) {
    if (current.status !== 'playing') return { ok: false, error: 'This game has ended.' };
    if (legalMoves(current).length === 0) {
      const ended = { ...current, pits: current.pits.slice(), scores: { ...current.scores } };
      finishByBoardOwnership(ended, 'No legal move can feed the empty side. Remaining seeds are awarded to the side they occupy.');
      return { ok: true, state: ended };
    }
    if (!Number.isInteger(source) || source < 0 || source >= PIT_COUNT) return { ok: false, error: 'That pit is not on the board.' };
    const player = current.turn;
    const opponent = opponentOf(player);
    if (ownerOf(source) !== player) return { ok: false, error: `Choose a pit on ${capitalize(player)}’s side.` };
    if (current.pits[source] === 0) return { ok: false, error: 'That pit is empty. Choose a pit with seeds.' };
    if (!legalMoves(current, player).includes(source)) {
      return { ok: false, error: 'Your opponent has no seeds. Choose a move that feeds at least one seed to their side.' };
    }

    const next = {
      ...current,
      pits: current.pits.slice(),
      scores: { ...current.scores },
      lastMove: { player, source, path: [], captured: [], capturedSeeds: 0, grandSlamVoided: false }
    };
    const seeds = next.pits[source];
    next.pits[source] = 0;
    let pit = source;
    for (let seed = 0; seed < seeds; seed += 1) {
      pit = (pit + 1) % PIT_COUNT;
      if (pit === source) pit = (pit + 1) % PIT_COUNT;
      next.pits[pit] += 1;
      next.lastMove.path.push(pit);
    }

    // Capture backward from the last pit, stopping at the mover's row or a pit not holding 2/3.
    let capturedCount = 0;
    if (ownerOf(pit) === opponent && (next.pits[pit] === 2 || next.pits[pit] === 3)) {
      let capturePit = pit;
      while (ownerOf(capturePit) === opponent && (next.pits[capturePit] === 2 || next.pits[capturePit] === 3)) {
        next.lastMove.captured.push(capturePit);
        capturePit = (capturePit + PIT_COUNT - 1) % PIT_COUNT;
      }
      capturedCount = next.lastMove.captured.reduce((sum, index) => sum + next.pits[index], 0);
      if (capturedCount > 0 && capturedCount === sideSeedCount(next, opponent)) {
        next.lastMove.grandSlamVoided = true;
        next.lastMove.captured = [];
      } else {
        next.lastMove.capturedSeeds = capturedCount;
        next.lastMove.captured.forEach((index) => {
          next.scores[player] += next.pits[index];
          next.pits[index] = 0;
        });
      }
    }

    // A majority of the 48 seeds ends the game immediately.
    if (next.scores[player] >= WINNING_SCORE) {
      next.status = 'finished';
      next.winner = player;
      next.message = `${capitalize(player)} wins with ${next.scores[player]} seeds.`;
    } else if (next.scores.south === 24 && next.scores.north === 24) {
      next.status = 'finished';
      next.winner = 'draw';
      next.message = 'A draw: 24 seeds each.';
    } else {
      next.turn = opponent;
      if (legalMoves(next, opponent).length === 0) {
        finishByBoardOwnership(next, 'No legal move can feed the empty side. Remaining seeds are awarded to the side they occupy.');
      } else if (next.lastMove.grandSlamVoided) {
        next.message = 'Grand slam avoided: the move stands, but no seeds are captured.';
      } else if (next.lastMove.captured.length) {
        next.message = `${capitalize(player)} captures ${next.lastMove.capturedSeeds} seeds.`;
      } else if (sideSeedCount(next, player) === 0) {
        next.message = `${capitalize(opponent)} must feed ${capitalize(player)} on their turn.`;
      } else {
        next.message = `${capitalize(opponent)}’s turn. Choose a pit on your side.`;
      }
    }

    if (seedTotal(next) !== SEED_TOTAL) throw new Error('Seed conservation error: a move must preserve all 48 seeds.');
    return { ok: true, state: next };
  }

  function endCycleByAgreement(current) {
    if (current.status !== 'playing') return { ok: false, error: 'This game has already ended.' };
    const next = { ...current, pits: current.pits.slice(), scores: { ...current.scores } };
    finishByBoardOwnership(next, 'Cycle ended by agreement. Each side keeps the seeds on its own side.');
    if (seedTotal(next) !== SEED_TOTAL) throw new Error('Seed conservation error while ending a cycle.');
    return { ok: true, state: next };
  }

  function readMatchHistory(storage) {
    try {
      const parsed = JSON.parse(storage.getItem(HISTORY_KEY) || '[]');
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((entry) => entry && typeof entry.id === 'string' && typeof entry.date === 'string' &&
        (entry.mode === 'local' || entry.mode === 'computer') && entry.players && entry.scores &&
        Number.isFinite(Number(entry.scores.south)) && Number.isFinite(Number(entry.scores.north)) &&
        ['south', 'north', 'draw'].includes(entry.winner)).map((entry) => ({
        id: entry.id.slice(0, 100), date: entry.date.slice(0, 40), mode: entry.mode,
        players: { south: String(entry.players.south || 'Player One').slice(0, 24), north: String(entry.players.north || (entry.mode === 'computer' ? 'Computer' : 'Player Two')).slice(0, 24) },
        difficulty: entry.mode === 'computer' && ['easy', 'medium', 'hard'].includes(entry.difficulty) ? entry.difficulty : null,
        scores: { south: Math.max(0, Number(entry.scores.south)), north: Math.max(0, Number(entry.scores.north)) },
        ...(entry.captures && typeof entry.captures === 'object' ? { captures: { south: Math.max(0, Number(entry.captures.south) || 0), north: Math.max(0, Number(entry.captures.north) || 0) } } : {}),
        winner: entry.winner,
        outcome: ['win', 'loss', 'draw'].includes(entry.outcome) ? entry.outcome : entry.winner === 'draw' ? 'draw' : 'win',
        ...(Array.isArray(entry.moves) ? { moves: entry.moves.filter((move) => move && Number.isInteger(move.pit) && move.pit >= 0 && move.pit < PIT_COUNT && ['south', 'north'].includes(move.player)).map((move) => ({ pit: move.pit, player: move.player })) } : {}),
        ...(entry.endedByCycle === true ? { endedByCycle: true } : {})
      }));
    } catch (_) { return []; }
  }

  function recordCompletedMatch(storage, record) {
    if (!record || typeof record.id !== 'string' || !record.id) return false;
    const history = readMatchHistory(storage);
    if (history.some((item) => item.id === record.id)) return false;
    const validated = readMatchHistory({ getItem: () => JSON.stringify([record]) });
    if (!validated.length) return false;
    if (Array.isArray(record.moves) && !replayCompletedMatch(validated[0]).ok) return false;
    try { storage.setItem(HISTORY_KEY, JSON.stringify([validated[0], ...history])); return true; }
    catch (_) { return false; }
  }

  function clearMatchHistory(storage) {
    try { storage.removeItem(HISTORY_KEY); return true; } catch (_) { return false; }
  }

  function summarizeHistory(history) {
    const blank = () => ({ games: 0, wins: 0, losses: 0, draws: 0 });
    const captures = { south: 0, north: 0 };
    const summary = { games: 0, wins: 0, losses: 0, draws: 0, captures, capturesByMode: { local: { south: 0, north: 0 }, computer: { south: 0, north: 0 } }, byMode: { local: blank(), computer: blank() }, byDifficulty: { easy: blank(), medium: blank(), hard: blank() }, byMonth: {} };
    for (const match of history) {
      const mode = summary.byMode[match.mode];
      summary.games += 1; mode.games += 1;
      const matchCaptures = match.captures || (Array.isArray(match.moves) ? match.moves.reduce((total, move) => { total[move.player] += Number(move.capturedSeeds) || 0; return total; }, { south: 0, north: 0 }) : { south: 0, north: 0 });
      for (const player of ['south', 'north']) { captures[player] += Number(matchCaptures[player]) || 0; summary.capturesByMode[match.mode][player] += Number(matchCaptures[player]) || 0; }
      const date = typeof match.date === 'string' ? match.date.slice(0, 7) : '';
      if (/^\d{4}-\d{2}$/.test(date)) {
        if (!summary.byMonth[date]) summary.byMonth[date] = { games: 0, wins: 0, losses: 0, draws: 0, captures: { south: 0, north: 0 } };
        summary.byMonth[date].games += 1;
        summary.byMonth[date].captures.south += Number(matchCaptures.south) || 0;
        summary.byMonth[date].captures.north += Number(matchCaptures.north) || 0;
      }
      if (match.winner === 'draw') {
        summary.draws += 1; mode.draws += 1;
        if (summary.byMonth[date]) summary.byMonth[date].draws += 1;
        if (match.mode === 'computer' && match.difficulty) { summary.byDifficulty[match.difficulty].games += 1; summary.byDifficulty[match.difficulty].draws += 1; }
      } else if (match.mode === 'local') {
        // A decisive two-player result gives one human a win and the other a loss.
        summary.wins += 1; summary.losses += 1; mode.wins += 1; mode.losses += 1;
        if (summary.byMonth[date]) { summary.byMonth[date].wins += 1; summary.byMonth[date].losses += 1; }
      } else {
        const won = match.outcome !== 'loss';
        if (won) { summary.wins += 1; mode.wins += 1; } else { summary.losses += 1; mode.losses += 1; }
        if (summary.byMonth[date]) summary.byMonth[date][won ? 'wins' : 'losses'] += 1;
        if (match.difficulty) {
          const level = summary.byDifficulty[match.difficulty];
          level.games += 1;
          if (won) level.wins += 1; else level.losses += 1;
        }
      }
    }
    return summary;
  }

  function replayCompletedMatch(record) {
    if (!record || !Array.isArray(record.moves)) return { ok: false, error: 'This older match has no saved move record to replay.' };
    let state = createGame();
    const states = [state];
    for (let index = 0; index < record.moves.length; index += 1) {
      const move = record.moves[index];
      if (state.status !== 'playing' || move.player !== state.turn) return { ok: false, error: `The saved move record is inconsistent at move ${index + 1}.` };
      const result = applyMove(state, move.pit);
      if (!result.ok) return { ok: false, error: `Saved move ${index + 1} is not legal under the Abapa rules.` };
      state = result.state;
      states.push(state);
    }
    if (record.endedByCycle && state.status === 'playing') {
      state = endCycleByAgreement(state).state;
      states.push(state);
    }
    if (state.status !== 'finished' || state.winner !== record.winner || state.scores.south !== record.scores.south || state.scores.north !== record.scores.north) {
      return { ok: false, error: 'The saved moves do not reproduce the stored final result.' };
    }
    return { ok: true, states, moves: record.moves, finalState: state };
  }

  function analyzeMove(state, source) {
    if (!legalMoves(state).includes(source)) return { ok: false, error: applyMove(state, source).error || 'Choose a legal highlighted house.' };
    const player = state.turn;
    const scored = legalMoves(state).map((pit) => {
      const result = applyMove(state, pit);
      const next = result.state;
      const score = next.status === 'finished' ? evaluatePosition(next, player) : minimax(next, player, 1, -Infinity, Infinity, next.turn === player);
      const opponentMoves = next.status === 'playing' ? legalMoves(next) : [];
      const largestReplyCapture = opponentMoves.reduce((largest, reply) => Math.max(largest, applyMove(next, reply).state.lastMove.capturedSeeds || 0), 0);
      return { pit, score, result: next, capturedSeeds: next.lastMove.capturedSeeds || 0, grandSlamVoided: next.lastMove.grandSlamVoided, opponentMoves: opponentMoves.length, largestReplyCapture };
    }).sort((a, b) => b.score - a.score || a.pit - b.pit);
    const selected = scored.find((item) => item.pit === source);
    const alternatives = scored.filter((item) => item.pit !== source);
    const strongerAlternatives = alternatives.filter((item) => item.score > selected.score + 1e-9).slice(0, 3).map((item) => ({
      pit: item.pit,
      capturedSeeds: item.capturedSeeds,
      winsNow: item.result.winner === player,
      reason: item.result.winner === player ? 'wins immediately' : item.capturedSeeds > selected.capturedSeeds ? `captures ${item.capturedSeeds} seeds now` : 'scores better in the two-ply engine estimate'
    }));
    const fed = sideSeedCount(state, opponentOf(player)) === 0 && sideSeedCount(selected.result, opponentOf(player)) > 0;
    const reply = selected.largestReplyCapture > 0 ? `The opponent has a legal reply that can capture ${selected.largestReplyCapture} seed${selected.largestReplyCapture === 1 ? '' : 's'}.` : 'The opponent has no immediate capture on the next move.';
    const consequences = [];
    if (selected.result.winner === player) consequences.push('This move wins immediately.');
    if (selected.grandSlamVoided) consequences.push('This move is legal, but its grand-slam capture is void, so no seeds are taken.');
    else if (selected.capturedSeeds) consequences.push(`It captures ${selected.capturedSeeds} seed${selected.capturedSeeds === 1 ? '' : 's'} under the Abapa capture rule.`);
    else consequences.push('This move captures no seeds immediately.');
    if (fed) consequences.push('It feeds the empty opposing side, as required.');
    if (selected.result.status === 'finished' && selected.result.winner !== player) consequences.push(selected.result.message);
    else if (selected.opponentMoves) consequences.push(`It leaves ${selected.opponentMoves} legal reply${selected.opponentMoves === 1 ? '' : 'ies'}.`);
    consequences.push(reply);
    return {
      ok: true, source, player, depth: 2, selectedScore: selected.score,
      recommendation: scored[0].pit, recommendationScore: scored[0].score,
      strongerAlternatives, capturedSeeds: selected.capturedSeeds,
      grandSlamVoided: selected.grandSlamVoided, fed,
      consequences, method: 'The coach checks this move and one opponent reply. It compares captured seeds, seeds left on each side, and legal moves; this short estimate is not perfect play.'
    };
  }

  function puzzlePosition(id) {
    if (id === 'single-harvest') {
      const pits = Array(PIT_COUNT).fill(0);
      pits[0] = 45; pits[5] = 1; pits[6] = 1; pits[10] = 1;
      return { ...createGame(), pits };
    }
    if (id === 'capture-chain') return tutorialPosition('capture');
    if (id === 'empty-side-feed') return tutorialPosition('feeding');
    if (id === 'win-with-surplus') return tutorialPosition('ending');
    if (id === 'avoid-void-grand-slam') return tutorialPosition('grand-slam');
    return null;
  }

  const STRATEGY_PUZZLES = Object.freeze([
    { id: 'single-harvest', title: 'A small harvest', difficulty: 'beginner', prompt: 'Find the move that captures the two seeds in North’s first house.', hint: 'Capture starts when your last seed leaves an opposing house with two or three seeds.', explanation: 'House 6 sends its last seed into North’s first house, making two. The other North seed means the capture is not a grand slam.', solution: [5], goal: 'capture-two' },
    { id: 'empty-side-feed', title: 'Feed the empty side', difficulty: 'beginner', prompt: 'North has no seeds. Choose a legal move that feeds North.', hint: 'A legal feed must send at least one seed into a North house.', explanation: 'Only house 6 reaches North on this turn, so it is the required feeding move.', solution: [5], goal: 'feed' },
    { id: 'capture-chain', title: 'Follow the capture chain', difficulty: 'intermediate', prompt: 'Capture the consecutive twos on North’s side.', hint: 'Begin with a move whose final seed makes an opposing house hold exactly two or three.', explanation: 'The last seed makes a two, then the backward chain takes four adjacent North houses for eight seeds.', solution: [5], goal: 'capture-eight' },
    { id: 'win-with-surplus', title: 'Choose the larger winning harvest', difficulty: 'intermediate', prompt: 'Both winning moves reach 25. Find the move that captures the most seeds immediately.', hint: 'Compare the number of seeds each immediate winning move captures.', explanation: 'House 1 wins at once and gathers twelve seeds. House 6 also wins, but gathers only two.', solution: [0], goal: 'win-most' },
    { id: 'avoid-void-grand-slam', title: 'Keep the game alive', difficulty: 'advanced', prompt: 'Choose a move that leaves the game alive instead of making a void grand slam.', hint: 'One move tries to capture every seed on North’s side. Abapa voids that capture.', explanation: 'House 6 would be a void grand slam. House 1 is legal and leaves seeds in play.', solution: [0], goal: 'avoid-grand-slam' }
  ]);

  function getPuzzle(id) { return STRATEGY_PUZZLES.find((puzzle) => puzzle.id === id) || null; }

  function validatePuzzleMove(puzzleId, state, source, moveIndex = 0) {
    const puzzle = getPuzzle(puzzleId);
    if (!puzzle) return { ok: false, correct: false, error: 'This puzzle is unavailable.' };
    const result = applyMove(state, source);
    if (!result.ok) return { ok: false, correct: false, error: result.error };
    const expected = puzzle.solution[moveIndex];
    if (source !== expected) return { ok: true, correct: false, state, result: result.state, feedback: 'That move is legal, but it does not meet this challenge’s goal. Try a hint or another legal house.' };
    if (moveIndex !== 0) return { ok: false, correct: false, error: 'This puzzle line is not available.' };
    const next = result.state;
    const goalPassed = puzzle.goal === 'capture-two' ? next.lastMove.capturedSeeds === 2
      : puzzle.goal === 'feed' ? sideSeedCount(next, 'north') > 0
      : puzzle.goal === 'capture-eight' ? next.lastMove.capturedSeeds === 8
      : puzzle.goal === 'win-most' ? next.status === 'finished' && next.winner === 'south' && next.lastMove.capturedSeeds === 12
      : puzzle.goal === 'avoid-grand-slam' ? !next.lastMove.grandSlamVoided && next.status === 'playing'
      : false;
    return goalPassed ? { ok: true, correct: true, completed: true, state: next, explanation: puzzle.explanation } : { ok: false, correct: false, error: 'The saved solution no longer matches the Abapa engine. This challenge needs review.' };
  }

  function dailyPuzzleForDate(date = new Date()) {
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) throw new Error('Use a valid UTC calendar date for the daily challenge.');
    const dateKey = parsed.toISOString().slice(0, 10);
    const epochDay = Math.floor(parsed.getTime() / 86400000);
    const puzzle = STRATEGY_PUZZLES[((epochDay % STRATEGY_PUZZLES.length) + STRATEGY_PUZZLES.length) % STRATEGY_PUZZLES.length];
    return { date: dateKey, puzzleId: puzzle.id, puzzle };
  }

  function readPuzzleProgress(storage) {
    try {
      const parsed = JSON.parse(storage.getItem(PUZZLE_PROGRESS_KEY) || '{}');
      const puzzles = {};
      const daily = {};
      for (const [id, entry] of Object.entries(parsed.puzzles || {})) {
        if (!getPuzzle(id) || !entry || !Number.isFinite(Number(entry.attempts))) continue;
        puzzles[id] = { attempts: Math.max(0, Number(entry.attempts)), completed: entry.completed === true, bestAttempts: Number.isFinite(Number(entry.bestAttempts)) ? Math.max(0, Number(entry.bestAttempts)) : null, completedAt: typeof entry.completedAt === 'string' ? entry.completedAt.slice(0, 40) : null, hintsUsed: Math.max(0, Number(entry.hintsUsed) || 0) };
      }
      for (const [date, entry] of Object.entries(parsed.daily || {})) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !entry || !getPuzzle(entry.puzzleId)) continue;
        daily[date] = { puzzleId: entry.puzzleId, attempts: Math.max(0, Number(entry.attempts) || 0), completed: entry.completed === true, completedAt: typeof entry.completedAt === 'string' ? entry.completedAt.slice(0, 40) : null };
      }
      return { puzzles, daily };
    } catch (_) { return { puzzles: {}, daily: {} }; }
  }

  function writePuzzleProgress(storage, progress) {
    try { storage.setItem(PUZZLE_PROGRESS_KEY, JSON.stringify(progress)); return true; } catch (_) { return false; }
  }

  function recordPuzzleAttempt(storage, puzzleId, { completed = false, dailyDate = null } = {}) {
    if (!getPuzzle(puzzleId)) return false;
    const progress = readPuzzleProgress(storage);
    const entry = progress.puzzles[puzzleId] || { attempts: 0, completed: false, bestAttempts: null, completedAt: null, hintsUsed: 0 };
    entry.attempts += 1;
    if (completed && !entry.completed) { entry.completed = true; entry.bestAttempts = entry.attempts; entry.completedAt = new Date().toISOString(); }
    progress.puzzles[puzzleId] = entry;
    if (dailyDate) {
      const daily = progress.daily[dailyDate] || { puzzleId, attempts: 0, completed: false, completedAt: null };
      daily.attempts += 1;
      if (completed) { daily.completed = true; daily.completedAt = daily.completedAt || new Date().toISOString(); }
      progress.daily[dailyDate] = daily;
    }
    return writePuzzleProgress(storage, progress);
  }

  function recordPuzzleHint(storage, puzzleId) {
    if (!getPuzzle(puzzleId)) return false;
    const progress = readPuzzleProgress(storage);
    const entry = progress.puzzles[puzzleId] || { attempts: 0, completed: false, bestAttempts: null, completedAt: null, hintsUsed: 0 };
    entry.hintsUsed += 1;
    progress.puzzles[puzzleId] = entry;
    return writePuzzleProgress(storage, progress);
  }

  function summarizePuzzleProgress(progress) {
    const entries = Object.values(progress.puzzles || {});
    const dailyEntries = Object.values(progress.daily || {});
    const byMonth = {};
    for (const [id, entry] of Object.entries(progress.puzzles || {})) {
      if (!entry.completed || !entry.completedAt) continue;
      const month = entry.completedAt.slice(0, 7);
      if (!byMonth[month]) byMonth[month] = 0;
      byMonth[month] += 1;
    }
    for (const [date, entry] of Object.entries(progress.daily || {})) {
      if (!entry.completed) continue;
      const month = date.slice(0, 7);
      if (!byMonth[month]) byMonth[month] = 0;
      byMonth[month] += 1;
    }
    return {
      puzzlesAttempted: entries.filter((entry) => entry.attempts > 0).length,
      puzzlesCompleted: entries.filter((entry) => entry.completed).length,
      dailyCompleted: dailyEntries.filter((entry) => entry.completed).length,
      completedChallenges: entries.filter((entry) => entry.completed).length + dailyEntries.filter((entry) => entry.completed).length,
      attempts: entries.reduce((sum, entry) => sum + entry.attempts, 0),
      byMonth
    };
  }

  function loadSettings(storage) {
    try {
      const saved = JSON.parse(storage.getItem(SETTINGS_KEY) || '{}');
      const volume = (value, fallback) => Number.isFinite(Number(value)) ? Math.min(1, Math.max(0, Number(value))) : fallback;
      return {
        musicEnabled: saved.musicEnabled === true,
        musicVolume: volume(saved.musicVolume, DEFAULT_SETTINGS.musicVolume),
        sfxEnabled: saved.sfxEnabled !== false,
        sfxVolume: volume(saved.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
        animationsEnabled: saved.animationsEnabled !== false,
        sowingSpeed: ['slow', 'normal', 'fast'].includes(saved.sowingSpeed) ? saved.sowingSpeed : DEFAULT_SETTINGS.sowingSpeed
      };
    } catch (_) { return { ...DEFAULT_SETTINGS }; }
  }

  function saveSettings(storage, settings) {
    settings = settings || {};
    const volume = (value, fallback) => Number.isFinite(Number(value)) ? Math.min(1, Math.max(0, Number(value))) : fallback;
    const normalized = {
      musicEnabled: settings.musicEnabled === true,
      musicVolume: volume(settings.musicVolume, DEFAULT_SETTINGS.musicVolume),
      sfxEnabled: settings.sfxEnabled !== false,
      sfxVolume: volume(settings.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
      animationsEnabled: settings.animationsEnabled !== false,
      sowingSpeed: ['slow', 'normal', 'fast'].includes(settings.sowingSpeed) ? settings.sowingSpeed : DEFAULT_SETTINGS.sowingSpeed
    };
    try { storage.setItem(SETTINGS_KEY, JSON.stringify(normalized)); return true; } catch (_) { return false; }
  }

  const screenRoutes = {
    menu: { play: 'setup', account: 'account', statistics: 'statistics', history: 'history', settings: 'settings', puzzles: 'puzzles', rewards: 'rewards', learn: 'tutorial' },
    setup: { back: 'menu', start: 'game' },
    game: { menu: 'menu', review: 'review' },
    statistics: { back: 'menu' },
    history: { back: 'menu', review: 'review' },
    settings: { back: 'menu' },
    rewards: { back: 'menu' },
    account: { back: 'menu' },
    tutorial: { back: 'menu', start: 'game', practice: 'setup' },
    puzzles: { back: 'menu', play: 'puzzle' },
    puzzle: { back: 'puzzles' },
    review: { back: 'history' }
  };

  function transitionScreen(screen, action) {
    return screenRoutes[screen] && screenRoutes[screen][action] || screen;
  }

  const TUTORIAL_LESSONS = Object.freeze([
    { id: 'board', title: 'Meet the board' },
    { id: 'sowing', title: 'Sow counterclockwise' },
    { id: 'circuits', title: 'Complete a circuit' },
    { id: 'capture', title: 'Capture a harvest' },
    { id: 'feeding', title: 'Feed an empty side' },
    { id: 'grand-slam', title: 'Avoid a grand slam' },
    { id: 'ending', title: 'Win and finish' }
  ]);

  function transitionTutorial(progress, action, lessonCount = TUTORIAL_LESSONS.length) {
    const count = Math.max(1, lessonCount);
    const index = Math.max(0, Math.min(count - 1, Number(progress && progress.index) || 0));
    const completed = Array.isArray(progress && progress.completed) ? progress.completed.slice() : [];
    if (action === 'back') return { index: Math.max(0, index - 1), completed, finished: false };
    if (action === 'restart') return { index, completed, finished: false, reset: true };
    if (action === 'skip' || action === 'next') {
      if (index === count - 1) return { index, completed: Array.from(new Set([...completed, index])), finished: true };
      return { index: index + 1, completed: Array.from(new Set([...completed, index])), finished: false };
    }
    return { index, completed, finished: false };
  }

  function tutorialPosition(id) {
    const pits = Array(PIT_COUNT).fill(0);
    let scores = { south: 0, north: 0 };
    if (id === 'circuits') {
      pits[0] = 13; pits[1] = 3; pits[2] = 3; pits[3] = 3; pits[4] = 3; pits[5] = 3;
      pits[6] = 4; pits[7] = 4; pits[8] = 4; pits[9] = 4; pits[10] = 2; pits[11] = 2;
    } else if (id === 'capture') {
      pits[0] = 39; pits[5] = 4; pits[6] = 1; pits[7] = 1; pits[8] = 1; pits[9] = 1; pits[10] = 1;
    } else if (id === 'feeding') {
      pits[0] = 1; pits[5] = 1; scores = { south: 23, north: 23 };
    } else if (id === 'grand-slam') {
      pits[0] = 46; pits[5] = 1; pits[6] = 1;
    } else if (id === 'ending') {
      pits[0] = 21; pits[5] = 1; pits[6] = 1; pits[7] = 1; scores = { south: 24, north: 0 };
    } else if (id === 'ending-draw') {
      pits[0] = 4; pits[6] = 4; scores = { south: 20, north: 20 };
    } else {
      return createGame();
    }
    return { ...createGame(), pits, scores };
  }

  function createMatch(mode, names = {}, difficulty = 'medium') {
    if (mode !== 'local' && mode !== 'computer') throw new Error('Choose local or computer mode.');
    if (!['easy', 'medium', 'hard'].includes(difficulty)) throw new Error('Choose an AI difficulty.');
    const southName = String(names.south || 'Player One').trim().slice(0, 24) || 'Player One';
    const northName = String(names.north || (mode === 'computer' ? 'Computer' : 'Player Two')).trim().slice(0, 24) || 'Player Two';
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      mode,
      difficulty,
      players: {
        south: { name: southName, kind: 'human' },
        north: { name: mode === 'computer' ? 'Computer' : northName, kind: mode === 'computer' ? 'computer' : 'human' }
      },
      state: createGame(),
      moves: []
    };
  }

  function evaluatePosition(state, player) {
    const opponent = opponentOf(player);
    if (state.status === 'finished') {
      if (state.winner === 'draw') return 0;
      return state.winner === player ? 10000 + state.scores[player] : -10000 - state.scores[opponent];
    }
    const scoreLead = state.scores[player] - state.scores[opponent];
    const boardLead = sideSeedCount(state, player) - sideSeedCount(state, opponent);
    const myMoves = legalMoves(state, player).length;
    const theirMoves = legalMoves(state, opponent).length;
    return scoreLead * 12 + boardLead * 0.18 + (myMoves - theirMoves) * 0.35;
  }

  function minimax(state, player, depth, alpha, beta, maximizing) {
    if (depth === 0 || state.status === 'finished') return evaluatePosition(state, player);
    const moves = legalMoves(state);
    if (!moves.length) return evaluatePosition(state, player);
    if (maximizing) {
      let best = -Infinity;
      for (const move of moves) {
        const next = applyMove(state, move).state;
        best = Math.max(best, minimax(next, player, depth - 1, alpha, beta, next.turn === player));
        alpha = Math.max(alpha, best);
        if (beta <= alpha) break;
      }
      return best;
    }
    let best = Infinity;
    for (const move of moves) {
      const next = applyMove(state, move).state;
      best = Math.min(best, minimax(next, player, depth - 1, alpha, beta, next.turn === player));
      beta = Math.min(beta, best);
      if (beta <= alpha) break;
    }
    return best;
  }

  function chooseAIMove(state, difficulty = 'medium', random = Math.random) {
    if (!['easy', 'medium', 'hard'].includes(difficulty)) throw new Error('Choose an AI difficulty.');
    const moves = legalMoves(state);
    if (!moves.length) return null;
    if (difficulty === 'easy') return moves[Math.min(moves.length - 1, Math.floor(random() * moves.length))];
    const player = state.turn;
    let bestMove = moves[0];
    let bestScore = -Infinity;
    const depth = difficulty === 'hard' ? 5 : 2;
    for (const move of moves) {
      const next = applyMove(state, move).state;
      const score = minimax(next, player, depth - 1, -Infinity, Infinity, next.turn === player);
      if (score > bestScore) { bestScore = score; bestMove = move; }
    }
    return bestMove;
  }

  const Engine = { readRewards, recordDailyReward, equipReward, REWARD_MILESTONES, BEAD_DESIGNS, VICTORY_EFFECTS, createGame, applyMove, legalMoves, sideSeedCount, ownerOf, seedTotal, endCycleByAgreement, createMatch, transitionScreen, chooseAIMove, analyzeMove, replayCompletedMatch, readMatchHistory, recordCompletedMatch, clearMatchHistory, summarizeHistory, loadSettings, saveSettings, readPuzzleProgress, recordPuzzleAttempt, recordPuzzleHint, summarizePuzzleProgress, STRATEGY_PUZZLES, getPuzzle, puzzlePosition, validatePuzzleMove, dailyPuzzleForDate, getSowingSequence, createAnimationController, resolveAnimationState, runSowingSequence, TUTORIAL_LESSONS, transitionTutorial, tutorialPosition };
  root.OwareGame = Engine;
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  if (typeof document === 'undefined') return;

  let game = createGame();
  const southPits = document.getElementById('south-pits');
  const northPits = document.getElementById('north-pits');
  const message = document.getElementById('game-message');
  const turnText = document.getElementById('turn-text');
  const turnIcon = document.getElementById('turn-icon');
  const victory = document.getElementById('victory-backdrop');
  let announcementTimer = null;
  let aiTimer = null;
  let aiPending = false;
  let sowing = false;
  let visualPits = null;
  let visualScores = null;
  let animationMessage = '';
  let pendingMove = null;
  let activeFlight = null;
  const animationController = createAnimationController();
  const flightLayer = document.getElementById('seed-flight-layer');
  let match = createMatch('local');
  let selectedMode = 'local';
  let currentScreen = 'menu';
  let resultRecorded = false;
  let resultPersisted = true;
  let coachMode = false;
  let coachAnalysis = null;
  let reviewRecord = null;
  let currentCompletedRecord = null;
  let reviewTimeline = null;
  let reviewStep = 0;
  let puzzleState = null;
  let activePuzzle = null;
  let activeDailyDate = null;
  let puzzleSolved = false;
  function browserStorage() { try { return window.localStorage; } catch (_) { return null; } }
  let preferences = loadSettings(browserStorage());
  let audioContext = null;
  let musicTimer = null;
  let musicStep = 0;
  // Seed elements are retained and moved between pits. The board always contains
  // exactly 48 seeds, so this keeps DOM allocation bounded for the whole game.
  const seedPool = [];
  const pitViews = new Map();
  let victoryShown = false;

  function makePit(index) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pit';
    button.dataset.pit = String(index);
    button.setAttribute('aria-label', `${capitalize(ownerOf(index))}, pit ${index < 6 ? index + 1 : 12 - index}`);
    const bed = document.createElement('span');
    bed.className = 'seed-bed';
    bed.setAttribute('aria-hidden', 'true');
    const count = document.createElement('span');
    count.className = 'seed-count';
    count.setAttribute('aria-hidden', 'true');
    const number = document.createElement('span');
    number.className = 'pit-number';
    number.textContent = String(index < 6 ? index + 1 : 12 - index);
    button.append(bed, count, number);
    pitViews.set(index, { button, bed, count, amount: -1, selectable: false, lastMove: false, disabled: null, label: '' });
    return button;
  }

  const pitButtons = new Map();
  for (let index = 0; index < PIT_COUNT; index += 1) {
    const button = makePit(index);
    pitButtons.set(index, button);
    if (index < 6) southPits.appendChild(button);
  }
  for (let index = 11; index >= 6; index -= 1) northPits.appendChild(pitButtons.get(index));

  for (let seed = 0; seed < SEED_TOTAL; seed += 1) {
    const bead = document.createElement('i');
    bead.className = 'seed';
    bead.setAttribute('aria-hidden', 'true');
    seedPool.push(bead);
  }

  function setAttributeIfChanged(element, name, value) {
    if (element.getAttribute(name) !== value) element.setAttribute(name, value);
  }

  function setMessage(text, className = '') {
    message.textContent = text;
    message.className = `game-message${className ? ` ${className}` : ''}`;
  }

  function getAudioContext() {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      if (!audioContext) audioContext = new AudioContextClass();
      if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
      return audioContext;
    } catch (_) { return null; }
  }

  function playTone(frequency, duration, volume, waveform = 'sine', delay = 0) {
    const context = getAudioContext();
    if (!context || volume <= 0) return;
    try {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const start = context.currentTime + delay;
      oscillator.type = waveform;
      oscillator.frequency.setValueAtTime(frequency, start);
      oscillator.connect(envelope);
      envelope.connect(context.destination);
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.linearRampToValueAtTime(Math.min(0.22, volume), start + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.02);
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
    } catch (_) { /* Audio is optional and must never interrupt a move. */ }
  }

  function playSound(kind) {
    if (!preferences.sfxEnabled || preferences.sfxVolume <= 0) return;
    const level = preferences.sfxVolume;
    if (kind === 'ui') playTone(780, 0.045, level * 0.11, 'sine');
    else if (kind === 'sow') playTone(520, 0.075, level * 0.18, 'triangle');
    else if (kind === 'capture') {
      playTone(610, 0.14, level * 0.2, 'triangle');
      playTone(820, 0.19, level * 0.15, 'sine', 0.055);
    } else if (kind === 'victory') {
      [392, 494, 587].forEach((hz, i) => playTone(hz, 0.34, level * 0.17, 'triangle', i * 0.09));
    } else if (kind === 'defeat') {
      [392, 330, 262].forEach((hz, i) => playTone(hz, 0.28, level * 0.14, 'sine', i * 0.1));
    } else if (kind === 'draw') {
      playTone(392, 0.32, level * 0.14, 'triangle');
      playTone(523, 0.32, level * 0.14, 'triangle', 0.04);
    }
  }

  const musicNotes = [196, 0, 293.66, 261.63, 0, 392, 329.63, 0, 261.63, 220, 0, 329.63, 392, 293.66, 0, 261.63];
  function playMusicBeat() {
    if (!preferences.musicEnabled || document.hidden) return;
    const frequency = musicNotes[musicStep % musicNotes.length];
    if (frequency) {
      playTone(frequency, 0.34, preferences.musicVolume * 0.12, 'triangle');
      if (musicStep % 4 === 0) playTone(frequency / 2, 0.18, preferences.musicVolume * 0.055, 'sine');
    }
    musicStep += 1;
  }

  function startMusic() {
    if (!preferences.musicEnabled || document.hidden || musicTimer) return;
    if (!getAudioContext()) return;
    playMusicBeat();
    musicTimer = setInterval(playMusicBeat, 430);
  }

  function stopMusic() {
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = null;
  }

  function wait(milliseconds) { return new Promise((resolve) => setTimeout(resolve, milliseconds)); }

  function sowTravelDuration() {
    return preferences.sowingSpeed === 'slow' ? 165 : preferences.sowingSpeed === 'fast' ? 52 : 98;
  }

  function resetFlightStyles(seed) {
    seed.classList.remove('seed-flight');
    ['position', 'left', 'top', 'width', 'height', 'z-index', 'margin', 'overflow', 'flex', 'transition', 'transform', 'transform-origin', 'will-change'].forEach((property) => seed.style.removeProperty(property));
  }

  function animateSeedTo(seed, fromRect, target, duration, token) {
    const targetRect = target.getBoundingClientRect();
    const dx = targetRect.left + targetRect.width / 2 - (fromRect.left + fromRect.width / 2);
    const dy = targetRect.top + targetRect.height / 2 - (fromRect.top + fromRect.height / 2);
    seed.classList.add('seed-flight');
    seed.style.left = `${fromRect.left}px`;
    seed.style.top = `${fromRect.top}px`;
    seed.style.width = `${fromRect.width}px`;
    seed.style.height = `${fromRect.height}px`;
    seed.style.transform = 'translate3d(0,0,0) rotate(var(--seed-angle,0deg))';
    flightLayer.appendChild(seed);

    return new Promise((resolve) => {
      let settled = false;
      let fallbackTimer = null;
      const finish = (arrived) => {
        if (settled) return;
        settled = true;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        seed.removeEventListener('transitionend', onTransitionEnd);
        if (activeFlight && activeFlight.node === seed) activeFlight = null;
        resolve(arrived);
      };
      const onTransitionEnd = (event) => {
        if (event.target === seed && event.propertyName === 'transform') finish(true);
      };
      const cancel = () => {
        if (settled) return;
        seed.removeEventListener('transitionend', onTransitionEnd);
        resetFlightStyles(seed);
        seed.remove();
        seedPool.push(seed);
        finish(false);
      };
      activeFlight = { node: seed, cancel };
      const requestFrame = window.requestAnimationFrame || ((callback) => setTimeout(callback, 16));
      requestFrame(() => {
        if (!animationController.isCurrent(token)) { cancel(); return; }
        seed.addEventListener('transitionend', onTransitionEnd);
        seed.style.transition = `transform ${duration}ms cubic-bezier(.22,.72,.28,1)`;
        seed.style.transform = `translate3d(${dx}px,${dy}px,0) scale(.84) rotate(var(--seed-angle,0deg))`;
        fallbackTimer = setTimeout(() => finish(true), duration + 120);
      });
    });
  }

  function prefersReducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (_) { return false; }
  }

  function animationEnabled() { return preferences.animationsEnabled && !prefersReducedMotion(); }

  function render() {
    document.body.dataset.bead = readRewards(browserStorage()).equippedBead;
    if (game.status === 'playing' && legalMoves(game).length === 0) {
      game = applyMove(game, -1).state;
    }
    const selectable = new Set(legalMoves(game));
    const boardPits = sowing && visualPits ? visualPits : game.pits;
    const boardScores = sowing && visualScores ? visualScores : game.scores;
    // First release all surplus beads, then fill pits. This works regardless of
    // sowing direction and avoids replacing every seed after each move.
    for (let index = 0; index < PIT_COUNT; index += 1) {
      const view = pitViews.get(index);
      const amount = boardPits[index];
      while (view.bed.childElementCount > amount) {
        seedPool.push(view.bed.lastElementChild);
        view.bed.lastElementChild.remove();
      }
    }
    for (let index = 0; index < PIT_COUNT; index += 1) {
      const view = pitViews.get(index);
      const button = view.button;
      const amount = boardPits[index];
      const isSelectable = game.status === 'playing' && selectable.has(index) && !aiPending && !sowing && !(match.mode === 'computer' && game.turn === 'north');
      const isLastMove = !sowing && !!game.lastMove && (game.lastMove.path.includes(index) || game.lastMove.captured.includes(index));
      const disabled = game.status !== 'playing' || aiPending || sowing || (match.mode === 'computer' && game.turn === 'north');
      const label = `${capitalize(ownerOf(index))}, pit ${index < 6 ? index + 1 : 12 - index}, ${amount} ${amount === 1 ? 'seed' : 'seeds'}${isSelectable ? ', selectable' : ''}`;
      if (view.amount !== amount || view.bed.childElementCount !== amount) {
        while (view.bed.childElementCount < amount) {
          const bead = seedPool.pop();
          bead.style.setProperty('--seed-angle', `${((view.bed.childElementCount * 37 + index * 13) % 28) - 14}deg`);
          view.bed.appendChild(bead);
        }
        view.amount = amount;
        const countText = amount > 0 ? String(amount) : '';
        if (view.count.textContent !== countText) view.count.textContent = countText;
      }
      if (view.selectable !== isSelectable) { button.classList.toggle('selectable', isSelectable); view.selectable = isSelectable; }
      if (view.lastMove !== isLastMove) { button.classList.toggle('last-move', isLastMove); view.lastMove = isLastMove; }
      if (view.disabled !== disabled) { button.disabled = disabled; view.disabled = disabled; }
      if (view.label !== label) { setAttributeIfChanged(button, 'aria-label', label); view.label = label; }
      setAttributeIfChanged(button, 'aria-disabled', String(disabled));
    }
    const southScore = String(boardScores.south).padStart(2, '0');
    const northScore = String(boardScores.north).padStart(2, '0');
    const southScoreNode = document.getElementById('south-score');
    const northScoreNode = document.getElementById('north-score');
    if (southScoreNode.textContent !== southScore) southScoreNode.textContent = southScore;
    if (northScoreNode.textContent !== northScore) northScoreNode.textContent = northScore;
    const turnLabel = game.status === 'finished' ? 'Game complete' : `${match.players[game.turn].name}’s turn`;
    const iconLabel = game.turn === 'south' ? '◆' : '◇';
    if (turnText.textContent !== turnLabel) turnText.textContent = turnLabel;
    if (turnIcon.textContent !== iconLabel) turnIcon.textContent = iconLabel;
    document.getElementById('turn-status').classList.toggle('is-thinking', aiPending);
    const southName = match.players.south.name;
    const northName = match.players.north.name;
    document.getElementById('south-player-name').textContent = southName;
    document.getElementById('north-player-name').textContent = northName;
    document.getElementById('south-player-kind').textContent = match.players.south.kind === 'human' ? '· HUMAN' : '· COMPUTER';
    document.getElementById('north-player-kind').textContent = match.players.north.kind === 'computer' ? '· COMPUTER' : '· PLAYER TWO';
    document.getElementById('south-score-card').classList.toggle('active-player', game.status === 'playing' && game.turn === 'south');
    document.getElementById('north-score-card').classList.toggle('active-player', game.status === 'playing' && game.turn === 'north');
    document.getElementById('cycle-button').disabled = game.status !== 'playing' || aiPending || sowing;
    const coachButton = document.getElementById('coach-button');
    coachButton.disabled = game.status !== 'playing' || aiPending || sowing || (match.mode === 'computer' && game.turn === 'north');
    coachButton.setAttribute('aria-pressed', String(coachMode));
    coachButton.textContent = coachMode ? 'Choose a move…' : 'Coach a move';
    const displayMessage = sowing ? animationMessage : game.message;
    const msgClass = !sowing && (game.status === 'finished' ? game.winner === 'draw' ? '' : 'success' : game.message.includes('must feed') ? 'success' : '');
    if (message.textContent !== displayMessage || (msgClass && !message.classList.contains(msgClass)) || (!msgClass && !sowing && message.className !== 'game-message')) setMessage(displayMessage, msgClass || '');
    if (game.status === 'finished' && !victoryShown) {
      recordResult();
      showVictory();
    }
  }

  function finishMove(next) {
    game = next;
    pendingMove = null;
    sowing = false;
    visualPits = null;
    visualScores = null;
    animationMessage = '';
    render();
    if (game.status === 'playing' && match.mode === 'computer' && game.turn === 'north') scheduleAI();
  }

  function cancelSowingAnimation(commitPending = false, renderNow = true) {
    if (!sowing && !pendingMove) return;
    animationController.cancel();
    if (activeFlight) activeFlight.cancel();
    document.querySelectorAll('.seed-landing').forEach((seed) => seed.classList.remove('seed-landing'));
    const pending = pendingMove;
    pendingMove = null;
    sowing = false;
    visualPits = null;
    visualScores = null;
    animationMessage = '';
    game = resolveAnimationState(game, pending && pending.state, commitPending);
    if (renderNow) render();
  }

  async function animatePendingMove(next, token) {
    const source = next.lastMove.source;
    const player = next.lastMove.player;
    const sequence = next.lastMove.path;
    const duration = sowTravelDuration();
    const sowResult = await runSowingSequence(sequence, async (destination, step) => {
      if (!animationController.isCurrent(token)) return;
      const sourceBed = pitViews.get(source).bed;
      const seed = sourceBed.lastElementChild;
      if (!seed) throw new Error('Sowing animation could not find a seed at its source.');
      const fromRect = seed.getBoundingClientRect();
      visualPits[source] -= 1;
      animationMessage = `Sowing seed ${step + 1} of ${sequence.length} · one seed in flight.`;
      seed.remove();
      render();
      const arrived = await animateSeedTo(seed, fromRect, pitViews.get(destination).bed, duration, token);
      if (!arrived || !animationController.isCurrent(token)) return;
      resetFlightStyles(seed);
      seed.classList.add('seed-landing');
      pitViews.get(destination).bed.appendChild(seed);
      visualPits[destination] += 1;
      animationMessage = `Seed ${step + 1} of ${sequence.length} landed.`;
      playSound('sow');
      render();
      await wait(82);
      seed.classList.remove('seed-landing');
    }, () => animationController.isCurrent(token));

    if (!sowResult.completed || !animationController.isCurrent(token)) return;

    const capturePits = next.lastMove.captured;
    if (capturePits.length) {
      playSound('capture');
      const scoreTarget = document.getElementById(`${player}-score-card`);
      const captureTotal = next.lastMove.capturedSeeds;
      let captured = 0;
      animationMessage = `Sowing complete · capturing ${captureTotal} seeds.`;
      render();
      for (const pit of capturePits) {
        while (visualPits[pit] > 0) {
          if (!animationController.isCurrent(token)) return;
          const bed = pitViews.get(pit).bed;
          const seed = bed.lastElementChild;
          if (!seed) throw new Error('Capture animation could not find a seed in its pit.');
          const fromRect = seed.getBoundingClientRect();
          visualPits[pit] -= 1;
          animationMessage = `Capturing seed ${captured + 1} of ${captureTotal} · one seed in flight.`;
          seed.remove();
          render();
          const arrived = await animateSeedTo(seed, fromRect, scoreTarget, Math.max(50, duration * 0.8), token);
          if (!arrived || !animationController.isCurrent(token)) return;
          resetFlightStyles(seed);
          seedPool.push(seed);
          visualScores[player] += 1;
          captured += 1;
          animationMessage = `Captured ${captured} of ${captureTotal} seeds.`;
          render();
          await wait(82);
        }
      }
    }
    const unclaimedSeeds = visualPits.reduce((sum, count) => sum + count, 0);
    if (next.status === 'finished' && next.pits.every((count) => count === 0) && unclaimedSeeds > 0) {
      animationMessage = 'No feeding move remains · gathering the seeds on each side.';
      render();
      for (const side of ['south', 'north']) {
        const scoreTarget = document.getElementById(`${side}-score-card`);
        for (const pit of sideIndices(side)) {
          while (visualPits[pit] > 0) {
            if (!animationController.isCurrent(token)) return;
            const bed = pitViews.get(pit).bed;
            const seed = bed.lastElementChild;
            if (!seed) throw new Error('Settlement animation could not find a seed in its pit.');
            const fromRect = seed.getBoundingClientRect();
            visualPits[pit] -= 1;
            animationMessage = `Gathering remaining ${capitalize(side)} seeds.`;
            seed.remove();
            render();
            const arrived = await animateSeedTo(seed, fromRect, scoreTarget, Math.max(50, duration * 0.8), token);
            if (!arrived || !animationController.isCurrent(token)) return;
            resetFlightStyles(seed);
            seedPool.push(seed);
            visualScores[side] += 1;
            render();
            await wait(82);
          }
        }
      }
    }
    if (animationController.isCurrent(token)) finishMove(next);
  }

  function play(index, fromAI = false) {
    if (game.status !== 'playing' || sowing) return;
    if (aiPending && !fromAI) return;
    if (coachMode && !fromAI) { renderMoveCoach(index); return; }
    const result = applyMove(game, index);
    if (!result.ok) {
      setMessage(result.error, 'error');
      if (announcementTimer) clearTimeout(announcementTimer);
      announcementTimer = setTimeout(() => setMessage(game.message), 3200);
      return;
    }
    match.moves.push({ pit: index, player: game.turn, capturedSeeds: result.state.lastMove.capturedSeeds || 0 });
    coachMode = false;
    coachAnalysis = null;
    document.getElementById('coach-panel').hidden = true;
    if (announcementTimer) clearTimeout(announcementTimer);
    if (!animationEnabled()) {
      playSound('sow');
      if (result.state.lastMove && result.state.lastMove.capturedSeeds > 0) playSound('capture');
      finishMove(result.state);
      return;
    }
    sowing = true;
    visualPits = game.pits.slice();
    visualScores = { ...game.scores };
    animationMessage = `Sowing seed 1 of ${result.state.lastMove.path.length}.`;
    const token = animationController.begin();
    pendingMove = { state: result.state, token };
    render();
    animatePendingMove(result.state, token).catch(() => {
      if (!animationController.isCurrent(token)) return;
      if (activeFlight) activeFlight.cancel();
      finishMove(result.state);
    });
  }

  function scheduleAI() {
    aiPending = true;
    render();
    setMessage('The computer is considering its move…');
    aiTimer = setTimeout(() => {
      aiPending = false;
      const move = chooseAIMove(game, match.difficulty);
      if (move !== null) play(move, true);
      else render();
    }, 90);
  }

  function renderStatistics() {
    const storage = browserStorage();
    const history = readMatchHistory(storage);
    const stats = summarizeHistory(history);
    const puzzleStats = summarizePuzzleProgress(readPuzzleProgress(storage));
    try {
      const legacy = JSON.parse(storage && storage.getItem('oware.statistics.v1') || '{}');
      stats.games += Number(legacy.games) || 0;
      stats.wins += Number(legacy.wins) || 0;
      stats.losses += Number(legacy.losses) || 0;
      stats.draws += Number(legacy.draws) || 0;
    } catch (_) { /* Ignore invalid legacy totals; new records are independently stored. */ }
    document.getElementById('stat-games').textContent = String(stats.games);
    document.getElementById('stat-wins').textContent = String(stats.wins);
    document.getElementById('stat-losses').textContent = String(stats.losses);
    document.getElementById('stat-draws').textContent = String(stats.draws);
    document.getElementById('stat-captures').textContent = String(stats.captures.south + stats.captures.north);
    document.getElementById('stat-challenges').textContent = String(puzzleStats.completedChallenges);
    const describe = (group) => `${group.games} games · ${group.wins} wins · ${group.losses} losses · ${group.draws} draws`;
    document.getElementById('stat-local').textContent = `${describe(stats.byMode.local)} · ${stats.capturesByMode.local.south + stats.capturesByMode.local.north} seeds captured across both seats`;
    document.getElementById('stat-computer').textContent = `${describe(stats.byMode.computer)} · ${stats.capturesByMode.computer.south} captured by South, ${stats.capturesByMode.computer.north} by the computer`;
    document.getElementById('stat-difficulty').textContent = ['easy', 'medium', 'hard'].map((level) => `${level[0].toUpperCase()}${level.slice(1)} ${stats.byDifficulty[level].wins}–${stats.byDifficulty[level].losses} (${stats.byDifficulty[level].draws} draws)`).join(' · ');
    document.getElementById('statistics-copy').textContent = `${stats.games} completed local game${stats.games === 1 ? '' : 's'} · ${puzzleStats.puzzlesCompleted} unique puzzles · ${puzzleStats.dailyCompleted} daily challenges completed. This device only.`;
    const chart = document.getElementById('progress-chart');
    chart.replaceChildren();
    const monthCursor = new Date();
    monthCursor.setUTCDate(1);
    const months = [];
    for (let offset = 5; offset >= 0; offset -= 1) {
      const date = new Date(Date.UTC(monthCursor.getUTCFullYear(), monthCursor.getUTCMonth() - offset, 1));
      months.push(date.toISOString().slice(0, 7));
    }
    const values = months.map((month) => ({ month, games: (stats.byMonth[month] || {}).games || 0, challenges: puzzleStats.byMonth[month] || 0 }));
    const scale = Math.max(1, ...values.map((item) => item.games + item.challenges));
    for (const item of values) {
      const column = document.createElement('div'); column.className = 'progress-month';
      const bars = document.createElement('div'); bars.className = 'progress-bars'; bars.setAttribute('aria-hidden', 'true');
      const gameBar = document.createElement('i'); gameBar.className = 'progress-game-bar'; gameBar.style.height = `${Math.max(item.games ? 8 : 2, item.games / scale * 100)}%`;
      const puzzleBar = document.createElement('i'); puzzleBar.className = 'progress-puzzle-bar'; puzzleBar.style.height = `${Math.max(item.challenges ? 8 : 2, item.challenges / scale * 100)}%`;
      bars.append(gameBar, puzzleBar);
      const label = document.createElement('span'); label.textContent = new Intl.DateTimeFormat(undefined, { month: 'short', timeZone: 'UTC' }).format(new Date(`${item.month}-01T00:00:00Z`));
      const details = document.createElement('small'); details.textContent = `${item.games} games · ${item.challenges} challenges`;
      column.title = `${item.month}: ${item.games} games, ${item.challenges} completed challenges`;
      column.append(bars, label, details); chart.appendChild(column);
    }
    document.getElementById('progress-copy').textContent = `Monthly completed games and challenges · ${puzzleStats.puzzlesAttempted} puzzles attempted · ${puzzleStats.attempts} recorded puzzle attempts.`;
  }

  function recordResult() {
    if (resultRecorded) return;
    resultRecorded = true;
    const humanLost = match.mode === 'computer' && game.winner === 'north';
    const captures = match.moves.reduce((total, move) => { total[move.player] += move.capturedSeeds || 0; return total; }, { south: 0, north: 0 });
    currentCompletedRecord = {
      id: match.id, date: new Date().toISOString(), mode: match.mode,
      players: { south: match.players.south.name, north: match.players.north.name },
      difficulty: match.mode === 'computer' ? match.difficulty : null,
      scores: { ...game.scores }, winner: game.winner,
      captures,
      moves: match.moves.map((move) => ({ pit: move.pit, player: move.player })),
      endedByCycle: game.message.startsWith('Cycle ended by agreement'),
      outcome: game.winner === 'draw' ? 'draw' : humanLost ? 'loss' : 'win'
    };
    resultPersisted = recordCompletedMatch(browserStorage(), currentCompletedRecord);
    renderStatistics();
  }

  function renderHistory() {
    const history = readMatchHistory(browserStorage());
    const list = document.getElementById('history-list');
    list.replaceChildren();
    document.getElementById('history-copy').textContent = history.length ? `${history.length} completed match${history.length === 1 ? '' : 'es'} saved on this device.` : 'Completed matches are saved on this device.';
    document.getElementById('clear-history').disabled = history.length === 0;
    for (const item of history) {
      const card = document.createElement('article');
      card.className = 'history-card';
      const heading = document.createElement('h3');
      heading.textContent = item.winner === 'draw' ? 'Draw' : `${item.players[item.winner]} wins`;
      const matchup = document.createElement('p');
      matchup.textContent = `${item.players.south} · ${item.scores.south}  —  ${item.players.north} · ${item.scores.north}`;
      const details = document.createElement('small');
      const date = new Date(item.date);
      const dateLabel = Number.isNaN(date.getTime()) ? item.date : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
      details.textContent = `${dateLabel} · ${item.mode === 'computer' ? `Vs computer · ${item.difficulty}` : 'Two players'}`;
      card.append(heading, matchup, details);
      if (replayCompletedMatch(item).ok) {
        const review = document.createElement('button');
        review.className = 'quiet-button history-review';
        review.type = 'button';
        review.textContent = 'Replay match';
        review.addEventListener('click', () => openReview(item));
        card.appendChild(review);
      }
      list.appendChild(card);
    }
  }

  function renderMoveCoach(source) {
    const analysis = analyzeMove(game, source);
    coachAnalysis = analysis.ok ? analysis : null;
    const panel = document.getElementById('coach-panel');
    panel.hidden = false;
    document.getElementById('coach-play').disabled = !analysis.ok;
    const consequences = document.getElementById('coach-consequences');
    const alternatives = document.getElementById('coach-alternatives');
    consequences.replaceChildren(); alternatives.replaceChildren();
    if (!analysis.ok) {
      document.getElementById('coach-copy').textContent = analysis.error;
      document.getElementById('coach-method').textContent = 'No move was evaluated';
      return;
    }
    document.getElementById('coach-copy').textContent = `House ${source < 6 ? source + 1 : 12 - source} is legal. The engine checked this move and each legal alternative through one opponent reply.`;
    document.getElementById('coach-method').textContent = analysis.method;
    for (const consequence of analysis.consequences) {
      const item = document.createElement('li'); item.textContent = consequence; consequences.appendChild(item);
    }
    if (analysis.strongerAlternatives.length) {
      const intro = document.createElement('p'); intro.className = 'coach-alt-label'; intro.textContent = 'The short engine search prefers:'; alternatives.appendChild(intro);
      for (const option of analysis.strongerAlternatives) {
        const button = document.createElement('button'); button.type = 'button'; button.className = 'quiet-button';
        button.textContent = `House ${option.pit < 6 ? option.pit + 1 : 12 - option.pit} · ${option.reason}`;
        button.addEventListener('click', () => renderMoveCoach(option.pit)); alternatives.appendChild(button);
      }
    } else {
      const note = document.createElement('p'); note.className = 'coach-alt-label'; note.textContent = 'The two-ply engine check found no stronger legal alternative.'; alternatives.appendChild(note);
    }
  }

  function renderPuzzleList() {
    const storage = browserStorage();
    const progress = readPuzzleProgress(storage);
    const daily = dailyPuzzleForDate(new Date());
    const dailyProgress = progress.daily[daily.date];
    document.getElementById('daily-date').textContent = daily.date;
    document.getElementById('daily-title').textContent = daily.puzzle.title;
    document.getElementById('daily-prompt').textContent = `${daily.puzzle.prompt} This challenge is selected by UTC date and saved only on this device.`;
    document.getElementById('daily-status').textContent = dailyProgress && dailyProgress.completed ? 'Completed on this device today · replay is available' : '';
    document.getElementById('daily-start').textContent = dailyProgress && dailyProgress.completed ? 'Replay today’s challenge →' : 'Play today’s challenge →';
    document.getElementById('daily-start').onclick = () => startPuzzle(daily.puzzle.id, daily.date);
    const list = document.getElementById('puzzle-list'); list.replaceChildren();
    document.getElementById('puzzle-progress-copy').textContent = `${summarizePuzzleProgress(progress).puzzlesCompleted} of ${STRATEGY_PUZZLES.length} positions solved on this device. Answers are checked by the Abapa rules engine.`;
    for (const puzzle of STRATEGY_PUZZLES) {
      const card = document.createElement('article'); card.className = 'puzzle-card';
      const level = document.createElement('span'); level.className = `puzzle-level ${puzzle.difficulty}`; level.textContent = puzzle.difficulty;
      const title = document.createElement('h3'); title.textContent = puzzle.title;
      const prompt = document.createElement('p'); prompt.textContent = puzzle.prompt;
      const saved = progress.puzzles[puzzle.id];
      const status = document.createElement('small'); status.textContent = saved && saved.completed ? `Solved · ${saved.attempts} attempts` : saved && saved.attempts ? `${saved.attempts} attempt${saved.attempts === 1 ? '' : 's'}` : 'Not attempted';
      const button = document.createElement('button'); button.type = 'button'; button.className = 'quiet-button'; button.textContent = saved && saved.completed ? 'Practice again' : 'Solve puzzle';
      button.addEventListener('click', () => startPuzzle(puzzle.id));
      card.append(level, title, prompt, status, button); list.appendChild(card);
    }
  }

  function renderRewards() {
    const storage = browserStorage();
    const s = readRewards(storage);
    const puzzleProgress = readPuzzleProgress(storage);
    const today = new Date().toISOString().slice(0, 10);
    const daysSinceLast = s.lastCompletedDate ? (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${s.lastCompletedDate}T00:00:00Z`)) / 86400000 : Infinity;
    const currentStreak = daysSinceLast <= 1 ? s.currentStreak : 0;
    const next = REWARD_MILESTONES.find((m) => m.days > currentStreak);
    document.getElementById('reward-summary').textContent = `Current streak: ${currentStreak} days · Longest: ${s.longestStreak} days · Daily challenges completed: ${s.totalCompleted}. UTC dates are used.`;
    document.getElementById('reward-progress').textContent = next ? `${currentStreak}/${next.days} days to the next reward${next.bead ? ` · ${next.bead}` : ''}${next.effect ? ` and ${next.effect}` : ''}` : 'Every streak milestone reached.';
    const lastDaily = s.lastCompletedDate && puzzleProgress.daily[s.lastCompletedDate];
    const lastDailyName = lastDaily && getPuzzle(lastDaily.puzzleId);
    document.getElementById('reward-last-daily').textContent = s.lastCompletedDate
      ? `Last completed daily challenge: ${lastDailyName ? lastDailyName.title : 'Daily challenge'} · ${s.lastCompletedDate} UTC`
      : 'Last completed daily challenge: none yet';
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth();
    document.getElementById('reward-calendar-month').textContent = new Date(Date.UTC(year, month, 1)).toLocaleDateString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const calendar = document.getElementById('reward-calendar');
    calendar.replaceChildren();
    ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((day) => {
      const label = document.createElement('span'); label.className = 'reward-weekday'; label.setAttribute('role', 'columnheader'); label.textContent = day; calendar.appendChild(label);
    });
    const firstWeekday = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
    for (let blank = 0; blank < firstWeekday; blank += 1) {
      const spacer = document.createElement('span'); spacer.className = 'reward-day is-outside'; spacer.setAttribute('aria-hidden', 'true'); calendar.appendChild(spacer);
    }
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const cell = document.createElement('span');
      const complete = s.creditedDates.includes(dateKey);
      cell.className = `reward-day${complete ? ' is-complete' : ''}`;
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', `${dateKey}${complete ? ', daily challenge completed' : ''}`);
      cell.textContent = String(day);
      calendar.appendChild(cell);
    }
    const milestones = document.getElementById('reward-milestones');
    milestones.replaceChildren();
    REWARD_MILESTONES.forEach((milestone) => {
      const item = document.createElement('span');
      const achieved = s.claimedMilestones.includes(milestone.days);
      item.className = `reward-milestone${achieved ? ' is-achieved' : ''}`;
      item.textContent = `${achieved ? '✓' : '◇'} ${milestone.days} days · ${[milestone.bead, milestone.effect].filter(Boolean).join(' + ')}`;
      milestones.appendChild(item);
    });
    const cards = (ids, unlocked, equipped, type, labels) => ids.map((id) => {
      const have = unlocked.includes(id); const active = equipped === id;
      return `<article class="reward-card ${have ? 'is-unlocked' : 'is-locked'}"><span class="reward-swatch ${type}-${id}" aria-hidden="true"></span><strong>${labels[id]}</strong><span>${have ? active ? 'Equipped' : 'Unlocked' : 'Locked'}</span>${have ? `<button type="button" data-equip="${type}:${id}" ${active ? 'disabled' : ''}>${active ? 'Equipped' : 'Equip'}</button>` : ''}</article>`;
    }).join('');
    document.getElementById('bead-collection').innerHTML = cards(BEAD_DESIGNS, s.unlockedBeads, s.equippedBead, 'bead', { bronze:'Bronze', 'polished-gold':'Polished Gold', emerald:'Emerald', 'royal-purple':'Royal Purple', obsidian:'Obsidian', 'legendary-african-gold':'Legendary African Gold' });
    document.getElementById('effect-collection').innerHTML = cards(VICTORY_EFFECTS, s.unlockedEffects, s.equippedEffect, 'effect', { 'golden-burst':'Golden particle burst', 'emerald-glow':'Emerald glow', 'royal-gold':'Royal gold celebration', 'legendary-fireworks':'Legendary fireworks' });
  }
  document.getElementById('bead-collection').addEventListener('click', equipFromCard);
  document.getElementById('effect-collection').addEventListener('click', equipFromCard);
  function equipFromCard(event) { const button = event.target.closest('[data-equip]'); if (!button) return; const [type, id] = button.dataset.equip.split(':'); if (equipReward(browserStorage(), type, id)) { renderRewards(); render(); } }

  function startPuzzle(puzzleId, dailyDate = null) {
    activePuzzle = getPuzzle(puzzleId);
    if (!activePuzzle) return;
    activeDailyDate = dailyDate;
    puzzleState = puzzlePosition(puzzleId);
    puzzleSolved = false;
    document.getElementById('puzzle-difficulty').textContent = activePuzzle.difficulty.toUpperCase();
    document.getElementById('puzzle-play-title').textContent = activePuzzle.title;
    document.getElementById('puzzle-play-prompt').textContent = activePuzzle.prompt;
    document.getElementById('puzzle-feedback').textContent = 'Choose a legal highlighted house.';
    document.getElementById('puzzle-hint').hidden = true;
    document.getElementById('puzzle-hint').textContent = '';
    document.getElementById('puzzle-hint-button').disabled = false;
    renderPuzzleBoard();
    activateScreen('puzzle-play-screen', 'play');
  }

  function renderPuzzleBoard() {
    if (!activePuzzle || !puzzleState) return;
    const legal = new Set(legalMoves(puzzleState));
    for (const [rowId, indices] of [['puzzle-north-pits', [11, 10, 9, 8, 7, 6]], ['puzzle-south-pits', [0, 1, 2, 3, 4, 5]]]) {
      const row = document.getElementById(rowId); row.replaceChildren();
      for (const index of indices) {
        const button = document.createElement('button'); button.type = 'button'; button.className = `puzzle-pit${legal.has(index) && !puzzleSolved ? ' puzzle-legal' : ''}`; button.dataset.pit = String(index);
        button.disabled = puzzleSolved || !legal.has(index);
        button.setAttribute('aria-label', `${capitalize(ownerOf(index))}, house ${index < 6 ? index + 1 : 12 - index}, ${puzzleState.pits[index]} seeds${legal.has(index) ? ', legal move' : ', not selectable'}`);
        const bed = document.createElement('span'); bed.className = 'puzzle-seed-bed'; bed.setAttribute('aria-hidden', 'true');
        for (let seedIndex = 0; seedIndex < Math.min(puzzleState.pits[index], 12); seedIndex += 1) { const seed = document.createElement('i'); seed.className = 'puzzle-seed'; bed.appendChild(seed); }
        const count = document.createElement('span'); count.className = 'puzzle-pit-count'; count.textContent = puzzleState.pits[index] ? String(puzzleState.pits[index]) : '';
        button.append(bed, count); row.appendChild(button);
      }
    }
  }

  function attemptPuzzleMove(source) {
    if (!activePuzzle || puzzleSolved) return;
    const answer = validatePuzzleMove(activePuzzle.id, puzzleState, source);
    const saved = recordPuzzleAttempt(browserStorage(), activePuzzle.id, { completed: answer.correct, dailyDate: activeDailyDate });
    if (answer.correct) {
      if (activeDailyDate) {
        const reward = recordDailyReward(browserStorage(), activeDailyDate);
        document.getElementById('puzzle-feedback').textContent = `Correct. ${answer.explanation}${reward.unlocked && reward.unlocked.length ? ` Unlocked: ${reward.unlocked.join(', ')}.` : ''}${saved && reward.ok ? '' : ' Progress could not be saved in this browser.'}`;
        renderRewards();
      }
      puzzleState = answer.state; puzzleSolved = true; renderPuzzleBoard();
      if (!activeDailyDate) document.getElementById('puzzle-feedback').textContent = `Correct. ${answer.explanation}${saved ? '' : ' Progress could not be saved in this browser.'}`;
      renderStatistics();
    } else {
      document.getElementById('puzzle-feedback').textContent = `${answer.error || answer.feedback}${saved ? '' : ' This attempt could not be saved.'}`;
    }
  }

  function addReviewBoardRows() {
    for (const [rowId, indices] of [['review-north-pits', [11, 10, 9, 8, 7, 6]], ['review-south-pits', [0, 1, 2, 3, 4, 5]]]) {
      const row = document.getElementById(rowId); row.replaceChildren();
      for (const index of indices) {
        const pit = document.createElement('span'); pit.className = 'puzzle-pit review-pit'; pit.dataset.pit = String(index);
        const count = document.createElement('span'); count.className = 'puzzle-pit-count'; pit.appendChild(count); row.appendChild(pit);
      }
    }
  }

  function openReview(record) {
    const replay = replayCompletedMatch(record);
    if (!replay.ok) { setMessage(replay.error, 'error'); return; }
    const captures = record.captures || replay.moves.reduce((total, move, index) => {
      total[move.player] += replay.states[index + 1].lastMove.capturedSeeds || 0;
      return total;
    }, { south: 0, north: 0 });
    reviewRecord = { ...record, captures };
    reviewTimeline = replay;
    reviewStep = 0;
    renderReview();
    activateScreen('review-screen', 'review');
  }

  function renderReview() {
    if (!reviewRecord || !reviewTimeline) return;
    document.getElementById('review-title').textContent = `${reviewRecord.mode === 'computer' ? 'Vs computer' : 'Two players'} · Match review`;
    document.getElementById('review-match-summary').textContent = `${reviewRecord.players.south} vs ${reviewRecord.players.north} · ${reviewRecord.moves.length} recorded moves · ${reviewRecord.date.slice(0, 10)}`;
    const state = reviewTimeline.states[reviewStep];
    for (let index = 0; index < 12; index += 1) {
      const pit = document.querySelector(`#review-${index < 6 ? 'south' : 'north'}-pits [data-pit="${index}"]`);
      const amount = reviewStep > reviewTimeline.moves.length && reviewRecord.endedByCycle ? reviewTimeline.finalState.pits[index] : state.pits[index];
      pit.querySelector('.puzzle-pit-count').textContent = amount ? String(amount) : '';
      pit.classList.toggle('review-last-move', !!state.lastMove && (state.lastMove.path.includes(index) || state.lastMove.captured.includes(index)));
      pit.setAttribute('aria-label', `${capitalize(ownerOf(index))}, house ${index < 6 ? index + 1 : 12 - index}, ${amount} seeds`);
    }
    const displayed = reviewStep > reviewTimeline.moves.length && reviewRecord.endedByCycle ? reviewTimeline.finalState : state;
    document.getElementById('review-south-score').textContent = `${reviewRecord.players.south} · ${displayed.scores.south} captured`;
    document.getElementById('review-north-score').textContent = `${reviewRecord.players.north} · ${displayed.scores.north} captured`;
    document.getElementById('review-turn').textContent = displayed.status === 'finished' ? displayed.winner === 'draw' ? 'Draw' : `${reviewRecord.players[displayed.winner]} wins` : `${reviewRecord.players[displayed.turn]} to move`;
    document.getElementById('review-previous').disabled = reviewStep === 0;
    document.getElementById('review-next').disabled = reviewStep >= reviewTimeline.states.length - 1;
    document.getElementById('review-step').textContent = reviewStep === 0 ? 'Starting position' : reviewStep > reviewTimeline.moves.length ? 'Agreed cycle settlement' : `Move ${reviewStep} of ${reviewTimeline.moves.length}`;
    const title = document.getElementById('review-analysis-title');
    const copy = document.getElementById('review-analysis-copy');
    const list = document.getElementById('review-analysis-list'); list.replaceChildren();
    if (reviewStep === 0) {
      title.textContent = 'Match result';
      copy.textContent = `${reviewRecord.winner === 'draw' ? 'Draw' : `${reviewRecord.players[reviewRecord.winner]} won`} ${reviewRecord.scores.south}–${reviewRecord.scores.north}. Captures by seat: South ${reviewRecord.captures.south}, North ${reviewRecord.captures.north}.`;
    } else if (reviewStep > reviewTimeline.moves.length) {
      title.textContent = 'Agreed cycle settlement';
      copy.textContent = 'The players ended a repeating cycle by agreement. Remaining seeds were settled by side according to the documented product rule.';
    } else {
      const move = reviewTimeline.moves[reviewStep - 1];
      const before = reviewTimeline.states[reviewStep - 1];
      const analysis = analyzeMove(before, move.pit);
      title.textContent = `Move ${reviewStep} · ${reviewRecord.players[move.player]} chose house ${move.pit < 6 ? move.pit + 1 : 12 - move.pit}`;
      copy.textContent = analysis.ok ? analysis.consequences.join(' ') : 'This move could not be analyzed from the saved position.';
      if (analysis.ok && analysis.strongerAlternatives.length) {
        const item = document.createElement('li');
        item.textContent = `The engine’s check of this move and one opponent reply ranks house ${analysis.strongerAlternatives[0].pit < 6 ? analysis.strongerAlternatives[0].pit + 1 : 12 - analysis.strongerAlternatives[0].pit} above this choice. This is a short estimate, not perfect play.`;
        list.appendChild(item);
      } else {
        const item = document.createElement('li'); item.textContent = 'No higher-scoring legal alternative was found by the same two-ply estimate.'; list.appendChild(item);
      }
    }
    document.getElementById('review-stats').textContent = `Final score ${reviewRecord.scores.south}–${reviewRecord.scores.north} · ${reviewRecord.moves.length} moves · ${reviewRecord.captures.south + reviewRecord.captures.north} total captured seeds.`;
  }

  function showVictory() {
    victoryShown = true;
    const title = document.getElementById('victory-title');
    const copy = document.getElementById('victory-copy');
    const winnerName = game.winner === 'draw' ? '' : match.players[game.winner].name;
    const humanLost = match.mode === 'computer' && game.winner === 'north';
    if (game.winner === 'draw') {
      title.textContent = 'A draw.';
      copy.textContent = 'Twenty-four seeds gathered on each side.';
    } else {
      title.textContent = humanLost ? 'Defeat.' : 'Victory.';
      copy.textContent = `${winnerName} wins with ${game.scores[game.winner]} seeds. A game well played.`;
    }
    if (!resultPersisted) copy.textContent += ' This result could not be saved in this browser; replay is available only until you leave this page.';
    document.getElementById('victory-review').disabled = !currentCompletedRecord || !replayCompletedMatch(currentCompletedRecord).ok;
    playSound(game.winner === 'draw' ? 'draw' : humanLost ? 'defeat' : 'victory');
    victory.hidden = false;
    document.getElementById('victory-restart').focus();
  }

  function restart() {
    cancelSowingAnimation(false, false);
    if (announcementTimer) clearTimeout(announcementTimer);
    match = createMatch(match.mode, { south: match.players.south.name, north: match.players.north.name }, match.difficulty);
    game = match.state;
    resultRecorded = false;
    resultPersisted = true;
    currentCompletedRecord = null;
    aiPending = false;
    if (aiTimer) clearTimeout(aiTimer);
    victoryShown = false;
    coachMode = false;
    coachAnalysis = null;
    document.getElementById('coach-panel').hidden = true;
    document.getElementById('coach-button').setAttribute('aria-pressed', 'false');
    victory.hidden = true;
    render();
    pitButtons.get(0).focus();
  }

  function activateScreen(next, action) {
    currentScreen = transitionScreen(currentScreen, action);
    const destinations = { menu: 'menu-screen', setup: 'setup-screen', statistics: 'statistics-screen', history: 'history-screen', settings: 'settings-screen', puzzles: 'puzzles-screen', rewards: 'rewards-screen', account: 'account-screen', puzzle: 'puzzle-play-screen', review: 'review-screen' };
    Object.values(destinations).forEach((id) => { document.getElementById(id).hidden = id !== destinations[currentScreen]; });
    document.getElementById('tutorial-screen').hidden = currentScreen !== 'tutorial';
    document.getElementById('game-app').hidden = currentScreen !== 'game';
    if (currentScreen === 'statistics') renderStatistics();
    if (currentScreen === 'history') renderHistory();
    if (currentScreen === 'puzzles') renderPuzzleList();
    if (currentScreen === 'rewards') renderRewards();
    if (currentScreen === 'review') renderReview();
    if (currentScreen === 'menu') {
      document.getElementById('game-shell').hidden = false;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    const focusTargets = {
      menu: 'menu-play', setup: document.querySelector('.mode-card.selected'),
      statistics: document.querySelector('#statistics-screen .utility-back'),
      history: document.querySelector('#history-screen .utility-back'),
      settings: document.querySelector('#settings-screen .utility-back'),
      rewards: document.querySelector('#rewards-screen .back-link'),
      account: 'account-back',
      tutorial: 'tutorial-next',
      puzzles: 'daily-start', puzzle: 'puzzle-hint-button', review: 'review-back'
    };
    const focusTarget = focusTargets[currentScreen];
    if (typeof focusTarget === 'string') document.getElementById(focusTarget).focus();
    else if (focusTarget) focusTarget.focus();
  }

  function startMatch() {
    cancelSowingAnimation(false, false);
    if (aiTimer) clearTimeout(aiTimer);
    aiPending = false;
    match = createMatch(selectedMode, {
      south: document.getElementById('south-player-input').value,
      north: document.getElementById('north-player-input').value
    }, document.getElementById('ai-difficulty').value);
    game = match.state;
    resultRecorded = false;
    victoryShown = false;
    aiPending = false;
    victory.hidden = true;
    document.getElementById('game-shell').hidden = false;
    document.getElementById('game-app').hidden = false;
    document.getElementById('menu-screen').hidden = true;
    document.getElementById('setup-screen').hidden = true;
    currentScreen = 'game';
    render();
    pitButtons.get(0).focus();
  }

  addReviewBoardRows();

  const welcomeScreen = document.getElementById('welcome-screen');
  const openWelcomeAccount = (view) => {
    welcomeScreen.hidden = true;
    document.getElementById('menu-screen').hidden = true;
    document.getElementById('account-screen').hidden = false;
    const choice = document.getElementById(view === 'signin' ? 'show-signin' : 'show-create-account');
    choice.click();
    document.getElementById(view === 'signin' ? 'signin-identifier' : 'create-username').focus();
  };
  document.getElementById('welcome-signin').addEventListener('click', () => openWelcomeAccount('signin'));
  document.getElementById('welcome-create-account').addEventListener('click', () => openWelcomeAccount('create'));
  document.getElementById('welcome-guest').addEventListener('click', () => {
    document.getElementById('show-guest-warning').click();
  });
  document.getElementById('guest-warning-continue').addEventListener('click', () => {
    welcomeScreen.hidden = true;
  });

  document.getElementById('menu-play').addEventListener('click', () => activateScreen('setup-screen', 'play'));
  document.getElementById('menu-puzzles').addEventListener('click', () => activateScreen('puzzles-screen', 'puzzles'));
  document.getElementById('puzzles-back').addEventListener('click', () => activateScreen('menu-screen', 'back'));
  document.getElementById('puzzle-back').addEventListener('click', () => activateScreen('puzzles-screen', 'back'));
  document.getElementById('puzzle-back-list').addEventListener('click', () => activateScreen('puzzles-screen', 'back'));
  document.getElementById('puzzle-hint-button').addEventListener('click', () => {
    if (!activePuzzle) return;
    const saved = recordPuzzleHint(browserStorage(), activePuzzle.id);
    const hint = document.getElementById('puzzle-hint');
    hint.textContent = `${activePuzzle.hint}${saved ? '' : ' Hint usage could not be saved in this browser.'}`;
    hint.hidden = false;
    document.getElementById('puzzle-hint-button').disabled = true;
  });
  document.getElementById('puzzle-retry').addEventListener('click', () => {
    if (!activePuzzle) return;
    puzzleState = puzzlePosition(activePuzzle.id); puzzleSolved = false;
    document.getElementById('puzzle-feedback').textContent = 'Position reset. Choose a legal highlighted house.';
    renderPuzzleBoard();
  });
  for (const rowId of ['puzzle-north-pits', 'puzzle-south-pits']) {
    document.getElementById(rowId).addEventListener('click', (event) => {
      const pit = event.target.closest('.puzzle-pit');
      if (pit && !pit.disabled) attemptPuzzleMove(Number(pit.dataset.pit));
    });
  }
  document.getElementById('coach-button').addEventListener('click', () => {
    coachMode = !coachMode;
    document.getElementById('coach-panel').hidden = !coachMode;
    document.getElementById('coach-play').disabled = true;
    document.getElementById('coach-copy').textContent = coachMode ? 'Choose any highlighted legal house to see its consequences and compare alternatives.' : '';
    document.getElementById('coach-consequences').replaceChildren();
    document.getElementById('coach-alternatives').replaceChildren();
    document.getElementById('coach-button').setAttribute('aria-pressed', String(coachMode));
  });
  document.getElementById('coach-play').addEventListener('click', () => {
    if (!coachAnalysis || !coachAnalysis.ok) return;
    const source = coachAnalysis.source;
    coachMode = false; coachAnalysis = null;
    document.getElementById('coach-panel').hidden = true;
    document.getElementById('coach-button').setAttribute('aria-pressed', 'false');
    play(source);
  });
  document.getElementById('coach-close').addEventListener('click', () => {
    coachMode = false; coachAnalysis = null;
    document.getElementById('coach-panel').hidden = true;
    document.getElementById('coach-button').setAttribute('aria-pressed', 'false');
  });
  document.getElementById('review-previous').addEventListener('click', () => { reviewStep = Math.max(0, reviewStep - 1); renderReview(); });
  document.getElementById('review-next').addEventListener('click', () => { reviewStep = Math.min(reviewTimeline.states.length - 1, reviewStep + 1); renderReview(); });
  document.getElementById('review-back').addEventListener('click', () => activateScreen('history-screen', 'back'));
  document.getElementById('victory-review').addEventListener('click', () => {
    if (currentCompletedRecord) openReview(currentCompletedRecord);
  });
  document.getElementById('setup-back').addEventListener('click', () => activateScreen('menu-screen', 'back'));
  document.getElementById('start-game').addEventListener('click', startMatch);
  document.querySelectorAll('.mode-card').forEach((card) => card.addEventListener('click', () => {
    selectedMode = card.dataset.mode;
    document.querySelectorAll('.mode-card').forEach((option) => {
      const selected = option === card;
      option.classList.toggle('selected', selected);
      option.setAttribute('aria-pressed', String(selected));
    });
    const againstComputer = selectedMode === 'computer';
    document.getElementById('north-name-field').hidden = againstComputer;
    document.getElementById('difficulty-field').hidden = !againstComputer;
  }));
  document.getElementById('menu-statistics').addEventListener('click', () => activateScreen('statistics-screen', 'statistics'));
  document.getElementById('menu-history').addEventListener('click', () => activateScreen('history-screen', 'history'));
  document.getElementById('menu-settings').addEventListener('click', () => activateScreen('settings-screen', 'settings'));
  document.getElementById('menu-rewards').addEventListener('click', () => activateScreen('rewards-screen', 'rewards'));
  document.getElementById('menu-account').addEventListener('click', () => activateScreen('account-screen', 'account'));
  document.getElementById('account-back').addEventListener('click', () => activateScreen('menu-screen', 'back'));
  document.getElementById('rewards-back').addEventListener('click', () => activateScreen('menu-screen', 'back'));
  document.querySelectorAll('.utility-back').forEach((button) => button.addEventListener('click', () => activateScreen('menu-screen', 'back')));
  document.getElementById('clear-history').addEventListener('click', () => {
    if (!window.confirm('Clear all saved match history and statistics from this device?')) return;
    const storage = browserStorage();
    clearMatchHistory(storage);
    try { if (storage) storage.removeItem('oware.statistics.v1'); } catch (_) { /* History clearing remains safe when storage is limited. */ }
    renderHistory();
    renderStatistics();
  });
  const motionSetting = document.getElementById('motion-setting');
  const musicSetting = document.getElementById('music-setting');
  const sfxSetting = document.getElementById('sfx-setting');
  const musicVolume = document.getElementById('music-volume');
  const sfxVolume = document.getElementById('sfx-volume');
  const sowingSpeed = document.getElementById('sowing-speed');
  const persistPreferences = () => saveSettings(browserStorage(), preferences);
  try {
    const storage = browserStorage();
    if (storage && !storage.getItem(SETTINGS_KEY) && storage.getItem('oware.seed-motion') === 'off') preferences.animationsEnabled = false;
  } catch (_) { /* Use defaults if storage is unavailable. */ }
  motionSetting.checked = preferences.animationsEnabled;
  musicSetting.checked = preferences.musicEnabled;
  sfxSetting.checked = preferences.sfxEnabled;
  sowingSpeed.value = preferences.sowingSpeed;
  musicVolume.value = String(preferences.musicVolume);
  sfxVolume.value = String(preferences.sfxVolume);
  document.getElementById('music-volume-value').textContent = `${Math.round(preferences.musicVolume * 100)}%`;
  document.getElementById('sfx-volume-value').textContent = `${Math.round(preferences.sfxVolume * 100)}%`;
  motionSetting.addEventListener('change', () => {
    preferences.animationsEnabled = motionSetting.checked;
    document.getElementById('game-app').classList.toggle('motion-disabled', !preferences.animationsEnabled);
    persistPreferences();
    if (!preferences.animationsEnabled && sowing) {
      cancelSowingAnimation(true);
      if (currentScreen === 'game' && game.status === 'playing' && match.mode === 'computer' && game.turn === 'north') scheduleAI();
    }
  });
  try {
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finishForReducedMotion = (event) => {
      if (!event.matches || !sowing) return;
      cancelSowingAnimation(true);
      if (currentScreen === 'game' && game.status === 'playing' && match.mode === 'computer' && game.turn === 'north') scheduleAI();
    };
    if (reducedMotionQuery.addEventListener) reducedMotionQuery.addEventListener('change', finishForReducedMotion);
    else if (reducedMotionQuery.addListener) reducedMotionQuery.addListener(finishForReducedMotion);
  } catch (_) { /* CSS and the initial motion check still honor supported preferences. */ }
  sowingSpeed.addEventListener('change', () => { preferences.sowingSpeed = sowingSpeed.value; persistPreferences(); });
  musicSetting.addEventListener('change', () => {
    preferences.musicEnabled = musicSetting.checked;
    persistPreferences();
    if (preferences.musicEnabled) startMusic(); else stopMusic();
  });
  sfxSetting.addEventListener('change', () => { preferences.sfxEnabled = sfxSetting.checked; persistPreferences(); });
  musicVolume.addEventListener('input', () => {
    preferences.musicVolume = Number(musicVolume.value);
    document.getElementById('music-volume-value').textContent = `${Math.round(preferences.musicVolume * 100)}%`;
    persistPreferences();
  });
  sfxVolume.addEventListener('input', () => {
    preferences.sfxVolume = Number(sfxVolume.value);
    document.getElementById('sfx-volume-value').textContent = `${Math.round(preferences.sfxVolume * 100)}%`;
    persistPreferences();
  });
  document.getElementById('game-app').classList.toggle('motion-disabled', !motionSetting.checked);
  const tutorialLessons = [
    { ...TUTORIAL_LESSONS[0], kicker: 'THE BOARD', copy: 'Oware has 12 houses: six belong to South and six to North. Four seeds begin in every house, for 48 in all. The aim is to collect more seeds than your opponent. South opens in this digital game.', prompt: 'Look around the board, then choose Next lesson.' },
    { ...TUTORIAL_LESSONS[1], kicker: 'ONE SEED AT A TIME', copy: 'On your turn, choose a non-empty house on your side and lift every seed from it. Sow counterclockwise, one seed into each following house. The house labels and glow mark the suggested move.', prompt: 'Choose the glowing house 1 on South’s side, or watch the demonstration.', move: 0 },
    { ...TUTORIAL_LESSONS[2], kicker: 'AROUND THE BOARD', copy: 'When a handful is large enough to make a full circuit, sowing continues around the board. If the path comes back to the source house, skip that house and continue into the next one. Captured-seed scores are not houses on the sowing path.', prompt: 'This legal position has 13 seeds in house 1. Select it to follow every landing.', move: 0 },
    { ...TUTORIAL_LESSONS[3], kicker: 'THE LAST SEED', copy: 'A capture starts only when your final sown seed lands in an opponent’s house and leaves exactly 2 or 3 seeds there. Then capture backward through consecutive opponent houses holding 2 or 3, at most five houses. Captures stop at your side or at any other count. Seeds on your own side are not captured.', prompt: 'Choose the glowing house 6 to sow four seeds and see the backward capture.', move: 5 },
    { ...TUTORIAL_LESSONS[4], kicker: 'A FAIR TURN', copy: 'You may make a move that captures nothing. But if your opponent’s side is empty, you must feed at least one seed to that side whenever a feeding move exists. The engine highlights only legal moves in this position.', prompt: 'House 1 cannot feed North; house 6 is the only legal move. Try the empty-side rule.', move: 5 },
    { ...TUTORIAL_LESSONS[5], kicker: 'A CAPTURE THAT MUST STAND DOWN', copy: 'A move that would capture every seed from the opponent’s side is a void grand slam: the move remains legal, but no seeds are captured. A game with no possible feeding move ends and awards remaining seeds to the side where they lie. A repeating cycle ends only by mutual agreement here.', prompt: 'Select house 6. Its final seed makes a 2, but that would take every North seed, so the capture is void.', move: 5 },
    { ...TUTORIAL_LESSONS[6], kicker: 'THE HARVEST', copy: 'Capture 25 or more seeds to win immediately. If both players finish on 24, the result is a draw. When both players agree to end a repeating cycle, this game awards each side the seeds remaining in its territory.', prompt: 'Watch the capture reach 25 for a win. You can also demonstrate an agreed cycle draw.', move: 5 }
  ];
  let tutorialStep = 0;
  let tutorialProgressState = { index: 0, completed: [] };
  let tutorialGame = createGame();
  let tutorialVisualPits = null;
  let tutorialVisualScores = null;
  let tutorialAnimating = false;
  let tutorialEpoch = 0;
  let activeTutorialFlight = null;
  const tutorialPitButtons = new Map();
  const tutorialSeedNodes = [];
  const tutorialSeedFlightLayer = flightLayer;
  const tutorialBedNodes = new Map();
  const tutorialCountNodes = new Map();
  const tutorialScoreNodes = { south: document.getElementById('tutorial-south-score'), north: document.getElementById('tutorial-north-score') };
  const tutorialScoreSeedNodes = { south: document.getElementById('tutorial-south-score-seeds'), north: document.getElementById('tutorial-north-score-seeds') };

  for (const index of [...Array.from({ length: 6 }, (_, pit) => 11 - pit), ...Array.from({ length: 6 }, (_, pit) => pit)]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tutorial-pit';
    button.dataset.pit = String(index);
    button.innerHTML = '<span class="tutorial-seed-bed"></span><span class="tutorial-pit-count"></span><span class="tutorial-pit-number"></span>';
    button.setAttribute('aria-label', `${capitalize(ownerOf(index))} practice pit`);
    button.addEventListener('click', () => playTutorialPit(index, false));
    tutorialPitButtons.set(index, button);
    tutorialBedNodes.set(index, button.querySelector('.tutorial-seed-bed'));
    tutorialCountNodes.set(index, button.querySelector('.tutorial-pit-count'));
    button.querySelector('.tutorial-pit-number').textContent = String(index < 6 ? index + 1 : 12 - index);
    document.getElementById(index < 6 ? 'tutorial-south-pits' : 'tutorial-north-pits').appendChild(button);
  }
  for (let index = 0; index < SEED_TOTAL; index += 1) {
    const bead = document.createElement('i');
    bead.className = 'tutorial-seed';
    bead.setAttribute('aria-hidden', 'true');
    tutorialSeedNodes.push(bead);
  }

  function tutorialScenario(step) { return tutorialPosition(tutorialLessons[step].id); }

  function tutorialAnimationAllowed() { return animationEnabled(); }

  function renderTutorialBoard(state = tutorialVisualPits ? { pits: tutorialVisualPits, scores: tutorialVisualScores } : tutorialGame) {
    const lesson = tutorialLessons[tutorialStep];
    const legal = new Set(legalMoves(tutorialGame));
    tutorialPitButtons.forEach((button, index) => {
      const count = state.pits[index];
      const legalMove = legal.has(index);
      button.classList.toggle('tutorial-legal', legalMove && !tutorialAnimating);
      button.classList.toggle('tutorial-highlight', lesson.move === index && tutorialGame.status === 'playing');
      button.disabled = tutorialAnimating || tutorialGame.status !== 'playing' || !legalMove || lesson.move === undefined;
      tutorialCountNodes.get(index).textContent = count ? String(count) : '';
      button.setAttribute('aria-label', `${capitalize(ownerOf(index))}, house ${index < 6 ? index + 1 : 12 - index}, ${count} seeds${legalMove ? ', legal move' : ', not a legal move'}${lesson.move === index ? ', lesson move' : ''}`);
    });
    for (const player of ['south', 'north']) {
      const score = state.scores[player];
      tutorialScoreNodes[player].textContent = String(score).padStart(2, '0');
    }
    if (!tutorialAnimating) {
      tutorialSeedNodes.forEach((seed) => seed.classList.remove('tutorial-seed-flight'));
      for (const bed of tutorialBedNodes.values()) bed.replaceChildren();
      for (const wells of Object.values(tutorialScoreSeedNodes)) wells.replaceChildren();
      let cursor = 0;
      for (let pit = 0; pit < PIT_COUNT; pit += 1) {
        for (let count = 0; count < tutorialGame.pits[pit]; count += 1) tutorialBedNodes.get(pit).appendChild(tutorialSeedNodes[cursor++]);
      }
      for (const player of ['south', 'north']) {
        for (let count = 0; count < tutorialGame.scores[player]; count += 1) {
          tutorialScoreSeedNodes[player].appendChild(tutorialSeedNodes[cursor++]);
        }
      }
    }
    document.getElementById('tutorial-turn').textContent = tutorialGame.status === 'finished' ? tutorialGame.winner === 'draw' ? 'Draw' : `${capitalize(tutorialGame.winner)} wins` : `${capitalize(tutorialGame.turn)} to move`;
  }

  function resetTutorialPosition(step = tutorialStep) {
    tutorialEpoch += 1;
    if (activeTutorialFlight) activeTutorialFlight.finish();
    activeTutorialFlight = null;
    tutorialAnimating = false;
    tutorialVisualPits = null;
    tutorialVisualScores = null;
    tutorialPitButtons.forEach((button) => button.classList.remove('tutorial-drop-target'));
    tutorialGame = tutorialScenario(step);
    renderTutorialBoard();
  }

  function setTutorialStep(step, action = 'next') {
    const nextProgress = transitionTutorial({ ...tutorialProgressState, index: tutorialStep }, action, tutorialLessons.length);
    if (nextProgress.finished) { showTutorialCompletion(); return; }
    tutorialProgressState = nextProgress;
    tutorialStep = nextProgress.index;
    resetTutorialPosition(tutorialStep);
    const lesson = tutorialLessons[tutorialStep];
    document.getElementById('tutorial-progress').textContent = `LESSON ${tutorialStep + 1} OF ${tutorialLessons.length}`;
    document.getElementById('tutorial-progress-fill').style.width = `${((tutorialStep + 1) / tutorialLessons.length) * 100}%`;
    document.getElementById('tutorial-title').textContent = lesson.title;
    document.getElementById('tutorial-kicker').textContent = lesson.kicker;
    document.getElementById('tutorial-copy').textContent = lesson.copy;
    document.getElementById('tutorial-prompt').textContent = lesson.prompt;
    document.getElementById('tutorial-feedback').textContent = tutorialStep === 0 ? 'The starting board has 48 seeds, four in every house.' : 'Choose the glowing house or watch the demonstration.';
    document.getElementById('tutorial-previous').disabled = tutorialStep === 0;
    document.getElementById('tutorial-skip').textContent = tutorialStep === tutorialLessons.length - 1 ? 'Finish tutorial' : 'Skip lesson';
    document.getElementById('tutorial-next').textContent = tutorialStep === tutorialLessons.length - 1 ? 'Finish tutorial →' : 'Next lesson →';
    document.getElementById('tutorial-demo').hidden = lesson.move === undefined;
    document.getElementById('tutorial-ending-draw').hidden = tutorialStep !== tutorialLessons.length - 1;
    document.getElementById('tutorial-completion').hidden = true;
    document.querySelector('.tutorial-layout').hidden = false;
    document.querySelector('.tutorial-controls').hidden = false;
    renderTutorialBoard();
  }

  function tutorialFlight(seed, from, target, token) {
    if (!tutorialAnimationAllowed()) { target.appendChild(seed); return Promise.resolve(true); }
    const fromRect = from.getBoundingClientRect();
    const toRect = target.getBoundingClientRect();
    const dx = toRect.left + toRect.width / 2 - (fromRect.left + fromRect.width / 2);
    const dy = toRect.top + toRect.height / 2 - (fromRect.top + fromRect.height / 2);
    seed.style.position = 'fixed'; seed.style.left = `${fromRect.left + fromRect.width / 2 - 4}px`; seed.style.top = `${fromRect.top + fromRect.height / 2 - 5}px`;
    seed.style.margin = '0'; seed.style.zIndex = '30'; seed.style.transition = 'none'; seed.style.transform = 'translate3d(0,0,0)';
    seed.classList.add('tutorial-seed-flight');
    tutorialSeedFlightLayer.appendChild(seed);
    const duration = sowTravelDuration();
    return new Promise((resolve) => {
      let settled = false;
      let timer;
      const finish = (arrived) => {
        if (settled) return;
        settled = true; clearTimeout(timer); seed.removeEventListener('transitionend', onEnd);
        if (activeTutorialFlight && activeTutorialFlight.seed === seed) activeTutorialFlight = null;
        seed.removeAttribute('style'); seed.classList.remove('tutorial-seed-flight');
        if (arrived && token === tutorialEpoch) target.appendChild(seed);
        resolve(arrived);
      };
      const onEnd = (event) => { if (event.target === seed && event.propertyName === 'transform') finish(true); };
      activeTutorialFlight = { seed, finish: () => finish(false) };
      requestAnimationFrame(() => {
        if (token !== tutorialEpoch) { finish(false); return; }
        seed.addEventListener('transitionend', onEnd);
        seed.style.transition = `transform ${duration}ms cubic-bezier(.22,.72,.28,1)`;
        seed.style.transform = `translate3d(${dx}px,${dy}px,0) rotate(12deg) scale(.82)`;
        timer = setTimeout(() => finish(true), duration + 120);
      });
    });
  }

  async function runTutorialMove(source, demo) {
    if (tutorialAnimating) return;
    const lesson = tutorialLessons[tutorialStep];
    const feedback = document.getElementById('tutorial-feedback');
    if (source !== lesson.move) {
      const actual = applyMove(tutorialGame, source);
      feedback.textContent = actual.ok ? `That is a legal move, but it doesn’t demonstrate this lesson. Restart the lesson and try house ${lesson.move < 6 ? lesson.move + 1 : 12 - lesson.move}.` : actual.error;
      return;
    }
    const result = applyMove(tutorialGame, source);
    if (!result.ok) { feedback.textContent = result.error; return; }
    const next = result.state;
    const token = ++tutorialEpoch;
    tutorialAnimating = true;
    tutorialVisualPits = tutorialGame.pits.slice();
    tutorialVisualScores = { ...tutorialGame.scores };
    feedback.textContent = 'Lift the seeds, then follow each one around the board…';
    renderTutorialBoard();
    const sequence = next.lastMove.path;
    const sequenceResult = await runSowingSequence(sequence, async (destination, step) => {
      if (token !== tutorialEpoch) return;
      const from = tutorialBedNodes.get(source);
      const seed = from.lastElementChild;
      if (!seed) return;
      const sourceRect = tutorialPitButtons.get(source);
      tutorialVisualPits[source] -= 1;
      tutorialCountNodes.get(source).textContent = tutorialVisualPits[source] || '';
      feedback.textContent = `Seed ${step + 1} of ${sequence.length}: counterclockwise into house ${destination < 6 ? destination + 1 : 12 - destination}.`;
      tutorialPitButtons.get(destination).classList.add('tutorial-drop-target');
      const arrived = await tutorialFlight(seed, sourceRect, tutorialBedNodes.get(destination), token);
      tutorialPitButtons.get(destination).classList.remove('tutorial-drop-target');
      if (!arrived || token !== tutorialEpoch) return;
      tutorialVisualPits[destination] += 1;
      tutorialCountNodes.get(destination).textContent = tutorialVisualPits[destination];
      playSound('sow');
      await wait(70);
    }, () => token === tutorialEpoch);
    if (!sequenceResult.completed || token !== tutorialEpoch) return;
    if (next.lastMove.captured.length) {
      feedback.textContent = `Sowing is complete. Capturing ${next.lastMove.capturedSeeds} seeds backward from the final house…`;
      playSound('capture');
      for (const pit of next.lastMove.captured) {
        while (tutorialVisualPits[pit] > 0) {
          const seed = tutorialBedNodes.get(pit).lastElementChild;
          tutorialVisualPits[pit] -= 1;
          tutorialCountNodes.get(pit).textContent = tutorialVisualPits[pit] || '';
          const arrived = await tutorialFlight(seed, tutorialPitButtons.get(pit), tutorialScoreSeedNodes[next.lastMove.player], token);
          if (!arrived || token !== tutorialEpoch) return;
          tutorialVisualScores[next.lastMove.player] += 1;
          tutorialScoreNodes[next.lastMove.player].textContent = String(tutorialVisualScores[next.lastMove.player]).padStart(2, '0');
          await wait(55);
        }
      }
    }
    tutorialGame = next;
    tutorialVisualPits = null;
    tutorialVisualScores = null;
    tutorialAnimating = false;
    renderTutorialBoard();
    feedback.textContent = next.lastMove.grandSlamVoided ? 'Correct: the move is legal, but the capture is void because it would take every seed from North.' : next.status === 'finished' ? next.winner === 'draw' ? 'The agreed cycle settles at 24 seeds each: a draw.' : `${capitalize(next.winner)} reaches ${next.scores[next.winner]} seeds and wins immediately.` : next.lastMove.capturedSeeds ? `Captured ${next.lastMove.capturedSeeds} seeds. It is now ${capitalize(next.turn)}’s turn.` : `Move complete. The turn passes to ${capitalize(next.turn)}.`;
    if (demo) {
      await wait(1100);
      if (token === tutorialEpoch) resetTutorialPosition(tutorialStep);
    }
  }

  function playTutorialPit(index, demo = false) {
    if (tutorialStep === 0 || tutorialAnimating) return;
    runTutorialMove(index, demo).catch(() => {
      if (tutorialAnimating) { tutorialAnimating = false; resetTutorialPosition(tutorialStep); }
    });
  }

  function runTutorialEndingDemo() {
    if (tutorialAnimating || tutorialStep !== tutorialLessons.length - 1) return;
    const state = tutorialPosition('ending-draw');
    const ended = endCycleByAgreement(state);
    if (!ended.ok) return;
    tutorialGame = ended.state;
    renderTutorialBoard();
    document.getElementById('tutorial-feedback').textContent = `With mutual agreement to end the cycle, the board is settled ${ended.state.scores.south}–${ended.state.scores.north}: a draw.`;
  }

  function showTutorialCompletion() {
    document.getElementById('tutorial-progress').textContent = 'LESSONS COMPLETE';
    document.getElementById('tutorial-progress-fill').style.width = '100%';
    document.querySelector('.tutorial-layout').hidden = true;
    document.querySelector('.tutorial-controls').hidden = true;
    document.getElementById('tutorial-completion').hidden = false;
    try { window.localStorage.setItem('oware.tutorial.completed.v1', 'true'); } catch (_) { /* Completion is still shown if storage is unavailable. */ }
    document.getElementById('tutorial-practice').focus();
  }

  document.getElementById('menu-learn').addEventListener('click', () => {
    activateScreen('tutorial-screen', 'learn');
    tutorialProgressState = { index: 0, completed: [] };
    setTutorialStep(0, 'restart');
  });
  document.getElementById('tutorial-menu').addEventListener('click', () => { resetTutorialPosition(); activateScreen('menu-screen', 'back'); });
  document.getElementById('tutorial-previous').addEventListener('click', () => setTutorialStep(tutorialStep - 1, 'back'));
  document.getElementById('tutorial-next').addEventListener('click', () => setTutorialStep(tutorialStep, 'next'));
  document.getElementById('tutorial-skip').addEventListener('click', () => setTutorialStep(tutorialStep, 'skip'));
  document.getElementById('tutorial-restart').addEventListener('click', () => {
    tutorialProgressState = transitionTutorial({ ...tutorialProgressState, index: tutorialStep }, 'restart', tutorialLessons.length);
    resetTutorialPosition(tutorialStep);
    document.getElementById('tutorial-feedback').textContent = tutorialStep === 0 ? 'The starting board has 48 seeds, four in every house.' : 'Lesson restarted. Choose the glowing house or watch the demonstration.';
  });
  document.getElementById('tutorial-demo').addEventListener('click', () => {
    if (tutorialStep === tutorialLessons.length - 1) { playTutorialPit(5, true); return; }
    playTutorialPit(tutorialLessons[tutorialStep].move, true);
  });
  document.getElementById('tutorial-practice').addEventListener('click', () => {
    selectedMode = 'computer';
    document.querySelectorAll('.mode-card').forEach((card) => {
      const selected = card.dataset.mode === 'computer';
      card.classList.toggle('selected', selected);
      card.setAttribute('aria-pressed', String(selected));
    });
    document.getElementById('north-name-field').hidden = true;
    document.getElementById('difficulty-field').hidden = false;
    activateScreen('setup-screen', 'practice');
  });
  document.getElementById('tutorial-finish-menu').addEventListener('click', () => activateScreen('menu-screen', 'back'));
  document.getElementById('tutorial-ending-draw')?.addEventListener('click', runTutorialEndingDemo);
  document.getElementById('home-link').addEventListener('click', (event) => {
    event.preventDefault();
    cancelSowingAnimation(true);
    if (aiTimer) clearTimeout(aiTimer);
    aiPending = false;
    victory.hidden = true;
    currentScreen = 'menu';
    document.getElementById('game-app').hidden = true;
    document.getElementById('game-shell').hidden = false;
    document.getElementById('menu-screen').hidden = false;
    document.getElementById('menu-play').focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  document.getElementById('result-menu').addEventListener('click', () => {
    cancelSowingAnimation(true);
    if (aiTimer) clearTimeout(aiTimer);
    aiPending = false;
    currentScreen = 'menu';
    victory.hidden = true;
    document.getElementById('game-app').hidden = true;
    document.getElementById('menu-screen').hidden = false;
    document.getElementById('menu-play').focus();
    renderStatistics();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // One listener for the board keeps event setup small and supports future pits.
  southPits.addEventListener('click', (event) => {
    const pit = event.target.closest('.pit');
    if (pit && southPits.contains(pit)) play(Number(pit.dataset.pit));
  });
  northPits.addEventListener('click', (event) => {
    const pit = event.target.closest('.pit');
    if (pit && northPits.contains(pit)) play(Number(pit.dataset.pit));
  });

  function handlePitKeydown(event) {
    const button = event.target.closest('.pit');
    if (!button) return;
    const index = Number(button.dataset.pit);
    let destination = index;
    if (event.key === 'ArrowLeft') destination = index < 6 ? Math.max(0, index - 1) : Math.min(11, index + 1);
    else if (event.key === 'ArrowRight') destination = index < 6 ? Math.min(5, index + 1) : Math.max(6, index - 1);
    else if (event.key === 'ArrowUp' && index < 6) destination = 11 - index;
    else if (event.key === 'ArrowDown' && index >= 6) destination = 11 - index;
    else return;
    event.preventDefault();
    const next = pitButtons.get(destination);
    if (next && !next.disabled) next.focus();
  }
  southPits.addEventListener('keydown', handlePitKeydown);
  northPits.addEventListener('keydown', handlePitKeydown);

  document.addEventListener('click', (event) => {
    const control = event.target.closest('button, a');
    if (!control) return;
    if (!control.matches('.pit, .tutorial-pit')) playSound('ui');
    if (preferences.musicEnabled) startMusic();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopMusic();
      if (audioContext && audioContext.state === 'running') audioContext.suspend().catch(() => {});
    } else if (preferences.musicEnabled) startMusic();
  });

  document.getElementById('restart-button').addEventListener('click', restart);
  document.getElementById('victory-restart').addEventListener('click', restart);
  document.getElementById('rules-button').addEventListener('click', () => document.getElementById('how-to-play').scrollIntoView({ behavior: 'smooth' }));
  document.getElementById('cycle-button').addEventListener('click', () => {
    if (game.status !== 'playing' || sowing || aiPending) return;
    const accepted = window.confirm('Both players agree that the game is repeating in a cycle? Each player will keep the seeds on their own side, and the game will end.');
    if (!accepted) return;
    const result = endCycleByAgreement(game);
    if (result.ok) { game = result.state; render(); }
  });
  render();
})(typeof globalThis !== 'undefined' ? globalThis : window);
