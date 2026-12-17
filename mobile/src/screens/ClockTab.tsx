import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { cairoDate, duration, shortTime, type Break, type Entry, type Profile, type Shift } from '../../../shared/client';
import { ActionButton } from '../components/UiParts';
import { Dial } from '../Dial';
import type { Translations } from '../i18n';
import { CoffeeIcon, LogInIcon, LogOutIcon, PinIcon, PlayIcon, RefreshIcon } from '../icons';
import { styles } from '../styles';
import type { Palette } from '../theme';

type ClockTabProps = {
  profile: Profile;
  day: string;
  items: Entry[];
  active: Entry | null;
  activeBreak: Break | undefined;
  todayShift: Shift | undefined;
  worked: number;
  breakSoFar: number;
  warn: boolean;
  rule: Profile['breakRule'] | undefined;
  dialStateLabel: string;
  dialSeconds: number;
  dialSubtitle: string;
  dialProgress: number;
  shiftProgressPct: number;
  liveBadge: { label: string; bg: string; fg: string };
  loading: boolean;
  busy: boolean;
  palette: Palette;
  t: Translations;
  rowDir: 'row' | 'row-reverse';
  alignSide: 'left' | 'right';
  onRefresh: () => void;
  onClockIn: () => void;
  onOpenConfirmClockOut: () => void;
  onStartBreak: (entryId: string) => void;
  onEndBreak: (breakId: string) => void;
};

export function ClockTab({
  profile,
  day,
  items,
  active,
  activeBreak,
  todayShift,
  worked,
  breakSoFar,
  warn,
  rule,
  dialStateLabel,
  dialSeconds,
  dialSubtitle,
  dialProgress,
  shiftProgressPct,
  liveBadge,
  loading,
  busy,
  palette,
  t,
  rowDir,
  alignSide,
  onRefresh,
  onClockIn,
  onOpenConfirmClockOut,
  onStartBreak,
  onEndBreak,
}: ClockTabProps) {
  const clockedOutToday = items.some(
    (entry) => cairoDate(new Date(entry.clock_in)) === day && entry.clock_out,
  );

  return (
    <>
      <View style={[styles.between, { flexDirection: rowDir }]}>
        <View style={styles.greetingCol}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.title, { color: palette.ink, textAlign: alignSide }]}>
            {t.clock.greeting(profile.name.split(' ')[0] ?? profile.name)}
          </Text>
          <Text style={[styles.small, { color: palette.muted, textAlign: alignSide }]}>
            {t.formatDay(day)}
          </Text>
        </View>

        <View style={[styles.headerActions, { flexDirection: rowDir }]}>
          <View style={[styles.statusPill, { backgroundColor: liveBadge.bg }]}>
            <View style={[styles.statusDot, { backgroundColor: liveBadge.fg }]} />
            <Text style={[styles.statusText, { color: liveBadge.fg }]}>{liveBadge.label}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.clock.refresh}
            disabled={loading}
            onPress={onRefresh}
            style={({ pressed }) => [
              styles.ghostIconBtn,
              pressed && { backgroundColor: palette.cardSubtle },
            ]}
          >
            <RefreshIcon color={palette.muted} size={17} />
          </Pressable>
        </View>
      </View>

      <Dial
        palette={palette}
        stateLabel={active && !activeBreak ? t.clock.netWork : dialStateLabel}
        timeText={duration(dialSeconds, true)}
        subtitle={dialSubtitle}
        progress={dialProgress}
        onBreak={!!activeBreak}
        isActive={!!active}
      />

      {activeBreak ? (
        <View style={styles.centerAction}>
          <ActionButton
            id="break-end"
            label={t.clock.endBreak}
            palette={palette}
            primary
            disabled={busy}
            icon={<PlayIcon color={palette.primaryText} size={17} />}
            action={() => onEndBreak(activeBreak.id)}
          />
        </View>
      ) : active ? (
        <View style={[styles.splitRow,{flexDirection: rowDir, flexWrap: "wrap"}]}>
          <View style={{ flexGrow: 1, flexBasis: 120 }}>
            <ActionButton
              id="clock-out"
              label={t.clock.clockOut}
              palette={palette}
              primary
              disabled={busy}
              icon={<LogOutIcon color={palette.primaryText} size={17} />}
              action={onOpenConfirmClockOut}
            />
          </View>
          <View style={{ flexGrow: 1, flexBasis: 120 }}>
            <ActionButton
              id="break-start"
              label={t.clock.startBreak}
              palette={palette}
              disabled={busy}
              icon={<CoffeeIcon color={palette.ink} size={17} />}
              action={() => onStartBreak(active.id)}
            />
          </View>
        </View>
      ) : (
        <View style={styles.centerAction}>
          <ActionButton
            id="clock-in"
            label={clockedOutToday ? t.clock.clockInAgain : t.clock.clockIn}
            palette={palette}
            primary
            disabled={busy || loading}
            icon={<LogInIcon color={palette.primaryText} size={17} />}
            action={onClockIn}
          />
        </View>
      )}

      {warn && rule && (
        <View
          style={[
            styles.banner,
            { backgroundColor: palette.amberBg, borderColor: palette.amber },
          ]}
        >
          <Text style={[styles.bannerText, { color: palette.amber, textAlign: alignSide }]}>
            {t.clock.breakWarningBanner(rule.min_work_minutes, rule.required_break_minutes)}
          </Text>
        </View>
      )}

      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.line }]}>
        <View style={[styles.between, { flexDirection: rowDir }]}>
          <Text style={[styles.cardTitle, { color: palette.ink }]}>{t.clock.todayShift}</Text>
          <View style={[styles.inlineRow, { flexDirection: rowDir, flexShrink: 1 }]}>
            {todayShift && <PinIcon color={palette.muted} size={14} />}
            <Text style={[styles.small, { color: palette.muted, flexShrink:1, textAlign:alignSide }]}>
              {todayShift ? todayShift.location : t.clock.noShiftToday}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.shiftColumns,
            { flexDirection: rowDir, borderTopColor: palette.line },
          ]}
        >
          <View style={styles.shiftMetric}>
            <Text style={[styles.small, { color: palette.muted }]}>{t.clock.planned}</Text>
            <Text style={[styles.metricValue, { fontSize:14, color: todayShift ? palette.ink : palette.muted }]}>
              {todayShift
                ? `${shortTime(todayShift.planned_start)} – ${shortTime(todayShift.planned_end)}`
                : '—'}
            </Text>
          </View>

          <View style={[styles.verticalDivider, { backgroundColor: palette.line }]} />

          <View style={styles.shiftMetric}>
            <Text style={[styles.small, { color: palette.muted }]}>{t.clock.netWork}</Text>
            <Text style={[styles.metricValue, { color: palette.ink }]}>
              {duration(worked, true)}
            </Text>
          </View>
        </View>

        {(!!todayShift) && (
          <View style={styles.shiftProgressBox}>
            <View style={[styles.between, { flexDirection: rowDir }]}>
              <Text style={[styles.small, { color: palette.muted }]}>
                {t.clock.shiftProgress(shiftProgressPct)}
              </Text>

            </View>
            <View style={[styles.meterTrack, { backgroundColor: palette.segBg,flexDirection:rowDir }]}>
              <View
                style={[
                  styles.meterFill,
                  {
                    backgroundColor: activeBreak ? palette.amber : palette.accentInk,
                    width: `${shiftProgressPct}%`,
                  },
                ]}
              />
            </View>
          </View>
        )}

        {rule && (
          <View
            style={[
              styles.cardFooterNote,
              { flexDirection: rowDir, borderTopColor: palette.line },
            ]}
          >
            <CoffeeIcon color={palette.muted} size={15} />
            <View style={styles.flex}>
              <Text style={[styles.small, { color: palette.muted, textAlign: alignSide }]}>
                {t.clock.breakRuleNote(rule.required_break_minutes, rule.min_work_minutes)}
              </Text>
              {active && (
                <Text style={[styles.small, { color: palette.ink, textAlign: alignSide }]}>
                  {t.clock.breakLogged(duration(breakSoFar, true))}
                </Text>
              )}
            </View>
          </View>
        )}
      </View>
    </>
  );
}
