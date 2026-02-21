/**
 * Racket/paddle/ball icon per sport using MaterialCommunityIcons.
 * Badminton: shuttle; Pickleball & Table tennis: paddle; Padel: tennis racket.
 */
import React from 'react';
import { View, StyleSheet } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import type { Sport } from '../types/firestore';
import { getSportAccentColor } from '../config/sportConfig';

const SPORT_ICON_NAMES: Record<Sport, string> = {
  badminton: 'badminton',
  pickleball: 'table-tennis', // paddle sport, no dedicated pickleball icon
  table_tennis: 'table-tennis',
  padel: 'tennis',
};

export type SportIconProps = {
  sport: Sport;
  size?: number;
  color?: string;
  /** Use sport accent color when true (default true when color not provided) */
  useAccent?: boolean;
};

export default function SportIcon({ sport, size = 24, color, useAccent = true }: SportIconProps) {
  const iconColor = color ?? (useAccent ? getSportAccentColor(sport) : undefined);
  const name = SPORT_ICON_NAMES[sport];
  return (
    <View style={styles.wrap}>
      <MaterialCommunityIcons
        name={name as any}
        size={size}
        color={iconColor ?? '#888'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
});
