/**
 * Achievement definitions and rules. IDs are stored on the user doc; rules run after each match.
 */
import type { Achievement } from '../types/firestore';

export interface AchievementRuleContext {
  matchCount: number;
  wins: number;
  isWinnerThisMatch: boolean;
  currentStreak: number;
  existingAchievementIds: string[];
  format: 'Singles' | 'Doubles';
  winsVsOpponent?: number;
}

/** All achievements in display order. */
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first_win', title: 'First Win', description: 'Win your first match' },
  { id: 'first_match', title: 'First Match', description: 'Complete your first match' },
  { id: '10_matches', title: 'Getting Started', description: 'Play 10 matches' },
  { id: '25_matches', title: 'Regular', description: 'Play 25 matches' },
  { id: '50_matches', title: 'Dedicated', description: 'Play 50 matches' },
  { id: '5_streak', title: 'On Fire', description: 'Log a match on 5 consecutive days' },
  { id: '10_streak', title: 'Unstoppable', description: 'Log a match on 10 consecutive days' },
  { id: 'first_doubles_win', title: 'Doubles Win', description: 'Win your first doubles match' },
  { id: 'rival_3', title: 'Rivalry', description: 'Beat the same opponent 3 times' },
];

const ACHIEVEMENT_IDS = new Set(ACHIEVEMENTS.map((a) => a.id));

export function getAchievementById(id: string): Achievement | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

export function isValidAchievementId(id: string): boolean {
  return ACHIEVEMENT_IDS.has(id);
}

/** Returns whether this achievement is newly earned (rule passes and not already in existingAchievementIds). */
function check(
  id: string,
  context: AchievementRuleContext,
  rule: (ctx: AchievementRuleContext) => boolean
): boolean {
  if (context.existingAchievementIds.includes(id)) return false;
  return rule(context);
}

/**
 * Compute which achievement IDs are newly unlocked after this match.
 * Call with post-match context (matchCount and wins already include this match).
 */
export function computeNewlyUnlockedAchievements(context: AchievementRuleContext): string[] {
  const newly: string[] = [];

  if (check('first_match', context, (c) => c.matchCount >= 1)) newly.push('first_match');
  if (check('first_win', context, (c) => c.wins >= 1 && c.isWinnerThisMatch)) newly.push('first_win');
  if (check('10_matches', context, (c) => c.matchCount >= 10)) newly.push('10_matches');
  if (check('25_matches', context, (c) => c.matchCount >= 25)) newly.push('25_matches');
  if (check('50_matches', context, (c) => c.matchCount >= 50)) newly.push('50_matches');
  if (check('5_streak', context, (c) => c.currentStreak >= 5)) newly.push('5_streak');
  if (check('10_streak', context, (c) => c.currentStreak >= 10)) newly.push('10_streak');
  if (check('first_doubles_win', context, (c) => c.format === 'Doubles' && c.isWinnerThisMatch)) {
    newly.push('first_doubles_win');
  }
  if (check('rival_3', context, (c) => (c.winsVsOpponent ?? 0) >= 3)) newly.push('rival_3');

  return newly;
}
