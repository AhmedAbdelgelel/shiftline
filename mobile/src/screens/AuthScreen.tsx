import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { ActionButton, Field } from '../components/UiParts';
import type { AuthMode, Translations } from '../i18n';
import { styles } from '../styles';
import type { Palette } from '../theme';

type FieldErrors = {
  name?: string;
  email?: string;
  password?: string;
};

type AuthScreenProps = {
  mode: AuthMode;
  name: string;
  email: string;
  password: string;
  fieldErrors: FieldErrors;
  busy: boolean;
  palette: Palette;
  t: Translations;
  isRTL: boolean;
  alignSide: 'left' | 'right';
  onChangeName: (value: string) => void;
  onChangeEmail: (value: string) => void;
  onChangePassword: (value: string) => void;
  onSwitchMode: (mode: AuthMode) => void;
  onSubmit: () => void;
};

export function AuthScreen({
  mode,
  name,
  email,
  password,
  fieldErrors,
  busy,
  palette,
  t,
  isRTL,
  alignSide,
  onChangeName,
  onChangeEmail,
  onChangePassword,
  onSwitchMode,
  onSubmit,
}: AuthScreenProps) {
  return (
    <View
      style={[
        styles.card,
        styles.authCard,
        { backgroundColor: palette.card, borderColor: palette.line },
      ]}
    >
      <View style={styles.authHeader}>
        <View
          style={[
            styles.authBadge,
            {
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignSelf: isRTL ? 'flex-end' : 'flex-start',
              backgroundColor: palette.pale,
              borderColor: palette.line,
            },
          ]}
        >
          <View style={[styles.statusDot, { backgroundColor: palette.accentInk }]} />
          <Text style={[styles.authBadgeText, { color: palette.accentInk }]}>
            {t.auth.portalBadge}
          </Text>
        </View>
        <Text style={[styles.title, { color: palette.ink, textAlign: alignSide }]}>
          {t.auth.titles[mode]}
        </Text>
        <Text style={[styles.small, { color: palette.muted, textAlign: alignSide }]}>
          {t.auth.subtitles[mode]}
        </Text>
      </View>

      {mode === 'register' && (
        <Field
          id="name"
          label={t.auth.nameLabel}
          placeholder={t.auth.namePlaceholder}
          value={name}
          set={onChangeName}
          palette={palette}
          isRTL={isRTL}
          hint={t.auth.nameHint}
          error={fieldErrors.name}
        />
      )}

      {mode !== 'reset' && (
        <Field
          id="email"
          label={t.auth.emailLabel}
          placeholder={t.auth.emailPlaceholder}
          value={email}
          set={onChangeEmail}
          palette={palette}
          isRTL={isRTL}
          hint={mode==='register'?t.auth.emailHint:undefined}
          error={fieldErrors.email}
          email
        />
      )}

      {mode !== 'forgot' && (
        <Field
          id="password"
          label={t.auth.passwordLabel}
          placeholder={t.auth.passwordPlaceholder}
          value={password}
          set={onChangePassword}
          palette={palette}
          isRTL={isRTL}
          showLabel={t.auth.showPassword}
          hideLabel={t.auth.hidePassword}
          hint={mode === 'login' ? undefined : t.auth.passwordPolicyHint}
          error={fieldErrors.password}
          secure
        />
      )}

      <ActionButton
        id="auth-submit"
        primary
        palette={palette}
        label={busy ? t.auth.submitting : t.auth.submit[mode]}
        disabled={busy}
        action={onSubmit}
      />

      {mode === 'login' ? (
        <View style={styles.authLinks}>
          <ActionButton
            subtle
            palette={palette}
            label={t.auth.createAccount}
            action={() => onSwitchMode('register')}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => onSwitchMode('forgot')}
            style={styles.textLinkBtn}
          >
            <Text style={[styles.textLink, { color: palette.accentInk }]}>
              {t.auth.forgotPassword}
            </Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => onSwitchMode('login')}
          style={styles.textLinkBtn}
        >
          <Text style={[styles.textLink, { color: palette.accentInk }]}>
            {t.auth.backToSignIn}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
