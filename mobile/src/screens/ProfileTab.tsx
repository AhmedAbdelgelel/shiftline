import React from 'react';
import { Alert, Image, Platform, Pressable, Text, View } from 'react-native';
import { duration, type Profile } from '../../../shared/client';
import { ActionButton, getInitials } from '../components/UiParts';
import type { Translations } from '../i18n';
import { BellIcon, GlobeIcon, LogOutIcon, MoonIcon, SunIcon } from '../icons';
import { styles } from '../styles';
import type { Palette, ThemeMode } from '../theme';

type ProfileTabProps = {
  profile: Profile;
  avatarFailed: boolean;
  weeklyWorkedSeconds: number;
  weeklyRatio: number;
  themeMode: ThemeMode;
  palette: Palette;
  t: Translations;
  rowDir: 'row' | 'row-reverse';
  alignSide: 'left' | 'right';
  NextChevron: React.ComponentType<{ color?: string; size?: number }>;
  onAvatarError: () => void;
  onOpenWeeklyHistory: () => void;
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
  onTriggerTestReminder: () => void;
  onLogout: () => void;
};

export function ProfileTab({
  profile,
  avatarFailed,
  weeklyWorkedSeconds,
  weeklyRatio,
  themeMode,
  palette,
  t,
  rowDir,
  alignSide,
  NextChevron,
  onAvatarError,
  onOpenWeeklyHistory,
  onToggleTheme,
  onToggleLanguage,
  onTriggerTestReminder,
  onLogout,
}: ProfileTabProps) {
  return (
    <>
      <Text style={[styles.title, { color: palette.ink, textAlign: alignSide }]}>
        {t.profile.title}
      </Text>

      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.line }]}>
        <View style={[styles.profileRow, { flexDirection: rowDir }]}>
          {profile.avatarUrl && !avatarFailed ? (
            <Image
              source={{ uri: profile.avatarUrl }}
              style={styles.avatarImage}
              accessibilityLabel={t.profile.avatarAlt}
              onError={onAvatarError}
            />
          ) : (
            <View
              style={[
                styles.avatarFallback,
                { backgroundColor: palette.avatarBg, borderColor: palette.line, borderWidth: 1 },
              ]}
            >
              <Text style={[styles.avatarInitials, { color: palette.avatarInk }]}>
                {getInitials(profile.name)}
              </Text>
            </View>
          )}

          <View style={styles.flex}>
            <Text style={[styles.profileName, { marginBottom:4,color: palette.ink, textAlign: alignSide }]}>
              {profile.name}
            </Text>
            <Text style={[styles.small, { color: palette.muted, textAlign: alignSide }]}>
              {`${t.profile.roles[profile.role]} · ${t.profile.cairoZone}`}
            </Text>
          </View>
        </View>

        <Text style={[styles.small, { color: palette.muted, textAlign: alignSide }]}>
          {t.profile.weeklyTarget(profile.weekly_target_hours)}
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={onOpenWeeklyHistory}
        style={[styles.card, { backgroundColor: palette.card, borderColor: palette.line }]}
      >
        <View style={[styles.between, { flexDirection: rowDir,flexWrap:"wrap" }]}>
          <Text style={[styles.cardTitle, { color: palette.ink }]}>{t.profile.weeklyProgress}</Text>
          <Text style={[styles.ltrTabular, { color: palette.ink }]}>
            {`${duration(weeklyWorkedSeconds)} / ${profile.weekly_target_hours}:00`}
          </Text>
        </View>

        <View style={[styles.meterTrack, { backgroundColor: palette.segBg, flexDirection:rowDir }]}>
          <View
            style={[
              styles.meterFill,
              { backgroundColor: palette.accentInk, width: `${Math.round(weeklyRatio * 100)}%` },
            ]}
          />
        </View>

        <View style={[styles.inlineRow, { flexDirection: rowDir }]}>
          <Text style={[styles.smallBold, { color: palette.accentInk }]}>
            {t.profile.viewWeeklyHistory}
          </Text>
          <NextChevron color={palette.accentInk} size={15} />
        </View>
      </Pressable>

      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.line }]}>
        <Text style={[styles.cardTitle, { color: palette.ink, textAlign: alignSide }]}>
          {t.profile.preferences}
        </Text>

        <View style={[styles.prefRow, { flexDirection: rowDir }]}>
          <Text style={[styles.body, { color: palette.ink }]}>{t.profile.appearance}</Text>
          <ActionButton
            compact
            subtle
            palette={palette}
            label={themeMode === 'light' ? t.profile.lightMode : t.profile.darkMode}
            icon={
              themeMode === 'light' ? (
                <SunIcon color={palette.ink} size={15} />
              ) : (
                <MoonIcon color={palette.ink} size={15} />
              )
            }
            action={onToggleTheme}
          />
        </View>

        <View style={[styles.hairline, { backgroundColor: palette.line }]} />

        <View style={[styles.prefRow, { flexDirection: rowDir }]}>
          <Text style={[styles.body, { color: palette.ink }]}>{t.profile.language}</Text>
          <ActionButton
            compact
            subtle
            palette={palette}
            label={t.profile.languageName}
            icon={<GlobeIcon color={palette.ink} size={15} />}
            action={onToggleLanguage}
          />
        </View>

        <View style={[styles.hairline, { backgroundColor: palette.line }]} />

        <View style={[styles.prefRow, { flexDirection: rowDir }]}>
          <Text style={[styles.body, { color: palette.ink }]}>{t.profile.reminders}</Text>
          <ActionButton
            compact
            subtle
            palette={palette}
            label={t.profile.testReminder}
            icon={<BellIcon color={palette.ink} size={15} />}
            action={onTriggerTestReminder}
          />
        </View>
      </View>

      <ActionButton
        id="logout"
        palette={palette}
        label={t.profile.signOut}
        icon={<LogOutIcon color={palette.ink} size={17} />}
        action={() => {
          if (Platform.OS === 'web') {
            onLogout();
            return;
          }
          Alert.alert(t.profile.signOutTitle, t.profile.signOutMessage, [
            { text: t.profile.cancel, style: 'cancel' },
            { text: t.profile.confirmSignOut, onPress: onLogout },
          ]);
        }}
      />
    </>
  );
}
