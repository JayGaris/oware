'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../game.js');
const auth = require('../auth-core.js');

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
}

function position(pits, scores = { south: 0, north: 0 }, turn = 'south') {
  return { pits, scores, turn, status: 'playing', winner: null, lastMove: null, message: '' };
}

test('starts with twelve pits and four seeds in each', () => {
  const state = game.createGame();
  assert.equal(state.pits.length, 12);
  assert.deepEqual(state.pits, Array(12).fill(4));
  assert.equal(game.seedTotal(state), 48);
  assert.equal(state.turn, 'south');
});

test('sows one seed per pit and preserves all 48 seeds', () => {
  const result = game.applyMove(game.createGame(), 0);
  assert.equal(result.ok, true);
  assert.deepEqual(result.state.pits, [0, 5, 5, 5, 5, 4, 4, 4, 4, 4, 4, 4]);
  assert.equal(result.state.turn, 'north');
  assert.equal(game.seedTotal(result.state), 48);
});

test('skips the source pit each time sowing loops around', () => {
  const pits = Array(12).fill(0);
  pits[0] = 13;
  pits[7] = 2;
  const result = game.applyMove(position(pits, { south: 16, north: 17 }), 0);
  assert.equal(result.ok, true);
  assert.equal(result.state.pits[0], 0);
  assert.equal(result.state.pits[1], 2);
  assert.equal(result.state.pits[11], 1);
  assert.equal(game.seedTotal(result.state), 48);
});

test('captures final 2/3 pits and consecutive preceding opponent pits', () => {
  const pits = Array(12).fill(0);
  pits[0] = 39;
  pits[5] = 4;
  pits[6] = 1;
  pits[7] = 1;
  pits[8] = 1;
  pits[9] = 1;
  pits[10] = 1; // One seed remains on the opponent row, so this is not a grand slam.
  const result = game.applyMove(position(pits), 5);
  assert.equal(result.ok, true);
  assert.deepEqual(result.state.lastMove.captured, [9, 8, 7, 6]);
  assert.equal(result.state.scores.south, 8);
  assert.equal(result.state.pits.slice(6, 10).reduce((a, b) => a + b, 0), 0);
  assert.equal(game.seedTotal(result.state), 48);
});

test('does not capture when a move would take every seed from opponent row', () => {
  const pits = Array(12).fill(0);
  pits[0] = 46;
  pits[5] = 1;
  pits[6] = 1;
  const result = game.applyMove(position(pits), 5);
  assert.equal(result.ok, true);
  assert.equal(result.state.lastMove.grandSlamVoided, true);
  assert.deepEqual(result.state.lastMove.captured, []);
  assert.equal(result.state.scores.south, 0);
  assert.equal(result.state.pits[6], 2);
  assert.equal(game.seedTotal(result.state), 48);
});

test('requires a move that feeds an empty opponent when one exists', () => {
  const pits = Array(12).fill(0);
  pits[0] = 1;
  pits[5] = 1;
  const state = position(pits, { south: 23, north: 23 });
  assert.deepEqual(game.legalMoves(state), [5]);
  const illegal = game.applyMove(state, 0);
  assert.equal(illegal.ok, false);
  assert.match(illegal.error, /feeds at least one seed/);
  assert.equal(game.applyMove(state, 5).ok, true);
});

test('ends when the next player has no move that can feed an empty side', () => {
  const pits = Array(12).fill(0);
  pits[0] = 1;
  pits[11] = 1;
  const state = position(pits, { south: 24, north: 22 }, 'north');
  const result = game.applyMove(state, 11);
  assert.equal(result.ok, true);
  assert.equal(result.state.status, 'finished');
  assert.equal(result.state.winner, 'south');
  assert.equal(result.state.scores.south, 26);
  assert.equal(result.state.scores.north, 22);
  assert.equal(game.seedTotal(result.state), 48);
  assert.equal(result.state.pits.reduce((a, b) => a + b, 0), 0);
});

test('ends immediately when a capture reaches 25 or more', () => {
  const pits = Array(12).fill(0);
  pits[5] = 1;
  pits[6] = 1;
  pits[7] = 21;
  const state = position(pits, { south: 24, north: 1 });
  const result = game.applyMove(state, 5);
  assert.equal(result.ok, true);
  assert.equal(result.state.status, 'finished');
  assert.equal(result.state.winner, 'south');
  assert.equal(result.state.scores.south, 26);
  assert.equal(game.seedTotal(result.state), 48);
});

test('rejects empty and opposing pits without changing state', () => {
  const state = game.createGame();
  const empty = game.applyMove({ ...state, pits: [0, ...state.pits.slice(1)] }, 0);
  const opposing = game.applyMove(state, 6);
  assert.equal(empty.ok, false);
  assert.match(empty.error, /empty/);
  assert.equal(opposing.ok, false);
  assert.match(opposing.error, /South/);
  assert.deepEqual(state.pits, Array(12).fill(4));
});

test('ends an agreed repeating cycle and settles seeds by side', () => {
  const pits = Array(12).fill(1);
  const state = position(pits, { south: 18, north: 18 });
  const result = game.endCycleByAgreement(state);
  assert.equal(result.ok, true);
  assert.equal(result.state.status, 'finished');
  assert.equal(result.state.scores.south, 24);
  assert.equal(result.state.scores.north, 24);
  assert.equal(result.state.winner, 'draw');
  assert.equal(game.seedTotal(result.state), 48);
});

test('AI only chooses legal moves at every difficulty', () => {
  const state = game.createGame();
  for (const difficulty of ['easy', 'medium', 'hard']) {
    const move = game.chooseAIMove(state, difficulty, () => 0.5);
    assert.ok(game.legalMoves(state).includes(move), `${difficulty} returned an illegal move`);
  }
});

test('AI obeys the mandatory feeding move when the opponent side is empty', () => {
  const pits = Array(12).fill(0);
  pits[0] = 1;
  pits[5] = 1;
  const state = position(pits, { south: 23, north: 23 });
  assert.deepEqual(game.legalMoves(state), [5]);
  for (const difficulty of ['easy', 'medium', 'hard']) {
    const move = game.chooseAIMove(state, difficulty, () => 0.5);
    assert.equal(move, 5, `${difficulty} did not feed the empty opponent side`);
    assert.equal(game.applyMove(state, move).ok, true);
  }
});

test('AI choices remain legal across successive board positions', () => {
  for (const difficulty of ['easy', 'medium', 'hard']) {
    let state = game.createGame();
    for (let ply = 0; ply < 48 && state.status === 'playing'; ply += 1) {
      const moves = game.legalMoves(state);
      if (!moves.length) {
        state = game.applyMove(state, -1).state;
        break;
      }
      const move = game.chooseAIMove(state, difficulty, () => 0.37);
      assert.ok(moves.includes(move), `${difficulty} returned illegal move ${move} at ply ${ply}`);
      state = game.applyMove(state, move).state;
    }
    assert.equal(game.seedTotal(state), 48);
  }
});

test('game setup and screen routing move from menu into the selected mode', () => {
  assert.equal(game.transitionScreen('menu', 'play'), 'setup');
  assert.equal(game.transitionScreen('setup', 'start'), 'game');
  assert.equal(game.transitionScreen('game', 'menu'), 'menu');
  const local = game.createMatch('local', { south: 'Ama', north: 'Kojo' });
  assert.equal(local.mode, 'local');
  assert.deepEqual(local.players, {
    south: { name: 'Ama', kind: 'human' },
    north: { name: 'Kojo', kind: 'human' }
  });
  const computer = game.createMatch('computer', { south: 'Ama' }, 'hard');
  assert.equal(computer.mode, 'computer');
  assert.equal(computer.difficulty, 'hard');
  assert.deepEqual(computer.players.north, { name: 'Computer', kind: 'computer' });
  assert.throws(() => game.createMatch('network'), /Choose local or computer/);
});

test('tutorial progression supports next, back, restart, skip and completion', () => {
  assert.equal(game.TUTORIAL_LESSONS.length, 7);
  let progress = { index: 0, completed: [] };
  progress = game.transitionTutorial(progress, 'next');
  assert.deepEqual(progress, { index: 1, completed: [0], finished: false });
  progress = game.transitionTutorial(progress, 'back');
  assert.deepEqual(progress, { index: 0, completed: [0], finished: false });
  progress = game.transitionTutorial({ index: 3, completed: [0, 1] }, 'restart');
  assert.deepEqual(progress, { index: 3, completed: [0, 1], finished: false, reset: true });
  progress = game.transitionTutorial({ index: 3, completed: [0, 1] }, 'skip');
  assert.deepEqual(progress, { index: 4, completed: [0, 1, 3], finished: false });
  progress = game.transitionTutorial({ index: 6, completed: [0, 1, 2, 3, 4, 5] }, 'next');
  assert.deepEqual(progress, { index: 6, completed: [0, 1, 2, 3, 4, 5, 6], finished: true });
});

test('tutorial practice positions conserve seeds and every taught move is legal in the engine', () => {
  const examples = [
    ['sowing', 0], ['circuits', 0], ['capture', 5],
    ['feeding', 5], ['grand-slam', 5], ['ending', 5]
  ];
  for (const [lesson, source] of examples) {
    const state = game.tutorialPosition(lesson);
    assert.equal(game.seedTotal(state), 48, `${lesson} position must conserve all seeds`);
    assert.ok(game.legalMoves(state).includes(source), `${lesson} move must be legal`);
    const result = game.applyMove(state, source);
    assert.equal(result.ok, true, `${lesson} demonstration must use an accepted engine move`);
    assert.equal(game.seedTotal(result.state), 48);
  }
  const capture = game.applyMove(game.tutorialPosition('capture'), 5).state;
  assert.deepEqual(capture.lastMove.captured, [9, 8, 7, 6]);
  assert.equal(capture.scores.south, 8);
  const feeding = game.tutorialPosition('feeding');
  assert.deepEqual(game.legalMoves(feeding), [5]);
  assert.equal(game.applyMove(feeding, 0).ok, false);
  const grandSlam = game.applyMove(game.tutorialPosition('grand-slam'), 5).state;
  assert.equal(grandSlam.lastMove.grandSlamVoided, true);
  assert.deepEqual(grandSlam.lastMove.captured, []);
  const win = game.applyMove(game.tutorialPosition('ending'), 5).state;
  assert.equal(win.status, 'finished');
  assert.equal(win.winner, 'south');
  const draw = game.endCycleByAgreement(game.tutorialPosition('ending-draw')).state;
  assert.equal(draw.winner, 'draw');
  assert.deepEqual(draw.scores, { south: 24, north: 24 });
});

test('completed match history persists full records and counts a match once', () => {
  const storage = memoryStorage();
  const record = {
    id: 'match-1', date: '2026-12-04T12:00:00.000Z', mode: 'computer',
    players: { south: 'Ama', north: 'Computer' }, difficulty: 'hard',
    scores: { south: 27, north: 21 }, winner: 'south', outcome: 'win'
  };
  assert.equal(game.recordCompletedMatch(storage, record), true);
  assert.equal(game.recordCompletedMatch(storage, record), false);
  assert.deepEqual(game.readMatchHistory(storage), [record]);
  const stats = game.summarizeHistory(game.readMatchHistory(storage));
  assert.deepEqual(stats.byDifficulty.hard, { games: 1, wins: 1, losses: 0, draws: 0 });
  assert.equal(stats.games, 1);
  assert.equal(game.clearMatchHistory(storage), true);
  assert.deepEqual(game.readMatchHistory(storage), []);
});

test('statistics separate local seats, AI results, draws, and difficulty', () => {
  const history = [
    { mode: 'local', winner: 'south', outcome: 'win', difficulty: null },
    { mode: 'computer', winner: 'north', outcome: 'loss', difficulty: 'hard' },
    { mode: 'computer', winner: 'draw', outcome: 'draw', difficulty: 'easy' }
  ];
  const stats = game.summarizeHistory(history);
  assert.equal(stats.games, 3);
  assert.deepEqual(stats.byMode.local, { games: 1, wins: 1, losses: 1, draws: 0 });
  assert.deepEqual(stats.byMode.computer, { games: 2, wins: 0, losses: 1, draws: 1 });
  assert.deepEqual(stats.byDifficulty.hard, { games: 1, wins: 0, losses: 1, draws: 0 });
  assert.deepEqual(stats.byDifficulty.easy, { games: 1, wins: 0, losses: 0, draws: 1 });
});

test('settings persist independently and clamp volume values', () => {
  const storage = memoryStorage();
  const settings = { musicEnabled: true, musicVolume: 1.4, sfxEnabled: false, sfxVolume: -0.2, animationsEnabled: false, sowingSpeed: 'slow' };
  assert.equal(game.saveSettings(storage, settings), true);
  assert.deepEqual(game.loadSettings(storage), { musicEnabled: true, musicVolume: 1, sfxEnabled: false, sfxVolume: 0, animationsEnabled: false, sowingSpeed: 'slow' });
  assert.equal(game.saveSettings(storage, null), true);
  assert.deepEqual(game.loadSettings(storage), { musicEnabled: false, musicVolume: 0.18, sfxEnabled: true, sfxVolume: 0.32, animationsEnabled: true, sowingSpeed: 'normal' });
});

test('corrupted and unavailable storage safely falls back to empty history and defaults', () => {
  const corrupted = memoryStorage({ 'oware.match-history.v1': '{broken', 'oware.preferences.v2': '{broken' });
  assert.deepEqual(game.readMatchHistory(corrupted), []);
  assert.deepEqual(game.loadSettings(corrupted), { musicEnabled: false, musicVolume: 0.18, sfxEnabled: true, sfxVolume: 0.32, animationsEnabled: true, sowingSpeed: 'normal' });
  assert.equal(game.recordCompletedMatch(corrupted, { id: 'valid', date: 'today', mode: 'local', players: { south: 'A', north: 'B' }, scores: { south: 24, north: 24 }, winner: 'draw', outcome: 'draw' }), true);
  const unavailable = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  assert.deepEqual(game.readMatchHistory(unavailable), []);
  assert.equal(game.loadSettings(unavailable).musicEnabled, false);
  assert.equal(game.saveSettings(unavailable, {}), false);
  assert.equal(game.recordCompletedMatch(unavailable, { id: 'x' }), false);
  assert.equal(game.clearMatchHistory(unavailable), false);
});

test('sowing animation sequence follows the engine path and skips the source on loops', () => {
  const pits = Array(12).fill(0);
  pits[0] = 13;
  assert.deepEqual(game.getSowingSequence(pits, 0), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 1, 2]);
  const opening = game.createGame();
  assert.deepEqual(game.getSowingSequence(opening.pits, 0), game.applyMove(opening, 0).state.lastMove.path);
});

test('sowing sequence awaits each individual seed before beginning the next', async () => {
  const controller = game.createAnimationController();
  const token = controller.begin();
  const order = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const result = await game.runSowingSequence([6, 7, 8], async (pit) => {
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await Promise.resolve();
    order.push(pit);
    inFlight -= 1;
  }, () => controller.isCurrent(token));
  assert.deepEqual(order, [6, 7, 8]);
  assert.equal(maxInFlight, 1);
  assert.deepEqual(result, { completed: true, completedSteps: 3 });
});

test('interrupting a sowing animation stops the remaining seed sequence cleanly', async () => {
  const current = game.createGame();
  const pending = game.applyMove(current, 0).state;
  const controller = game.createAnimationController();
  const token = controller.begin();
  const order = [];
  const result = await game.runSowingSequence([3, 4, 5, 6], async (pit) => {
    order.push(pit);
    controller.cancel();
  }, () => controller.isCurrent(token));
  assert.deepEqual(order, [3]);
  assert.deepEqual(result, { completed: false, completedSteps: 0 });
  assert.equal(controller.isCurrent(token), false);
  const restartedState = game.resolveAnimationState(current, pending, false);
  assert.equal(restartedState, current);
  assert.equal(game.seedTotal(restartedState), 48);
  const departedState = game.resolveAnimationState(current, pending, true);
  assert.equal(departedState, pending);
  assert.equal(game.seedTotal(departedState), 48);
});

function completedLocalMatch() {
  let state = game.createGame();
  const moves = [];
  for (let ply = 0; ply < 300 && state.status === 'playing'; ply += 1) {
    const legal = game.legalMoves(state);
    if (!legal.length) { state = game.applyMove(state, -1).state; break; }
    const pit = game.chooseAIMove(state, 'easy', () => 0);
    moves.push({ pit, player: state.turn });
    state = game.applyMove(state, pit).state;
  }
  assert.equal(state.status, 'finished', 'deterministic legal play should reach a result');
  const captures = moves.reduce((total, move, index) => {
    let before = game.createGame();
    for (let i = 0; i < index; i += 1) before = game.applyMove(before, moves[i].pit).state;
    total[move.player] += game.applyMove(before, move.pit).state.lastMove.capturedSeeds || 0;
    return total;
  }, { south: 0, north: 0 });
  return {
    id: 'replay-match', date: '2026-12-05T12:00:00.000Z', mode: 'local',
    players: { south: 'Ama', north: 'Kojo' }, difficulty: null,
    scores: state.scores, winner: state.winner, outcome: 'win', moves, captures
  };
}

test('completed match move records replay one move at a time to the same result', () => {
  const storage = memoryStorage();
  const record = completedLocalMatch();
  assert.equal(game.recordCompletedMatch(storage, record), true);
  const saved = game.readMatchHistory(storage)[0];
  const replay = game.replayCompletedMatch(saved);
  assert.equal(replay.ok, true);
  assert.equal(replay.moves.length, record.moves.length);
  assert.equal(replay.states.length, record.moves.length + 1);
  assert.deepEqual(replay.finalState.scores, record.scores);
  assert.equal(replay.finalState.winner, record.winner);
  assert.equal(game.replayCompletedMatch({ ...saved, moves: saved.moves.slice(0, -1) }).ok, false);
});

test('move analysis uses legal alternatives and states its actual search depth', () => {
  const state = game.tutorialPosition('capture');
  const analysis = game.analyzeMove(state, 5);
  assert.equal(analysis.ok, true);
  assert.equal(analysis.depth, 2);
  assert.match(analysis.method, /one opponent reply/);
  assert.equal(analysis.capturedSeeds, 8);
  assert.ok(game.legalMoves(state).includes(analysis.recommendation));
  assert.ok(analysis.consequences.some((text) => /captures 8 seeds/.test(text)));
  assert.ok(analysis.strongerAlternatives.every((move) => game.legalMoves(state).includes(move.pit)));
  assert.equal(game.analyzeMove(state, 11).ok, false);
});

test('strategy puzzles validate real legal moves, objectives, and wrong answers', () => {
  assert.ok(game.STRATEGY_PUZZLES.some((puzzle) => puzzle.difficulty === 'beginner'));
  assert.ok(game.STRATEGY_PUZZLES.some((puzzle) => puzzle.difficulty === 'intermediate'));
  assert.ok(game.STRATEGY_PUZZLES.some((puzzle) => puzzle.difficulty === 'advanced'));
  for (const puzzle of game.STRATEGY_PUZZLES) {
    const state = game.puzzlePosition(puzzle.id);
    assert.equal(game.seedTotal(state), 48);
    assert.ok(game.legalMoves(state).includes(puzzle.solution[0]));
    const result = game.validatePuzzleMove(puzzle.id, state, puzzle.solution[0]);
    assert.equal(result.correct, true, `${puzzle.id} solution should satisfy its goal`);
    assert.match(result.explanation, /./);
  }
  const puzzle = game.getPuzzle('single-harvest');
  const state = game.puzzlePosition(puzzle.id);
  const wrongLegal = game.validatePuzzleMove(puzzle.id, state, 0);
  assert.equal(wrongLegal.ok, true);
  assert.equal(wrongLegal.correct, false);
  assert.ok(wrongLegal.feedback);
  const illegal = game.validatePuzzleMove(puzzle.id, state, 8);
  assert.equal(illegal.ok, false);
  assert.match(illegal.error, /South|legal/);
});

test('daily challenge selection is stable for a UTC date and changes on the next date', () => {
  const first = game.dailyPuzzleForDate('2026-12-05');
  const sameDay = game.dailyPuzzleForDate('2026-12-05T23:59:59.000Z');
  const nextDay = game.dailyPuzzleForDate('2026-12-06');
  assert.equal(first.puzzleId, sameDay.puzzleId);
  assert.equal(first.date, '2026-12-05');
  assert.notEqual(first.puzzleId, nextDay.puzzleId);
  assert.equal(first.puzzle.id, first.puzzleId);
});

test('daily rewards credit consecutive UTC dates and unlock streak milestones', () => {
  const storage = memoryStorage();
  const first = game.recordDailyReward(storage, '2026-12-05');
  const second = game.recordDailyReward(storage, '2026-12-06');
  const third = game.recordDailyReward(storage, '2026-12-07');
  assert.equal(first.ok, true);
  assert.equal(second.state.currentStreak, 2);
  assert.equal(third.state.currentStreak, 3);
  assert.equal(third.state.longestStreak, 3);
  assert.ok(third.state.unlockedBeads.includes('bronze'));
  assert.equal(third.state.totalCompleted, 3);
});

test('a missing UTC day restarts the current streak and preserves the longest', () => {
  const storage = memoryStorage();
  game.recordDailyReward(storage, '2026-12-01');
  game.recordDailyReward(storage, '2026-12-02');
  game.recordDailyReward(storage, '2026-12-04');
  const state = game.readRewards(storage);
  assert.equal(state.currentStreak, 1);
  assert.equal(state.longestStreak, 2);
  assert.equal(state.totalCompleted, 3);
});

test('daily reward credit is idempotent for duplicate completion on the same UTC date', () => {
  const storage = memoryStorage();
  game.recordDailyReward(storage, '2026-12-05');
  const duplicate = game.recordDailyReward(storage, '2026-12-05');
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.state.currentStreak, 1);
  assert.equal(duplicate.state.totalCompleted, 1);
});

test('daily reward dates validate UTC day boundaries and persist across reloads', () => {
  const storage = memoryStorage();
  assert.equal(game.recordDailyReward(storage, '2026-02-30').ok, false);
  assert.equal(game.recordDailyReward(storage, '2026-12-05T23:59:59-01:00').ok, false);
  game.recordDailyReward(storage, '2026-12-05');
  game.recordDailyReward(storage, '2026-12-06');
  const restored = game.readRewards(storage);
  assert.equal(restored.lastCompletedDate, '2026-12-06');
  assert.equal(restored.currentStreak, 2);
  assert.equal(restored.longestStreak, 2);
  assert.deepEqual(restored.creditedDates, ['2026-12-05', '2026-12-06']);
});

test('rewards screen is reachable from the menu and returns to it', () => {
  assert.equal(game.transitionScreen('menu', 'rewards'), 'rewards');
  assert.equal(game.transitionScreen('rewards', 'back'), 'menu');
});

test('account screen is reachable from the menu and returns without changing game routes', () => {
  assert.equal(game.transitionScreen('menu', 'account'), 'account');
  assert.equal(game.transitionScreen('account', 'back'), 'menu');
  assert.equal(game.transitionScreen('menu', 'play'), 'setup');
});

test('Supabase configuration accepts only a public key and secure project URL', () => {
  const anon = `header.${Buffer.from(JSON.stringify({ role: 'anon' })).toString('base64url')}.signature`;
  assert.equal(auth.isConfigured('https://oware.supabase.co', anon), true);
  assert.equal(auth.isConfigured('http://localhost:54321', 'sb_publishable_test'), true);
  assert.equal(auth.isConfigured('https://oware.supabase.co', 'sb_secret_do-not-use'), false);
  const serviceRole = `header.${Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url')}.signature`;
  assert.equal(auth.isConfigured('https://oware.supabase.co', serviceRole), false);
  assert.equal(auth.isConfigured('http://oware.supabase.co', anon), false);
  assert.equal(auth.isConfigured('https://example.supabase.co', anon), false);
});

test('Google profile display data is bounded and avatar URLs must use HTTPS', () => {
  assert.deepEqual(auth.getProfile({ email: 'player@example.com', user_metadata: { full_name: '  Oware Player  ', avatar_url: 'https://images.example/avatar.png' } }), {
    name: 'Oware Player', email: 'player@example.com', avatar: 'https://images.example/avatar.png'
  });
  assert.equal(auth.getProfile({ email: 'player@example.com', user_metadata: { avatar_url: 'javascript:alert(1)' } }).avatar, '');
  assert.equal(auth.getProfile(null), null);
});

test('authentication errors give safe user-facing guidance', () => {
  assert.match(auth.authErrorMessage(new Error('Provider is not enabled')), /not enabled/i);
  assert.match(auth.authErrorMessage(null, '?error=access_denied'), /cancelled/i);
  assert.match(auth.authErrorMessage(new Error('sensitive backend details')), /could not be completed/i);
});

test('username validation follows the database username constraint', () => {
  assert.deepEqual(auth.validateUsername(' SeedKeeper_7 '), { ok: true, value: 'seedkeeper_7' });
  assert.equal(auth.validateUsername('ab').ok, false);
  assert.equal(auth.validateUsername('two words').ok, false);
  assert.equal(auth.validateUsername('name-with-dash').ok, false);
  assert.equal(auth.validateUsername('a'.repeat(21)).ok, false);
});

test('account password confirmation enforces length and matching values', () => {
  assert.deepEqual(auth.validatePasswordPair('long-pass-123', 'long-pass-123'), { ok: true });
  assert.equal(auth.validatePasswordPair('short', 'short').ok, false);
  assert.equal(auth.validatePasswordPair('long-pass-123', 'different-pass').ok, false);
});

test('puzzle hints, attempts, daily completion, and challenge totals persist locally', () => {
  const storage = memoryStorage();
  const puzzle = game.getPuzzle('single-harvest');
  assert.equal(game.recordPuzzleHint(storage, puzzle.id), true);
  assert.equal(game.recordPuzzleAttempt(storage, puzzle.id, { completed: false }), true);
  assert.equal(game.recordPuzzleAttempt(storage, puzzle.id, { completed: true, dailyDate: '2026-12-05' }), true);
  const progress = game.readPuzzleProgress(storage);
  assert.equal(progress.puzzles[puzzle.id].completed, true);
  assert.equal(progress.puzzles[puzzle.id].hintsUsed, 1);
  assert.equal(progress.daily['2026-12-05'].completed, true);
  assert.equal(game.summarizePuzzleProgress(progress).completedChallenges, 2);
  assert.equal(game.readPuzzleProgress(memoryStorage({ 'oware.puzzle-progress.v1': '{bad' })).puzzles[puzzle.id], undefined);
  const unavailable = { getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); } };
  assert.equal(game.recordPuzzleAttempt(unavailable, puzzle.id, { completed: true }), false);
});

test('performance summarizes captures by mode and completed games by month', () => {
  const history = [
    { mode: 'local', winner: 'south', outcome: 'win', date: '2026-12-02T00:00:00Z', captures: { south: 8, north: 3 } },
    { mode: 'computer', winner: 'south', outcome: 'win', date: '2026-12-03T00:00:00Z', difficulty: 'medium', captures: { south: 12, north: 4 } }
  ];
  const stats = game.summarizeHistory(history);
  assert.deepEqual(stats.captures, { south: 20, north: 7 });
  assert.deepEqual(stats.capturesByMode.local, { south: 8, north: 3 });
  assert.equal(stats.byMonth['2026-12'].games, 2);
  assert.equal(stats.byMonth['2026-12'].wins, 2);
});
