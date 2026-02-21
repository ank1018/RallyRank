import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Share } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import ScreenContainer from '../components/ScreenContainer';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/colors';
import { subscribeMatchHistory } from '../services/firebase';
import type { MatchRecord } from '../types/firestore';
import type { Sport } from '../types/firestore';
import { SPORTS, getSportLabel, getSportAccentColor } from '../config/sportConfig';
import { buildMatchShareMessageFromRecord } from './PlayScreen';

type SportFilter = Sport | 'all';

export default function MatchesScreen() {
  const { uid, profile } = useAuth();
  const selfLabel = profile ? `${profile.displayName} (${profile.appId})` : null;
  const [records, setRecords] = useState<MatchRecord[]>([]);
  const [sportFilter, setSportFilter] = useState<SportFilter>('all');

  useEffect(() => {
    if (!uid) return;
    const unsub = subscribeMatchHistory(uid, setRecords);
    return unsub;
  }, [uid]);

  const filteredRecords = sportFilter === 'all'
    ? records
    : records.filter((r) => (r.sport ?? 'badminton') === sportFilter);
  const emptyFiltered = filteredRecords.length === 0;
  const emptyAll = records.length === 0;

  return (
    <ScreenContainer style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Matches</Text>
        <Text style={styles.subtitle}>Recent match history</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          <TouchableOpacity
            style={[styles.filterChip, sportFilter === 'all' && styles.filterChipActive]}
            onPress={() => setSportFilter('all')}
          >
            <Text style={[styles.filterChipText, sportFilter === 'all' && styles.filterChipTextActive]}>All</Text>
          </TouchableOpacity>
          {SPORTS.map((s) => {
            const isActive = sportFilter === s;
            const accent = getSportAccentColor(s);
            return (
              <TouchableOpacity
                key={s}
                style={[styles.filterChip, isActive && { backgroundColor: accent + '30', borderColor: accent }]}
                onPress={() => setSportFilter(s)}
              >
                <Text style={[styles.filterChipText, isActive && { color: accent, fontWeight: '700' }]}>
                  {getSportLabel(s)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        {emptyFiltered ? (
          <Text style={styles.empty}>
            {emptyAll
              ? 'No matches yet. Play a match from the Play tab.'
              : `No matches yet for ${sportFilter === 'all' ? 'any sport' : getSportLabel(sportFilter)}.`}
          </Text>
        ) : (
          filteredRecords.map((r, i) => {
            const sport = r.sport ?? 'badminton';
            const accent = getSportAccentColor(sport);
            const scoreStr = r.setScores.map(([a, b]) => `${a}–${b}`).join(', ');
            const team1 = r.team1PlayerLabels.join(' / ') || 'Team 1';
            const team2 = r.team2PlayerLabels.join(' / ') || 'Team 2';
            const winnerLabel = r.winnerSide === 'team1' ? r.team1PlayerLabels.join(' / ') : r.team2PlayerLabels.join(' / ');
            const date = new Date(r.playedAtMillis);
            const dateStr = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
            const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            return (
              <View key={i} style={[styles.card, { borderLeftColor: accent }]}>
                <View style={styles.cardTop}>
                  <Text style={styles.cardScore}>{scoreStr}</Text>
                  <View style={styles.cardMeta}>
                    <View style={[styles.badge, { backgroundColor: accent + '25' }]}>
                      <Text style={[styles.badgeText, { color: accent }]}>{getSportLabel(sport)}</Text>
                    </View>
                    <Text style={styles.badgeText}>·</Text>
                    <Text style={styles.badgeText}>{r.format}</Text>
                  </View>
                </View>
                <Text style={styles.cardVs} numberOfLines={2}>
                  {team1} vs {team2}
                </Text>
                <View style={styles.cardBottom}>
                  <Text style={styles.cardWinner} numberOfLines={1}>
                    {winnerLabel}
                  </Text>
                  <View style={styles.cardRight}>
                    <Text style={styles.cardDate}>{dateStr} {timeStr}</Text>
                    <TouchableOpacity
                      style={styles.shareIconBtn}
                      onPress={() => Share.share({ message: buildMatchShareMessageFromRecord(r, selfLabel), title: 'Match result' })}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <MaterialCommunityIcons name="share-variant" size={18} color={colors.ScoringTextSecondary} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.ScoringBackground },
  scroll: { padding: 20, paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: '700', color: colors.ScoringTextPrimary, marginBottom: 4 },
  subtitle: { fontSize: 15, color: colors.ScoringTextSecondary, marginBottom: 12 },
  filterRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  filterChip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: colors.ScoringCourt,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  filterChipActive: { backgroundColor: colors.ScoringAccent + '30', borderColor: colors.ScoringAccent },
  filterChipText: { fontSize: 14, fontWeight: '600', color: colors.ScoringTextPrimary },
  filterChipTextActive: { color: colors.ScoringAccent },
  empty: { color: colors.ScoringTextSecondary, textAlign: 'center', marginTop: 24 },
  card: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: colors.ScoringSurface,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderLeftWidth: 4,
    alignItems: 'flex-start',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 4,
    gap: 8,
  },
  cardScore: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    fontWeight: '700',
    color: colors.ScoringTextPrimary,
  },
  cardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  badge: { paddingVertical: 2, paddingHorizontal: 6, borderRadius: 4 },
  badgeText: { color: colors.ScoringTextSecondary, fontSize: 11, fontWeight: '600' },
  cardVs: {
    fontSize: 13,
    color: colors.ScoringTextSecondary,
    marginBottom: 6,
    width: '100%',
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    gap: 8,
  },
  cardWinner: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: colors.ScoringAccent,
  },
  cardRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardDate: { fontSize: 11, color: colors.ScoringTextSecondary },
  shareIconBtn: { padding: 4 },
});
