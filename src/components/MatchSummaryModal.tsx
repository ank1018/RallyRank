import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, ScrollView, ActivityIndicator } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors } from '../theme/colors';
import { getCurrentUid, getMatchHistory } from '../services/firebase';
import { getAchievementById } from '../config/achievements';
import { getSportLabel } from '../config/sportConfig';
import type { MatchSummaryPayload } from '../screens/PlayScreen';
import type { Sport } from '../types/firestore';

const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function formatDuration(ms: number): string {
  const mins = Math.floor(ms / 60000);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export default function MatchSummaryModal({
  visible,
  payload,
  error,
  onDone,
  onShare,
}: {
  visible: boolean;
  payload: MatchSummaryPayload | null;
  error: string | null;
  onDone: () => void;
  onShare?: (payload: MatchSummaryPayload) => void;
}) {
  const [matchesThisWeek, setMatchesThisWeek] = useState<number | null>(null);

  useEffect(() => {
    if (!visible || !payload) {
      setMatchesThisWeek(null);
      return;
    }
    const uid = getCurrentUid();
    if (!uid) {
      setMatchesThisWeek(0);
      return;
    }
    let cancelled = false;
    getMatchHistory(uid).then((records) => {
      if (cancelled) return;
      const cutoff = Date.now() - ONE_WEEK_MS;
      const count = records.filter((r) => r.playedAtMillis >= cutoff).length;
      setMatchesThisWeek(count);
    });
    return () => {
      cancelled = true;
    };
  }, [visible, payload]);

  if (!payload) return null;

  const scoreLine = payload.setScores.map(([a, b]) => `${a}-${b}`).join(', ');
  const sportLabel = getSportLabel(payload.sport as Sport);

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.card}>
          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            <Text style={styles.title}>Match summary</Text>

            {error ? (
              <Text style={styles.error}>{error}</Text>
            ) : null}

            <View style={styles.resultRow}>
              <Text style={styles.resultText}>
                {payload.isWinner ? 'You won' : 'You lost'} {scoreLine}
              </Text>
              <Text style={styles.opponent}>vs {payload.opponentLabel}</Text>
              <Text style={styles.sport}>{sportLabel}</Text>
            </View>

            <Text style={styles.duration}>Duration: {formatDuration(payload.durationMs)}</Text>

            <View style={styles.statsRow}>
              <Text style={styles.statsLabel}>Your streak</Text>
              <Text style={styles.statsValue}>{payload.currentStreak} day{payload.currentStreak !== 1 ? 's' : ''}</Text>
              {payload.longestStreak > 0 && (
                <Text style={styles.statsSub}>Longest: {payload.longestStreak} days</Text>
              )}
            </View>

            <View style={styles.statsRow}>
              <Text style={styles.statsLabel}>This week</Text>
              {matchesThisWeek === null ? (
                <ActivityIndicator size="small" color={colors.ScoringAccent} />
              ) : (
                <Text style={styles.statsValue}>{matchesThisWeek} match{matchesThisWeek !== 1 ? 'es' : ''}</Text>
              )}
            </View>

            {payload.newlyUnlockedAchievementIds.length > 0 ? (
              <View style={styles.achievementsBlock}>
                <Text style={styles.achievementsTitle}>Achievements unlocked</Text>
                {payload.newlyUnlockedAchievementIds.map((id) => {
                  const a = getAchievementById(id);
                  return a ? (
                    <View key={id} style={styles.achievementCard}>
                      <Text style={styles.achievementTitle}>{a.title}</Text>
                      <Text style={styles.achievementDesc}>{a.description}</Text>
                    </View>
                  ) : null;
                })}
              </View>
            ) : null}

            <View style={styles.buttons}>
              {onShare ? (
                <TouchableOpacity style={styles.shareButton} onPress={() => onShare(payload)}>
                  <MaterialCommunityIcons name="share-variant" size={20} color={colors.ScoringTextPrimary} />
                  <Text style={styles.shareButtonText}>Share</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.doneButton} onPress={onDone}>
                <Text style={styles.doneButtonText}>Done</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: colors.ScoringSurface,
    borderRadius: 16,
    maxHeight: '80%',
  },
  scroll: { padding: 24, paddingBottom: 32 },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ScoringTextPrimary,
    marginBottom: 16,
  },
  error: {
    color: colors.Error,
    fontSize: 14,
    marginBottom: 12,
  },
  resultRow: { marginBottom: 8 },
  resultText: { fontSize: 16, fontWeight: '600', color: colors.ScoringTextPrimary },
  opponent: { fontSize: 14, color: colors.ScoringTextSecondary, marginTop: 2 },
  sport: { fontSize: 13, color: colors.ScoringTextSecondary, marginTop: 2 },
  duration: { fontSize: 14, color: colors.ScoringTextSecondary, marginBottom: 16 },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  statsLabel: { fontSize: 14, color: colors.ScoringTextSecondary, marginRight: 8 },
  statsValue: { fontSize: 14, fontWeight: '600', color: colors.ScoringTextPrimary },
  statsSub: { fontSize: 13, color: colors.ScoringTextSecondary, marginLeft: 8 },
  achievementsBlock: { marginTop: 16, marginBottom: 20 },
  achievementsTitle: { fontSize: 13, fontWeight: '600', color: colors.ScoringTextSecondary, marginBottom: 8 },
  achievementCard: {
    backgroundColor: colors.ScoringCourt,
    borderRadius: 8,
    padding: 10,
    marginBottom: 6,
  },
  achievementTitle: { fontSize: 14, fontWeight: '600', color: colors.ScoringAccent },
  achievementDesc: { fontSize: 13, color: colors.ScoringTextSecondary, marginTop: 2 },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 8, alignItems: 'center' },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: colors.ScoringCourt,
  },
  shareButtonText: { fontSize: 14, fontWeight: '600', color: colors.ScoringTextPrimary },
  doneButton: {
    flex: 1,
    backgroundColor: colors.ScoringAccent,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  doneButtonText: { color: colors.ScoringBackground, fontSize: 16, fontWeight: '600' },
});
