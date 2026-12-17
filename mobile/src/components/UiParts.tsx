import React, { useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { move } from '../../../shared/client';
import { EyeIcon, EyeOffIcon } from '../icons';
import { styles } from '../styles';
import type { Palette } from '../theme';

export function weekStart(dateText: string): string {
  return move(dateText, -new Date(`${dateText}T12:00:00Z`).getUTCDay());
}

export function buildWeekDays(start: string): string[] {
  return Array.from({ length: 7 }, (_, index) => move(start, index));
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export function ActionButton({
  label,
  action,
  palette,
  primary = false,
  subtle = false,
  disabled = false,
  id,
  icon,
  compact = false,
}: {
  label: string;
  action: () => void;
  palette: Palette;
  primary?: boolean;
  subtle?: boolean;
  disabled?: boolean;
  id?: string;
  icon?: ReactNode;
  compact?: boolean;
}) {
  return (
    <Pressable
      testID={id}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={action}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        primary && !compact && styles.buttonPrimaryTall,
        {
          backgroundColor: primary
            ? palette.primary
            : subtle
              ? palette.cardSubtle
              : palette.card,
          borderColor: primary
            ? palette.primary
            : subtle
              ? 'transparent'
              : palette.line,
        },
        pressed && !disabled && styles.pressedScale,
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      <View style={styles.buttonInner}>
        {icon}
        <Text
          style={[
            styles.buttonLabel,
            compact && styles.buttonLabelCompact,
            { color: primary ? palette.primaryText : palette.ink },
          ]}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

export function Field({
  label,
  value,
  set,
  palette,
  isRTL,
  placeholder,
  secure = false,
  email = false,
  id,
  showLabel,
  hideLabel,
  hint,
  error,
}: {
  label: string;
  value: string;
  set: (value: string) => void;
  palette: Palette;
  isRTL: boolean;
  placeholder?: string;
  secure?: boolean;
  email?: boolean;
  id: string;
  showLabel?: string;
  hideLabel?: string;
  hint?: string;
  error?: string;
}) {
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const forceLtr = email || secure;
  const hideText = secure && !revealed;

  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: palette.ink, textAlign: isRTL ? 'right' : 'left' }]}>
        {label}
      </Text>
      <View
        style={[
          styles.inputRow,
          {
            flexDirection: isRTL ? 'row-reverse' : 'row',
            backgroundColor: palette.cardSubtle,
            borderColor: error ? palette.danger : focused ? palette.accentInk : palette.line,
            borderWidth: error || focused ? 1.5 : 1,
          },
        ]}
      >
        <TextInput
          testID={id}
          accessibilityLabel={label}
          value={value}
          onChangeText={set}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          placeholderTextColor={palette.muted}
          secureTextEntry={hideText}
          keyboardType={email ? 'email-address' : 'default'}
          autoCapitalize={forceLtr ? 'none' : 'words'}
          autoCorrect={!forceLtr}
          style={[
            styles.inputInner,
            Platform.OS === 'web' &&
              ({
                outlineStyle: 'none',
                outlineWidth: 0,
                boxShadow: 'none',
              } as never),
            {
              color: palette.ink,
              textAlign: forceLtr ? 'left' : isRTL ? 'right' : 'left',
              writingDirection: forceLtr ? 'ltr' : isRTL ? 'rtl' : 'ltr',
            },
          ]}
        />
        {secure && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? (hideLabel ?? 'Hide') : (showLabel ?? 'Show')}
            onPress={() => setRevealed((visible) => !visible)}
            style={styles.eyeBtn}
          >
            {revealed ? (
              <EyeOffIcon color={palette.muted} size={18} />
            ) : (
              <EyeIcon color={palette.muted} size={18} />
            )}
          </Pressable>
        )}
      </View>
      {error ? (
        <Text style={[styles.fieldError, { color: palette.danger, textAlign: isRTL ? 'right' : 'left' }]}>
          {error}
        </Text>
      ) : !!hint ? (
        <Text style={[styles.fieldHint, { color: palette.muted, textAlign: isRTL ? 'right' : 'left' }]}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export type SkeletonVariant = 'clock' | 'shifts' | 'history' | 'profile';

export function LoadingSkeleton({
  palette,
  label,
  variant = 'clock',
}: {
  palette: Palette;
  label: string;
  variant?: SkeletonVariant;
}) {
  if (variant === 'shifts') {
    return (
      <View accessibilityLabel={label} style={styles.stack}>
        <View style={styles.skeletonStrip}>
          {[0, 1, 2, 3, 4, 5, 6].map((index) => (
            <View key={index} style={[styles.skeletonStripDay, { backgroundColor: palette.skeleton }]} />
          ))}
        </View>
        <View style={[styles.skeletonHero, { backgroundColor: palette.skeleton }]} />
        <View style={[styles.skeletonRowCard, { backgroundColor: palette.skeleton }]} />
        <View style={[styles.skeletonRowCard, { backgroundColor: palette.skeleton }]} />
      </View>
    );
  }

  if (variant === 'history') {
    return (
      <View accessibilityLabel={label} style={styles.stack}>
        <View style={[styles.skeletonSeg, { backgroundColor: palette.skeleton }]} />
        <View style={[styles.skeletonSummary, { backgroundColor: palette.skeleton }]} />
        <View style={[styles.skeletonCard, { backgroundColor: palette.skeleton }]} />
        <View style={[styles.skeletonCard, { backgroundColor: palette.skeleton }]} />
      </View>
    );
  }

  if (variant === 'profile') {
    return (
      <View accessibilityLabel={label} style={styles.stack}>
        <View
          style={[
            styles.card,
            styles.skeletonProfileCard,
            { backgroundColor: palette.card, borderColor: palette.line },
          ]}
        >
          <View style={[styles.skeletonAvatar, { backgroundColor: palette.skeleton }]} />
          <View style={styles.skeletonHeader}>
            <View style={[styles.skeletonLineLg, { backgroundColor: palette.skeleton }]} />
            <View style={[styles.skeletonLineSm, { backgroundColor: palette.skeleton }]} />
          </View>
        </View>
        <View style={[styles.skeletonCard, { backgroundColor: palette.skeleton }]} />
        <View style={[styles.skeletonHero, { backgroundColor: palette.skeleton }]} />
      </View>
    );
  }

  return (
    <View accessibilityLabel={label} style={styles.stack}>
      <View style={styles.loaderRow}>
        <ActivityIndicator color={palette.accentInk} />
      </View>
      <View style={styles.skeletonHeader}>
        <View style={[styles.skeletonLineLg, { backgroundColor: palette.skeleton }]} />
        <View style={[styles.skeletonLineSm, { backgroundColor: palette.skeleton }]} />
      </View>
      <View
        style={[
          styles.skeletonDial,
          { backgroundColor: palette.card, borderColor: palette.skeleton },
        ]}
      />
      <View style={[styles.skeletonBtn, { backgroundColor: palette.skeleton }]} />
      <View style={[styles.skeletonCard, { backgroundColor: palette.skeleton }]} />
    </View>
  );
}
