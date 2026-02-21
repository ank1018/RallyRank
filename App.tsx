/**
 * RallyRank – Badminton scoring & stats
 * @format
 */

import React, { useEffect, useState } from 'react';
import { StatusBar, View, ActivityIndicator, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ensureFirebaseApp } from './src/services/initFirebase';
import { AuthProvider } from './src/context/AuthContext';
import RootNavigator from './src/navigation/RootNavigator';
import { colors } from './src/theme/colors';

function App() {
  const [firebaseReady, setFirebaseReady] = useState(false);

  useEffect(() => {
    ensureFirebaseApp()
      .then(() => setFirebaseReady(true))
      .catch((e) => {
        console.error('[RallyRank] Firebase init failed:', e);
        setFirebaseReady(true);
      });
  }, []);

  if (!firebaseReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.ScoringAccent} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar barStyle="light-content" backgroundColor={colors.ScoringBackground} />
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.ScoringBackground,
  },
});

export default App;
