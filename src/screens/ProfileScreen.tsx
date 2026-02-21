import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import ScreenContainer from '../components/ScreenContainer';
import PlayerSuggestInput, { type SuggestionItem } from '../components/PlayerSuggestInput';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/colors';
import {
  signOut,
  updateUserProfile,
  addPlayerMate,
  removePlayerMate,
  resolvePlayer,
  getCurrentUid,
} from '../services/firebase';
import type { SavedPlayer } from '../types/firestore';
import { ACHIEVEMENTS } from '../config/achievements';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

export default function ProfileScreen() {
  const navigation = useNavigation();
  const { uid, profile, profileLoadError, refreshProfile } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [editVisible, setEditVisible] = useState(false);
  const [editName, setEditName] = useState(profile?.displayName ?? '');
  const [editPhotoUrl, setEditPhotoUrl] = useState(profile?.photoUrl ?? '');
  const [addPlayerVisible, setAddPlayerVisible] = useState(false);
  const [addPlayerInput, setAddPlayerInput] = useState('');
  const [addPlayerError, setAddPlayerError] = useState('');

  const openEdit = () => {
    setEditName(profile?.displayName ?? '');
    setEditPhotoUrl(profile?.photoUrl ?? '');
    setEditVisible(true);
  };

  const saveEdit = async () => {
    if (!uid) return;
    await updateUserProfile(uid, { displayName: editName.trim(), photoUrl: editPhotoUrl.trim() || undefined });
    await refreshProfile();
    setEditVisible(false);
  };

  const handleAddPlayer = async () => {
    const resolved = await resolvePlayer(addPlayerInput);
    if ('unregistered' in resolved) {
      const mate: SavedPlayer = { label: resolved.label };
      if (uid) await addPlayerMate(uid, mate);
    } else {
      const mate: SavedPlayer = {
        appId: resolved.profile.appId,
        phoneNumber: resolved.profile.phoneNumber || undefined,
        displayName: resolved.profile.displayName,
        label: resolved.label,
      };
      if (uid) await addPlayerMate(uid, mate);
    }
    await refreshProfile();
    setAddPlayerVisible(false);
    setAddPlayerInput('');
    setAddPlayerError('');
  };

  const selfLabel = profile ? `${profile.displayName} (${profile.appId})` : '';
  const mates = profile?.playerMates ?? [];
  const addPlayerSuggestions: SuggestionItem[] = [
    ...(selfLabel ? [{ label: selfLabel, isUnregistered: false as const }] : []),
    ...mates.map((m) => ({ label: m.label, isUnregistered: !m.appId })),
  ];

  const deleteMate = (index: number) => {
    Alert.alert('Remove player', 'Remove this player from your mates?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          if (uid) await removePlayerMate(uid, index);
          await refreshProfile();
        },
      },
    ]);
  };

  if (!uid) {
    return (
      <ScreenContainer style={styles.container}>
        <View style={styles.signInGate}>
          <Text style={styles.signInGateTitle}>Profile</Text>
          <Text style={styles.signInGateText}>Sign in to view your profile, player ID, and player mates.</Text>
          <TouchableOpacity style={styles.signInButton} onPress={() => navigation.navigate('Login' as never)}>
            <Text style={styles.signInButtonText}>Sign in</Text>
          </TouchableOpacity>
        </View>
      </ScreenContainer>
    );
  }

  if (!profile) {
    return (
      <ScreenContainer style={styles.container}>
        <View style={styles.profileLoading}>
          {profileLoadError ? (
            <>
              <Text style={styles.profileErrorText}>Unable to load profile</Text>
              <Text style={styles.profileErrorHint}>
                If you just signed up, tap Retry to create your profile. Otherwise check Firestore rules and SHA-1 in Firebase (see docs/FIREBASE_SETUP.md).
              </Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={async () => {
                  setRefreshing(true);
                  await refreshProfile();
                  setRefreshing(false);
                }}
                disabled={refreshing}
              >
                {refreshing ? (
                  <ActivityIndicator size="small" color={colors.ScoringAccent} />
                ) : (
                  <Text style={styles.retryButtonText}>Retry</Text>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <>
              <ActivityIndicator size="large" color={colors.ScoringAccent} />
              <Text style={styles.profileLoadingText}>Loading profile…</Text>
            </>
          )}
        </View>
      </ScreenContainer>
    );
  }

  const initial = (profile.displayName ?? '?').charAt(0).toUpperCase();

  return (
    <ScreenContainer style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Profile</Text>
        <Text style={styles.subtitle}>Your ID and player mates</Text>

        <View style={styles.idBlock}>
          <Text style={styles.idLabel}>Player ID</Text>
          <Text style={styles.idValue}>{profile.appId}</Text>
        </View>

        <View style={styles.avatarRow}>
          {profile.photoUrl ? (
            <View style={styles.avatar} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarInitial}>{initial}</Text>
            </View>
          )}
          <View style={styles.profileInfo}>
            <Text style={styles.displayName}>{profile.displayName}</Text>
            <Text style={styles.phone}>
              {profile.phoneNumber ? profile.phoneNumber : profile.email ?? '—'}
            </Text>
          </View>
        </View>

        <TouchableOpacity style={styles.editButton} onPress={openEdit}>
          <Text style={styles.editButtonText}>Edit profile</Text>
        </TouchableOpacity>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Player mates</Text>
          {(profile.playerMates ?? []).map((m, i) => (
            <View key={i} style={styles.mateRow}>
              <Text style={[styles.mateLabel, m.label.includes('unregistered') && styles.mateLabelUnreg]} numberOfLines={1}>
                {m.label}
              </Text>
              <TouchableOpacity onPress={() => deleteMate(i)}>
                <Text style={styles.deleteLink}>Delete</Text>
              </TouchableOpacity>
            </View>
          ))}
          <TouchableOpacity style={styles.addMateButton} onPress={() => setAddPlayerVisible(true)}>
            <Text style={styles.addMateButtonText}>Add player</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Achievements</Text>
          {ACHIEVEMENTS.map((a) => {
            const unlocked = (profile?.achievementIds ?? []).includes(a.id);
            return (
              <View
                key={a.id}
                style={[styles.achievementRow, !unlocked && styles.achievementRowLocked]}
              >
                <View style={styles.achievementIconWrap}>
                  <MaterialCommunityIcons
                    name={unlocked ? 'trophy' : 'trophy-outline'}
                    size={22}
                    color={unlocked ? colors.ScoringAccent : colors.ScoringTextSecondary}
                  />
                </View>
                <View style={styles.achievementTextWrap}>
                  <Text style={[styles.achievementTitle, !unlocked && styles.achievementTitleLocked]}>
                    {a.title}
                  </Text>
                  <Text style={[styles.achievementDesc, !unlocked && styles.achievementDescLocked]}>
                    {unlocked ? a.description : 'Locked'}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        <TouchableOpacity
          style={styles.signOut}
          onPress={() => signOut()}
        >
          <Text style={styles.signOutText}>Sign out</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal visible={editVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Edit profile</Text>
            <TextInput
              style={styles.input}
              placeholder="Display name"
              placeholderTextColor={colors.ScoringTextSecondary}
              value={editName}
              onChangeText={setEditName}
            />
            <TextInput
              style={styles.input}
              placeholder="Photo URL"
              placeholderTextColor={colors.ScoringTextSecondary}
              value={editPhotoUrl}
              onChangeText={setEditPhotoUrl}
              autoCapitalize="none"
            />
            <View style={styles.modalRow}>
              <TouchableOpacity style={styles.modalBtn} onPress={() => setEditVisible(false)}>
                <Text style={styles.modalBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, styles.modalBtnPrimary]} onPress={saveEdit}>
                <Text style={[styles.modalBtnText, { color: colors.ScoringBackground }]}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={addPlayerVisible} transparent animationType="slide">
        <View style={styles.modalOverlay} collapsable={false}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add player</Text>
            <PlayerSuggestInput
              value={addPlayerInput}
              onChangeText={setAddPlayerInput}
              suggestions={addPlayerSuggestions}
              placeholder="Player ID / phone / name"
            />
            {addPlayerError ? <Text style={styles.error}>{addPlayerError}</Text> : null}
            <View style={styles.modalRow}>
              <TouchableOpacity style={styles.modalBtn} onPress={() => setAddPlayerVisible(false)}>
                <Text style={styles.modalBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, styles.modalBtnPrimary]} onPress={handleAddPlayer}>
                <Text style={[styles.modalBtnText, { color: colors.ScoringBackground }]}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.ScoringBackground },
  scroll: { padding: 20, paddingBottom: 40 },
  title: { fontSize: 24, fontWeight: '700', color: colors.ScoringTextPrimary, marginBottom: 4 },
  subtitle: { fontSize: 14, color: colors.ScoringTextSecondary, marginBottom: 24 },
  idBlock: {
    backgroundColor: colors.ScoringSurface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  idLabel: { fontSize: 12, color: colors.ScoringTextSecondary, marginBottom: 4 },
  idValue: { fontSize: 18, fontWeight: '600', color: colors.ScoringAccent },
  avatarRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.ScoringCourt },
  avatarPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.ScoringAccent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitial: { fontSize: 24, fontWeight: '700', color: colors.ScoringBackground },
  profileInfo: { marginLeft: 16 },
  displayName: { fontSize: 20, fontWeight: '600', color: colors.ScoringTextPrimary },
  phone: { fontSize: 14, color: colors.ScoringTextSecondary, marginTop: 4 },
  editButton: {
    backgroundColor: colors.ScoringSurface,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginBottom: 24,
  },
  editButtonText: { color: colors.ScoringAccent, fontSize: 16, fontWeight: '600' },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 16, fontWeight: '600', color: colors.ScoringTextPrimary, marginBottom: 12 },
  achievementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.ScoringSurface,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.ScoringCourt,
  },
  achievementRowLocked: { opacity: 0.75 },
  achievementIconWrap: { marginRight: 12 },
  achievementTextWrap: { flex: 1 },
  achievementTitle: { fontSize: 14, fontWeight: '600', color: colors.ScoringTextPrimary },
  achievementTitleLocked: { color: colors.ScoringTextSecondary },
  achievementDesc: { fontSize: 13, color: colors.ScoringTextSecondary, marginTop: 2 },
  achievementDescLocked: { color: colors.ScoringTextSecondary, fontStyle: 'italic' },
  mateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.ScoringSurface,
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  mateLabel: { flex: 1, color: colors.ScoringTextPrimary },
  mateLabelUnreg: { color: colors.Error },
  deleteLink: { color: colors.Error, fontSize: 14 },
  addMateButton: {
    borderWidth: 1,
    borderColor: colors.ScoringAccent,
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
  },
  addMateButtonText: { color: colors.ScoringAccent, fontSize: 16 },
  signOut: { marginTop: 24, alignItems: 'center' },
  signOutText: { color: colors.ScoringTextSecondary, fontSize: 16 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 },
  modalContent: { backgroundColor: colors.ScoringSurface, borderRadius: 12, padding: 24 },
  modalTitle: { fontSize: 18, color: colors.ScoringTextPrimary, marginBottom: 16 },
  input: {
    backgroundColor: colors.ScoringCourt,
    borderRadius: 8,
    padding: 12,
    color: colors.ScoringTextPrimary,
    marginBottom: 12,
  },
  error: { color: colors.Error, marginBottom: 8 },
  modalRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 16 },
  modalBtn: { paddingVertical: 10, paddingHorizontal: 20 },
  modalBtnPrimary: { backgroundColor: colors.ScoringAccent, borderRadius: 8 },
  modalBtnText: { color: colors.ScoringTextPrimary },
  signInGate: { flex: 1, padding: 24, justifyContent: 'center' },
  signInGateTitle: { fontSize: 24, fontWeight: '700', color: colors.ScoringTextPrimary, marginBottom: 12 },
  signInGateText: { fontSize: 16, color: colors.ScoringTextSecondary, marginBottom: 24 },
  signInButton: { backgroundColor: colors.ScoringAccent, borderRadius: 12, padding: 16, alignItems: 'center' },
  signInButtonText: { color: colors.ScoringBackground, fontSize: 16, fontWeight: '600' },
  profileLoading: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  profileLoadingText: { marginTop: 12, fontSize: 16, color: colors.ScoringTextSecondary },
  profileErrorText: { fontSize: 18, color: colors.ScoringTextPrimary, textAlign: 'center' },
  profileErrorHint: { marginTop: 8, fontSize: 14, color: colors.ScoringTextSecondary, textAlign: 'center', paddingHorizontal: 24 },
  retryButton: { marginTop: 20, paddingVertical: 12, paddingHorizontal: 24, backgroundColor: colors.ScoringAccent, borderRadius: 8, minWidth: 100, alignItems: 'center' },
  retryButtonText: { fontSize: 16, color: colors.ScoringBackground, fontWeight: '600' },
});
