import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Modal,
  Alert,
  useWindowDimensions,
  KeyboardAvoidingView,
  Platform,
  Share,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/colors';
import ScreenContainer from '../components/ScreenContainer';
import CourtView from '../components/CourtView';
import SportIcon from '../components/SportIcon';
import PlayerSuggestInput, { type SuggestionItem } from '../components/PlayerSuggestInput';
import MatchSummaryModal from '../components/MatchSummaryModal';
import {
  createInitialMatchState,
  scorePoint,
  undoPoint,
  redoPoint,
  matchWinner,
  matchRecordFromMatchState,
} from '../utils/ScoringEngine';
import type { MatchState, MatchFormat, ServingPlayerIndex, Sport, MatchRecord } from '../types/firestore';
import { SPORTS, getSportConfig, getSportLabel } from '../config/sportConfig';
import {
  resolvePlayer,
  addPlayerMate,
  labelToSavedPlayer,
  saveMatchRecord,
  updateUserProgressAfterMatch,
  updateEngagementAfterMatch,
  getCurrentUid,
} from '../services/firebase';
import type { SavedPlayer } from '../types/firestore';
import { getAchievementById } from '../config/achievements';

type Phase = 'setup' | 'live';

export interface MatchSummaryPayload {
  setScores: number[][];
  opponentLabel: string;
  sport: string;
  durationMs: number;
  isWinner: boolean;
  currentStreak: number;
  longestStreak: number;
  newlyUnlockedAchievementIds: string[];
}

export function buildMatchShareMessage(payload: MatchSummaryPayload): string {
  const scoreLine = payload.setScores.map(([a, b]) => `${a}-${b}`).join(', ');
  const result = payload.isWinner ? 'won' : 'lost';
  const sportLabel = getSportLabel(payload.sport as Sport);
  return `Just ${result} ${scoreLine} vs ${payload.opponentLabel} in ${sportLabel} – RallyRank`;
}

/** Build share message from a match record. If selfLabel is provided, uses "Just won/lost ... vs X". */
export function buildMatchShareMessageFromRecord(
  record: MatchRecord,
  selfLabel: string | null
): string {
  const scoreLine = record.setScores.map(([a, b]) => `${a}-${b}`).join(', ');
  const sportLabel = getSportLabel((record.sport ?? 'badminton') as Sport);
  if (selfLabel) {
    const t1 = record.team1PlayerLabels ?? [];
    const t2 = record.team2PlayerLabels ?? [];
    const onTeam1 = t1.some((l) => l.trim() === selfLabel.trim() || l.includes(selfLabel.split(' ')[0] ?? ''));
    const onTeam2 = t2.some((l) => l.trim() === selfLabel.trim() || l.includes(selfLabel.split(' ')[0] ?? ''));
    const isWinner =
      (onTeam1 && record.winnerSide === 'team1') || (onTeam2 && record.winnerSide === 'team2');
    const opponents = onTeam1 ? t2 : onTeam2 ? t1 : [];
    const opponentLabel = opponents.join(' / ') || 'Opponent';
    const result = isWinner ? 'won' : 'lost';
    return `Just ${result} ${scoreLine} vs ${opponentLabel} in ${sportLabel} – RallyRank`;
  }
  const winnerLabel = record.winnerSide === 'team1' ? (record.team1PlayerLabels ?? []).join(' / ') : (record.team2PlayerLabels ?? []).join(' / ');
  const loserLabel = record.winnerSide === 'team1' ? (record.team2PlayerLabels ?? []).join(' / ') : (record.team1PlayerLabels ?? []).join(' / ');
  return `${winnerLabel || 'Winner'} beat ${loserLabel || 'Opponent'} ${scoreLine} in ${sportLabel} – RallyRank`;
}

export default function PlayScreen() {
  const { profile, refreshProfile } = useAuth();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  const [phase, setPhase] = useState<Phase>('setup');
  const [sport, setSport] = useState<Sport>('badminton');
  const [pointsOptionIndex, setPointsOptionIndex] = useState(0);
  const [format, setFormat] = useState<MatchFormat>('Singles');
  const [setsToWinMatch, setSetsToWinMatch] = useState<1 | 2 | 3>(2);
  const [team1Slots, setTeam1Slots] = useState<string[]>(['']);
  const [team2Slots, setTeam2Slots] = useState<string[]>(['']);
  const [matchState, setMatchState] = useState<MatchState | null>(null);
  const [winnerDialog, setWinnerDialog] = useState<{ winner: string; team: 'team1' | 'team2' } | null>(null);
  const [addPlayerVisible, setAddPlayerVisible] = useState(false);
  const [addPlayerTarget, setAddPlayerTarget] = useState<{ team: 1 | 2; index: number } | null>(null);
  const [addPlayerInput, setAddPlayerInput] = useState('');
  const [addPlayerError, setAddPlayerError] = useState('');
  const [matchPaused, setMatchPaused] = useState(false);
  const [summaryPayload, setSummaryPayload] = useState<MatchSummaryPayload | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const mates = profile?.playerMates ?? [];
  const selfLabel = profile ? `${profile.displayName} (${profile.appId})` : '';
  /** Suggestions for a slot: self + mates, excluding players already in other slots. */
  const getSuggestionsForSlot = (team: 1 | 2, index: number): SuggestionItem[] => {
    const otherValues =
      team === 1
        ? [...team1Slots.slice(0, index), ...team1Slots.slice(index + 1), ...team2Slots].filter(Boolean)
        : [...team1Slots, ...team2Slots.slice(0, index), ...team2Slots.slice(index + 1)].filter(Boolean);
    const set = new Set(otherValues);
    return [
      ...(selfLabel && !set.has(selfLabel) ? [{ label: selfLabel, isUnregistered: false as const }] : []),
      ...mates.filter((m) => !set.has(m.label)).map((m) => ({ label: m.label, isUnregistered: !m.appId })),
    ];
  };

  const setTeam1Slot = (index: number, value: string) => {
    const next = [...team1Slots];
    next[index] = value;
    setTeam1Slots(next);
  };
  const setTeam2Slot = (index: number, value: string) => {
    const next = [...team2Slots];
    next[index] = value;
    setTeam2Slots(next);
  };

  const openAddPlayer = (team: 1 | 2, index: number) => {
    setAddPlayerTarget({ team, index });
    setAddPlayerInput('');
    setAddPlayerError('');
    setAddPlayerVisible(true);
  };

  const confirmAddPlayer = async () => {
    if (!addPlayerTarget) return;
    const resolved = await resolvePlayer(addPlayerInput);
    if ('unregistered' in resolved) {
      const mate: SavedPlayer = { label: resolved.label };
      const uid = getCurrentUid();
      if (uid) await addPlayerMate(uid, mate);
      if (addPlayerTarget.team === 1) setTeam1Slot(addPlayerTarget.index, resolved.label);
      else setTeam2Slot(addPlayerTarget.index, resolved.label);
    } else {
      const mate: SavedPlayer = {
        appId: resolved.profile.appId,
        phoneNumber: resolved.profile.phoneNumber || undefined,
        displayName: resolved.profile.displayName,
        label: resolved.label,
      };
      const uid = getCurrentUid();
      if (uid) await addPlayerMate(uid, mate);
      if (addPlayerTarget.team === 1) setTeam1Slot(addPlayerTarget.index, resolved.label);
      else setTeam2Slot(addPlayerTarget.index, resolved.label);
    }
    setAddPlayerVisible(false);
    setAddPlayerTarget(null);
  };

  const startMatch = () => {
    const t1 = effectiveFormat === 'Singles'
      ? [team1Slots[0]?.trim() || 'Player 1']
      : [team1Slots[0]?.trim() || 'Player 1', team1Slots[1]?.trim() || 'Player 2'];
    const t2 = effectiveFormat === 'Singles'
      ? [team2Slots[0]?.trim() || 'Player 2']
      : [team2Slots[0]?.trim() || 'Player 3', team2Slots[1]?.trim() || 'Player 4'];
    const sportConfig = getSportConfig(sport);
    const pointsOpt = sportConfig.pointsOptions[Math.min(pointsOptionIndex, sportConfig.pointsOptions.length - 1)];
    const state = createInitialMatchState(
      effectiveFormat,
      setsToWinMatch,
      t1,
      t2,
      sport,
      pointsOpt.pointsToWinSet,
      pointsOpt.maxPointsSet
    );
    setMatchState(state);
    setMatchPaused(false);
    setPhase('live');
  };

  const handleScore = useCallback((forTeam: 'team1' | 'team2') => {
    setMatchState((prev) => {
      if (!prev) return null;
      const next: MatchState = {
        ...prev,
        currentScore: [prev.currentScore[0], prev.currentScore[1]],
        setScores: prev.setScores.map((r) => [...r]),
      };
      scorePoint(next, forTeam);
      const winner = matchWinner(next);
      if (winner) {
        const winnerLabel = winner === 'team1' ? (next.team1Players.join(' / ') || 'Team 1') : (next.team2Players.join(' / ') || 'Team 2');
        setWinnerDialog({ winner: winnerLabel, team: winner });
      }
      return next;
    });
  }, []);

  const handleUndo = () => {
    setMatchState((prev) => {
      if (!prev) return null;
      const next = { ...prev };
      undoPoint(next);
      return next;
    });
  };

  const handleRedo = () => {
    setMatchState((prev) => {
      if (!prev) return null;
      const next = { ...prev };
      redoPoint(next);
      return next;
    });
  };

  const requestEndMatch = () => {
    if (!matchState) return;
    Alert.alert(
      'End match?',
      'The match will be recorded with the current score. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'End match',
          style: 'destructive',
          onPress: () => {
            const sets = matchState.setScores;
            const [t1, t2] = matchState.currentScore;
            let winnerSide: 'team1' | 'team2';
            if (sets.length > 0) {
              const setWins = [0, 0];
              sets.forEach(([a, b]) => {
                if (a > b) setWins[0]++;
                else setWins[1]++;
              });
              winnerSide = setWins[0] >= setWins[1] ? 'team1' : 'team2';
            } else {
              winnerSide = t1 >= t2 ? 'team1' : 'team2';
            }
            const winnerLabel = winnerSide === 'team1' ? (matchState.team1Players.join(' / ') || 'Team 1') : (matchState.team2Players.join(' / ') || 'Team 2');
            setWinnerDialog({ winner: winnerLabel, team: winnerSide });
          },
        },
      ]
    );
  };

  const closeSummaryAndReset = () => {
    setSummaryPayload(null);
    setSummaryError(null);
    setMatchState(null);
    setPhase('setup');
    setTeam1Slots(effectiveFormat === 'Singles' ? [''] : ['', '']);
    setTeam2Slots(effectiveFormat === 'Singles' ? [''] : ['', '']);
  };

  const confirmWinner = async () => {
    if (!matchState || !winnerDialog) return;
    const uid = getCurrentUid();
    const userLabel = profile?.displayName ?? '';
    const onTeam1 = matchState.team1Players.some((p) => p.includes(userLabel));
    const isWinner = (winnerDialog.team === 'team1' && onTeam1) || (winnerDialog.team === 'team2' && !onTeam1);
    let setsWon = 0,
      setsLost = 0,
      pointsWon = 0,
      pointsLost = 0;
    matchState.setScores.forEach(([a, b]) => {
      if (onTeam1) {
        setsWon += a > b ? 1 : 0;
        setsLost += a > b ? 0 : 1;
        pointsWon += a;
        pointsLost += b;
      } else {
        setsWon += b > a ? 1 : 0;
        setsLost += b > a ? 0 : 1;
        pointsWon += b;
        pointsLost += a;
      }
    });
    const opponentLabels =
      onTeam1 ? matchState.team2Players : matchState.team1Players;
    const opponentLabel = opponentLabels.join(' / ') || 'Opponent';
    const selfLabel = profile ? `${profile.displayName} (${profile.appId})` : '';
    const startedAt = matchState.startedAtMillis;
    const durationMs = Date.now() - startedAt;

    setWinnerDialog(null);

    if (uid) {
      setSummaryError(null);
      try {
        const record = matchRecordFromMatchState(matchState);
        await saveMatchRecord(uid, record);
        await updateUserProgressAfterMatch(uid, isWinner, setsWon, setsLost, pointsWon, pointsLost);
        const engagement = await updateEngagementAfterMatch(uid, {
          isWinner,
          format: matchState.format,
          opponentLabels,
          selfLabel,
        });
        const allPlayerLabels = [...matchState.team1Players, ...matchState.team2Players].filter(Boolean);
        for (const label of allPlayerLabels) {
          if (label.trim() === selfLabel.trim()) continue;
          const mate = labelToSavedPlayer(label);
          await addPlayerMate(uid, mate);
        }
        await refreshProfile();
        setSummaryPayload({
          setScores: matchState.setScores,
          opponentLabel,
          sport: matchState.sport ?? 'badminton',
          durationMs,
          isWinner,
          currentStreak: engagement.currentStreak,
          longestStreak: engagement.longestStreak,
          newlyUnlockedAchievementIds: engagement.newlyUnlockedAchievementIds,
        });
      } catch (e) {
        setSummaryError(e instanceof Error ? e.message : 'Something went wrong');
        setSummaryPayload({
          setScores: matchState.setScores,
          opponentLabel,
          sport: matchState.sport ?? 'badminton',
          durationMs,
          isWinner,
          currentStreak: 0,
          longestStreak: 0,
          newlyUnlockedAchievementIds: [],
        });
      }
    } else {
      setSummaryPayload({
        setScores: matchState.setScores,
        opponentLabel,
        sport: matchState.sport ?? 'badminton',
        durationMs,
        isWinner,
        currentStreak: 0,
        longestStreak: 0,
        newlyUnlockedAchievementIds: [],
      });
    }
  };

  const sportConfigForSetup = getSportConfig(sport);
  const effectiveFormat = sportConfigForSetup.formatOptions.includes(format) ? format : sportConfigForSetup.formatOptions[0];
  const formatSlots = effectiveFormat === 'Singles' ? 1 : 2;
  const ensureSlots = () => {
    if (team1Slots.length !== formatSlots) setTeam1Slots(effectiveFormat === 'Singles' ? [''] : ['', '']);
    if (team2Slots.length !== formatSlots) setTeam2Slots(effectiveFormat === 'Singles' ? [''] : ['', '']);
  };
  if (team1Slots.length !== formatSlots || team2Slots.length !== formatSlots) ensureSlots();

  if (phase === 'setup') {
    const setupAccent = getSportConfig(sport).accentColor;
    const sportConfig = getSportConfig(sport);
    const pointsOpt = sportConfig.pointsOptions[Math.min(pointsOptionIndex, sportConfig.pointsOptions.length - 1)];
    const setupSummary = `Best of ${setsToWinMatch === 1 ? '1' : setsToWinMatch === 2 ? '3' : '5'} · ${pointsOpt.label}`;

    return (
      <ScreenContainer style={styles.container}>
        <KeyboardAvoidingView
          style={styles.setupKeyboard}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
        >
          <ScrollView
            contentContainerStyle={styles.setupScroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.setupHeader}>
              <Text style={styles.setupTitle}>New match</Text>
              <Text style={styles.setupSubtitle}>Sport, format & players</Text>
              <View style={[styles.setupHeaderAccent, { backgroundColor: setupAccent }]} />
            </View>

            <View style={styles.setupCard}>
              <Text style={styles.setupCardLabel}>Sport</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sportRow}>
                {SPORTS.map((s) => {
                  const config = getSportConfig(s);
                  const isActive = sport === s;
                  return (
                    <TouchableOpacity
                      key={s}
                      style={[styles.sportChip, isActive && styles.sportChipActive, isActive && { borderColor: config.accentColor, backgroundColor: config.accentColor + '22' }]}
                      onPress={() => {
                        setSport(s);
                        setPointsOptionIndex(0);
                        const cfg = getSportConfig(s);
                        setSetsToWinMatch(cfg.setsToWinMatchOptions[0]);
                        setFormat(cfg.formatOptions[0]);
                      }}
                      activeOpacity={0.85}
                    >
                      <SportIcon sport={s} size={24} />
                      <Text style={[styles.sportChipLabel, isActive && { color: config.accentColor }]} numberOfLines={1}>
                        {getSportLabel(s)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            <View style={styles.setupCard}>
              <Text style={styles.setupCardLabel}>Format & scoring</Text>
              {(() => {
                const pointsOptions = sportConfig.pointsOptions;
                const setsOptions = sportConfig.setsToWinMatchOptions;
                const formatOptions = sportConfig.formatOptions;
                const safePointsIndex = Math.min(pointsOptionIndex, pointsOptions.length - 1);
                const effectiveFormat = formatOptions.includes(format) ? format : formatOptions[0];
                return (
                  <>
                    <View style={styles.formatRow}>
                      <View style={styles.formatCol}>
                        <Text style={styles.formatSectionLabel}>Format</Text>
                        <View style={styles.segmentedRow}>
                          {formatOptions.map((f) => (
                            <TouchableOpacity
                              key={f}
                              style={[styles.segmentedBtn, effectiveFormat === f && { backgroundColor: setupAccent }]}
                              onPress={() => setFormat(f)}
                            >
                              <Text style={[styles.segmentedBtnText, effectiveFormat === f && styles.segmentedBtnTextActive]}>{f}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                      <View style={styles.formatCol}>
                        <Text style={styles.formatSectionLabel}>Best of</Text>
                        <View style={styles.segmentedRow}>
                          {setsOptions.map((n) => (
                            <TouchableOpacity
                              key={n}
                              style={[styles.segmentedBtn, setsToWinMatch === n && { backgroundColor: setupAccent }]}
                              onPress={() => setSetsToWinMatch(n)}
                            >
                              <Text style={[styles.segmentedBtnText, setsToWinMatch === n && styles.segmentedBtnTextActive]}>
                                {n === 1 ? '1' : n === 2 ? '3' : '5'}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    </View>

                    <View style={styles.formatSection}>
                      <Text style={styles.formatSectionLabel}>Points per set</Text>
                      <View style={styles.segmentedRow}>
                        {pointsOptions.map((opt, idx) => (
                          <TouchableOpacity
                            key={opt.label}
                            style={[styles.segmentedBtn, (safePointsIndex === idx) && { backgroundColor: setupAccent }]}
                            onPress={() => setPointsOptionIndex(idx)}
                          >
                            <Text style={[styles.segmentedBtnText, (safePointsIndex === idx) && styles.segmentedBtnTextActive]}>
                              {opt.label}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>

                    <Text style={styles.setupSummary}>{setupSummary}</Text>
                  </>
                );
              })()}
            </View>

            <View style={styles.setupCard}>
              <Text style={styles.setupCardLabel}>Teams</Text>
              <View style={styles.teamsRow}>
                <View style={styles.teamCol}>
                  <View style={styles.teamHeader}>
                    <View style={[styles.teamHeaderBadge, { backgroundColor: setupAccent }]}>
                      <Text style={styles.teamHeaderBadgeText}>1</Text>
                    </View>
                    <Text style={styles.teamLabel}>Team 1</Text>
                  </View>
                  {team1Slots.map((val, i) => (
                    <View key={i} style={styles.slotBlock}>
                      <PlayerSuggestInput
                        value={val}
                        onChangeText={(t) => setTeam1Slot(i, t)}
                        suggestions={getSuggestionsForSlot(1, i)}
                        placeholder={formatSlots === 1 ? 'Player name' : `Player ${i + 1}`}
                        minCharsToShow={3}
                        noMargin
                        inputStyle={styles.slotInput}
                      />
                      <TouchableOpacity onPress={() => openAddPlayer(1, i)} hitSlop={{ top: 8, bottom: 8 }} style={styles.addLinkTouch}>
                        <Text style={[styles.addLink, { color: setupAccent }]}>Add player</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
                <View style={styles.teamVsWrap}>
                  <View style={styles.teamDivider} />
                  <Text style={styles.teamVs}>vs</Text>
                  <View style={styles.teamDivider} />
                </View>
                <View style={styles.teamCol}>
                  <View style={styles.teamHeader}>
                    <View style={[styles.teamHeaderBadge, { backgroundColor: setupAccent }]}>
                      <Text style={styles.teamHeaderBadgeText}>2</Text>
                    </View>
                    <Text style={styles.teamLabel}>Team 2</Text>
                  </View>
                  {team2Slots.map((val, i) => (
                    <View key={i} style={styles.slotBlock}>
                      <PlayerSuggestInput
                        value={val}
                        onChangeText={(t) => setTeam2Slot(i, t)}
                        suggestions={getSuggestionsForSlot(2, i)}
                        placeholder={effectiveFormat === 'Singles' ? 'Player name' : `Player ${i + 3}`}
                        minCharsToShow={3}
                        noMargin
                        inputStyle={styles.slotInput}
                      />
                      <TouchableOpacity onPress={() => openAddPlayer(2, i)} hitSlop={{ top: 8, bottom: 8 }} style={styles.addLinkTouch}>
                        <Text style={[styles.addLink, { color: setupAccent }]}>Add player</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              </View>
            </View>

            <TouchableOpacity style={[styles.startButton, { backgroundColor: setupAccent }]} onPress={startMatch} activeOpacity={0.85}>
              <MaterialCommunityIcons name="play-circle" size={22} color={colors.ScoringBackground} />
              <Text style={styles.startButtonText}>Start match</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>

        <Modal visible={addPlayerVisible} transparent animationType="slide">
          <View style={styles.modalOverlay} collapsable={false}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Add player</Text>
              <Text style={styles.modalHint}>Search by player ID, phone number, or name</Text>
              <TextInput
                style={styles.input}
                placeholder="Player ID / phone / name"
                placeholderTextColor={colors.ScoringTextSecondary}
                value={addPlayerInput}
                onChangeText={setAddPlayerInput}
              />
              {addPlayerError ? <Text style={styles.error}>{addPlayerError}</Text> : null}
              <View style={styles.modalRow}>
                <TouchableOpacity style={styles.modalBtn} onPress={() => setAddPlayerVisible(false)}>
                  <Text style={styles.modalBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.modalBtn, styles.modalBtnPrimary]} onPress={confirmAddPlayer}>
                  <Text style={[styles.modalBtnText, { color: colors.ScoringBackground }]}>Add</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </ScreenContainer>
    );
  }

  if (!matchState) return null;

  const timerMs = Date.now() - matchState.startedAtMillis;
  const timerStr = `${Math.floor(timerMs / 60000)}:${String(Math.floor((timerMs % 60000) / 1000)).padStart(2, '0')}`;
  const canUndo = matchState.historyIndex >= 0;
  const canRedo = matchState.historyIndex < matchState.history.length - 1;
  const showFirstServer = matchState.currentScore[0] === 0 && matchState.currentScore[1] === 0 && matchState.setScores.length === 0;

  return (
    <ScreenContainer style={styles.container}>
      <View style={styles.liveRoot}>
        <View style={styles.topBar}>
          <View style={styles.topBarLeft}>
            <TouchableOpacity onPress={handleUndo} disabled={!canUndo} style={styles.topBarBtn}>
              <Text style={[styles.topBarAction, !canUndo && styles.topBarActionDisabled]}>Undo</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleRedo} disabled={!canRedo} style={styles.topBarBtn}>
              <Text style={[styles.topBarAction, !canRedo && styles.topBarActionDisabled]}>Redo</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.topBarRight}>
            <TouchableOpacity onPress={() => setMatchPaused((p) => !p)} style={styles.topBarBtn}>
              <Text style={styles.topBarAction}>{matchPaused ? 'Continue' : 'Stop'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={requestEndMatch} style={styles.topBarBtn}>
              <Text style={styles.topBarEndMatch}>End match</Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          style={styles.liveScrollView}
          contentContainerStyle={styles.liveScrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.scoreboardCard}>
            <View style={styles.scoreboardMeta}>
              <View style={styles.scoreboardBadgeRow}>
                <View style={[styles.scoreboardBadge, { backgroundColor: getSportConfig(matchState.sport ?? 'badminton').accentColor + '30' }]}>
                  <Text style={[styles.scoreboardBadgeText, { color: getSportConfig(matchState.sport ?? 'badminton').accentColor }]}>
                    {getSportLabel(matchState.sport ?? 'badminton')}
                  </Text>
                </View>
                <View style={styles.scoreboardBadge}>
                  <Text style={styles.scoreboardBadgeText}>{matchState.format}</Text>
                </View>
              </View>
              <Text style={styles.scoreboardTimer}>{timerStr}</Text>
            </View>
            <View style={styles.scoreboardRows}>
              <View style={[styles.scoreboardRow, matchState.servingSide === 'team1' && styles.scoreboardRowServing]}>
                <View style={styles.scoreboardRowInner}>
                  {matchState.servingSide === 'team1' && <View style={styles.servingDot} />}
                  <Text style={styles.scoreboardTeamName} numberOfLines={1}>{matchState.team1Players.join(' / ') || 'Team 1'}</Text>
                  <View style={styles.setScoresRow}>
                    {matchState.setScores.map(([a], i) => (
                      <View key={i} style={styles.setScorePill}><Text style={styles.setScoreText}>{a}</Text></View>
                    ))}
                  </View>
                  <Text style={styles.scoreboardCurrent}>{matchState.currentScore[0]}</Text>
                </View>
              </View>
              <View style={[styles.scoreboardRow, matchState.servingSide === 'team2' && styles.scoreboardRowServing]}>
                <View style={styles.scoreboardRowInner}>
                  {matchState.servingSide === 'team2' && <View style={styles.servingDot} />}
                  <Text style={styles.scoreboardTeamName} numberOfLines={1}>{matchState.team2Players.join(' / ') || 'Team 2'}</Text>
                  <View style={styles.setScoresRow}>
                    {matchState.setScores.map(([, b], i) => (
                      <View key={i} style={styles.setScorePill}><Text style={styles.setScoreText}>{b}</Text></View>
                    ))}
                  </View>
                  <Text style={styles.scoreboardCurrent}>{matchState.currentScore[1]}</Text>
                </View>
              </View>
            </View>
          </View>

          {showFirstServer && (
            <View style={styles.firstServerSection}>
              <Text style={styles.firstServerLabel}>Who serves first?</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.firstServerChips}>
                {matchState.format === 'Singles' ? (
                  <>
                    <TouchableOpacity
                      style={[styles.firstServerChip, matchState.servingPlayerIndex === 0 && styles.firstServerChipActive]}
                      onPress={() => setMatchState((s) => (s ? { ...s, servingSide: 'team1' as const, servingPlayerIndex: 0 as ServingPlayerIndex } : null))}
                    >
                      <Text style={[styles.firstServerChipText, matchState.servingPlayerIndex === 0 && styles.firstServerChipTextActive]} numberOfLines={1}>
                        {matchState.team1Players[0] || 'Player 1'}
                      </Text>
                      <Text style={styles.firstServerChipSub}>Team 1</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.firstServerChip, matchState.servingPlayerIndex === 2 && styles.firstServerChipActive]}
                      onPress={() => setMatchState((s) => (s ? { ...s, servingSide: 'team2' as const, servingPlayerIndex: 2 as ServingPlayerIndex } : null))}
                    >
                      <Text style={[styles.firstServerChipText, matchState.servingPlayerIndex === 2 && styles.firstServerChipTextActive]} numberOfLines={1}>
                        {matchState.team2Players[0] || 'Player 2'}
                      </Text>
                      <Text style={styles.firstServerChipSub}>Team 2</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  [0, 1, 2, 3].map((idx) => {
                    const label = idx === 0 ? (matchState.team1Players[0] || 'Player 1') : idx === 1 ? (matchState.team1Players[1] || 'Player 2') : idx === 2 ? (matchState.team2Players[0] || 'Player 3') : (matchState.team2Players[1] || 'Player 4');
                    const teamLabel = idx < 2 ? 'Team 1' : 'Team 2';
                    return (
                      <TouchableOpacity
                        key={idx}
                        style={[styles.firstServerChip, matchState.servingPlayerIndex === idx && styles.firstServerChipActive]}
                        onPress={() => setMatchState((s) => (s ? { ...s, servingSide: (idx < 2 ? 'team1' : 'team2') as 'team1' | 'team2', servingPlayerIndex: idx as ServingPlayerIndex } : null))}
                      >
                        <Text style={[styles.firstServerChipText, matchState.servingPlayerIndex === idx && styles.firstServerChipTextActive]} numberOfLines={1}>
                          {label}
                        </Text>
                        <Text style={styles.firstServerChipSub}>{teamLabel}</Text>
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>
            </View>
          )}

          <View style={styles.announcementStrip}>
            <Text style={styles.announcementText}>
              Set {matchState.currentSetIndex + 1} · Best of {matchState.setsToWinMatch} · {matchState.currentScore[0]}–{matchState.currentScore[1]}
            </Text>
          </View>

          <View style={[styles.courtRow, isLandscape && styles.courtRowLandscape]}>
            <View style={[styles.courtWrap, isLandscape && styles.courtWrapLandscape]}>
              <CourtView
                format={matchState.format}
                team1Players={matchState.team1Players}
                team2Players={matchState.team2Players}
                servingSide={matchState.servingSide}
                currentScore={matchState.currentScore}
                servingPlayerIndex={matchState.servingPlayerIndex}
                sport={matchState.sport ?? 'badminton'}
              />
            </View>
          </View>
        </ScrollView>

        <View style={[styles.bottomScoreBar, matchPaused && styles.bottomScoreBarPaused]}>
          <TouchableOpacity
            style={[styles.plusButton, matchPaused && styles.plusButtonDisabled]}
            onPress={() => !matchPaused && handleScore('team1')}
            activeOpacity={0.8}
            disabled={matchPaused}
          >
            <Text style={styles.plusButtonLabel}>Team 1</Text>
            <Text style={styles.plusButtonText}>+1</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.plusButton, matchPaused && styles.plusButtonDisabled]}
            onPress={() => !matchPaused && handleScore('team2')}
            activeOpacity={0.8}
            disabled={matchPaused}
          >
            <Text style={styles.plusButtonLabel}>Team 2</Text>
            <Text style={styles.plusButtonText}>+1</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Modal visible={!!winnerDialog} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.winnerCard}>
            <Text style={styles.winnerTitle}>Winner</Text>
            <Text style={styles.winnerName}>{winnerDialog?.winner}</Text>
            <TouchableOpacity style={styles.winnerButton} onPress={confirmWinner}>
              <Text style={styles.winnerButtonText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <MatchSummaryModal
        visible={!!summaryPayload}
        payload={summaryPayload}
        error={summaryError}
        onDone={closeSummaryAndReset}
        onShare={(p) => Share.share({ message: buildMatchShareMessage(p), title: 'Match result' })}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.ScoringBackground },
  // —— Match setup ——
  setupKeyboard: { flex: 1 },
  setupScroll: { padding: 20, paddingBottom: 40 },
  setupHeader: { marginBottom: 20, position: 'relative' },
  setupTitle: { fontSize: 24, fontWeight: '700', color: colors.ScoringTextPrimary, marginBottom: 4 },
  setupSubtitle: { fontSize: 14, color: colors.ScoringTextSecondary },
  setupHeaderAccent: { position: 'absolute', bottom: -8, left: 0, width: 32, height: 3, borderRadius: 2 },
  setupCard: {
    backgroundColor: colors.ScoringSurface,
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.ScoringCourt,
    ...(Platform.OS === 'android' ? { elevation: 2 } : { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.2, shadowRadius: 3 }),
  },
  setupCardLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.ScoringTextSecondary,
    letterSpacing: 0.5,
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  setupSummary: { fontSize: 12, color: colors.ScoringTextSecondary, marginTop: 2, fontWeight: '500' },
  formatRow: { flexDirection: 'row', gap: 14, marginBottom: 14 },
  formatCol: { flex: 1 },
  formatSection: { marginBottom: 10 },
  formatSectionLabel: { fontSize: 12, color: colors.ScoringTextSecondary, marginBottom: 6, fontWeight: '500' },
  sportRow: { flexDirection: 'row', gap: 10 },
  sportChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.ScoringCourt,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  sportChipActive: {},
  sportChipLabel: { fontSize: 14, fontWeight: '600', color: colors.ScoringTextPrimary },
  segmentedRow: { flexDirection: 'row', gap: 8 },
  segmentedBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: colors.ScoringCourt,
    alignItems: 'center',
  },
  segmentedBtnText: { fontSize: 13, fontWeight: '600', color: colors.ScoringTextPrimary },
  segmentedBtnTextActive: { color: colors.ScoringBackground },
  teamsRow: { flexDirection: 'row', alignItems: 'stretch' },
  teamCol: { flex: 1 },
  teamHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  teamHeaderBadge: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  teamHeaderBadgeText: { fontSize: 12, fontWeight: '700', color: colors.ScoringBackground },
  teamHeaderBadgeRight: {},
  teamLabel: { fontSize: 15, fontWeight: '600', color: colors.ScoringTextPrimary },
  teamVsWrap: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  teamVs: { fontSize: 12, fontWeight: '700', color: colors.ScoringTextSecondary, marginVertical: 4 },
  teamDivider: { flex: 1, width: 1, backgroundColor: colors.ScoringCourt, minHeight: 24 },
  slotBlock: { marginBottom: 14 },
  slotInput: {
    backgroundColor: colors.ScoringCourt,
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    color: colors.ScoringTextPrimary,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  addLink: { fontSize: 13, fontWeight: '600' },
  addLinkTouch: { alignSelf: 'flex-start', paddingVertical: 4 },
  startButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 14,
    paddingVertical: 16,
    marginTop: 8,
  },
  startButtonText: { color: colors.ScoringBackground, fontSize: 17, fontWeight: '700' },
  // —— Modals ——
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 },
  modalContent: { backgroundColor: colors.ScoringSurface, borderRadius: 14, padding: 24 },
  modalTitle: { fontSize: 18, fontWeight: '600', color: colors.ScoringTextPrimary, marginBottom: 16 },
  modalHint: { fontSize: 13, color: colors.ScoringTextSecondary, marginBottom: 10 },
  input: { backgroundColor: colors.ScoringCourt, borderRadius: 10, padding: 14, fontSize: 16, color: colors.ScoringTextPrimary, marginBottom: 12 },
  error: { color: colors.Error, marginBottom: 8, fontSize: 14 },
  modalRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 20 },
  modalBtn: { paddingVertical: 10, paddingHorizontal: 20 },
  modalBtnPrimary: { backgroundColor: colors.ScoringAccent, borderRadius: 10 },
  modalBtnText: { color: colors.ScoringTextPrimary, fontWeight: '600' },
  // —— Live scoring ——
  liveRoot: { flex: 1, paddingHorizontal: 16 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    marginBottom: 8,
  },
  topBarLeft: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  topBarRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  topBarBtn: { paddingVertical: 8, paddingHorizontal: 12 },
  topBarAction: { fontSize: 15, fontWeight: '600', color: colors.ScoringAccent },
  topBarActionDisabled: { color: colors.ScoringTextSecondary, opacity: 0.5 },
  topBarEndMatch: { fontSize: 15, fontWeight: '600', color: colors.ScoringSetWin },
  liveScrollView: { flex: 1 },
  liveScrollContent: { paddingBottom: 16 },
  scoreboardCard: {
    backgroundColor: colors.ScoringSurface,
    borderRadius: 14,
    padding: 18,
    marginBottom: 12,
  },
  scoreboardMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  scoreboardBadgeRow: { flexDirection: 'row', gap: 8 },
  scoreboardBadge: { backgroundColor: colors.ScoringCourt, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 8 },
  scoreboardBadgeText: { fontSize: 12, fontWeight: '600', color: colors.ScoringTextSecondary },
  scoreboardSportRow: { flexDirection: 'row', gap: 12, paddingVertical: 4 },
  sportCard: {
    minWidth: 80,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.ScoringCourt,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  sportLabel: { fontSize: 12, fontWeight: '600', color: colors.ScoringTextPrimary },
  scoreboardTimer: { fontSize: 13, color: colors.ScoringTextSecondary },
  scoreboardRows: { gap: 2 },
  scoreboardRow: {
    backgroundColor: colors.ScoringCourt,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 4,
  },
  scoreboardRowServing: { borderWidth: 1, borderColor: colors.ServiceIndicator },
  scoreboardRowInner: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  servingDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ServiceIndicator },
  scoreboardTeamName: { flex: 1, fontSize: 15, color: colors.ScoringTextPrimary, marginRight: 8 },
  setScoresRow: { flexDirection: 'row', gap: 6, marginRight: 10 },
  setScorePill: { backgroundColor: colors.ScoringSurface, paddingVertical: 2, paddingHorizontal: 8, borderRadius: 6 },
  setScoreText: { fontSize: 13, color: colors.ScoringTextSecondary, fontWeight: '600' },
  scoreboardCurrent: { fontSize: 20, fontWeight: '700', color: colors.ScoringAccent, minWidth: 32, textAlign: 'right' },
  firstServerSection: { marginBottom: 12 },
  firstServerLabel: { fontSize: 14, color: colors.ScoringTextSecondary, marginBottom: 8 },
  firstServerChips: { flexDirection: 'row', gap: 10 },
  firstServerChip: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, backgroundColor: colors.ScoringSurface, minWidth: 80, alignItems: 'center' },
  firstServerChipActive: { backgroundColor: colors.ScoringAccent },
  firstServerChipText: { fontSize: 14, fontWeight: '600', color: colors.ScoringTextPrimary },
  firstServerChipTextActive: { color: colors.ScoringBackground },
  firstServerChipSub: { fontSize: 11, color: colors.ScoringTextSecondary, marginTop: 2 },
  announcementStrip: {
    backgroundColor: colors.AnnouncementStripBg,
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
  },
  announcementText: { fontSize: 14, color: colors.ScoringTextPrimary, textAlign: 'center' },
  courtRow: { marginTop: 4, minHeight: 180 },
  courtRowLandscape: { flexDirection: 'row', flex: 1, minHeight: 160 },
  courtWrap: { minHeight: 160, maxHeight: 220 },
  courtWrapLandscape: { flex: 1, minHeight: 140, maxHeight: undefined },
  bottomScoreBar: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 16,
    paddingBottom: 24,
    borderTopWidth: 1,
    borderTopColor: colors.ScoringCourt,
  },
  bottomScoreBarPaused: { opacity: 0.7 },
  plusButton: {
    flex: 1,
    backgroundColor: colors.ScoringAccent,
    borderRadius: 14,
    paddingVertical: 20,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusButtonDisabled: { backgroundColor: colors.ScoringCourt, opacity: 0.8 },
  plusButtonLabel: { fontSize: 14, color: 'rgba(0,0,0,0.6)', marginBottom: 4 },
  plusButtonText: { fontSize: 26, fontWeight: '700', color: colors.ScoringBackground },
  winnerCard: { backgroundColor: colors.ScoringSurface, borderRadius: 14, padding: 32, alignItems: 'center' },
  winnerTitle: { fontSize: 13, color: colors.ScoringTextSecondary, marginBottom: 8 },
  winnerName: { fontSize: 22, fontWeight: '700', color: colors.ScoringTextPrimary, marginBottom: 24 },
  winnerButton: { backgroundColor: colors.ScoringAccent, paddingVertical: 14, paddingHorizontal: 40, borderRadius: 12 },
  winnerButtonText: { color: colors.ScoringBackground, fontSize: 16, fontWeight: '600' },
});
