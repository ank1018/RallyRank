/**
 * Firestore schema and TypeScript data models (aligned with Android app).
 */

/** Saved player reference for mates list and match slots */
export interface SavedPlayer {
  appId?: string;
  phoneNumber?: string;
  displayName?: string;
  /** "Name (APPID)" or "Name (unregistered)" */
  label: string;
}

/** Engagement fields on the same user doc (optional for backward compatibility). */
export interface UserEngagement {
  /** Last calendar day (YYYY-MM-DD) the user logged a match. */
  lastPlayedDate?: string;
  /** Current consecutive days with at least one match. */
  currentStreak?: number;
  /** Longest streak ever. */
  longestStreak?: number;
  /** Achievement IDs the user has unlocked. */
  achievementIds?: string[];
}

/** User profile at users/{uid}. Same doc also holds progress + engagement. */
export interface UserProfile {
  displayName: string;
  appId: string;
  /** Set for phone sign-in; empty string for email-only users */
  phoneNumber: string;
  /** Set for email sign-in */
  email?: string;
  photoUrl?: string;
  playerMates?: SavedPlayer[];
  /** Engagement (streak, achievements). Optional; populated when doc has these fields. */
  lastPlayedDate?: string;
  currentStreak?: number;
  longestStreak?: number;
  achievementIds?: string[];
}

/** App-only config for an achievement (not stored in Firestore). */
export interface Achievement {
  id: string;
  title: string;
  description: string;
}

/** Progress stats at users/{uid} (same doc or embedded) */
export interface UserProgress {
  wins: number;
  losses: number;
  setsWon: number;
  setsLost: number;
  pointsWon: number;
  pointsLost: number;
}

/** Index doc: appIdIndex/{appId} -> { uid } */
export interface AppIdIndexDoc {
  uid: string;
}

/** Index doc: phoneIndex/{normalizedPhone} -> { uid } */
export interface PhoneIndexDoc {
  uid: string;
}

/** Index doc: emailIndex/{lowercaseEmail} -> { uid } */
export interface EmailIndexDoc {
  uid: string;
}

export type MatchFormat = 'Singles' | 'Doubles';
export type WinnerSide = 'team1' | 'team2';

/** Sport for multi-sport support. Default 'badminton' for backward compatibility. */
export type Sport = 'badminton' | 'pickleball' | 'table_tennis' | 'padel';

/** Match record at users/{uid}/matchHistory/{matchId} */
export interface MatchRecord {
  format: MatchFormat;
  team1PlayerLabels: string[];
  team2PlayerLabels: string[];
  setScores: number[][]; // [[21,19], [19,21], [21,18]]
  winnerSide: WinnerSide;
  playedAtMillis: number;
  /** Sport; omit/undefined treated as 'badminton' for existing docs */
  sport?: Sport;
}

/** Which player is serving: 0 = Team1 P1, 1 = Team1 P2, 2 = Team2 P1, 3 = Team2 P2. Used for first-server and doubles. */
export type ServingPlayerIndex = 0 | 1 | 2 | 3;

/** In-memory match state during live scoring */
export interface MatchState {
  format: MatchFormat;
  setsToWinMatch: 1 | 2 | 3;
  team1Players: string[];
  team2Players: string[];
  setScores: number[][];
  currentSetIndex: number;
  currentScore: [number, number];
  servingSide: 'team1' | 'team2';
  /** Which player (0–3) is serving. Singles: 0 or 2. Doubles: set by first-server and rotation. */
  servingPlayerIndex?: ServingPlayerIndex;
  firstServerForSet?: 'team1' | 'team2';
  startedAtMillis: number;
  /** For undo/redo */
  history: Array<{ setIndex: number; score: [number, number]; servingSide: 'team1' | 'team2'; servingPlayerIndex?: ServingPlayerIndex }>;
  historyIndex: number;
  /** Sport; omit/undefined treated as 'badminton'. */
  sport?: Sport;
  /** Pickleball: true = 2nd server for current side. */
  pickleballSecondServer?: boolean;
  /** Pickleball: true = first serve of game (only one server); after first side-out false. */
  pickleballOneServerOnly?: boolean;
  /** Selected points to win a set (overrides sport default when set). */
  pointsToWinSet?: number;
  /** Selected cap for a set (overrides sport default when set); 0 = no cap. */
  maxPointsSet?: number;
}
