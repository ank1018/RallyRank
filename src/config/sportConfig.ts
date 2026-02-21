/**
 * Per-sport config: scoring rules, court type, colors, labels.
 * Options for points/sets/format follow official rules (BWF, USA Pickleball, ITTF, FIP).
 */
import type { Sport, MatchFormat } from '../types/firestore';

export type ServeRule = 'rally' | 'sideOut' | 'serveEveryTwo';
export type CourtType = 'badminton' | 'pickleball' | 'table_tennis' | 'padel';

export interface PointsOption {
  pointsToWinSet: number;
  /** Cap (e.g. 30 for badminton at 21); 0 = no cap */
  maxPointsSet: number;
  /** Display label e.g. "21 (cap 30)" */
  label: string;
}

export interface SportScoringConfig {
  pointsToWinSet: number;
  maxPointsSet: number;
  winBy: number;
  serveRule: ServeRule;
  serveChangeEveryPoints?: number;
  deuceAtPoint?: number;
}

export interface SportConfig {
  label: string;
  scoring: SportScoringConfig;
  courtType: CourtType;
  courtAspect: number;
  accentColor: string;
  courtTint?: string;
  /** Allowed point options per set (rule-based) */
  pointsOptions: PointsOption[];
  /** Allowed "best of" (sets to win match): 1 = first to 1 set, 2 = best of 3, 3 = best of 5 */
  setsToWinMatchOptions: (1 | 2 | 3)[];
  /** Allowed match formats per sport rules (e.g. Padel is doubles only). */
  formatOptions: MatchFormat[];
}

const SPORT_CONFIGS: Record<Sport, SportConfig> = {
  badminton: {
    label: 'Badminton',
    scoring: {
      pointsToWinSet: 21,
      maxPointsSet: 30,
      winBy: 2,
      serveRule: 'rally',
    },
    courtType: 'badminton',
    courtAspect: 13.4 / 6.1,
    accentColor: '#5AC8FA',
    courtTint: '#7EC8B4',
    pointsOptions: [
      { pointsToWinSet: 21, maxPointsSet: 30, label: '21 (cap 30)' },
      { pointsToWinSet: 15, maxPointsSet: 15, label: '15 (cap 15)' },
    ],
    setsToWinMatchOptions: [1, 2, 3],
    formatOptions: ['Singles', 'Doubles'],
  },
  pickleball: {
    label: 'Pickleball',
    scoring: {
      pointsToWinSet: 11,
      maxPointsSet: 0,
      winBy: 2,
      serveRule: 'sideOut',
    },
    courtType: 'pickleball',
    courtAspect: 44 / 20,
    accentColor: '#34C759',
    courtTint: '#9CAF88',
    pointsOptions: [
      { pointsToWinSet: 11, maxPointsSet: 0, label: '11' },
      { pointsToWinSet: 15, maxPointsSet: 0, label: '15' },
    ],
    setsToWinMatchOptions: [1, 2],
    formatOptions: ['Singles', 'Doubles'],
  },
  table_tennis: {
    label: 'Table tennis',
    scoring: {
      pointsToWinSet: 11,
      maxPointsSet: 0,
      winBy: 2,
      serveRule: 'serveEveryTwo',
      serveChangeEveryPoints: 2,
      deuceAtPoint: 10,
    },
    courtType: 'table_tennis',
    courtAspect: 2.74 / 1.525,
    accentColor: '#FF9500',
    courtTint: '#E8E4D9',
    pointsOptions: [{ pointsToWinSet: 11, maxPointsSet: 0, label: '11' }],
    setsToWinMatchOptions: [2, 3],
    formatOptions: ['Singles', 'Doubles'],
  },
  padel: {
    label: 'Padel',
    scoring: {
      pointsToWinSet: 6,
      maxPointsSet: 0,
      winBy: 2,
      serveRule: 'rally',
    },
    courtType: 'padel',
    courtAspect: 20 / 10,
    accentColor: '#0A84FF',
    courtTint: '#8BBE8B',
    pointsOptions: [
      { pointsToWinSet: 6, maxPointsSet: 0, label: '6 games' },
      { pointsToWinSet: 21, maxPointsSet: 0, label: '21 points' },
    ],
    setsToWinMatchOptions: [1, 2],
    formatOptions: ['Doubles'], // Official padel (FIP) is doubles only
  },
};

export function getSportConfig(sport: Sport): SportConfig {
  return SPORT_CONFIGS[sport];
}

export function getSportScoringConfig(sport: Sport): SportScoringConfig {
  return getSportConfig(sport).scoring;
}

export const SPORTS: Sport[] = ['badminton', 'pickleball', 'table_tennis', 'padel'];

export function getSportLabel(sport: Sport): string {
  return getSportConfig(sport).label;
}

export function getSportAccentColor(sport: Sport): string {
  return getSportConfig(sport).accentColor;
}
