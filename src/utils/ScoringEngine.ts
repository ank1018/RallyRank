/**
 * Multi-sport scoring: config-driven set win rules and serve rules.
 * Badminton (BWF), Pickleball (side-out, two servers), Table tennis (serve every 2, deuce), Padel (rally).
 */
import type { MatchState, MatchRecord, WinnerSide, ServingPlayerIndex, Sport } from '../types/firestore';
import { getSportScoringConfig } from '../config/sportConfig';

function getSport(state: MatchState): Sport {
  return state.sport ?? 'badminton';
}

/** Effective points to win set and cap (state override or sport config). */
function getEffectiveSetTarget(state: MatchState): { pointsToWinSet: number; maxPointsSet: number } {
  const config = getSportScoringConfig(getSport(state));
  return {
    pointsToWinSet: state.pointsToWinSet ?? config.pointsToWinSet,
    maxPointsSet: state.maxPointsSet !== undefined ? state.maxPointsSet : config.maxPointsSet,
  };
}

export function createInitialMatchState(
  format: 'Singles' | 'Doubles',
  setsToWinMatch: 1 | 2 | 3,
  team1Players: string[],
  team2Players: string[],
  sport: Sport = 'badminton',
  pointsToWinSet?: number,
  maxPointsSet?: number
): MatchState {
  const state: MatchState = {
    format,
    setsToWinMatch,
    team1Players,
    team2Players,
    setScores: [],
    currentSetIndex: 0,
    currentScore: [0, 0],
    servingSide: 'team1',
    servingPlayerIndex: 0 as ServingPlayerIndex,
    startedAtMillis: Date.now(),
    history: [],
    historyIndex: -1,
    sport,
  };
  if (pointsToWinSet !== undefined) state.pointsToWinSet = pointsToWinSet;
  if (maxPointsSet !== undefined) state.maxPointsSet = maxPointsSet;
  if (sport === 'pickleball') {
    state.pickleballSecondServer = false;
    state.pickleballOneServerOnly = true; // first serve of game: only one server (right)
  }
  return state;
}

function cloneState(s: MatchState): MatchState {
  const out: MatchState = {
    ...s,
    setScores: s.setScores.map((row) => [...row]),
    currentScore: [s.currentScore[0], s.currentScore[1]],
    history: s.history.map((h) => ({ ...h })),
  };
  if (s.pickleballSecondServer !== undefined) out.pickleballSecondServer = s.pickleballSecondServer;
  if (s.pickleballOneServerOnly !== undefined) out.pickleballOneServerOnly = s.pickleballOneServerOnly;
  if (s.pointsToWinSet !== undefined) out.pointsToWinSet = s.pointsToWinSet;
  if (s.maxPointsSet !== undefined) out.maxPointsSet = s.maxPointsSet;
  return out;
}

function pushHistory(state: MatchState): void {
  state.history = state.history.slice(0, state.historyIndex + 1);
  const entry: MatchState['history'][0] = {
    setIndex: state.currentSetIndex,
    score: [state.currentScore[0], state.currentScore[1]],
    servingSide: state.servingSide,
    servingPlayerIndex: state.servingPlayerIndex,
  };
  if (state.pickleballSecondServer !== undefined) {
    (entry as { pickleballSecondServer?: boolean }).pickleballSecondServer = state.pickleballSecondServer;
  }
  if (state.pickleballOneServerOnly !== undefined) {
    (entry as { pickleballOneServerOnly?: boolean }).pickleballOneServerOnly = state.pickleballOneServerOnly;
  }
  state.history.push(entry);
  state.historyIndex = state.history.length - 1;
}

/** Returns true if the set is over (someone won). Uses state overrides or sport config. */
function setWon(state: MatchState, score: [number, number]): boolean {
  const config = getSportScoringConfig(getSport(state));
  const { pointsToWinSet: target, maxPointsSet: cap } = getEffectiveSetTarget(state);
  const [a, b] = score;
  if (cap > 0 && (a >= cap || b >= cap)) return true;
  if (config.deuceAtPoint !== undefined) {
    if (a >= target || b >= target) return Math.abs(a - b) >= config.winBy;
    return false;
  }
  if (a >= target || b >= target) return Math.abs(a - b) >= config.winBy;
  return false;
}

/** Returns who won the set, or null if not over. */
function setWinner(state: MatchState, score: [number, number]): 'team1' | 'team2' | null {
  if (!setWon(state, score)) return null;
  return score[0] > score[1] ? 'team1' : 'team2';
}

/** Returns who won the match, or null if match not over. */
export function matchWinner(state: MatchState): WinnerSide | null {
  const wins = [0, 0];
  for (const row of state.setScores) {
    const w = setWinner(state, [row[0], row[1]]);
    if (w) wins[w === 'team1' ? 0 : 1]++;
  }
  const needed = state.setsToWinMatch;
  if (wins[0] >= needed) return 'team1';
  if (wins[1] >= needed) return 'team2';
  return null;
}

/** Table tennis: total points in current set (team1 + team2). */
function totalPointsInSet(state: MatchState): number {
  return state.currentScore[0] + state.currentScore[1];
}

/** Table tennis: at deuce (10-10)? Serve changes every 1 point. */
function atDeuce(state: MatchState): boolean {
  const config = getSportScoringConfig(getSport(state));
  const d = config.deuceAtPoint;
  if (d === undefined) return false;
  return state.currentScore[0] >= d && state.currentScore[1] >= d;
}

/**
 * Score one point for the given team. Mutates state; applies sport-specific rules.
 * Returns the updated state (same object).
 */
export function scorePoint(state: MatchState, forTeam: 'team1' | 'team2'): MatchState {
  const sport = getSport(state);
  const config = getSportScoringConfig(sport);

  if (config.serveRule === 'sideOut') {
    // Pickleball: only serving team can score. Receiver wins rally = side out (or switch to 2nd server in doubles).
    if (forTeam !== state.servingSide) {
      pushHistory(state);
      const hasTwoServers = !state.pickleballOneServerOnly;
      const isSecondServer = state.pickleballSecondServer === true;
      if (state.format === 'Doubles' && hasTwoServers && !isSecondServer) {
        // Same side, switch to 2nd server (no side out)
        state.pickleballSecondServer = true;
        state.servingPlayerIndex = (state.servingSide === 'team1' ? 1 : 3) as ServingPlayerIndex;
        return state;
      }
      // Side out: switch serve to the other team; they get both servers (except first serve of game)
      state.pickleballOneServerOnly = false;
      state.servingSide = forTeam;
      state.pickleballSecondServer = false;
      if (state.format === 'Doubles') {
        state.servingPlayerIndex = (forTeam === 'team1' ? 0 : 2) as ServingPlayerIndex;
      }
      return state;
    }
    // Serving team won the rally: add point
    pushHistory(state);
    const idx = forTeam === 'team1' ? 0 : 1;
    state.currentScore[idx]++;

    if (setWon(state, state.currentScore)) {
      state.setScores.push([...state.currentScore]);
      if (matchWinner(state) !== null) return state;
      state.currentSetIndex++;
      state.currentScore = [0, 0];
      state.servingSide = forTeam;
      state.firstServerForSet = forTeam;
      state.servingPlayerIndex = (forTeam === 'team1' ? 0 : 2) as ServingPlayerIndex;
      state.pickleballSecondServer = false;
      state.pickleballOneServerOnly = false; // after first set, no longer "first serve of game"
      return state;
    }
    return state;
  }

  if (config.serveRule === 'serveEveryTwo') {
    // Table tennis: rally scoring; serve changes every 2 points (and every 1 at deuce)
    pushHistory(state);
    const idx = forTeam === 'team1' ? 0 : 1;
    state.currentScore[idx]++;

    if (setWon(state, state.currentScore)) {
      state.setScores.push([...state.currentScore]);
      if (matchWinner(state) !== null) return state;
      state.currentSetIndex++;
      state.currentScore = [0, 0];
      state.servingSide = forTeam;
      state.firstServerForSet = forTeam;
      state.servingPlayerIndex = (forTeam === 'team1' ? 0 : 2) as ServingPlayerIndex;
      return state;
    }
    const total = totalPointsInSet(state);
    const changeEvery = atDeuce(state) ? 1 : (config.serveChangeEveryPoints ?? 2);
    if (total >= changeEvery && total % changeEvery === 0) {
      state.servingSide = state.servingSide === 'team1' ? 'team2' : 'team1';
      if (state.format === 'Doubles') {
        state.servingPlayerIndex = (state.servingSide === 'team1' ? 0 : 2) as ServingPlayerIndex;
      }
    }
    return state;
  }

  // Rally scoring (badminton, padel)
  pushHistory(state);
  const idx = forTeam === 'team1' ? 0 : 1;
  state.currentScore[idx]++;

  if (setWon(state, state.currentScore)) {
    state.setScores.push([...state.currentScore]);
    if (matchWinner(state) !== null) return state;
    state.currentSetIndex++;
    state.currentScore = [0, 0];
    state.servingSide = forTeam;
    state.firstServerForSet = forTeam;
    state.servingPlayerIndex = (forTeam === 'team1' ? 0 : 2) as ServingPlayerIndex;
    return state;
  }

  // Badminton/Padel: server wins → server stays (doubles: rotate which player serves). Receiver wins → receiver becomes server.
  if (forTeam === state.servingSide) {
    if (state.format === 'Doubles' && state.servingPlayerIndex !== undefined) {
      state.servingPlayerIndex = (state.servingPlayerIndex === 0 ? 1 : state.servingPlayerIndex === 1 ? 0 : state.servingPlayerIndex === 2 ? 3 : 2) as ServingPlayerIndex;
    }
  } else {
    state.servingSide = forTeam;
    if (state.format === 'Doubles') {
      state.servingPlayerIndex = (forTeam === 'team1' ? 0 : 2) as ServingPlayerIndex;
    }
  }
  return state;
}

/** Undo last point. Returns true if undo was applied. */
export function undoPoint(state: MatchState): boolean {
  if (state.historyIndex < 0) return false;
  const h = state.history[state.historyIndex];
  state.currentSetIndex = h.setIndex;
  state.currentScore = [h.score[0], h.score[1]];
  state.servingSide = h.servingSide;
  state.servingPlayerIndex = h.servingPlayerIndex;
  const he = h as { pickleballSecondServer?: boolean; pickleballOneServerOnly?: boolean };
  if (he.pickleballSecondServer !== undefined) state.pickleballSecondServer = he.pickleballSecondServer;
  if (he.pickleballOneServerOnly !== undefined) state.pickleballOneServerOnly = he.pickleballOneServerOnly;
  state.historyIndex--;
  state.setScores = state.setScores.slice(0, state.currentSetIndex);
  return true;
}

/** Redo previously undone point. Returns true if redo was applied. */
export function redoPoint(state: MatchState): boolean {
  if (state.historyIndex >= state.history.length - 1) return false;
  state.historyIndex++;
  const h = state.history[state.historyIndex];
  state.currentSetIndex = h.setIndex;
  state.currentScore = [h.score[0], h.score[1]];
  state.servingSide = h.servingSide;
  state.servingPlayerIndex = h.servingPlayerIndex;
  const he = h as { pickleballSecondServer?: boolean; pickleballOneServerOnly?: boolean };
  if (he.pickleballSecondServer !== undefined) state.pickleballSecondServer = he.pickleballSecondServer;
  if (he.pickleballOneServerOnly !== undefined) state.pickleballOneServerOnly = he.pickleballOneServerOnly;
  if (state.setScores.length === state.currentSetIndex && setWon(state, [h.score[0], h.score[1]])) {
    state.setScores.push([h.score[0], h.score[1]]);
  }
  return true;
}

/** Build MatchRecord from current MatchState (call when match is finished). */
export function matchRecordFromMatchState(state: MatchState): MatchRecord {
  const record: MatchRecord = {
    format: state.format,
    team1PlayerLabels: state.team1Players,
    team2PlayerLabels: state.team2Players,
    setScores: state.setScores.map((row) => [...row]),
    winnerSide: matchWinner(state)!,
    playedAtMillis: state.startedAtMillis,
  };
  if (state.sport) record.sport = state.sport;
  return record;
}
