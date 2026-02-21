import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Modal,
  Pressable,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import type { FirebaseAuthTypes } from '@react-native-firebase/auth';
import {
  sendOtp,
  verifyOtp,
  createUserProfile,
  createUserProfileWithEmail,
  getUserProfile,
  updateUserProfile,
  getPhoneAuthErrorMessage,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithGoogle,
} from '../services/firebase';

type AuthMode = 'email' | 'phone';
type EmailMode = 'signin' | 'signup';

const PHONE_COUNTRIES: { name: string; dialCode: string }[] = [
  { name: 'India', dialCode: '+91' },
  { name: 'United States', dialCode: '+1' },
  { name: 'United Kingdom', dialCode: '+44' },
  { name: 'UAE', dialCode: '+971' },
  { name: 'Saudi Arabia', dialCode: '+966' },
  { name: 'Bahrain', dialCode: '+973' },
  { name: 'Kuwait', dialCode: '+965' },
  { name: 'Qatar', dialCode: '+974' },
  { name: 'Oman', dialCode: '+968' },
  { name: 'Pakistan', dialCode: '+92' },
  { name: 'Bangladesh', dialCode: '+880' },
  { name: 'Singapore', dialCode: '+65' },
  { name: 'Australia', dialCode: '+61' },
  { name: 'Canada', dialCode: '+1' },
  { name: 'Germany', dialCode: '+49' },
  { name: 'France', dialCode: '+33' },
];

const DEFAULT_COUNTRY_INDEX = 0; // India

export default function LoginScreen() {
  const navigation = useNavigation();
  const [authMode, setAuthMode] = useState<AuthMode>('email');
  const [emailMode, setEmailMode] = useState<EmailMode>('signin');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [countryIndex, setCountryIndex] = useState(DEFAULT_COUNTRY_INDEX);
  const [countryPickerVisible, setCountryPickerVisible] = useState(false);
  const [code, setCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<FirebaseAuthTypes.ConfirmationResult | null>(null);

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  // —— Phone OTP ——
  const getFullPhoneE164 = () => {
    const digits = phone.replace(/\D/g, '');
    const dialCode = PHONE_COUNTRIES[countryIndex].dialCode.replace('+', '');
    return `+${dialCode}${digits}`;
  };

  const sendCode = async () => {
    setError('');
    if (!name.trim()) {
      setError('Enter your name');
      return;
    }
    if (!phone.trim()) {
      setError('Enter your phone number');
      return;
    }
    setLoading(true);
    try {
      const fullPhone = getFullPhoneE164();
      const { confirmationResult: result } = await sendOtp(fullPhone);
      setConfirmationResult(result);
      setCode('');
    } catch (e: unknown) {
      const friendly = getPhoneAuthErrorMessage(e);
      setError(friendly ?? (e instanceof Error ? e.message : 'Failed to send code'));
    } finally {
      setLoading(false);
    }
  };

  const verify = async () => {
    setError('');
    if (!confirmationResult || code.length !== 6) {
      setError('Enter the 6-digit code');
      return;
    }
    setLoading(true);
    try {
      const uid = await verifyOtp(confirmationResult, code);
      const existing = await getUserProfile(uid);
      if (!existing) {
        await createUserProfile(uid, name.trim(), getFullPhoneE164());
      } else if (name.trim() && name.trim() !== existing.displayName) {
        await updateUserProfile(uid, { displayName: name.trim() });
      }
      navigation.goBack();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Invalid code');
    } finally {
      setLoading(false);
    }
  };

  const changeNumber = () => {
    setConfirmationResult(null);
    setCode('');
    setError('');
  };

  // —— Email ——
  const getAuthErrorMessage = (e: unknown): string => {
    if (e == null) return 'Something went wrong';
    const err = e as { code?: string; message?: string };
    const code = err.code ?? '';
    const message = typeof err.message === 'string' ? err.message : '';
    if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
      return 'No account with this email. Try signing up.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'This email is already registered. Sign in instead.';
    }
    if (code === 'auth/weak-password') {
      return 'Password must be at least 6 characters';
    }
    if (code === 'auth/network-request-failed') {
      return 'Network error. Check your connection and try again.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many attempts. Try again later.';
    }
    if (message) return message;
    if (e instanceof Error) return e.message;
    return 'Sign in failed. Try again.';
  };

  const handleEmailSubmit = async () => {
    setError('');
    setResetSent(false);
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();

    if (!trimmedEmail) {
      setError('Enter your email');
      return;
    }
    if (!trimmedPassword) {
      setError('Enter your password');
      return;
    }
    if (emailMode === 'signup' && !name.trim()) {
      setError('Enter your display name');
      return;
    }
    if (emailMode === 'signup' && trimmedPassword.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    try {
      if (__DEV__) console.warn('[LoginScreen] Email auth start', emailMode);
      let uid: string;
      if (emailMode === 'signup') {
        uid = await createUserWithEmailAndPassword(trimmedEmail, trimmedPassword);
        if (__DEV__) console.warn('[LoginScreen] Email signup success uid=', uid);
        // Create profile in background so loader only waits for Auth (avoids Firestore hang on emulator)
        createUserProfileWithEmail(uid, name.trim(), trimmedEmail).catch(() => {});
      } else {
        uid = await signInWithEmailAndPassword(trimmedEmail, trimmedPassword);
        if (__DEV__) console.warn('[LoginScreen] Email signin success uid=', uid);
        // Profile is loaded by AuthContext when uid is set; no need to block here
      }
      navigation.goBack();
    } catch (e: unknown) {
      if (__DEV__) console.warn('[LoginScreen] Email auth error', e);
      setError(getAuthErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setError('');
    setResetSent(false);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter your email first');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(trimmedEmail);
      setResetSent(true);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to send reset email');
    } finally {
      setLoading(false);
    }
  };

  const switchAuthMode = (mode: AuthMode) => {
    setAuthMode(mode);
    setError('');
    setResetSent(false);
    if (mode === 'phone') {
      setConfirmationResult(null);
      setCode('');
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      navigation.goBack();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/cancelled|canceled|12501/i.test(msg)) {
        setError('Google sign-in was cancelled');
      } else {
        setError(msg || 'Google sign-in failed');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.title}>RallyRank</Text>
          <Text style={styles.subtitle}>Badminton scoring & stats</Text>

          <View style={styles.tabs}>
            <TouchableOpacity
              style={[styles.tab, authMode === 'email' && styles.tabActive]}
              onPress={() => switchAuthMode('email')}
            >
              <Text style={[styles.tabText, authMode === 'email' && styles.tabTextActive]}>Email</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, authMode === 'phone' && styles.tabActive]}
              onPress={() => switchAuthMode('phone')}
            >
              <Text style={[styles.tabText, authMode === 'phone' && styles.tabTextActive]}>Phone</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.googleButton}
            onPress={handleGoogleSignIn}
            disabled={googleLoading}
            activeOpacity={0.8}
          >
            {googleLoading ? (
              <ActivityIndicator color={colors.ScoringTextPrimary} size="small" />
            ) : (
              <>
                <Text style={styles.googleButtonIcon}>G</Text>
                <Text style={styles.googleButtonText}>Continue with Google</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={styles.formContainer}>
          {authMode === 'email' ? (
            <>
              <View
                style={[styles.inputSlot, emailMode !== 'signup' && styles.inputSlotCollapsed]}
                pointerEvents={emailMode === 'signup' ? 'auto' : 'none'}
              >
                <TextInput
                  style={styles.input}
                  placeholder="Display name"
                  placeholderTextColor={colors.ScoringTextSecondary}
                  value={name}
                  onChangeText={setName}
                  autoCapitalize="words"
                  editable={emailMode === 'signup'}
                />
              </View>
              <TextInput
                style={styles.input}
                placeholder="Email"
                placeholderTextColor={colors.ScoringTextSecondary}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
              />
              <TextInput
                style={styles.input}
                placeholder="Password (min 6 characters)"
                placeholderTextColor={colors.ScoringTextSecondary}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete={emailMode === 'signup' ? 'password-new' : 'password'}
              />
              <TouchableOpacity
                style={styles.button}
                onPress={handleEmailSubmit}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color={colors.ScoringBackground} />
                ) : (
                  <Text style={styles.buttonText}>
                    {emailMode === 'signup' ? 'Sign up' : 'Sign in'}
                  </Text>
                )}
              </TouchableOpacity>
              <View style={styles.linksRow}>
                <TouchableOpacity
                  onPress={() => {
                    setEmailMode(emailMode === 'signin' ? 'signup' : 'signin');
                    setError('');
                  }}
                  style={styles.link}
                >
                  <Text style={styles.linkText}>
                    {emailMode === 'signin' ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
                  </Text>
                </TouchableOpacity>
                {emailMode === 'signin' && (
                  <TouchableOpacity onPress={handleForgotPassword} style={styles.link} disabled={loading}>
                    <Text style={styles.linkText}>Forgot password?</Text>
                  </TouchableOpacity>
                )}
              </View>
              {resetSent && (
                <Text style={styles.success}>Check your email for a reset link.</Text>
              )}
            </>
          ) : !confirmationResult ? (
            <>
              <TextInput
                style={styles.input}
                placeholder="Display name"
                placeholderTextColor={colors.ScoringTextSecondary}
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
              />
              <View style={styles.phoneRow}>
                <TouchableOpacity
                  style={styles.countryPicker}
                  onPress={() => setCountryPickerVisible(true)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.countryPickerText} numberOfLines={1}>
                    {PHONE_COUNTRIES[countryIndex].dialCode}
                  </Text>
                  <Text style={styles.countryPickerChevron}>▼</Text>
                </TouchableOpacity>
                <TextInput
                  style={styles.phoneInput}
                  placeholder="9876543210"
                  placeholderTextColor={colors.ScoringTextSecondary}
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                />
              </View>
              <Modal
                visible={countryPickerVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setCountryPickerVisible(false)}
              >
                <Pressable style={styles.countryModalOverlay} onPress={() => setCountryPickerVisible(false)}>
                  <View style={styles.countryModalContent} onStartShouldSetResponder={() => true}>
                    <Text style={styles.countryModalTitle}>Country code</Text>
                    <ScrollView style={styles.countryModalList} keyboardShouldPersistTaps="handled">
                      {PHONE_COUNTRIES.map((c, i) => (
                        <TouchableOpacity
                          key={`${c.dialCode}-${i}`}
                          style={[styles.countryOption, i === countryIndex && styles.countryOptionActive]}
                          onPress={() => {
                            setCountryIndex(i);
                            setCountryPickerVisible(false);
                          }}
                        >
                          <Text style={styles.countryOptionText}>{c.name}</Text>
                          <Text style={styles.countryOptionCode}>{c.dialCode}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                    <TouchableOpacity style={styles.countryModalClose} onPress={() => setCountryPickerVisible(false)}>
                      <Text style={styles.countryModalCloseText}>Close</Text>
                    </TouchableOpacity>
                  </View>
                </Pressable>
              </Modal>
              <TouchableOpacity
                style={[styles.button, loading && styles.buttonDisabled]}
                onPress={sendCode}
                disabled={loading}
              >
                {loading ? (
                  <View style={styles.buttonLoadingContent}>
                    <ActivityIndicator color={colors.ScoringBackground} size="small" />
                    <Text style={styles.buttonText}>Sending OTP…</Text>
                  </View>
                ) : (
                  <Text style={styles.buttonText}>Send OTP</Text>
                )}
              </TouchableOpacity>
              {loading ? (
                <Text style={styles.otpHint}>May take 15–30 seconds. Please wait, don’t resend.</Text>
              ) : (
                <Text style={styles.otpHint}>First time can take 15–30 s due to verification.</Text>
              )}
            </>
          ) : (
            <>
              <TextInput
                style={styles.input}
                placeholder="6-digit code"
                placeholderTextColor={colors.ScoringTextSecondary}
                value={code}
                onChangeText={setCode}
                keyboardType="number-pad"
                maxLength={6}
              />
              <TouchableOpacity
                style={styles.button}
                onPress={verify}
                disabled={loading || code.length !== 6}
              >
                {loading ? (
                  <ActivityIndicator color={colors.ScoringBackground} />
                ) : (
                  <Text style={styles.buttonText}>Verify</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity onPress={changeNumber} style={styles.link}>
                <Text style={styles.linkText}>Change number</Text>
              </TouchableOpacity>
            </>
          )}
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.ScoringBackground },
  keyboardView: { flex: 1 },
  scroll: {
    flexGrow: 1,
    padding: 24,
    paddingTop: 32,
    justifyContent: 'flex-start',
    minHeight: '100%',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.ScoringTextPrimary,
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: colors.ScoringTextSecondary,
    textAlign: 'center',
    marginBottom: 24,
  },
  tabs: {
    flexDirection: 'row',
    marginBottom: 20,
    backgroundColor: colors.ScoringCourt,
    borderRadius: 12,
    padding: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 10,
  },
  tabActive: {
    backgroundColor: colors.ScoringAccent,
  },
  tabText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.ScoringTextSecondary,
  },
  tabTextActive: {
    color: colors.ScoringBackground,
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.ScoringSurface,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.ScoringCourt,
    gap: 10,
  },
  googleButtonIcon: {
    fontSize: 18,
    fontWeight: '700',
    color: '#4285F4',
  },
  googleButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.ScoringTextPrimary,
  },
  formContainer: {
    minHeight: 340,
    marginBottom: 8,
  },
  inputSlot: {
    marginBottom: 0,
    overflow: 'hidden',
  },
  inputSlotCollapsed: {
    maxHeight: 0,
    marginBottom: 0,
    opacity: 0,
    paddingVertical: 0,
  },
  input: {
    backgroundColor: colors.ScoringSurface,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: colors.ScoringTextPrimary,
    marginBottom: 16,
  },
  phoneRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  countryPicker: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.ScoringSurface,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 16,
    minWidth: 88,
  },
  countryPickerText: {
    fontSize: 16,
    color: colors.ScoringTextPrimary,
    fontWeight: '600',
  },
  countryPickerChevron: {
    fontSize: 10,
    color: colors.ScoringTextSecondary,
    marginLeft: 4,
  },
  phoneInput: {
    flex: 1,
    backgroundColor: colors.ScoringSurface,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: colors.ScoringTextPrimary,
  },
  countryModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  countryModalContent: {
    backgroundColor: colors.ScoringSurface,
    borderRadius: 14,
    maxHeight: '70%',
  },
  countryModalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.ScoringTextPrimary,
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.ScoringCourt,
  },
  countryModalList: {
    maxHeight: 320,
  },
  countryOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.ScoringCourt,
  },
  countryOptionActive: {
    backgroundColor: colors.ScoringCourt,
  },
  countryOptionText: {
    fontSize: 16,
    color: colors.ScoringTextPrimary,
  },
  countryOptionCode: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.ScoringAccent,
  },
  countryModalClose: {
    padding: 16,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.ScoringCourt,
  },
  countryModalCloseText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.ScoringAccent,
  },
  button: {
    backgroundColor: colors.ScoringAccent,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.9,
  },
  buttonLoadingContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  buttonText: {
    color: colors.ScoringBackground,
    fontSize: 18,
    fontWeight: '600',
  },
  otpHint: {
    fontSize: 12,
    color: colors.ScoringTextSecondary,
    textAlign: 'center',
    marginTop: 10,
    paddingHorizontal: 8,
  },
  linksRow: { marginTop: 12, alignItems: 'center', minHeight: 44 },
  link: { marginTop: 4, alignItems: 'center' },
  linkText: { color: colors.ScoringAccent, fontSize: 16 },
  success: { color: colors.ScoringAccent, marginTop: 12, textAlign: 'center', fontSize: 14 },
  error: { color: colors.Error, marginTop: 16, textAlign: 'center' },
});
