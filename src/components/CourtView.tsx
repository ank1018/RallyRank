import React from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import { colors } from '../theme/colors';
import { getSportConfig } from '../config/sportConfig';
import SportIcon from './SportIcon';
import type { ServingPlayerIndex } from '../types/firestore';
import type { Sport } from '../types/firestore';

export type ServerCourt = 'left' | 'right';

export type CourtViewProps = {
  format: 'Singles' | 'Doubles';
  team1Players: string[];
  team2Players: string[];
  servingSide: 'team1' | 'team2';
  currentScore: [number, number];
  servingPlayerIndex?: ServingPlayerIndex;
  /** Sport for court layout; default badminton. */
  sport?: Sport;
};

const PLAYER_LABELS = ['Player 1', 'Player 2', 'Player 3', 'Player 4'] as const;

/** Badminton: server's score even → right service court, odd → left. */
function getServerCourt(servingSide: 'team1' | 'team2', currentScore: [number, number]): ServerCourt {
  const serverScore = servingSide === 'team1' ? currentScore[0] : currentScore[1];
  return serverScore % 2 === 0 ? 'right' : 'left';
}

const COURT_PAD = 8;
const MAX_COURT_HEIGHT = 220;

export default function CourtView({
  format,
  team1Players,
  team2Players,
  servingSide,
  currentScore,
  servingPlayerIndex,
  sport = 'badminton',
}: CourtViewProps) {
  const { width } = useWindowDimensions();
  const config = getSportConfig(sport);
  const courtHeight = Math.min(MAX_COURT_HEIGHT, width / config.courtAspect);
  const courtWidth = courtHeight * config.courtAspect;
  const stroke = 2;
  const netWidth = Math.max(2, courtWidth * 0.02);
  const pad = COURT_PAD;
  const halfW = (courtWidth - netWidth) / 2;
  const halfH = courtHeight / 2;
  const netLeft = halfW;
  const courtTint = config.courtTint ?? colors.CourtSurface;

  if (sport === 'badminton') {
    return (
      <BadmintonCourt
        format={format}
        team1Players={team1Players}
        team2Players={team2Players}
        servingSide={servingSide}
        currentScore={currentScore}
        servingPlayerIndex={servingPlayerIndex}
        courtWidth={courtWidth}
        courtHeight={courtHeight}
        halfW={halfW}
        halfH={halfH}
        netWidth={netWidth}
        netLeft={netLeft}
        stroke={stroke}
        pad={pad}
        courtTint={courtTint}
      />
    );
  }

  if (sport === 'pickleball') {
    return (
      <PickleballCourt
        format={format}
        team1Players={team1Players}
        team2Players={team2Players}
        servingSide={servingSide}
        courtWidth={courtWidth}
        courtHeight={courtHeight}
        halfW={halfW}
        halfH={halfH}
        netWidth={netWidth}
        netLeft={netLeft}
        stroke={stroke}
        pad={pad}
        courtTint={courtTint}
      />
    );
  }

  if (sport === 'table_tennis') {
    return (
      <TableTennisCourt
        format={format}
        team1Players={team1Players}
        team2Players={team2Players}
        servingSide={servingSide}
        courtWidth={courtWidth}
        courtHeight={courtHeight}
        halfW={halfW}
        halfH={halfH}
        netWidth={netWidth}
        netLeft={netLeft}
        stroke={stroke}
        pad={pad}
        courtTint={courtTint}
      />
    );
  }

  // padel
  return (
    <PadelCourt
      format={format}
      team1Players={team1Players}
      team2Players={team2Players}
      servingSide={servingSide}
      courtWidth={courtWidth}
      courtHeight={courtHeight}
      halfW={halfW}
      halfH={halfH}
      netWidth={netWidth}
      netLeft={netLeft}
      stroke={stroke}
      pad={pad}
      courtTint={courtTint}
    />
  );
}

type BadmintonCourtProps = CourtViewProps & {
  courtWidth: number;
  courtHeight: number;
  halfW: number;
  halfH: number;
  netWidth: number;
  netLeft: number;
  stroke: number;
  pad: number;
  courtTint: string;
};

function BadmintonCourt({
  format,
  team1Players,
  team2Players,
  servingSide,
  currentScore,
  servingPlayerIndex,
  courtWidth,
  courtHeight,
  halfW,
  halfH,
  netWidth,
  netLeft,
  stroke,
  pad,
  courtTint,
}: BadmintonCourtProps) {
  const serverCourt = getServerCourt(servingSide, currentScore);
  const serverRight = serverCourt === 'right';
  const isServerBox = (team: 'team1' | 'team2', right: boolean) =>
    servingSide === team && right === serverRight;
  const isReceiverBox = (team: 'team1' | 'team2', right: boolean) =>
    servingSide !== team && right === serverRight;

  const serviceBox = (
    label: string,
    isServer: boolean,
    isReceiver: boolean,
    layout: { left?: number; right?: number; top?: number; bottom?: number; width: number; height: number }
  ) => (
    <View style={[styles.serviceBox, layout, isServer && styles.serviceBoxServer]}>
      {isServer && (
        <View style={styles.iconWrap}>
          <SportIcon sport="badminton" size={20} color="#1a1a1a" useAccent={false} />
        </View>
      )}
      <Text style={[styles.serviceBoxName, (isServer || isReceiver) && styles.serviceBoxNameActive]} numberOfLines={2}>
        {label || '—'}
      </Text>
    </View>
  );

  if (format === 'Singles') {
    const p1 = team1Players[0] ?? 'Player 1';
    const p2 = team2Players[0] ?? 'Player 2';
    return (
      <View style={[styles.court, { width: courtWidth + pad * 2, height: courtHeight + pad * 2, backgroundColor: courtTint }]}>
        <View style={[styles.courtInner, { width: courtWidth, height: courtHeight }]}>
          <View style={[styles.boundary, { width: courtWidth, height: courtHeight, borderWidth: stroke }]} />
          <View style={[styles.net, { width: netWidth, height: courtHeight, left: netLeft }]} />
          <View style={[styles.centerLine, { width: courtWidth, height: stroke, top: halfH - stroke / 2 }]} />
          {serviceBox(p1, isServerBox('team1', false), isReceiverBox('team1', false), { left: 0, top: 0, width: halfW, height: halfH })}
          {serviceBox(p1, isServerBox('team1', true), isReceiverBox('team1', true), { left: 0, top: halfH, width: halfW, height: halfH })}
          {serviceBox(p2, isServerBox('team2', false), isReceiverBox('team2', false), { left: halfW + netWidth, top: 0, width: halfW, height: halfH })}
          {serviceBox(p2, isServerBox('team2', true), isReceiverBox('team2', true), { left: halfW + netWidth, top: halfH, width: halfW, height: halfH })}
        </View>
      </View>
    );
  }

  const names = [
    team1Players[0] ?? PLAYER_LABELS[0],
    team1Players[1] ?? PLAYER_LABELS[1],
    team2Players[0] ?? PLAYER_LABELS[2],
    team2Players[1] ?? PLAYER_LABELS[3],
  ];
  const idx = servingPlayerIndex ?? (servingSide === 'team1' ? 0 : 2);
  const serverBoxIndex = servingSide === 'team1' ? (serverRight ? 1 : 0) : (serverRight ? 3 : 2);
  const remaining = [0, 1, 2, 3].filter((i) => i !== idx);
  const boxLabels: string[] = [];
  boxLabels[serverBoxIndex] = names[idx];
  let j = 0;
  for (let i = 0; i < 4; i++) if (i !== serverBoxIndex) boxLabels[i] = names[remaining[j++]];

  return (
    <View style={[styles.court, { width: courtWidth + pad * 2, height: courtHeight + pad * 2, backgroundColor: courtTint }]}>
      <View style={[styles.courtInner, { width: courtWidth, height: courtHeight }]}>
        <View style={[styles.boundary, { width: courtWidth, height: courtHeight, borderWidth: stroke }]} />
        <View style={[styles.net, { width: netWidth, height: courtHeight, left: netLeft }]} />
        <View style={[styles.centerLine, { width: courtWidth, height: stroke, top: halfH - stroke / 2 }]} />
        {serviceBox(boxLabels[0], serverBoxIndex === 0, false, { left: 0, top: 0, width: halfW, height: halfH })}
        {serviceBox(boxLabels[1], serverBoxIndex === 1, false, { left: 0, top: halfH, width: halfW, height: halfH })}
        {serviceBox(boxLabels[2], serverBoxIndex === 2, false, { left: halfW + netWidth, top: 0, width: halfW, height: halfH })}
        {serviceBox(boxLabels[3], serverBoxIndex === 3, false, { left: halfW + netWidth, top: halfH, width: halfW, height: halfH })}
      </View>
    </View>
  );
}

type SimpleCourtProps = Omit<CourtViewProps, 'currentScore' | 'servingPlayerIndex'> & {
  courtWidth: number;
  courtHeight: number;
  halfW: number;
  halfH: number;
  netWidth: number;
  netLeft: number;
  stroke: number;
  pad: number;
  courtTint: string;
};

function PickleballCourt({
  format,
  team1Players,
  team2Players,
  servingSide,
  courtWidth,
  courtHeight,
  halfW,
  halfH,
  netWidth,
  netLeft,
  stroke,
  pad,
  courtTint,
}: SimpleCourtProps) {
  const kitchenHeight = courtHeight * 0.2;
  const p1 = team1Players[0] ?? 'Player 1';
  const p2 = team2Players[0] ?? 'Player 2';
  const team1Label = format === 'Singles' ? p1 : team1Players.join(' / ') || 'Team 1';
  const team2Label = format === 'Singles' ? p2 : team2Players.join(' / ') || 'Team 2';
  return (
    <View style={[styles.court, { width: courtWidth + pad * 2, height: courtHeight + pad * 2, backgroundColor: courtTint }]}>
      <View style={[styles.courtInner, { width: courtWidth, height: courtHeight }]}>
        <View style={[styles.boundary, { width: courtWidth, height: courtHeight, borderWidth: stroke }]} />
        <View style={[styles.net, { width: netWidth, height: courtHeight, left: netLeft }]} />
        <View style={[styles.centerLine, { width: courtWidth, height: stroke, top: halfH - stroke / 2 }]} />
        {/* Kitchen (non-volley zone) - team1 side adjacent to net */}
        <View style={[styles.kitchen, { left: 0, top: halfH - kitchenHeight, width: halfW, height: kitchenHeight }]} />
        {/* Kitchen - team2 side adjacent to net */}
        <View style={[styles.kitchen, { left: halfW + netWidth, top: halfH, width: halfW, height: kitchenHeight }]} />
        <View style={[styles.simpleHalf, { left: 0, top: 0, width: halfW, height: halfH - kitchenHeight }]}>
          <Text style={styles.simpleLabel} numberOfLines={2}>{team1Label}</Text>
          {servingSide === 'team1' && <View style={styles.sportIconWrap}><SportIcon sport="pickleball" size={22} /></View>}
        </View>
        <View style={[styles.simpleHalf, { left: halfW + netWidth, top: halfH + kitchenHeight, width: halfW, height: halfH - kitchenHeight }]}>
          <Text style={styles.simpleLabel} numberOfLines={2}>{team2Label}</Text>
          {servingSide === 'team2' && <View style={styles.sportIconWrap}><SportIcon sport="pickleball" size={22} /></View>}
        </View>
      </View>
    </View>
  );
}

function TableTennisCourt({
  format,
  team1Players,
  team2Players,
  servingSide,
  courtWidth,
  courtHeight,
  halfW,
  halfH,
  netWidth,
  netLeft,
  stroke,
  pad,
  courtTint,
}: SimpleCourtProps) {
  const p1 = team1Players[0] ?? 'Player 1';
  const p2 = team2Players[0] ?? 'Player 2';
  return (
    <View style={[styles.court, { width: courtWidth + pad * 2, height: courtHeight + pad * 2, backgroundColor: courtTint }]}>
      <View style={[styles.courtInner, { width: courtWidth, height: courtHeight }]}>
        <View style={[styles.boundary, { width: courtWidth, height: courtHeight, borderWidth: stroke }]} />
        <View style={[styles.net, { width: netWidth, height: courtHeight, left: netLeft }]} />
        <View style={[styles.centerLine, { width: courtWidth, height: stroke, top: halfH - stroke / 2 }]} />
        <View style={[styles.simpleHalf, { left: 0, top: 0, width: halfW, height: halfH }]}>
          <Text style={styles.simpleLabel} numberOfLines={2}>{p1}</Text>
          {servingSide === 'team1' && <View style={styles.sportIconWrap}><SportIcon sport="table_tennis" size={22} /></View>}
        </View>
        <View style={[styles.simpleHalf, { left: halfW + netWidth, top: 0, width: halfW, height: halfH }]}>
          <Text style={styles.simpleLabel} numberOfLines={2}>{p2}</Text>
          {servingSide === 'team2' && <View style={styles.sportIconWrap}><SportIcon sport="table_tennis" size={22} /></View>}
        </View>
      </View>
    </View>
  );
}

function PadelCourt({
  format,
  team1Players,
  team2Players,
  servingSide,
  courtWidth,
  courtHeight,
  halfW,
  halfH,
  netWidth,
  netLeft,
  stroke,
  pad,
  courtTint,
}: SimpleCourtProps) {
  const wallHeight = courtHeight * 0.12;
  const p1 = team1Players[0] ?? 'Player 1';
  const p2 = team2Players[0] ?? 'Player 2';
  const team1Label = format === 'Singles' ? p1 : team1Players.join(' / ') || 'Team 1';
  const team2Label = format === 'Singles' ? p2 : team2Players.join(' / ') || 'Team 2';
  return (
    <View style={[styles.court, { width: courtWidth + pad * 2, height: courtHeight + pad * 2, backgroundColor: courtTint }]}>
      <View style={[styles.courtInner, { width: courtWidth, height: courtHeight }]}>
        <View style={[styles.boundary, { width: courtWidth, height: courtHeight, borderWidth: stroke }]} />
        <View style={[styles.net, { width: netWidth, height: courtHeight, left: netLeft }]} />
        <View style={[styles.centerLine, { width: courtWidth, height: stroke, top: halfH - stroke / 2 }]} />
        {/* Back walls */}
        <View style={[styles.wall, { left: 0, top: 0, width: courtWidth, height: wallHeight }]} />
        <View style={[styles.wall, { left: 0, top: courtHeight - wallHeight, width: courtWidth, height: wallHeight }]} />
        <View style={[styles.simpleHalf, { left: 0, top: wallHeight, width: halfW, height: halfH - wallHeight }]}>
          <Text style={styles.simpleLabel} numberOfLines={2}>{team1Label}</Text>
          {servingSide === 'team1' && <View style={styles.sportIconWrap}><SportIcon sport="padel" size={22} /></View>}
        </View>
        <View style={[styles.simpleHalf, { left: halfW + netWidth, top: wallHeight, width: halfW, height: halfH - wallHeight }]}>
          <Text style={styles.simpleLabel} numberOfLines={2}>{team2Label}</Text>
          {servingSide === 'team2' && <View style={styles.sportIconWrap}><SportIcon sport="padel" size={22} /></View>}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  court: {
    borderRadius: 10,
    padding: COURT_PAD,
    alignSelf: 'center',
    overflow: 'hidden',
  },
  courtInner: { position: 'relative', flex: 1 },
  boundary: {
    position: 'absolute',
    borderColor: colors.CourtLine,
  },
  net: {
    position: 'absolute',
    backgroundColor: colors.NetColor,
  },
  centerLine: {
    position: 'absolute',
    backgroundColor: colors.CourtLine,
    left: 0,
  },
  serviceBox: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  serviceBoxServer: {
    backgroundColor: colors.CourtServerBox,
  },
  iconWrap: { marginBottom: 4 },
  sportIconWrap: { marginTop: 4 },
  serviceBoxName: {
    fontSize: 11,
    color: '#333',
    textAlign: 'center',
    maxWidth: '90%',
  },
  serviceBoxNameActive: {
    fontWeight: '600',
    color: '#1a1a1a',
  },
  kitchen: {
    position: 'absolute',
    backgroundColor: 'rgba(0,0,0,0.15)',
    borderBottomWidth: 1,
    borderColor: colors.CourtLine,
  },
  wall: {
    position: 'absolute',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  simpleHalf: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
  },
  simpleLabel: {
    fontSize: 11,
    color: '#333',
    textAlign: 'center',
    maxWidth: '90%',
  },
});
