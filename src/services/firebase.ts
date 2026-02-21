/**
 * Firebase Auth (Phone, Email, Google) + Firestore helpers. Paths aligned with Android app.
 * Uses modular Auth API (getAuth, createUserWithEmailAndPassword, etc.) to avoid deprecation and potential hangs.
 */
import {
  getAuth,
  createUserWithEmailAndPassword as createUserWithEmailAndPasswordModular,
  signInWithEmailAndPassword as signInWithEmailAndPasswordModular,
  sendPasswordResetEmail as sendPasswordResetEmailModular,
  signInWithCredential,
  signInWithPhoneNumber as signInWithPhoneNumberModular,
  onAuthStateChanged as onAuthStateChangedModular,
  signOut as signOutModular,
  GoogleAuthProvider,
} from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import type { UserProfile, UserProgress, SavedPlayer, MatchRecord } from '../types/firestore';
import { computeNewlyUnlockedAchievements } from '../config/achievements';
import { generateAppId } from '../utils/AppIdGenerator';
import { googleWebClientId } from '../config/firebase.config';

const auth = getAuth();
const USERS = 'users';
const MATCH_HISTORY = 'matchHistory';
const APP_ID_INDEX = 'appIdIndex';
const PHONE_INDEX = 'phoneIndex';
const EMAIL_INDEX = 'emailIndex';

const FIRESTORE_RETRY_MAX = 3;
const FIRESTORE_RETRY_BASE_MS = 1000;

/** Reject if promise does not settle within ms. Used when native Auth can hang (e.g. TLS failure on emulator). */
function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(message)), ms)
    ),
  ]);
}

const AUTH_REQUEST_TIMEOUT_MS = 25000;
const AUTH_TIMEOUT_MESSAGE = 'Connection timed out. Check your network or try on a different device.';

function isTransientFirestoreError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e);
  const code = (e as { code?: string }).code ?? '';
  return (
    /unavailable|transient|network|deadline|resource-exhausted/i.test(msg) ||
    /unavailable|resource-exhausted/i.test(code)
  );
}

async function withFirestoreRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= FIRESTORE_RETRY_MAX; attempt++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      if (attempt < FIRESTORE_RETRY_MAX && isTransientFirestoreError(e)) {
        const delay = FIRESTORE_RETRY_BASE_MS * Math.pow(2, attempt);
        await new Promise<void>((resolve) => setTimeout(() => resolve(), delay));
      } else {
        throw e;
      }
    }
  }
  throw lastErr;
}

/** Strip everything except digits; use with toE164. */
export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

/** E.164: +[country code][subscriber number]. No spaces, no leading 0 after country code. */
export function toE164(phone: string): string {
  const digits = normalizePhone(phone);
  if (digits.length === 0) return '';
  const withPlus = digits.startsWith('+') ? digits : `+${digits}`;
  return withPlus.replace(/^\+\+/, '+');
}

/** Returns a user-facing error message for phone auth failures, or null to use default. */
export function getPhoneAuthErrorMessage(error: unknown): string | null {
  const msg = error instanceof Error ? error.message : String(error);
  if (/E\.164|TOO_SHORT|invalid.*format|phone number.*incorrect/i.test(msg)) {
    return 'Use full number in E.164 format: +[country code][number], e.g. +91 9876543210 or +973 36969960. No leading 0 after country code.';
  }
  if (/too-many-requests|quota/i.test(msg)) {
    return 'Too many attempts. Try again later.';
  }
  if (/not authorized|play_integrity|Invalid app info/i.test(msg)) {
    return 'App verification failed. Try again in a few minutes, or use Email sign-in.';
  }
  return null;
}

export async function sendOtp(phoneNumber: string): Promise<{ confirmationResult: import('@react-native-firebase/auth').FirebaseAuthTypes.ConfirmationResult }> {
  const full = toE164(phoneNumber);
  if (full.length < 10) {
    throw new Error('Phone number too short. Use E.164: +[country code][number], e.g. +91 9876543210');
  }
  // Use default Firebase flow (Play Integrity on device; reCAPTCHA fallback when needed).
  // For reliable auth (especially on emulator), use a release build on a real device.
  const confirmationResult = await signInWithPhoneNumberModular(auth, full);
  return { confirmationResult };
}

export async function verifyOtp(
  confirmationResult: import('@react-native-firebase/auth').FirebaseAuthTypes.ConfirmationResult,
  code: string
): Promise<string> {
  const result = await confirmationResult.confirm(code);
  const uid = result?.user?.uid;
  if (!uid) throw new Error('No user after verify');
  return uid;
}

/** Sign in with email and password. Returns uid. */
export async function signInWithEmailAndPassword(email: string, password: string): Promise<string> {
  const result = await withTimeout(
    signInWithEmailAndPasswordModular(auth, email.trim(), password),
    AUTH_REQUEST_TIMEOUT_MS,
    AUTH_TIMEOUT_MESSAGE
  );
  const uid = result.user?.uid;
  if (!uid) throw new Error('Sign in failed');
  return uid;
}

/** Create a new account with email and password. Returns uid. */
export async function createUserWithEmailAndPassword(email: string, password: string): Promise<string> {
  const result = await withTimeout(
    createUserWithEmailAndPasswordModular(auth, email.trim(), password),
    AUTH_REQUEST_TIMEOUT_MS,
    AUTH_TIMEOUT_MESSAGE
  );
  const uid = result.user?.uid;
  if (!uid) throw new Error('Sign up failed');
  return uid;
}

/** Send password reset email. */
export async function sendPasswordResetEmail(email: string): Promise<void> {
  await sendPasswordResetEmailModular(auth, email.trim());
}

let googleSignInConfigured = false;
function configureGoogleSignIn() {
  if (googleSignInConfigured) return;
  GoogleSignin.configure({ webClientId: googleWebClientId });
  googleSignInConfigured = true;
}

/** Sign in with Google. Returns uid. Creates Firestore profile if new user. */
export async function signInWithGoogle(): Promise<string> {
  configureGoogleSignIn();
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const signInResult = await GoogleSignin.signIn();
  const idToken =
    (signInResult as { data?: { idToken?: string } })?.data?.idToken ??
    (signInResult as { idToken?: string }).idToken;
  if (!idToken) {
    throw new Error('Google sign-in was cancelled or no ID token was returned');
  }
  const credential = GoogleAuthProvider.credential(idToken);
  const result = await signInWithCredential(auth, credential);
  const uid = result.user?.uid;
  if (!uid) throw new Error('Google sign-in failed');
  const user = result.user;
  const email = user?.email ?? '';
  const displayName = user?.displayName ?? email.split('@')[0] ?? 'User';
  const existing = await getUserProfile(uid);
  if (!existing) {
    await createUserProfileWithEmail(uid, displayName, email);
  }
  return uid;
}

export function getCurrentUid(): string | null {
  return auth.currentUser?.uid ?? null;
}

/** Email and displayName from the current Firebase Auth user (for creating missing Firestore profile). */
export function getAuthUserInfo(): { email: string; displayName: string } | null {
  const user = auth.currentUser;
  if (!user) return null;
  const email = user.email ?? '';
  const displayName = user.displayName ?? (email ? email.split('@')[0] : '') ?? 'User';
  return { email, displayName };
}

export function onAuthStateChanged(cb: (uid: string | null) => void): () => void {
  return onAuthStateChangedModular(auth, (user) => cb(user?.uid ?? null));
}

export async function signOut(): Promise<void> {
  try {
    await GoogleSignin.signOut();
  } catch {
    // ignore if not signed in with Google
  }
  await signOutModular(auth);
}

const usersCol = () => firestore().collection(USERS);
const userDoc = (uid: string) => usersCol().doc(uid);
const matchHistoryCol = (uid: string) => userDoc(uid).collection(MATCH_HISTORY);
const appIdIndexDoc = (appId: string) => firestore().collection(APP_ID_INDEX).doc(appId);
const phoneIndexDoc = (phone: string) => firestore().collection(PHONE_INDEX).doc(normalizePhone(phone));

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
const emailIndexDoc = (email: string) => firestore().collection(EMAIL_INDEX).doc(normalizeEmail(email));

export async function createUserProfile(
  uid: string,
  displayName: string,
  phoneNumber: string
): Promise<UserProfile> {
  let appId = generateAppId();
  const used = new Set<string>();
  while (used.size < 100) {
    const snap = await appIdIndexDoc(appId).get();
    if (!snap.exists) break;
    used.add(appId);
    appId = generateAppId();
  }
  const normalized = normalizePhone(phoneNumber);
  const profile: UserProfile = {
    displayName,
    appId,
    phoneNumber: normalized,
    playerMates: [],
  };
  const progress: UserProgress = {
    wins: 0,
    losses: 0,
    setsWon: 0,
    setsLost: 0,
    pointsWon: 0,
    pointsLost: 0,
  };
  const batch = firestore().batch();
  batch.set(userDoc(uid), { ...profile, ...progress });
  batch.set(appIdIndexDoc(appId), { uid });
  batch.set(phoneIndexDoc(normalized), { uid });
  await batch.commit();
  return profile;
}

/** Create Firestore profile for a user who signed up with email (no phone). */
export async function createUserProfileWithEmail(
  uid: string,
  displayName: string,
  email: string
): Promise<UserProfile> {
  let appId = generateAppId();
  const used = new Set<string>();
  while (used.size < 100) {
    const snap = await appIdIndexDoc(appId).get();
    if (!snap.exists) break;
    used.add(appId);
    appId = generateAppId();
  }
  const normalized = normalizeEmail(email);
  const profile: UserProfile = {
    displayName,
    appId,
    phoneNumber: '',
    email: normalized,
    playerMates: [],
  };
  const progress: UserProgress = {
    wins: 0,
    losses: 0,
    setsWon: 0,
    setsLost: 0,
    pointsWon: 0,
    pointsLost: 0,
  };
  const batch = firestore().batch();
  batch.set(userDoc(uid), { ...profile, ...progress });
  batch.set(appIdIndexDoc(appId), { uid });
  batch.set(emailIndexDoc(normalized), { uid });
  await batch.commit();
  return profile;
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  return withFirestoreRetry(async () => {
    const snap = await userDoc(uid).get();
    if (!snap.exists) return null;
    const d = snap.data() as Record<string, unknown>;
    return {
      ...d,
      lastPlayedDate: d?.lastPlayedDate as string | undefined,
      currentStreak: d?.currentStreak as number | undefined,
      longestStreak: d?.longestStreak as number | undefined,
      achievementIds: d?.achievementIds as string[] | undefined,
    } as UserProfile;
  });
}

/** Get profile; if missing and we have auth user email, create it and return. Use after sign-in when collection was empty. */
export async function ensureUserProfile(uid: string): Promise<UserProfile | null> {
  const existing = await getUserProfile(uid);
  if (existing) return existing;
  const info = getAuthUserInfo();
  if (!info?.email) return null;
  try {
    await createUserProfileWithEmail(uid, info.displayName || 'User', info.email);
    return await getUserProfile(uid);
  } catch {
    return null;
  }
}

export async function getUserProgress(uid: string): Promise<UserProgress | null> {
  return withFirestoreRetry(async () => {
    const snap = await userDoc(uid).get();
    if (!snap.exists) return null;
    const d = snap.data();
    return {
      wins: d?.wins ?? 0,
      losses: d?.losses ?? 0,
      setsWon: d?.setsWon ?? 0,
      setsLost: d?.setsLost ?? 0,
      pointsWon: d?.pointsWon ?? 0,
      pointsLost: d?.pointsLost ?? 0,
    };
  });
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'photoUrl'>>
): Promise<void> {
  const ref = userDoc(uid);
  const snap = await ref.get();
  const current = snap.data() as UserProfile;
  const newDisplayName = updates.displayName ?? current.displayName;
  const newPhotoUrl = updates.photoUrl ?? current.photoUrl;
  const batch = firestore().batch();
  batch.update(ref, { displayName: newDisplayName, photoUrl: newPhotoUrl });
  if (updates.displayName !== undefined && updates.displayName !== current.displayName) {
    // If we had a displayName index we'd update it; guide only mentions appId + phone indices
  }
  await batch.commit();
}

export async function lookupByAppId(appId: string): Promise<{ uid: string; profile: UserProfile } | null> {
  const snap = await appIdIndexDoc(appId).get();
  if (!snap.exists) return null;
  const uid = (snap.data() as { uid: string }).uid;
  const profile = await getUserProfile(uid);
  return profile ? { uid, profile } : null;
}

export async function lookupByPhone(phone: string): Promise<{ uid: string; profile: UserProfile } | null> {
  const snap = await phoneIndexDoc(phone).get();
  if (!snap.exists) return null;
  const uid = (snap.data() as { uid: string }).uid;
  const profile = await getUserProfile(uid);
  return profile ? { uid, profile } : null;
}

export async function lookupByEmail(email: string): Promise<{ uid: string; profile: UserProfile } | null> {
  const snap = await emailIndexDoc(email).get();
  if (!snap.exists) return null;
  const uid = (snap.data() as { uid: string }).uid;
  const profile = await getUserProfile(uid);
  return profile ? { uid, profile } : null;
}

export async function lookupByDisplayName(
  displayName: string
): Promise<{ uid: string; profile: UserProfile } | null> {
  const q = await firestore()
    .collection(USERS)
    .where('displayName', '==', displayName.trim())
    .limit(1)
    .get();
  if (q.empty) return null;
  const doc = q.docs[0];
  const profile = doc.data() as UserProfile;
  return { uid: doc.id, profile };
}

/** Resolve by ID (appId), phone, or name; returns profile or null + label for "unregistered". */
export async function resolvePlayer(
  input: string
): Promise<{ uid: string; profile: UserProfile; label: string } | { label: string; unregistered: true }> {
  const trimmed = input.trim();
  if (!trimmed) return { label: '(invalid)', unregistered: true };
  const byAppId = await lookupByAppId(trimmed);
  if (byAppId) return { ...byAppId, label: `${byAppId.profile.displayName} (${byAppId.profile.appId})` };
  const byPhone = await lookupByPhone(trimmed);
  if (byPhone) return { ...byPhone, label: `${byPhone.profile.displayName} (${byPhone.profile.appId})` };
  const byEmail = await lookupByEmail(trimmed);
  if (byEmail) return { ...byEmail, label: `${byEmail.profile.displayName} (${byEmail.profile.appId})` };
  const byName = await lookupByDisplayName(trimmed);
  if (byName) return { ...byName, label: `${byName.profile.displayName} (${byName.profile.appId})` };
  return { label: `${trimmed} (unregistered)`, unregistered: true };
}

/** Parse a player label from match/UI into SavedPlayer (e.g. "Name (APPID)" or "Name (unregistered)"). */
export function labelToSavedPlayer(label: string): SavedPlayer {
  const t = label.trim();
  if (!t) return { label: t };
  if (t.endsWith('(unregistered)')) return { label: t };
  const m = t.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  if (m) {
    const name = m[1].trim();
    const suffix = m[2].trim();
    if (suffix.toLowerCase() === 'unregistered') return { label: t };
    return { label: t, displayName: name, appId: suffix };
  }
  return { label: t };
}

export async function addPlayerMate(uid: string, mate: SavedPlayer): Promise<void> {
  const ref = userDoc(uid);
  const snap = await ref.get();
  const mates: SavedPlayer[] = (snap.data()?.playerMates as SavedPlayer[]) ?? [];
  if (mates.some((m) => (mate.appId && m.appId === mate.appId) || (mate.phoneNumber && m.phoneNumber === mate.phoneNumber) || m.label === mate.label)) return;
  mates.push(mate);
  await ref.update({ playerMates: mates });
}

export async function removePlayerMate(uid: string, index: number): Promise<void> {
  const ref = userDoc(uid);
  const snap = await ref.get();
  const mates: SavedPlayer[] = (snap.data()?.playerMates as SavedPlayer[]) ?? [];
  mates.splice(index, 1);
  await ref.update({ playerMates: mates });
}

/** Firestore does not support nested arrays; store setScores as array of { team1, team2 }. */
function matchRecordToFirestore(record: MatchRecord): Record<string, unknown> {
  const out: Record<string, unknown> = {
    format: record.format,
    team1PlayerLabels: record.team1PlayerLabels,
    team2PlayerLabels: record.team2PlayerLabels,
    setScores: record.setScores.map(([team1, team2]) => ({ team1, team2 })),
    winnerSide: record.winnerSide,
    playedAtMillis: record.playedAtMillis,
  };
  if (record.sport) out.sport = record.sport;
  return out;
}

function firestoreToMatchRecord(data: Record<string, unknown>): MatchRecord {
  const setScoresRaw = (data.setScores as unknown[]) ?? [];
  const setScores: [number, number][] = setScoresRaw.map((s) => {
    if (Array.isArray(s)) return [Number(s[0]), Number(s[1])] as [number, number];
    const o = s as { team1: number; team2: number };
    return [o.team1, o.team2];
  });
  const sport = data.sport as MatchRecord['sport'] | undefined;
  return {
    format: data.format as MatchRecord['format'],
    team1PlayerLabels: (data.team1PlayerLabels as string[]) ?? [],
    team2PlayerLabels: (data.team2PlayerLabels as string[]) ?? [],
    setScores,
    winnerSide: data.winnerSide as MatchRecord['winnerSide'],
    playedAtMillis: (data.playedAtMillis as number) ?? 0,
    sport: sport ?? 'badminton',
  };
}

export async function saveMatchRecord(uid: string, record: MatchRecord): Promise<string> {
  const col = matchHistoryCol(uid);
  const docRef = await col.add(matchRecordToFirestore(record));
  return docRef.id;
}

export async function updateUserProgressAfterMatch(
  uid: string,
  isWinner: boolean,
  setsWon: number,
  setsLost: number,
  pointsWon: number,
  pointsLost: number
): Promise<void> {
  const ref = userDoc(uid);
  const snap = await ref.get();
  const d = snap.data();
  const wins = (d?.wins ?? 0) + (isWinner ? 1 : 0);
  const losses = (d?.losses ?? 0) + (isWinner ? 0 : 1);
  const setsWonTotal = (d?.setsWon ?? 0) + setsWon;
  const setsLostTotal = (d?.setsLost ?? 0) + setsLost;
  const pointsWonTotal = (d?.pointsWon ?? 0) + pointsWon;
  const pointsLostTotal = (d?.pointsLost ?? 0) + pointsLost;
  await ref.update({
    wins,
    losses,
    setsWon: setsWonTotal,
    setsLost: setsLostTotal,
    pointsWon: pointsWonTotal,
    pointsLost: pointsLostTotal,
  });
}

/** YYYY-MM-DD in local time. */
function todayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Yesterday in local time. */
function yesterdayDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computeStreakAfterMatch(
  lastPlayedDate: string | undefined,
  currentStreak: number,
  longestStreak: number,
  today: string
): { currentStreak: number; longestStreak: number } {
  const yesterday = yesterdayDateString();
  let next = currentStreak;
  if (lastPlayedDate === today) {
    next = currentStreak;
  } else if (lastPlayedDate === yesterday) {
    next = currentStreak + 1;
  } else {
    next = 1;
  }
  const longest = Math.max(longestStreak, next);
  return { currentStreak: next, longestStreak: longest };
}

export interface UpdateEngagementParams {
  isWinner: boolean;
  format: MatchRecord['format'];
  opponentLabels: string[];
  selfLabel: string;
}

export interface UpdateEngagementResult {
  currentStreak: number;
  longestStreak: number;
  newlyUnlockedAchievementIds: string[];
}

/** Update engagement (streak + achievements) after a match. Call after updateUserProgressAfterMatch. */
export async function updateEngagementAfterMatch(
  uid: string,
  params: UpdateEngagementParams
): Promise<UpdateEngagementResult> {
  return withFirestoreRetry(async () => {
    const ref = userDoc(uid);
    const snap = await ref.get();
    const d = snap.data() as Record<string, unknown> | undefined;
    const wins = (d?.wins ?? 0) as number;
    const losses = (d?.losses ?? 0) as number;
    const matchCount = wins + losses;
    const lastPlayed = (d?.lastPlayedDate as string | undefined);
    const currentStreak = (d?.currentStreak as number | undefined) ?? 0;
    const longestStreak = (d?.longestStreak as number | undefined) ?? 0;
    const existingIds = (d?.achievementIds as string[] | undefined) ?? [];

    const today = todayDateString();
    const { currentStreak: newStreak, longestStreak: newLongest } = computeStreakAfterMatch(
      lastPlayed,
      currentStreak,
      longestStreak,
      today
    );

    let winsVsOpponent = 0;
    if (params.opponentLabels.length > 0) {
      const records = await getMatchHistory(uid);
      const selfLabel = params.selfLabel.trim();
      const oppSet = new Set(params.opponentLabels.map((l) => l.trim()).filter(Boolean));
      for (const r of records) {
        const t1 = (r.team1PlayerLabels ?? []).map((l) => l.trim());
        const t2 = (r.team2PlayerLabels ?? []).map((l) => l.trim());
        const onTeam1 = t1.some((l) => l === selfLabel || (selfLabel && l.includes(selfLabel.split(' ')[0] ?? '')));
        const onTeam2 = t2.some((l) => l === selfLabel || (selfLabel && l.includes(selfLabel.split(' ')[0] ?? '')));
        if (onTeam1 && onTeam2) continue;
        const userWon = (onTeam1 && r.winnerSide === 'team1') || (onTeam2 && r.winnerSide === 'team2');
        const opponents = onTeam1 ? t2 : onTeam2 ? t1 : [];
        const recordOppSet = new Set(opponents.filter(Boolean));
        const sameOpponent =
          recordOppSet.size === oppSet.size && [...recordOppSet].every((l) => oppSet.has(l));
        if (sameOpponent && userWon) winsVsOpponent++;
      }
    }

    const context = {
      matchCount,
      wins,
      isWinnerThisMatch: params.isWinner,
      currentStreak: newStreak,
      existingAchievementIds: existingIds,
      format: params.format,
      winsVsOpponent,
    };
    const newlyUnlocked = computeNewlyUnlockedAchievements(context);
    const achievementIds = [...existingIds, ...newlyUnlocked];

    await ref.update({
      lastPlayedDate: today,
      currentStreak: newStreak,
      longestStreak: newLongest,
      achievementIds,
    });

    return {
      currentStreak: newStreak,
      longestStreak: newLongest,
      newlyUnlockedAchievementIds: newlyUnlocked,
    };
  });
}

export function subscribeMatchHistory(
  uid: string,
  onUpdate: (records: MatchRecord[]) => void
): () => void {
  return matchHistoryCol(uid)
    .orderBy('playedAtMillis', 'desc')
    .limit(50)
    .onSnapshot((snap) => {
      const records = snap.docs.map((d) => firestoreToMatchRecord(d.data() as Record<string, unknown>));
      onUpdate(records);
    });
}

/** One-time fetch of match history for analysis. */
export async function getMatchHistory(uid: string): Promise<MatchRecord[]> {
  const snap = await matchHistoryCol(uid)
    .orderBy('playedAtMillis', 'desc')
    .limit(100)
    .get();
  return snap.docs.map((d) => firestoreToMatchRecord(d.data() as Record<string, unknown>));
}
