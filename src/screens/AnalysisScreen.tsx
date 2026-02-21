import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import ScreenContainer from '../components/ScreenContainer';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/colors';
import { getUserProgress, getMatchHistory } from '../services/firebase';
import type { MatchRecord } from '../types/firestore';
import type { SavedPlayer } from '../types/firestore';
import type { Sport } from '../types/firestore';
import { SPORTS, getSportLabel, getSportAccentColor } from '../config/sportConfig';

type FormatStats = { wins: number; losses: number };
type DoublesPair = { labels: string[]; wins: number; losses: number };
/** Your doubles record when playing with a specific partner (for "You & Partner" rows). */
type MyDoublesWithPartner = { partnerLabel: string; wins: number; losses: number };
type AnalysisByFormat = {
  mySingles: FormatStats;
  myDoubles: FormatStats;
  opponentSingles: Record<string, FormatStats>;
  opponentDoubles: Record<string, FormatStats>;
  /** Your doubles stats per partner: "You & Partner" rows. */
  myDoublesByPartner: MyDoublesWithPartner[];
  /** Doubles opponent pairs for display: one row per pair (both players in same row). */
  doublesPairs: DoublesPair[];
};

/** Stable key for grouping: prefer appId from "Name (appId)", else resolve via mates, else trimmed label. */
function canonicalPlayerKey(label: string, mates: SavedPlayer[]): string {
  const trimmed = label.trim();
  if (!trimmed) return '';
  const paren = / \((.+)\)$/.exec(trimmed);
  if (paren) return paren[1].trim(); // appId or "unregistered"
  const mate = mates.find(
    (m) => m.label === trimmed || m.label.startsWith(trimmed + ' ') || (m.displayName && m.displayName.trim() === trimmed)
  );
  if (mate?.appId) return mate.appId;
  return trimmed;
}

function computeAnalysisByFormat(
  records: MatchRecord[],
  selfLabel: string,
  appId: string,
  playerMates: SavedPlayer[] = []
): AnalysisByFormat {
  const mySingles: FormatStats = { wins: 0, losses: 0 };
  const myDoubles: FormatStats = { wins: 0, losses: 0 };
  const opponentSingles: Record<string, FormatStats> = {};
  const opponentDoubles: Record<string, FormatStats> = {};
  const pairsMap: Record<string, DoublesPair> = {};
  const myDoublesByPartnerMap: Record<string, MyDoublesWithPartner> = {};
  const isUser = (l: string) => l === selfLabel || (appId && l.includes(appId));

  for (const r of records) {
    const t1 = r.team1PlayerLabels ?? [];
    const t2 = r.team2PlayerLabels ?? [];
    const onTeam1 = t1.some(isUser);
    const onTeam2 = t2.some(isUser);
    // Skip if user appears on both teams (bad data) to avoid counting wrong wins
    if (onTeam1 && onTeam2) continue;
    const userWon = (onTeam1 && r.winnerSide === 'team1') || (onTeam2 && r.winnerSide === 'team2');
    const opponents = onTeam1 ? t2 : onTeam2 ? t1 : [];
    const myTeam = onTeam1 ? t1 : onTeam2 ? t2 : [];

    const oppStats = r.format === 'Doubles' ? opponentDoubles : opponentSingles;
    const myStats = r.format === 'Doubles' ? myDoubles : mySingles;

    if (onTeam1 || onTeam2) {
      if (userWon) myStats.wins += 1;
      else myStats.losses += 1;
      for (const label of opponents) {
        if (!label.trim()) continue;
        if (!oppStats[label]) oppStats[label] = { wins: 0, losses: 0 };
        if (userWon) oppStats[label].wins += 1;
        else oppStats[label].losses += 1;
      }
      // Doubles: track your stats per partner ("You & Partner" rows)
      if (r.format === 'Doubles' && myTeam.length >= 2) {
        const partnerLabel = myTeam.find((l) => !isUser(l))?.trim();
        if (partnerLabel) {
          const partnerKey = canonicalPlayerKey(partnerLabel, playerMates);
          if (partnerKey && !myDoublesByPartnerMap[partnerKey]) {
            myDoublesByPartnerMap[partnerKey] = { partnerLabel, wins: 0, losses: 0 };
          }
          if (partnerKey) {
            if (userWon) myDoublesByPartnerMap[partnerKey].wins += 1;
            else myDoublesByPartnerMap[partnerKey].losses += 1;
            const hasId = (s: string) => / \(.+\)$/.test(s);
            if (hasId(partnerLabel) && !hasId(myDoublesByPartnerMap[partnerKey].partnerLabel)) {
              myDoublesByPartnerMap[partnerKey].partnerLabel = partnerLabel;
            }
          }
        }
      }
      // Doubles: one row per opponent pair, grouped by canonical keys so "Alice (id)" and "Alice" (same mate) merge
      if (r.format === 'Doubles' && opponents.length >= 2) {
        const trimmedOpponents = opponents.map((l) => l.trim()).filter(Boolean);
        if (trimmedOpponents.length >= 2) {
          const keys = trimmedOpponents.map((l) => canonicalPlayerKey(l, playerMates)).filter(Boolean);
          if (keys.length >= 2) {
            const sortedKeys = [...keys].sort();
            const pairKey = sortedKeys.join(' | ');
            const displayLabels = [...trimmedOpponents].sort();
            if (pairKey && !pairsMap[pairKey]) {
              pairsMap[pairKey] = { labels: displayLabels, wins: 0, losses: 0 };
            }
            if (pairKey) {
              if (userWon) pairsMap[pairKey].wins += 1;
              else pairsMap[pairKey].losses += 1;
              const current = pairsMap[pairKey].labels;
              const hasId = (s: string) => / \(.+\)$/.test(s);
              if (displayLabels.some(hasId) && !current.some(hasId)) {
                pairsMap[pairKey].labels = displayLabels;
              }
            }
          }
        }
      }
    }
  }

  const doublesPairs = Object.values(pairsMap);
  const myDoublesByPartner = Object.values(myDoublesByPartnerMap);
  return { mySingles, myDoubles, opponentSingles, opponentDoubles, myDoublesByPartner, doublesPairs };
}

export default function AnalysisScreen() {
  const navigation = useNavigation();
  const { uid, profile, refreshProfile } = useAuth();
  const [progress, setProgress] = useState<{ wins: number; losses: number } | null>(null);
  const [matchRecords, setMatchRecords] = useState<MatchRecord[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedSport, setSelectedSport] = useState<Sport>('badminton');

  const loadAnalysis = useCallback(
    async (isRefresh = false) => {
      if (!uid) return;
      setRefreshing(true);
      if (!isRefresh) setLoading(true);
      try {
        await refreshProfile();
        const [p, records] = await Promise.all([getUserProgress(uid), getMatchHistory(uid)]);
        setProgress(p ? { wins: p.wins, losses: p.losses } : null);
        setMatchRecords(records);
      } catch {
        setProgress({ wins: 0, losses: 0 });
        setMatchRecords([]);
      } finally {
        setRefreshing(false);
        setLoading(false);
      }
    },
    [uid, refreshProfile]
  );

  useEffect(() => {
    if (uid) loadAnalysis(false);
  }, [uid]);

  const selfLabel = profile ? `${profile.displayName} (${profile.appId})` : '';
  const playerMates = profile?.playerMates ?? [];
  const recordsForSport = useMemo(
    () => matchRecords.filter((r) => (r.sport ?? 'badminton') === selectedSport),
    [matchRecords, selectedSport]
  );
  const analysisByFormat = useMemo(
    () => computeAnalysisByFormat(recordsForSport, selfLabel, profile?.appId ?? '', playerMates),
    [recordsForSport, selfLabel, profile?.appId, playerMates]
  );
  const hasMatchesForSport = recordsForSport.length > 0;

  /** Overview stats for the selected sport. */
  const overview = useMemo(() => {
    const total = analysisByFormat.mySingles.wins + analysisByFormat.mySingles.losses
      + analysisByFormat.myDoubles.wins + analysisByFormat.myDoubles.losses;
    const wins = analysisByFormat.mySingles.wins + analysisByFormat.myDoubles.wins;
    const losses = analysisByFormat.mySingles.losses + analysisByFormat.myDoubles.losses;
    const winPct = total > 0 ? (wins / total) * 100 : 0;
    return { total, wins, losses, winPct };
  }, [analysisByFormat]);

  /** Last 5 matches (W/L + opponent) for form. */
  const recentForm = useMemo(() => {
    const selfLabel = profile ? `${profile.displayName} (${profile.appId})` : '';
    const appId = profile?.appId ?? '';
    const isUser = (l: string) => l.trim() === selfLabel.trim() || (appId && l.includes(appId));
    return recordsForSport.slice(0, 5).map((r) => {
      const t1 = r.team1PlayerLabels ?? [];
      const t2 = r.team2PlayerLabels ?? [];
      const onTeam1 = t1.some(isUser);
      const onTeam2 = t2.some(isUser);
      const userWon = (onTeam1 && r.winnerSide === 'team1') || (onTeam2 && r.winnerSide === 'team2');
      const opponents = onTeam1 ? t2 : onTeam2 ? t1 : [];
      const oppLabel = opponents.map((l) => l.trim()).filter(Boolean).join(' & ') || 'Opponent';
      return { won: userWon, opponent: oppLabel };
    });
  }, [recordsForSport, profile]);

  /** Short insight strings from the data. */
  const insights = useMemo(() => {
    const lines: string[] = [];
    const { mySingles, myDoubles, opponentSingles, doublesPairs, myDoublesByPartner } = analysisByFormat;
    const totalMatches = mySingles.wins + mySingles.losses + myDoubles.wins + myDoubles.losses;
    if (totalMatches === 0) return lines;

    const totalWins = mySingles.wins + myDoubles.wins;
    const winPct = totalMatches > 0 ? Math.round((totalWins / totalMatches) * 100) : 0;
    lines.push(`You win ${winPct}% of your matches in ${getSportLabel(selectedSport)}.`);

    const singlesTotal = mySingles.wins + mySingles.losses;
    const doublesTotal = myDoubles.wins + myDoubles.losses;
    if (singlesTotal > 0 && doublesTotal > 0) {
      const singlesPct = Math.round((mySingles.wins / singlesTotal) * 100);
      const doublesPct = Math.round((myDoubles.wins / doublesTotal) * 100);
      if (singlesPct >= doublesPct + 10) {
        lines.push(`You do better in singles (${singlesPct}%) than doubles (${doublesPct}%).`);
      } else if (doublesPct >= singlesPct + 10) {
        lines.push(`You do better in doubles (${doublesPct}%) than singles (${singlesPct}%).`);
      }
    }

    const rivalsWith3 = [...Object.entries(opponentSingles), ...doublesPairs.map((p) => [p.labels.join(' & '), { wins: p.wins, losses: p.losses }] as [string, FormatStats])]
      .filter(([, s]) => s.wins + s.losses >= 3)
      .map(([label, s]) => ({ label, ...s, pct: (s.wins + s.losses) > 0 ? (s.wins / (s.wins + s.losses)) * 100 : 0 }));
    if (rivalsWith3.length > 0) {
      const best = [...rivalsWith3].sort((a, b) => b.pct - a.pct)[0];
      const name = best.label.length > 20 ? best.label.slice(0, 17) + '…' : best.label;
      lines.push(`Best rival: ${name} (${best.wins}–${best.losses}).`);
      const toughest = [...rivalsWith3].sort((a, b) => a.pct - b.pct)[0];
      if (toughest.pct < 40 && toughest.label !== best.label) {
        const tName = toughest.label.length > 20 ? toughest.label.slice(0, 17) + '…' : toughest.label;
        lines.push(`Toughest matchup: ${tName} (${toughest.wins}–${toughest.losses}).`);
      }
    }

    if (myDoublesByPartner.length > 0) {
      const withEnough = myDoublesByPartner.filter((r) => r.wins + r.losses >= 2);
      if (withEnough.length > 0) {
        const bestPartner = withEnough.sort((a, b) => (b.wins / (b.wins + b.losses)) - (a.wins / (a.wins + a.losses)))[0];
        const name = bestPartner.partnerLabel.length > 18 ? bestPartner.partnerLabel.slice(0, 15) + '…' : bestPartner.partnerLabel;
        lines.push(`Best doubles partner: ${name} (${bestPartner.wins}–${bestPartner.losses}).`);
      }
    }

    if (recentForm.length >= 3) {
      const recentWins = recentForm.filter((f) => f.won).length;
      lines.push(`Last ${recentForm.length} matches: ${recentWins} win${recentWins !== 1 ? 's' : ''}.`);
    }

    return lines;
  }, [analysisByFormat, selectedSport, recentForm]);

  if (!uid) {
    return (
      <ScreenContainer style={styles.container}>
        <View style={styles.signInGate}>
          <Text style={styles.signInGateTitle}>Analysis</Text>
          <Text style={styles.signInGateText}>Sign in to view your win/loss stats and player table.</Text>
          <TouchableOpacity style={styles.signInButton} onPress={() => navigation.navigate('Login' as never)}>
            <Text style={styles.signInButtonText}>Sign in</Text>
          </TouchableOpacity>
        </View>
      </ScreenContainer>
    );
  }

  const mates = profile?.playerMates ?? [];

  const formatStatsToDisplay = (s: FormatStats) => {
    const t = s.wins + s.losses;
    return {
      w: String(s.wins),
      l: String(s.losses),
      pct: t > 0 ? ((s.wins / t) * 100).toFixed(1) : '—',
    };
  };

  /** Get stats for a mate. By default returns *their* record vs you (their W/L). */
  const getMateStatsForFormat = (
    m: { label: string; appId?: string },
    oppStats: Record<string, FormatStats>,
    perspective: 'theirs' | 'mine' = 'theirs'
  ) => {
    let s = oppStats[m.label];
    if (!s && m.appId) {
      const key = Object.keys(oppStats).find((k) => k.includes(m.appId!));
      if (key) s = oppStats[key];
    }
    if (!s) return { w: '—', l: '—', pct: '—' };
    if (perspective === 'theirs') {
      const theirWins = s.losses;
      const theirLosses = s.wins;
      const t = theirWins + theirLosses;
      return {
        w: String(theirWins),
        l: String(theirLosses),
        pct: t > 0 ? ((theirWins / t) * 100).toFixed(1) : '—',
      };
    }
    return formatStatsToDisplay(s);
  };

  if (loading) {
    return (
      <ScreenContainer style={styles.container}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.ScoringAccent} />
          <Text style={styles.loadingText}>Loading analysis…</Text>
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.titleRow}>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>Analysis</Text>
            <Text style={styles.subtitle}>{getSportLabel(selectedSport)} stats</Text>
          </View>
          <TouchableOpacity
            style={[styles.refreshButton, refreshing && styles.refreshButtonDisabled]}
            onPress={() => loadAnalysis(true)}
            disabled={refreshing}
          >
            {refreshing ? (
              <ActivityIndicator size="small" color={colors.ScoringAccent} />
            ) : (
              <Text style={styles.refreshButtonText}>Refresh</Text>
            )}
          </TouchableOpacity>
        </View>
        <View style={styles.sportTabs}>
          {SPORTS.map((s) => {
            const isActive = selectedSport === s;
            const accent = getSportAccentColor(s);
            return (
              <TouchableOpacity
                key={s}
                style={[styles.sportTab, isActive && { backgroundColor: accent + '25', borderColor: accent }]}
                onPress={() => setSelectedSport(s)}
              >
                <Text style={[styles.sportTabText, isActive && { color: accent, fontWeight: '700' }]}>
                  {getSportLabel(s)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {!hasMatchesForSport ? (
          <View style={styles.emptySection}>
            <Text style={styles.emptyText}>No matches yet for {getSportLabel(selectedSport)}. Play from the Play tab.</Text>
          </View>
        ) : (
          <>
        <View style={styles.overviewRow}>
          <View style={[styles.overviewCard, { borderLeftColor: getSportAccentColor(selectedSport) }]}>
            <Text style={styles.overviewValue}>{overview.total}</Text>
            <Text style={styles.overviewLabel}>Matches</Text>
          </View>
          <View style={[styles.overviewCard, { borderLeftColor: getSportAccentColor(selectedSport) }]}>
            <Text style={styles.overviewValue}>{overview.wins}–{overview.losses}</Text>
            <Text style={styles.overviewLabel}>W–L</Text>
          </View>
          <View style={[styles.overviewCard, { borderLeftColor: getSportAccentColor(selectedSport) }]}>
            <Text style={[styles.overviewValue, overview.winPct >= 50 && styles.overviewValuePositive]}>
              {overview.total > 0 ? Math.round(overview.winPct) : '—'}%
            </Text>
            <Text style={styles.overviewLabel}>Win rate</Text>
          </View>
        </View>

        {profile?.currentStreak != null && profile.currentStreak > 0 && (
          <View style={styles.streakBanner}>
            <Text style={styles.streakText}>
              Current streak: {profile.currentStreak} day{profile.currentStreak !== 1 ? 's' : ''}
              {profile.longestStreak != null && profile.longestStreak > 0 && (
                <Text style={styles.streakSub}> (best: {profile.longestStreak})</Text>
              )}
            </Text>
          </View>
        )}

        {recentForm.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recent form</Text>
            <View style={styles.formList}>
              {recentForm.map((f, i) => (
                <View key={i} style={[styles.formRow, i === 0 && styles.formRowFirst]}>
                  <View style={[styles.formBadge, f.won ? styles.formBadgeWin : styles.formBadgeLoss]}>
                    <Text style={styles.formBadgeText}>{f.won ? 'W' : 'L'}</Text>
                  </View>
                  <Text style={styles.formOpponent} numberOfLines={1}>vs {f.opponent}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {insights.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Insights</Text>
            <View style={styles.insightsList}>
              {insights.map((line, i) => (
                <View key={i} style={styles.insightRow}>
                  <Text style={styles.insightBullet}>•</Text>
                  <Text style={styles.insightText}>{line}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {(() => {
          const RIVAL_MIN_MATCHES = 3;
          const RIVAL_CAP = 8;
          const singlesRivals = Object.entries(analysisByFormat.opponentSingles)
            .filter(([, s]) => s.wins + s.losses >= RIVAL_MIN_MATCHES)
            .map(([label, s]) => ({ label, wins: s.wins, losses: s.losses, total: s.wins + s.losses }));
          const doublesRivals = analysisByFormat.doublesPairs
            .filter((p) => p.wins + p.losses >= RIVAL_MIN_MATCHES)
            .map((p) => ({ label: p.labels.join(' & '), wins: p.wins, losses: p.losses, total: p.wins + p.losses }));
          const allRivals = [...singlesRivals, ...doublesRivals].sort((a, b) => b.total - a.total).slice(0, RIVAL_CAP);
          return (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Rivals (3+ matches)</Text>
              {allRivals.length === 0 ? (
                <Text style={styles.rivalsEmpty}>Play 3+ matches vs someone to see them here.</Text>
              ) : (
                <View style={styles.table}>
                  <View style={styles.headerRow}>
                    <Text style={[styles.cell, styles.headerCell]}>You vs</Text>
                    <Text style={[styles.cell, styles.headerCell, styles.cellW]}>W</Text>
                    <Text style={[styles.cell, styles.headerCell, styles.cellW]}>L</Text>
                    <Text style={[styles.cell, styles.headerCell, styles.cellPct]}>Win %</Text>
                  </View>
                  {allRivals.map((r, i) => {
                    const t = r.wins + r.losses;
                    const pct = t > 0 ? ((r.wins / t) * 100).toFixed(1) : '—';
                    return (
                      <View key={`rival-${i}`} style={styles.dataRow}>
                        <Text style={styles.cell} numberOfLines={2}>{r.label}</Text>
                        <Text style={[styles.cell, styles.cellW]}>{r.wins}</Text>
                        <Text style={[styles.cell, styles.cellW]}>{r.losses}</Text>
                        <Text style={[styles.cell, styles.cellPct]}>{pct}</Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          );
        })()}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Singles</Text>
          <View style={styles.table}>
            <View style={styles.headerRow}>
              <Text style={[styles.cell, styles.headerCell]}>Player</Text>
              <Text style={[styles.cell, styles.headerCell, styles.cellW]}>W</Text>
              <Text style={[styles.cell, styles.headerCell, styles.cellW]}>L</Text>
              <Text style={[styles.cell, styles.headerCell, styles.cellPct]}>Win %</Text>
            </View>
            <View style={styles.dataRow}>
              <Text style={styles.cell}>{profile?.displayName ?? '—'} (you)</Text>
              <Text style={[styles.cell, styles.cellW]}>{formatStatsToDisplay(analysisByFormat.mySingles).w}</Text>
              <Text style={[styles.cell, styles.cellW]}>{formatStatsToDisplay(analysisByFormat.mySingles).l}</Text>
              <Text style={[styles.cell, styles.cellPct]}>{formatStatsToDisplay(analysisByFormat.mySingles).pct}</Text>
            </View>
            {mates.map((m, i) => {
              const st = getMateStatsForFormat(m, analysisByFormat.opponentSingles);
              return (
                <View key={`s-${i}`} style={styles.dataRow}>
                  <View style={styles.cellPlayer}>
                    <Text style={styles.cell} numberOfLines={1}>{m.label}</Text>
                    {!m.appId && <Text style={styles.unregisteredTag}>unregistered</Text>}
                  </View>
                  <Text style={[styles.cell, styles.cellW]}>{st.w}</Text>
                  <Text style={[styles.cell, styles.cellW]}>{st.l}</Text>
                  <Text style={[styles.cell, styles.cellPct]}>{st.pct}</Text>
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Doubles</Text>
          <View style={styles.table}>
            <View style={styles.headerRow}>
              <Text style={[styles.cell, styles.headerCell]}>Player(s)</Text>
              <Text style={[styles.cell, styles.headerCell, styles.cellW]}>W</Text>
              <Text style={[styles.cell, styles.headerCell, styles.cellW]}>L</Text>
              <Text style={[styles.cell, styles.headerCell, styles.cellPct]}>Win %</Text>
            </View>
            {analysisByFormat.myDoublesByPartner.length > 0
              ? analysisByFormat.myDoublesByPartner.map((row, i) => {
                  const t = row.wins + row.losses;
                  const pct = t > 0 ? ((row.wins / t) * 100).toFixed(1) : '—';
                  const youLabel = profile?.displayName ?? 'You';
                  return (
                    <View key={`me-d-${i}`} style={styles.dataRow}>
                      <Text style={styles.cell} numberOfLines={2}>{`${youLabel} & ${row.partnerLabel}`}</Text>
                      <Text style={[styles.cell, styles.cellW]}>{row.wins}</Text>
                      <Text style={[styles.cell, styles.cellW]}>{row.losses}</Text>
                      <Text style={[styles.cell, styles.cellPct]}>{pct}</Text>
                    </View>
                  );
                })
              : (
                <View style={styles.dataRow}>
                  <Text style={styles.cell}>{profile?.displayName ?? '—'} (you)</Text>
                  <Text style={[styles.cell, styles.cellW]}>{formatStatsToDisplay(analysisByFormat.myDoubles).w}</Text>
                  <Text style={[styles.cell, styles.cellW]}>{formatStatsToDisplay(analysisByFormat.myDoubles).l}</Text>
                  <Text style={[styles.cell, styles.cellPct]}>{formatStatsToDisplay(analysisByFormat.myDoubles).pct}</Text>
                </View>
              )}
            {analysisByFormat.doublesPairs.map((pair, i) => {
              // Show that pair's record (their wins = my losses vs them, their losses = my wins vs them)
              const theirWins = pair.losses;
              const theirLosses = pair.wins;
              const t = theirWins + theirLosses;
              const pct = t > 0 ? ((theirWins / t) * 100).toFixed(1) : '—';
              const pairLabel = pair.labels.join(' & ');
              return (
                <View key={`d-${i}`} style={styles.dataRow}>
                  <Text style={styles.cell} numberOfLines={2}>{pairLabel}</Text>
                  <Text style={[styles.cell, styles.cellW]}>{theirWins}</Text>
                  <Text style={[styles.cell, styles.cellW]}>{theirLosses}</Text>
                  <Text style={[styles.cell, styles.cellPct]}>{pct}</Text>
                </View>
              );
            })}
          </View>
        </View>
          </>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.ScoringBackground },
  scroll: { padding: 20, paddingBottom: 40 },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
    gap: 12,
  },
  titleBlock: { flex: 1, minWidth: 0 },
  title: { fontSize: 22, fontWeight: '700', color: colors.ScoringTextPrimary, marginBottom: 4 },
  subtitle: { fontSize: 15, color: colors.ScoringTextSecondary, marginBottom: 0 },
  refreshButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: colors.ScoringSurface,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  refreshButtonDisabled: { opacity: 0.7 },
  refreshButtonText: { fontSize: 15, fontWeight: '600', color: colors.ScoringAccent },
  sportTabs: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  sportTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.ScoringCourt,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  sportTabText: { fontSize: 13, fontWeight: '600', color: colors.ScoringTextPrimary },
  overviewRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  overviewCard: {
    flex: 1,
    backgroundColor: colors.ScoringSurface,
    borderRadius: 12,
    padding: 14,
    borderLeftWidth: 4,
  },
  overviewValue: { fontSize: 20, fontWeight: '700', color: colors.ScoringTextPrimary },
  overviewValuePositive: { color: colors.ScoringSetWin },
  overviewLabel: { fontSize: 12, color: colors.ScoringTextSecondary, marginTop: 2 },
  streakBanner: {
    backgroundColor: colors.ScoringCourt,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  streakText: { fontSize: 14, fontWeight: '600', color: colors.ScoringTextPrimary },
  streakSub: { fontSize: 13, color: colors.ScoringTextSecondary, fontWeight: '400' },
  formList: { backgroundColor: colors.ScoringSurface, borderRadius: 12, overflow: 'hidden' },
  formRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: colors.ScoringCourt },
  formRowFirst: { borderTopWidth: 0 },
  formBadge: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  formBadgeWin: { backgroundColor: colors.ScoringSetWin },
  formBadgeLoss: { backgroundColor: colors.ScoringCourt },
  formBadgeText: { fontSize: 12, fontWeight: '700', color: colors.ScoringTextPrimary },
  formOpponent: { flex: 1, fontSize: 14, color: colors.ScoringTextPrimary },
  insightsList: { backgroundColor: colors.ScoringSurface, borderRadius: 12, padding: 14 },
  insightRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8 },
  insightBullet: { fontSize: 14, color: colors.ScoringAccent, marginRight: 8 },
  insightText: { flex: 1, fontSize: 14, color: colors.ScoringTextPrimary, lineHeight: 20 },
  emptySection: { paddingVertical: 32, alignItems: 'center' },
  emptyText: { fontSize: 15, color: colors.ScoringTextSecondary, textAlign: 'center' },
  rivalsEmpty: { fontSize: 14, color: colors.ScoringTextSecondary, marginBottom: 8 },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  loadingText: { marginTop: 12, fontSize: 16, color: colors.ScoringTextSecondary },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.ScoringTextPrimary, marginBottom: 10 },
  table: { backgroundColor: colors.ScoringSurface, borderRadius: 12, overflow: 'hidden' },
  headerRow: { flexDirection: 'row', backgroundColor: colors.ScoringCourt, paddingVertical: 12, paddingHorizontal: 16 },
  dataRow: { flexDirection: 'row', paddingVertical: 12, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: colors.ScoringCourt },
  cell: { flex: 1, color: colors.ScoringTextPrimary, fontSize: 14 },
  cellPlayer: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerCell: { fontWeight: '700', color: colors.ScoringTextSecondary },
  cellW: { flex: 0.4, textAlign: 'center' },
  cellPct: { flex: 0.5, textAlign: 'right' },
  unregisteredTag: { fontSize: 11, fontWeight: '600', color: colors.Error },
  signInGate: { flex: 1, padding: 24, justifyContent: 'center' },
  signInGateTitle: { fontSize: 24, fontWeight: '700', color: colors.ScoringTextPrimary, marginBottom: 12 },
  signInGateText: { fontSize: 16, color: colors.ScoringTextSecondary, marginBottom: 24 },
  signInButton: { backgroundColor: colors.ScoringAccent, borderRadius: 12, padding: 16, alignItems: 'center' },
  signInButtonText: { color: colors.ScoringBackground, fontSize: 16, fontWeight: '600' },
});
