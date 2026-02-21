import React from 'react';
import { View, ActivityIndicator, StyleSheet, Platform } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/colors';
import LoginScreen from '../screens/LoginScreen';
import PlayScreen from '../screens/PlayScreen';
import MatchesScreen from '../screens/MatchesScreen';
import AnalysisScreen from '../screens/AnalysisScreen';
import ProfileScreen from '../screens/ProfileScreen';

const TAB_ICONS: Record<string, { outline: string; solid: string }> = {
  Play: { outline: 'play-circle-outline', solid: 'play-circle' },
  Matches: { outline: 'list-outline', solid: 'list' },
  Analysis: { outline: 'bar-chart-outline', solid: 'bar-chart' },
  Profile: { outline: 'person-outline', solid: 'person' },
};

function TabIcon({ name, focused, color }: { name: string; focused: boolean; color: string }) {
  const icons = TAB_ICONS[name] ?? { outline: 'ellipse-outline', solid: 'ellipse' };
  const iconName = focused ? icons.solid : icons.outline;
  return (
    <View style={styles.tabIconWrap}>
      <Ionicons name={iconName as any} size={24} color={color} />
      {focused ? <View style={[styles.tabIndicator, { backgroundColor: color }]} /> : null}
    </View>
  );
}

const AppTheme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    primary: colors.ScoringAccent,
    background: colors.ScoringBackground,
    card: colors.ScoringBackground,
    text: colors.ScoringTextPrimary,
    border: colors.ScoringSurface,
    notification: colors.ScoringAccent,
  },
};

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const TAB_BAR_BASE_HEIGHT = Platform.OS === 'ios' ? 56 : 56;
const TAB_BAR_PADDING_TOP = 8;

function MainTabs() {
  const insets = useSafeAreaInsets();
  const tabBarPaddingBottom = Math.max(insets.bottom, 8);

  const tabScreenOptions = {
    headerShown: false,
    tabBarStyle: {
      backgroundColor: colors.ScoringSurface,
      borderTopColor: colors.ScoringCourt,
      borderTopWidth: StyleSheet.hairlineWidth,
      height: TAB_BAR_BASE_HEIGHT + tabBarPaddingBottom + TAB_BAR_PADDING_TOP,
      paddingTop: TAB_BAR_PADDING_TOP,
      paddingBottom: tabBarPaddingBottom,
      marginBottom: 5,
    },
    tabBarActiveTintColor: colors.ScoringAccent,
    tabBarInactiveTintColor: colors.ScoringTextSecondary,
    tabBarLabelStyle: {
      fontSize: 11,
      fontWeight: '600' as const,
    },
    tabBarItemStyle: {
      paddingVertical: 4,
    },
  };

  return (
    <Tab.Navigator screenOptions={tabScreenOptions}>
      <Tab.Screen
        name="Play"
        component={PlayScreen}
        options={{
          tabBarIcon: ({ focused, color }) => <TabIcon name="Play" focused={focused} color={color} />,
        }}
      />
      <Tab.Screen
        name="Matches"
        component={MatchesScreen}
        options={{
          tabBarIcon: ({ focused, color }) => <TabIcon name="Matches" focused={focused} color={color} />,
        }}
      />
      <Tab.Screen
        name="Analysis"
        component={AnalysisScreen}
        options={{
          tabBarIcon: ({ focused, color }) => <TabIcon name="Analysis" focused={focused} color={color} />,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarIcon: ({ focused, color }) => <TabIcon name="Profile" focused={focused} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  const { loading } = useAuth();

  if (loading) {
    return (
      <View style={styles.authLoading}>
        <ActivityIndicator size="large" color={colors.ScoringAccent} />
      </View>
    );
  }

  return (
    <NavigationContainer theme={AppTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false }} initialRouteName="Main">
        <Stack.Screen name="Main" component={MainTabs} />
        <Stack.Screen name="Login" component={LoginScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  authLoading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.ScoringBackground,
  },
  tabIconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIndicator: {
    position: 'absolute',
    bottom: -10,
    width: 4,
    height: 4,
    borderRadius: 2,
  },
});
