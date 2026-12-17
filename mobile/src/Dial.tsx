import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import type { Palette } from './theme';

export interface DialProps {
  palette: Palette;
  stateLabel: string;
  timeText: string;
  subtitle: string;
  progress: number;
  onBreak: boolean;
  isActive: boolean;
}

const SIZE = 222;
const CENTER = SIZE / 2;
const OUTER_RADIUS = 104;
const TICK_OUTER = 93;
const TICK_COUNT = 60;
const CIRCUMFERENCE = 2 * Math.PI * OUTER_RADIUS;

const TICKS = Array.from({ length: TICK_COUNT }, (_, i) => {
  const angleRad = ((i * 360) / TICK_COUNT - 90) * (Math.PI / 180);
  const isMajor = i % 5 === 0;
  const inner = isMajor ? TICK_OUTER - 6 : TICK_OUTER - 2.5;
  return {
    key: i,
    isMajor,
    x1: CENTER + Math.cos(angleRad) * inner,
    y1: CENTER + Math.sin(angleRad) * inner,
    x2: CENTER + Math.cos(angleRad) * TICK_OUTER,
    y2: CENTER + Math.sin(angleRad) * TICK_OUTER,
  };
});

export function Dial({
  palette,
  stateLabel,
  timeText,
  subtitle,
  progress,
  onBreak,
  isActive,
}: DialProps) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const ringColor = onBreak ? '#FFC56B' : palette.heroAccent;
  const bgColor = onBreak ? palette.dialBreakBg : palette.dialBg;
  const strokeDashoffset = CIRCUMFERENCE * (1 - clamped);
  const tipAngle = (clamped * 360 - 90) * (Math.PI / 180);
  const tipX = CENTER + Math.cos(tipAngle) * OUTER_RADIUS;
  const tipY = CENTER + Math.sin(tipAngle) * OUTER_RADIUS;

  return (
    <View
      style={[
        styles.wrap,
        {
          backgroundColor: bgColor,
          borderColor: palette.line,
        },
      ]}
    >
      <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} style={styles.svg}>
        <Circle
          cx={CENTER}
          cy={CENTER}
          r={OUTER_RADIUS}
          stroke={palette.dialTrack}
          strokeWidth={7}
          fill="none"
        />
        {TICKS.map((tk) => (
          <Line
            key={tk.key}
            x1={tk.x1}
            y1={tk.y1}
            x2={tk.x2}
            y2={tk.y2}
            stroke={tk.isMajor ? palette.heroMuted : palette.dialTicks}
            strokeWidth={tk.isMajor ? 1.8 : 1.1}
            strokeLinecap="round"
            opacity={tk.isMajor ? 0.75 : 0.65}
          />
        ))}
        {clamped > 0.002 ? (
          <>
            <Circle
              cx={CENTER}
              cy={CENTER}
              r={OUTER_RADIUS}
              stroke={ringColor}
              strokeWidth={13}
              strokeOpacity={0.18}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
              strokeDashoffset={strokeDashoffset}
              transform={`rotate(-90 ${CENTER} ${CENTER})`}
            />
            <Circle
              cx={CENTER}
              cy={CENTER}
              r={OUTER_RADIUS}
              stroke={ringColor}
              strokeWidth={7}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
              strokeDashoffset={strokeDashoffset}
              transform={`rotate(-90 ${CENTER} ${CENTER})`}
            />
            <Circle cx={tipX} cy={tipY} r={3.5} fill={ringColor} />
          </>
        ) : (
          <Circle cx={CENTER} cy={CENTER - OUTER_RADIUS} r={3.5} fill={ringColor} opacity={isActive ? 1 : 0.55} />
        )}
      </Svg>
      <View style={styles.center}>
        <Text
          style={[
            styles.state,
            { color: isActive || onBreak ? ringColor : palette.heroMuted },
          ]}
        >
          {stateLabel.toUpperCase()}
        </Text>
        <Text testID="timer" numberOfLines={1} adjustsFontSizeToFit style={[styles.timer, { color: palette.heroInk }]}>
          {timeText}
        </Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.subtitle, { color: palette.heroMuted }]}>{subtitle}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    height: SIZE + 16,
    borderRadius: 21,
    borderWidth: 1,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  svg: {
    position: 'absolute',
    top: 8,
    alignSelf: 'center',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 172,
    gap: 4,
  },
  state: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  timer: {
    fontSize: 36,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    writingDirection: 'ltr',
    letterSpacing: -1.1,
  },
  subtitle: {
    fontSize: 12.5,
    fontWeight: '500',
  },
});
